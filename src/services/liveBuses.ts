import { flatDistanceMeters } from '../../motor/src/geometry';
import type { BusLeg, Point, ShapesData } from '../../motor/src/types';

export interface LiveBusVehicle {
  id: string;
  route: string;
  routeColor: string;
  lat: number;
  lon: number;
  bearing?: number;
  etaMinutes?: number;
  source: 'realtime' | 'estimated';
  updatedAtMs: number;
}

interface GenericVehicleJson {
  id?: string;
  route?: string;
  routeId?: string;
  lat?: number;
  lon?: number;
  lng?: number;
  bearing?: number;
  etaMinutes?: number;
}

interface GtfsRtEntityJson {
  id?: string;
  vehicle?: {
    trip?: { route_id?: string; routeId?: string };
    position?: { latitude?: number; longitude?: number; bearing?: number };
    vehicle?: { id?: string; label?: string };
  };
}

const URBAN_BUS_SPEED_MPS = 6.5; // ~23.4 km/h promedio urbano

function findClosestPointIndex(
  polyline: [number, number][],
  target: Point
): number {
  let bestIdx = 0;
  let bestDist = Infinity;
  for (let i = 0; i < polyline.length; i++) {
    const d = flatDistanceMeters(
      polyline[i][0],
      polyline[i][1],
      target.lat,
      target.lon
    );
    if (d < bestDist) {
      bestDist = d;
      bestIdx = i;
    }
  }
  return bestIdx;
}

function walkPolylineByDistance(
  polyline: [number, number][],
  startIdx: number,
  distanceMeters: number,
  direction: -1 | 1
): [number, number] {
  let remaining = Math.max(0, distanceMeters);
  let idx = startIdx;

  while (remaining > 0) {
    const nextIdx = idx + direction;
    if (nextIdx < 0 || nextIdx >= polyline.length) {
      return polyline[idx];
    }

    const segLen = flatDistanceMeters(
      polyline[idx][0],
      polyline[idx][1],
      polyline[nextIdx][0],
      polyline[nextIdx][1]
    );

    if (segLen <= 0.01) {
      idx = nextIdx;
      continue;
    }

    if (remaining <= segLen) {
      const ratio = remaining / segLen;
      const lat =
        polyline[idx][0] + (polyline[nextIdx][0] - polyline[idx][0]) * ratio;
      const lon =
        polyline[idx][1] + (polyline[nextIdx][1] - polyline[idx][1]) * ratio;
      return [lat, lon];
    }

    remaining -= segLen;
    idx = nextIdx;
  }

  return polyline[idx];
}

function interpolateSegment(
  polyline: [number, number][],
  fromIdx: number,
  toIdx: number,
  fraction: number
): [number, number] {
  const clamped = Math.max(0, Math.min(1, fraction));
  if (fromIdx === toIdx) return polyline[fromIdx];

  const step: 1 | -1 = toIdx >= fromIdx ? 1 : -1;
  let totalDist = 0;
  for (let i = fromIdx; i !== toIdx; i += step) {
    totalDist += flatDistanceMeters(
      polyline[i][0],
      polyline[i][1],
      polyline[i + step][0],
      polyline[i + step][1]
    );
  }

  return walkPolylineByDistance(polyline, fromIdx, totalDist * clamped, step);
}

/**
 * Estima la ubicación actual de la micro sobre el trazado real (GTFS estático)
 * cuando no hay un feed GPS/GTFS-RT externo configurado.
 */
export function estimateBusPositionForLeg(
  busLeg: BusLeg,
  shapes: ShapesData,
  stopCoords: Map<string, Point>,
  nowDaySeconds: number,
  nowMs = Date.now()
): LiveBusVehicle | null {
  const shapePts = shapes[busLeg.shapeId];
  const fallbackPts: [number, number][] = busLeg.stops
    .map((id) => stopCoords.get(id))
    .filter((p): p is Point => Boolean(p))
    .map((p) => [p.lat, p.lon]);

  const polyline = shapePts && shapePts.length >= 2 ? shapePts : fallbackPts;
  if (polyline.length < 2) return null;

  const boardPt = stopCoords.get(busLeg.boardStop);
  const alightPt = stopCoords.get(busLeg.alightStop);
  if (!boardPt || !alightPt) return null;

  const boardIdx = findClosestPointIndex(polyline, boardPt);
  const alightIdx = findClosestPointIndex(polyline, alightPt);
  const forwardDir: 1 | -1 = alightIdx >= boardIdx ? 1 : -1;

  // Caso 1: La micro aún viene camino al paradero de subida
  if (nowDaySeconds < busLeg.departure) {
    const secondsUntilBoard = busLeg.departure - nowDaySeconds;
    // Solo mostrar si viene dentro de los próximos 35 minutos
    if (secondsUntilBoard > 35 * 60) return null;

    const upstreamMeters = secondsUntilBoard * URBAN_BUS_SPEED_MPS;
    const [lat, lon] = walkPolylineByDistance(
      polyline,
      boardIdx,
      upstreamMeters,
      (forwardDir * -1) as -1 | 1
    );

    return {
      id: `est-${busLeg.tripId}`,
      route: busLeg.route,
      routeColor: busLeg.routeColor || '#D61F2C',
      lat,
      lon,
      etaMinutes: Math.max(1, Math.round(secondsUntilBoard / 60)),
      source: 'estimated',
      updatedAtMs: nowMs,
    };
  }

  // Caso 2: La micro está entre el paradero de subida y el de bajada
  if (nowDaySeconds <= busLeg.arrival + 120) {
    const totalDuration = Math.max(60, busLeg.arrival - busLeg.departure);
    const fraction = (nowDaySeconds - busLeg.departure) / totalDuration;
    const [lat, lon] = interpolateSegment(
      polyline,
      boardIdx,
      alightIdx,
      fraction
    );

    return {
      id: `est-${busLeg.tripId}`,
      route: busLeg.route,
      routeColor: busLeg.routeColor || '#D61F2C',
      lat,
      lon,
      etaMinutes: 0,
      source: 'estimated',
      updatedAtMs: nowMs,
    };
  }

  return null;
}

/**
 * Consulta una API externa de transporte en tiempo real (GTFS-RT JSON o proxy propio)
 * si está configurada vía VITE_TRANSIT_RT_URL.
 */
export async function fetchRealtimeBuses(
  busLeg: BusLeg,
  options?: { endpoint?: string; apiKey?: string; signal?: AbortSignal }
): Promise<LiveBusVehicle[]> {
  const env = (
    import.meta as ImportMeta & { env?: Record<string, string | undefined> }
  ).env;
  const endpoint = options?.endpoint ?? env?.VITE_TRANSIT_RT_URL;
  if (!endpoint) return [];

  const apiKey = options?.apiKey ?? env?.VITE_TRANSIT_RT_API_KEY;

  const controller = new AbortController();
  const timer = globalThis.setTimeout(() => controller.abort(), 5000);
  const onExternalAbort = () => controller.abort();
  options?.signal?.addEventListener('abort', onExternalAbort, { once: true });

  try {
    const sep = endpoint.includes('?') ? '&' : '?';
    const url = `${endpoint}${sep}route=${encodeURIComponent(busLeg.route)}`;
    const headers: Record<string, string> = { Accept: 'application/json' };
    if (apiKey) {
      headers.Authorization = `Bearer ${apiKey}`;
    }

    const res = await fetch(url, { headers, signal: controller.signal });
    if (!res.ok) return [];

    const payload = (await res.json()) as
      | GenericVehicleJson[]
      | { vehicles?: GenericVehicleJson[]; entity?: GtfsRtEntityJson[] };

    const nowMs = Date.now();
    const vehicles: LiveBusVehicle[] = [];

    if (Array.isArray(payload)) {
      for (const item of payload) {
        const lat = item.lat;
        const lon = item.lon ?? item.lng;
        if (typeof lat !== 'number' || typeof lon !== 'number') continue;
        vehicles.push({
          id: item.id ?? `rt-${busLeg.route}-${vehicles.length}`,
          route: item.route ?? busLeg.route,
          routeColor: busLeg.routeColor || '#D61F2C',
          lat,
          lon,
          bearing: item.bearing,
          etaMinutes: item.etaMinutes,
          source: 'realtime',
          updatedAtMs: nowMs,
        });
      }
      return vehicles;
    }

    if (Array.isArray(payload.vehicles)) {
      for (const item of payload.vehicles) {
        const lat = item.lat;
        const lon = item.lon ?? item.lng;
        if (typeof lat !== 'number' || typeof lon !== 'number') continue;
        vehicles.push({
          id: item.id ?? `rt-${busLeg.route}-${vehicles.length}`,
          route: item.route ?? busLeg.route,
          routeColor: busLeg.routeColor || '#D61F2C',
          lat,
          lon,
          bearing: item.bearing,
          etaMinutes: item.etaMinutes,
          source: 'realtime',
          updatedAtMs: nowMs,
        });
      }
      return vehicles;
    }

    if (Array.isArray(payload.entity)) {
      for (const ent of payload.entity) {
        const pos = ent.vehicle?.position;
        if (
          typeof pos?.latitude !== 'number' ||
          typeof pos?.longitude !== 'number'
        ) {
          continue;
        }
        const routeMatch =
          ent.vehicle?.trip?.route_id ?? ent.vehicle?.trip?.routeId;
        if (
          routeMatch &&
          routeMatch !== busLeg.route &&
          routeMatch !== busLeg.routeId
        ) {
          continue;
        }
        vehicles.push({
          id:
            ent.vehicle?.vehicle?.id ??
            ent.id ??
            `rt-${busLeg.route}-${vehicles.length}`,
          route: busLeg.route,
          routeColor: busLeg.routeColor || '#D61F2C',
          lat: pos.latitude,
          lon: pos.longitude,
          bearing: pos.bearing,
          source: 'realtime',
          updatedAtMs: nowMs,
        });
      }
    }

    return vehicles;
  } catch {
    return [];
  } finally {
    globalThis.clearTimeout(timer);
    options?.signal?.removeEventListener('abort', onExternalAbort);
  }
}

/**
 * Obtiene vehículos en tiempo real si existe API configurada;
 * de lo contrario devuelve la posición estimada sobre el trazado real.
 */
export async function getLiveBusesForLeg(
  busLeg: BusLeg,
  shapes: ShapesData,
  stopCoords: Map<string, Point>,
  nowDaySeconds: number,
  options?: { isOnline?: boolean; signal?: AbortSignal }
): Promise<LiveBusVehicle[]> {
  if (options?.isOnline !== false) {
    const realtime = await fetchRealtimeBuses(busLeg, {
      signal: options?.signal,
    });
    if (realtime.length > 0) return realtime;
  }

  const estimated = estimateBusPositionForLeg(
    busLeg,
    shapes,
    stopCoords,
    nowDaySeconds
  );
  return estimated ? [estimated] : [];
}
