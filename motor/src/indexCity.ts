import type {
  CityConfig,
  CityData,
  CityTripTuple,
  DelayMap,
  Point,
  ServiceId,
} from './types';
import { flatDistanceMeters, walkSeconds } from './geometry';

export interface IndexedPattern {
  id: number;
  routeId: string;
  routeName: string;
  routeColor: string;
  headsign: string;
  direction: 0 | 1;
  stops: number[];
  pickup?: number[];
  dropOff?: number[];
  trips: CityTripTuple[]; // ordenados por start ascendente para este service
}

export interface StopPatternRef {
  patternIdx: number;
  stopPos: number;
}

export interface CityIndex {
  city: CityData;
  stopIdToIdx: Map<string, number>;
  patternsByService: Record<ServiceId, IndexedPattern[]>;
  stopPatternsByService: Record<ServiceId, StopPatternRef[][]>;
}

export function buildCityIndex(city: CityData): CityIndex {
  const stopIdToIdx = new Map<string, number>();
  for (let i = 0; i < city.stops.length; i++) {
    stopIdToIdx.set(city.stops[i][0], i);
  }

  const patternsByService: Record<ServiceId, IndexedPattern[]> = {
    L: [],
    S: [],
    D: [],
  };
  const stopPatternsByService: Record<ServiceId, StopPatternRef[][]> = {
    L: Array.from({ length: city.stops.length }, () => []),
    S: Array.from({ length: city.stops.length }, () => []),
    D: Array.from({ length: city.stops.length }, () => []),
  };

  for (const service of ['L', 'S', 'D'] as ServiceId[]) {
    const svcPatterns = patternsByService[service];
    const svcStopPatterns = stopPatternsByService[service];

    for (const pat of city.patterns) {
      const trips = pat.trips.filter((t) => t[1] === service);
      if (trips.length === 0) continue;

      const meta = city.routes[pat.routeId];
      const patternIdx = svcPatterns.length;

      svcPatterns.push({
        id: patternIdx,
        routeId: pat.routeId,
        routeName: meta?.name ?? pat.routeId,
        routeColor: meta?.color ?? '#D61F2C',
        headsign: meta?.headsigns[pat.direction] ?? meta?.headsigns[0] ?? '',
        direction: pat.direction,
        stops: pat.stops,
        pickup: pat.pickup,
        dropOff: pat.dropOff,
        trips,
      });

      for (let pos = 0; pos < pat.stops.length; pos++) {
        const stopIdx = pat.stops[pos];
        svcStopPatterns[stopIdx].push({ patternIdx, stopPos: pos });
      }
    }
  }

  return {
    city,
    stopIdToIdx,
    patternsByService,
    stopPatternsByService,
  };
}

export function getTripArrival(
  city: CityData,
  trip: CityTripTuple,
  stopPos: number,
  delays?: DelayMap
): number {
  const delay = delays ? (delays[trip[0]] ?? 0) : 0;
  return trip[2] + city.profiles[trip[3]][stopPos * 2] + delay;
}

export function getTripDeparture(
  city: CityData,
  trip: CityTripTuple,
  stopPos: number,
  delays?: DelayMap
): number {
  const delay = delays ? (delays[trip[0]] ?? 0) : 0;
  return trip[2] + city.profiles[trip[3]][stopPos * 2 + 1] + delay;
}

export function canBoard(pattern: IndexedPattern, stopPos: number): boolean {
  if (stopPos >= pattern.stops.length - 1) return false;
  return pattern.pickup ? pattern.pickup[stopPos] !== 1 : true;
}

export function canAlight(pattern: IndexedPattern, stopPos: number): boolean {
  if (stopPos <= 0) return false;
  return pattern.dropOff ? pattern.dropOff[stopPos] !== 1 : true;
}

/**
 * Búsqueda binaria del primer viaje del patrón con salida(trip, stopPos) >= minDep.
 * Si existen retrasos en vivo (`delays`), escanea linealmente por seguridad
 * (un retraso puede alterar el orden FIFO).
 */
export function findFirstTripIdx(
  city: CityData,
  pattern: IndexedPattern,
  stopPos: number,
  minDep: number,
  delays?: DelayMap
): number {
  const trips = pattern.trips;
  const n = trips.length;
  if (n === 0) return -1;

  if (delays) {
    let bestIdx = -1;
    let bestDep = Infinity;
    for (let i = 0; i < n; i++) {
      const dep = getTripDeparture(city, trips[i], stopPos, delays);
      if (dep >= minDep && dep < bestDep) {
        bestDep = dep;
        bestIdx = i;
      }
    }
    return bestIdx;
  }

  let lo = 0;
  let hi = n - 1;
  let ans = -1;

  while (lo <= hi) {
    const mid = (lo + hi) >>> 1;
    const dep = getTripDeparture(city, trips[mid], stopPos);
    if (dep >= minDep) {
      ans = mid;
      hi = mid - 1;
    } else {
      lo = mid + 1;
    }
  }

  return ans;
}

export interface NearbyStop {
  stopIdx: number;
  meters: number;
  seconds: number;
}

export function findNearbyStops(
  city: CityData,
  point: Point,
  radiusMeters: number,
  walkSpeedMps?: number
): NearbyStop[] {
  const result: NearbyStop[] = [];
  for (let i = 0; i < city.stops.length; i++) {
    const [, , lat, lon] = city.stops[i];
    const meters = flatDistanceMeters(point.lat, point.lon, lat, lon);
    if (meters <= radiusMeters) {
      result.push({
        stopIdx: i,
        meters,
        seconds: walkSeconds(meters, walkSpeedMps),
      });
    }
  }
  result.sort((a, b) => a.seconds - b.seconds);
  return result;
}

export function resolveServiceForDate(
  dateStr: string,
  city: CityData,
  config?: CityConfig,
  serviceOverride?: ServiceId,
  hasDelays = false
): { service: ServiceId; source: 'reference' | 'schedule' | 'realtime' } {
  const inValidity =
    dateStr >= city.validity.from && dateStr <= city.validity.to;

  const source: 'reference' | 'schedule' | 'realtime' = hasDelays
    ? 'realtime'
    : inValidity
      ? 'schedule'
      : 'reference';

  if (serviceOverride) {
    return { service: serviceOverride, source };
  }

  const year = dateStr.slice(0, 4);
  const holidays = config?.holidays?.[year] ?? [];
  if (holidays.includes(dateStr)) {
    return { service: 'D', source };
  }

  // Parseo local seguro YYYY-MM-DD (sin desfase UTC)
  const [y, m, d] = dateStr.split('-').map(Number);
  const dow = new Date(y, (m || 1) - 1, d || 1).getDay(); // 0=Dom, 6=Sab
  if (dow === 0) return { service: 'D', source };
  if (dow === 6) return { service: 'S', source };
  return { service: 'L', source };
}

export function nextServiceDay(service: ServiceId): ServiceId {
  // Referencia simple cuando no quedan micros hoy
  if (service === 'S') return 'D';
  if (service === 'D') return 'L';
  return 'L';
}
