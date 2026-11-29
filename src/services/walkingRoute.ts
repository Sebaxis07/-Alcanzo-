import { flatDistanceMeters } from '../../motor/src/geometry';
import type { Point } from '../../motor/src/types';

export interface WalkingRouteResult {
  coordinates: [number, number][];
  distanceMeters: number;
  durationSeconds: number;
  source: 'osrm' | 'fallback';
}

interface OsrmRouteResponse {
  code?: string;
  routes?: Array<{
    distance?: number;
    duration?: number;
    geometry?: {
      type?: string;
      coordinates?: [number, number][]; // [lon, lat]
    };
  }>;
}

const routeCache = new Map<string, WalkingRouteResult>();
const inFlight = new Map<string, Promise<WalkingRouteResult>>();

const OSRM_ENDPOINTS = [
  'https://routing.openstreetmap.de/routed-foot/route/v1/foot',
  'https://router.project-osrm.org/route/v1/foot',
] as const;

function buildCacheKey(from: Point, to: Point): string {
  return `${from.lat.toFixed(5)},${from.lon.toFixed(5)}->${to.lat.toFixed(5)},${to.lon.toFixed(5)}`;
}

function buildFallback(from: Point, to: Point): WalkingRouteResult {
  const straightMeters = Math.round(
    flatDistanceMeters(from.lat, from.lon, to.lat, to.lon)
  );
  const detourMeters = Math.round(straightMeters * 1.3);
  return {
    coordinates: [
      [from.lat, from.lon],
      [to.lat, to.lon],
    ],
    distanceMeters: detourMeters,
    durationSeconds: Math.max(30, Math.round(detourMeters / 1.2)),
    source: 'fallback',
  };
}

export function clearWalkingRouteCache(): void {
  routeCache.clear();
  inFlight.clear();
}

export async function fetchWalkingRoute(
  from: Point,
  to: Point,
  options?: { isOnline?: boolean; timeoutMs?: number }
): Promise<WalkingRouteResult> {
  const fallback = buildFallback(from, to);

  // Si los puntos son prácticamente iguales o estamos offline, no consultar red
  if (
    options?.isOnline === false ||
    flatDistanceMeters(from.lat, from.lon, to.lat, to.lon) < 15
  ) {
    return fallback;
  }

  const key = buildCacheKey(from, to);
  const cached = routeCache.get(key);
  if (cached) return cached;

  // Compartir solicitud en vuelo SIN acoplarla al AbortSignal de un montaje puntual
  // (evita que React StrictMode aborte la consulta antes del remount).
  const existing = inFlight.get(key);
  if (existing) return existing;

  const timeoutMs = options?.timeoutMs ?? 6000;

  const task = (async (): Promise<WalkingRouteResult> => {
    const coordSegment = `${from.lon},${from.lat};${to.lon},${to.lat}`;

    for (const baseUrl of OSRM_ENDPOINTS) {
      const controller = new AbortController();
      const timer = globalThis.setTimeout(() => controller.abort(), timeoutMs);

      try {
        const url = `${baseUrl}/${coordSegment}?overview=full&geometries=geojson`;
        const res = await fetch(url, { signal: controller.signal });
        if (!res.ok) continue;

        const data = (await res.json()) as OsrmRouteResponse;
        const route = data.routes?.[0];
        const rawCoords = route?.geometry?.coordinates;

        if (
          data.code === 'Ok' &&
          Array.isArray(rawCoords) &&
          rawCoords.length >= 2
        ) {
          // GeoJSON entrega [lon, lat]; Leaflet usa [lat, lon]
          const latLngs: [number, number][] = rawCoords.map(([lon, lat]) => [
            lat,
            lon,
          ]);
          const result: WalkingRouteResult = {
            coordinates: latLngs,
            distanceMeters: Math.round(route?.distance ?? fallback.distanceMeters),
            durationSeconds: Math.max(
              30,
              Math.round(route?.duration ?? fallback.durationSeconds)
            ),
            source: 'osrm',
          };
          routeCache.set(key, result);
          return result;
        }
      } catch {
        // Intentar siguiente endpoint o caer a fallback
      } finally {
        globalThis.clearTimeout(timer);
      }
    }

    return fallback;
  })();

  inFlight.set(key, task);
  try {
    return await task;
  } finally {
    inFlight.delete(key);
  }
}
