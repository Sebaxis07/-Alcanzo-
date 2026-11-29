import { flatDistanceMeters, walkSeconds } from '../../motor/src/geometry';
import {
  type CityIndex,
  getTripDeparture,
} from '../../motor/src/indexCity';
import type { Point, ServiceId } from '../../motor/src/types';

export interface RouteSummary {
  routeId: string;
  name: string;
  color: string;
  headsigns: string[];
  directions: Array<0 | 1>;
  stopCount: number;
  passesNearCampus: boolean;
  passesNearHome: boolean;
  isDirectHomeCampus: boolean;
}

export interface RouteStopItem {
  stopIdx: number;
  stopId: string;
  name: string;
  lat: number;
  lon: number;
  offsetMinutes: number;
  nearHome: boolean;
  nearCampus: boolean;
}

export interface RouteDirectionDetail {
  routeId: string;
  name: string;
  color: string;
  direction: 0 | 1;
  headsign: string;
  service: ServiceId;
  shapeId: string;
  stops: RouteStopItem[];
  firstDeparture: number | null;
  lastDeparture: number | null;
  durationMinutes: number;
  medianHeadwayMinutes: number | null;
  totalTrips: number;
  referenceStopName: string;
  referenceStopIsNearHome: boolean;
  nextDepartures: number[];
}

export interface NearbyStopRouteInfo {
  routeId: string;
  name: string;
  color: string;
  nextDeparture: number | null;
}

export interface NearbyStopDetailed {
  stopIdx: number;
  stopId: string;
  name: string;
  lat: number;
  lon: number;
  meters: number;
  walkMinutes: number;
  routes: NearbyStopRouteInfo[];
}

export function buildRouteSummaries(
  index: CityIndex,
  homePoint: Point,
  campusPoint: Point,
  radiusMeters = 900
): RouteSummary[] {
  const { city } = index;

  // Precalcular qué paraderos están cerca de casa y de la sede
  const nearHomeStops = new Set<number>();
  const nearCampusStops = new Set<number>();
  for (let i = 0; i < city.stops.length; i++) {
    const [, , lat, lon] = city.stops[i];
    if (flatDistanceMeters(homePoint.lat, homePoint.lon, lat, lon) <= radiusMeters) {
      nearHomeStops.add(i);
    }
    if (flatDistanceMeters(campusPoint.lat, campusPoint.lon, lat, lon) <= radiusMeters) {
      nearCampusStops.add(i);
    }
  }

  const dirsByRoute = new Map<string, Set<0 | 1>>();
  const maxStopsByRoute = new Map<string, number>();
  const homeByRoute = new Set<string>();
  const campusByRoute = new Set<string>();

  for (const pat of city.patterns) {
    let dirSet = dirsByRoute.get(pat.routeId);
    if (!dirSet) {
      dirSet = new Set();
      dirsByRoute.set(pat.routeId, dirSet);
    }
    dirSet.add(pat.direction);

    const prevMax = maxStopsByRoute.get(pat.routeId) ?? 0;
    if (pat.stops.length > prevMax) {
      maxStopsByRoute.set(pat.routeId, pat.stops.length);
    }

    for (const stopIdx of pat.stops) {
      if (nearHomeStops.has(stopIdx)) homeByRoute.add(pat.routeId);
      if (nearCampusStops.has(stopIdx)) campusByRoute.add(pat.routeId);
    }
  }

  return Object.entries(city.routes)
    .map(([routeId, meta]) => {
      const passesNearCampus = campusByRoute.has(routeId);
      const passesNearHome = homeByRoute.has(routeId);
      const dirs = Array.from(dirsByRoute.get(routeId) ?? [0]).sort() as Array<
        0 | 1
      >;
      return {
        routeId,
        name: meta.name,
        color: meta.color || '#D61F2C',
        headsigns: meta.headsigns,
        directions: dirs,
        stopCount: maxStopsByRoute.get(routeId) ?? 0,
        passesNearCampus,
        passesNearHome,
        isDirectHomeCampus: passesNearCampus && passesNearHome,
      };
    })
    .sort((a, b) => a.name.localeCompare(b.name, 'es', { numeric: true }));
}

export function getRouteDirectionDetail(
  index: CityIndex,
  routeId: string,
  direction: 0 | 1,
  service: ServiceId,
  nowSeconds: number,
  homePoint: Point,
  campusPoint: Point,
  radiusMeters = 900
): RouteDirectionDetail | null {
  const { city } = index;
  const meta = city.routes[routeId];
  if (!meta) return null;

  // Buscar patrones de esta ruta y sentido en el servicio elegido (o fallback a L)
  let matching = index.patternsByService[service].filter(
    (p) => p.routeId === routeId && p.direction === direction
  );
  if (matching.length === 0) {
    matching = index.patternsByService.L.filter(
      (p) => p.routeId === routeId && p.direction === direction
    );
  }
  if (matching.length === 0) return null;

  // Elegir el patrón representativo con más viajes (para trazado y secuencia principal)
  const mainPat = matching.reduce((best, curr) =>
    curr.trips.length > best.trips.length ? curr : best
  );

  const sampleTrip = mainPat.trips[0];
  const sampleProfile = sampleTrip ? city.profiles[sampleTrip[3]] : [];
  const shapeId = sampleTrip ? sampleTrip[4] : '';

  const stops: RouteStopItem[] = mainPat.stops.map((stopIdx, pos) => {
    const [stopId, name, lat, lon] = city.stops[stopIdx];
    const offsetSec = sampleProfile[pos * 2 + 1] ?? 0;
    const nearHome =
      flatDistanceMeters(homePoint.lat, homePoint.lon, lat, lon) <= radiusMeters;
    const nearCampus =
      flatDistanceMeters(campusPoint.lat, campusPoint.lon, lat, lon) <=
      radiusMeters;
    return {
      stopIdx,
      stopId,
      name,
      lat,
      lon,
      offsetMinutes: Math.round(offsetSec / 60),
      nearHome,
      nearCampus,
    };
  });

  // Recolectar todas las salidas iniciales de todos los grupos FIFO de este sentido y servicio
  const allStartDepartures: number[] = [];
  for (const pat of matching) {
    for (const trip of pat.trips) {
      allStartDepartures.push(getTripDeparture(city, trip, 0));
    }
  }
  allStartDepartures.sort((a, b) => a - b);

  const firstDeparture = allStartDepartures[0] ?? null;
  const lastDeparture =
    allStartDepartures.length > 0
      ? allStartDepartures[allStartDepartures.length - 1]
      : null;

  // Mediana de intervalos (frecuencia aproximada en minutos)
  let medianHeadwayMinutes: number | null = null;
  if (allStartDepartures.length >= 2) {
    const diffs: number[] = [];
    for (let i = 1; i < allStartDepartures.length; i++) {
      const d = allStartDepartures[i] - allStartDepartures[i - 1];
      if (d > 0 && d <= 3600) diffs.push(d);
    }
    if (diffs.length > 0) {
      diffs.sort((a, b) => a - b);
      medianHeadwayMinutes = Math.max(
        1,
        Math.round(diffs[Math.floor(diffs.length / 2)] / 60)
      );
    }
  }

  // Duración total aproximada terminal a terminal
  const lastIdx = mainPat.stops.length - 1;
  const durationMinutes =
    sampleProfile.length >= 2
      ? Math.max(1, Math.round((sampleProfile[lastIdx * 2] ?? 0) / 60))
      : 0;

  // Paradero de referencia para próximas salidas: el más cercano a casa si existe, o el inicio
  let refPos = 0;
  let refNearHome = false;
  let bestHomeDist = Infinity;
  for (let pos = 0; pos < stops.length; pos++) {
    const st = stops[pos];
    if (st.nearHome) {
      const d = flatDistanceMeters(homePoint.lat, homePoint.lon, st.lat, st.lon);
      if (d < bestHomeDist) {
        bestHomeDist = d;
        refPos = pos;
        refNearHome = true;
      }
    }
  }

  const refStopIdx = stops[refPos]?.stopIdx ?? mainPat.stops[0];
  const refDepartures: number[] = [];
  for (const pat of matching) {
    const posInPat = pat.stops.indexOf(refStopIdx);
    if (posInPat === -1) continue;
    for (const trip of pat.trips) {
      const dep = getTripDeparture(city, trip, posInPat);
      if (dep >= nowSeconds) {
        refDepartures.push(dep);
      }
    }
  }
  refDepartures.sort((a, b) => a - b);
  const nextDepartures = Array.from(new Set(refDepartures)).slice(0, 4);

  return {
    routeId,
    name: meta.name,
    color: meta.color || '#D61F2C',
    direction,
    headsign:
      meta.headsigns[direction] ??
      meta.headsigns[0] ??
      (direction === 0 ? 'Sentido Ida' : 'Sentido Vuelta'),
    service,
    shapeId,
    stops,
    firstDeparture,
    lastDeparture,
    durationMinutes,
    medianHeadwayMinutes,
    totalTrips: allStartDepartures.length,
    referenceStopName: stops[refPos]?.name ?? 'Inicio del recorrido',
    referenceStopIsNearHome: refNearHome,
    nextDepartures,
  };
}

export function getNearbyStopsWithRoutes(
  index: CityIndex,
  point: Point,
  service: ServiceId,
  nowSeconds: number,
  radiusMeters = 900,
  limit = 8
): NearbyStopDetailed[] {
  const { city } = index;
  const pats = index.patternsByService[service];
  const stopPats = index.stopPatternsByService[service];

  const candidates = city.stops
    .map((s, idx) => ({
      idx,
      stopId: s[0],
      name: s[1],
      lat: s[2],
      lon: s[3],
      meters: Math.round(flatDistanceMeters(point.lat, point.lon, s[2], s[3])),
    }))
    .filter((s) => s.meters <= radiusMeters)
    .sort((a, b) => a.meters - b.meters)
    .slice(0, limit);

  return candidates.map((st) => {
    const routeMap = new Map<string, NearbyStopRouteInfo>();
    const refs = stopPats[st.idx] ?? [];

    for (const ref of refs) {
      const pat = pats[ref.patternIdx];
      let nextDep: number | null = null;
      for (const trip of pat.trips) {
        const dep = getTripDeparture(city, trip, ref.stopPos);
        if (dep >= nowSeconds) {
          nextDep = dep;
          break;
        }
      }

      const prev = routeMap.get(pat.routeId);
      if (
        !prev ||
        (nextDep !== null &&
          (prev.nextDeparture === null || nextDep < prev.nextDeparture))
      ) {
        routeMap.set(pat.routeId, {
          routeId: pat.routeId,
          name: pat.routeName,
          color: pat.routeColor || '#D61F2C',
          nextDeparture: nextDep,
        });
      }
    }

    const routes = Array.from(routeMap.values()).sort((a, b) =>
      a.name.localeCompare(b.name, 'es', { numeric: true })
    );

    return {
      stopIdx: st.idx,
      stopId: st.stopId,
      name: st.name,
      lat: st.lat,
      lon: st.lon,
      meters: st.meters,
      walkMinutes: Math.max(1, Math.round(walkSeconds(st.meters) / 60)),
      routes,
    };
  });
}
