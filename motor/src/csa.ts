import { flatDistanceMeters, walkSeconds } from './geometry';
import {
  canAlight,
  canBoard,
  type CityIndex,
  findNearbyStops,
  getTripArrival,
  getTripDeparture,
} from './indexCity';
import type { Point, ServiceId } from './types';
import { DEFAULT_PARAMS } from './types';

interface Connection {
  fromStop: number;
  toStop: number;
  dep: number;
  arr: number;
  tripGlobalId: number;
  allowBoard: boolean;
  allowAlight: boolean;
}

export interface CsaIndex {
  connectionsByService: Record<ServiceId, Connection[]>;
  tripCountByService: Record<ServiceId, number>;
}

/**
 * Construye índice independiente para Connection Scan Algorithm (CSA),
 * usado como verificador externo de RAPTOR en pruebas (Sección 5 y 12.2).
 */
export function buildCsaIndex(index: CityIndex): CsaIndex {
  const city = index.city;
  const connectionsByService: Record<ServiceId, Connection[]> = {
    L: [],
    S: [],
    D: [],
  };
  const tripCountByService: Record<ServiceId, number> = { L: 0, S: 0, D: 0 };

  for (const service of ['L', 'S', 'D'] as ServiceId[]) {
    const conns: Connection[] = [];
    let nextTripId = 0;

    for (const pat of index.patternsByService[service]) {
      for (const trip of pat.trips) {
        const tid = nextTripId++;
        for (let pos = 0; pos < pat.stops.length - 1; pos++) {
          conns.push({
            fromStop: pat.stops[pos],
            toStop: pat.stops[pos + 1],
            dep: getTripDeparture(city, trip, pos),
            arr: getTripArrival(city, trip, pos + 1),
            tripGlobalId: tid,
            allowBoard: canBoard(pat, pos),
            allowAlight: canAlight(pat, pos + 1),
          });
        }
      }
    }

    // Ordenar conexiones por hora de salida ascendente (desempate por llegada)
    conns.sort((a, b) => (a.dep !== b.dep ? a.dep - b.dep : a.arr - b.arr));
    connectionsByService[service] = conns;
    tripCountByService[service] = nextTripId;
  }

  return { connectionsByService, tripCountByService };
}

/**
 * Ejecuta Connection Scan independiente y retorna la llegada más temprana
 * (en segundos) considerando bus + caminatas de un solo tramo y opción a pie.
 */
export function runCsaEarliestArrival(
  index: CityIndex,
  csa: CsaIndex,
  origin: Point,
  destination: Point,
  departureTime: number,
  service: ServiceId
): { earliestArrival: number; walkOnlyArrival: number } {
  const city = index.city;
  const numStops = city.stops.length;
  const radius = DEFAULT_PARAMS.originDestRadiusMeters;
  const margin = DEFAULT_PARAMS.boardMarginSeconds;

  const directDist = flatDistanceMeters(
    origin.lat,
    origin.lon,
    destination.lat,
    destination.lon
  );
  const walkOnlyArrival = departureTime + walkSeconds(directDist);

  const originStops = findNearbyStops(city, origin, radius);
  const destStops = findNearbyStops(city, destination, radius);
  if (originStops.length === 0 || destStops.length === 0) {
    return { earliestArrival: walkOnlyArrival, walkOnlyArrival };
  }

  const best = new Float64Array(numStops).fill(Infinity);
  const bestBus = new Float64Array(numStops).fill(Infinity);

  for (const s of originStops) {
    best[s.stopIdx] = departureTime + s.seconds;
  }

  const destWalk = new Float64Array(numStops).fill(Infinity);
  for (const d of destStops) {
    destWalk[d.stopIdx] = d.seconds;
  }

  const tripEntered = new Uint8Array(csa.tripCountByService[service]);
  const conns = csa.connectionsByService[service];

  // Búsqueda binaria para iniciar en la primera conexión >= departureTime
  let lo = 0;
  let hi = conns.length;
  while (lo < hi) {
    const mid = (lo + hi) >>> 1;
    if (conns[mid].dep < departureTime) lo = mid + 1;
    else hi = mid;
  }

  let bestArrival = walkOnlyArrival;

  for (let i = lo; i < conns.length; i++) {
    const c = conns[i];
    if (c.dep >= bestArrival) break;

    const alreadyOnTrip = tripEntered[c.tripGlobalId] === 1;
    const canEnterHere =
      c.allowBoard && best[c.fromStop] + margin <= c.dep;

    if (!alreadyOnTrip && !canEnterHere) continue;
    tripEntered[c.tripGlobalId] = 1;

    if (c.allowAlight && c.arr < bestBus[c.toStop]) {
      bestBus[c.toStop] = c.arr;
      if (c.arr < best[c.toStop]) {
        best[c.toStop] = c.arr;
      }

      const dWalk = destWalk[c.toStop];
      if (dWalk < Infinity && c.arr + dWalk < bestArrival) {
        bestArrival = c.arr + dWalk;
      }

      // Propagar caminata de trasbordo de un solo tramo desde bestBus[toStop]
      const neighbors = city.footpaths[c.toStop];
      for (let k = 0; k < neighbors.length; k++) {
        const [j, seg] = neighbors[k];
        const wArr = c.arr + seg;
        if (wArr < best[j]) {
          best[j] = wArr;
          const jDest = destWalk[j];
          if (jDest < Infinity && wArr + jDest < bestArrival) {
            bestArrival = wArr + jDest;
          }
        }
      }
    }
  }

  return { earliestArrival: bestArrival, walkOnlyArrival };
}
