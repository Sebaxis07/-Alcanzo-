import { flatDistanceMeters, WALK_SPEED_MPS, walkSeconds } from './geometry';
import {
  canAlight,
  canBoard,
  type CityIndex,
  findFirstTripIdx,
  findNearbyStops,
  getTripArrival,
  getTripDeparture,
} from './indexCity';
import type {
  BusLeg,
  DelayMap,
  Journey,
  Leg,
  Point,
  ServiceId,
  WalkLeg,
} from './types';
import { DEFAULT_PARAMS } from './types';

interface BusParent {
  kind: 'bus';
  patternIdx: number;
  tripIdx: number;
  boardPos: number;
  alightPos: number;
  boardStopIdx: number;
  alightStopIdx: number;
  departure: number;
  arrival: number;
}

interface TransferWalkParent {
  kind: 'transferWalk';
  fromStopIdx: number;
  toStopIdx: number;
  seconds: number;
}

type Parent = BusParent | TransferWalkParent;

export interface RaptorOptions {
  radiusMeters?: number;
  boardMarginSeconds?: number;
  maxBuses?: number;
  farePerBoard?: number;
  source?: 'reference' | 'schedule' | 'realtime';
  delays?: DelayMap;
  walkSpeedMps?: number;
}

export interface RaptorResult {
  journeys: Journey[]; // 1 por ronda mejorada (1..maxBuses) + opcional 'walk'
  walkOnly: Journey;
  earliestArrival: number;
}

export function buildWalkOnlyJourney(
  origin: Point,
  destination: Point,
  departureTime: number,
  source: 'reference' | 'schedule' | 'realtime',
  walkSpeedMps = WALK_SPEED_MPS
): Journey {
  const rawMeters = flatDistanceMeters(
    origin.lat,
    origin.lon,
    destination.lat,
    destination.lon
  );
  const meters = Math.round(rawMeters);
  const seconds = walkSeconds(rawMeters, walkSpeedMps);
  const walkLeg: WalkLeg = {
    kind: 'walk',
    from: origin,
    to: destination,
    seconds,
    meters,
  };
  return {
    label: 'walk',
    leaveAt: departureTime,
    arriveAt: departureTime + seconds,
    transfers: 0,
    walkSeconds: seconds,
    fare: 0,
    legs: [walkLeg],
    source,
  };
}

/**
 * Ejecuta RAPTOR (hasta 3 micros, 2 trasbordos) separando `bestBus` de `best`
 * para respetar caminatas de trasbordo de un solo tramo (Sección 5.2).
 */
export function runRaptor(
  index: CityIndex,
  origin: Point,
  destination: Point,
  departureTime: number,
  service: ServiceId,
  options?: RaptorOptions
): RaptorResult {
  const city = index.city;
  const numStops = city.stops.length;
  const radius = options?.radiusMeters ?? DEFAULT_PARAMS.originDestRadiusMeters;
  const margin = options?.boardMarginSeconds ?? DEFAULT_PARAMS.boardMarginSeconds;
  const maxBuses = options?.maxBuses ?? DEFAULT_PARAMS.maxBuses;
  const farePerBoard = options?.farePerBoard ?? 650;
  const source = options?.source ?? 'reference';
  const delays = options?.delays;
  const walkSpeedMps = options?.walkSpeedMps ?? WALK_SPEED_MPS;
  const walkScale = WALK_SPEED_MPS / walkSpeedMps;

  const walkOnly = buildWalkOnlyJourney(
    origin,
    destination,
    departureTime,
    source,
    walkSpeedMps
  );

  const originStops = findNearbyStops(city, origin, radius, walkSpeedMps);
  const destStops = findNearbyStops(city, destination, radius, walkSpeedMps);

  if (originStops.length === 0 || destStops.length === 0) {
    return {
      journeys: [],
      walkOnly,
      earliestArrival: walkOnly.arriveAt,
    };
  }

  const originWalkByStop = new Map<number, { seconds: number; meters: number }>();
  for (const s of originStops) {
    originWalkByStop.set(s.stopIdx, { seconds: s.seconds, meters: s.meters });
  }

  const labels: Float64Array[] = Array.from(
    { length: maxBuses + 1 },
    () => new Float64Array(numStops).fill(Infinity)
  );
  const best = new Float64Array(numStops).fill(Infinity);
  const bestBus = new Float64Array(numStops).fill(Infinity);

  const parent: Array<Array<Parent | undefined>> = Array.from(
    { length: maxBuses + 1 },
    () => new Array(numStops)
  );
  const parentBus: Array<Array<BusParent | undefined>> = Array.from(
    { length: maxBuses + 1 },
    () => new Array(numStops)
  );

  let marked = new Set<number>();
  for (const s of originStops) {
    const arr = departureTime + s.seconds;
    labels[0][s.stopIdx] = arr;
    best[s.stopIdx] = arr;
    marked.add(s.stopIdx);
  }

  const patterns = index.patternsByService[service];
  const stopPatterns = index.stopPatternsByService[service];

  const journeys: Journey[] = [];
  let bestOverallArrival = walkOnly.arriveAt;
  let bestBusDestArrival = Infinity;

  for (let k = 1; k <= maxBuses; k++) {
    labels[k].set(labels[k - 1]);

    // Cola de patrones que pasan por algún paradero marcado en la ronda anterior
    const queue = new Map<number, number>();
    for (const s of marked) {
      const refs = stopPatterns[s];
      for (let i = 0; i < refs.length; i++) {
        const { patternIdx, stopPos } = refs[i];
        const prevPos = queue.get(patternIdx);
        if (prevPos === undefined || stopPos < prevPos) {
          queue.set(patternIdx, stopPos);
        }
      }
    }

    const nextMarked = new Set<number>();
    const reachedByBus = new Set<number>();

    for (const [patternIdx, fromPos] of queue.entries()) {
      const pat = patterns[patternIdx];
      let currentTripIdx = -1;
      let boardPos = -1;

      for (let pos = fromPos; pos < pat.stops.length; pos++) {
        const s = pat.stops[pos];

        // 1. Intentar bajar del viaje actual
        if (currentTripIdx !== -1 && canAlight(pat, pos)) {
          const trip = pat.trips[currentTripIdx];
          const arr = getTripArrival(city, trip, pos, delays);
          if (arr < bestBus[s]) {
            bestBus[s] = arr;
            const busParent: BusParent = {
              kind: 'bus',
              patternIdx,
              tripIdx: currentTripIdx,
              boardPos,
              alightPos: pos,
              boardStopIdx: pat.stops[boardPos],
              alightStopIdx: s,
              departure: getTripDeparture(city, trip, boardPos, delays),
              arrival: arr,
            };
            parentBus[k][s] = busParent;
            reachedByBus.add(s);

            if (arr < best[s]) {
              best[s] = arr;
              labels[k][s] = arr;
              parent[k][s] = busParent;
              nextMarked.add(s);
            }
          }
        }

        // 2. Intentar subir a un viaje anterior en este paradero
        const prevArr = labels[k - 1][s];
        if (prevArr < Infinity && canBoard(pat, pos)) {
          const minDep = prevArr + margin;
          const candidateIdx = findFirstTripIdx(city, pat, pos, minDep, delays);
          if (candidateIdx !== -1) {
            if (currentTripIdx === -1) {
              currentTripIdx = candidateIdx;
              boardPos = pos;
            } else if (!delays) {
              if (candidateIdx < currentTripIdx) {
                currentTripIdx = candidateIdx;
                boardPos = pos;
              }
            } else {
              const candDep = getTripDeparture(
                city,
                pat.trips[candidateIdx],
                pos,
                delays
              );
              const currDep = getTripDeparture(
                city,
                pat.trips[currentTripIdx],
                pos,
                delays
              );
              if (candDep < currDep) {
                currentTripIdx = candidateIdx;
                boardPos = pos;
              }
            }
          }
        }
      }
    }

    // 3. Caminatas de trasbordo (un solo tramo desde llegados en bus)
    for (const s of reachedByBus) {
      const busArr = bestBus[s];
      const neighbors = city.footpaths[s];
      for (let i = 0; i < neighbors.length; i++) {
        const [j, rawSeg] = neighbors[i];
        const seg =
          walkSpeedMps === WALK_SPEED_MPS
            ? rawSeg
            : Math.ceil(rawSeg * walkScale);
        const arrWalk = busArr + seg;
        if (arrWalk < best[j]) {
          best[j] = arrWalk;
          labels[k][j] = arrWalk;
          parent[k][j] = {
            kind: 'transferWalk',
            fromStopIdx: s,
            toStopIdx: j,
            seconds: seg,
          };
          nextMarked.add(j);
        }
      }
    }

    marked = nextMarked;

    // 4. Mejor llegada al destino en la ronda k
    let bestStopForDest = -1;
    let bestDestArr = Infinity;
    let bestDestWalkSec = 0;
    let bestDestWalkMeters = 0;

    for (const ds of destStops) {
      const stopArr = labels[k][ds.stopIdx];
      if (stopArr === Infinity) continue;
      // Solo considerar si mejoró en esta ronda
      if (stopArr >= labels[k - 1][ds.stopIdx]) continue;
      const total = stopArr + ds.seconds;
      if (
        total < bestDestArr ||
        (total === bestDestArr && ds.seconds < bestDestWalkSec)
      ) {
        bestDestArr = total;
        bestStopForDest = ds.stopIdx;
        bestDestWalkSec = ds.seconds;
        bestDestWalkMeters = ds.meters;
      }
    }

    if (bestStopForDest !== -1 && bestDestArr < bestBusDestArrival) {
      bestBusDestArrival = bestDestArr;
      if (bestDestArr < bestOverallArrival) {
        bestOverallArrival = bestDestArr;
      }

      const journey = reconstructJourney({
        index,
        service,
        round: k,
        finalStopIdx: bestStopForDest,
        destWalkSec: bestDestWalkSec,
        destWalkMeters: bestDestWalkMeters,
        origin,
        destination,
        departureTime,
        margin,
        farePerBoard,
        source,
        delays,
        originWalkByStop,
        parent,
        parentBus,
      });

      if (journey) {
        journeys.push(journey);
      }
    }

    if (marked.size === 0) break;
  }

  return {
    journeys,
    walkOnly,
    earliestArrival: bestOverallArrival,
  };
}

function reconstructJourney(params: {
  index: CityIndex;
  service: ServiceId;
  round: number;
  finalStopIdx: number;
  destWalkSec: number;
  destWalkMeters: number;
  origin: Point;
  destination: Point;
  departureTime: number;
  margin: number;
  farePerBoard: number;
  source: 'reference' | 'schedule' | 'realtime';
  delays?: DelayMap;
  originWalkByStop: Map<number, { seconds: number; meters: number }>;
  parent: Array<Array<Parent | undefined>>;
  parentBus: Array<Array<BusParent | undefined>>;
}): Journey | null {
  const {
    index,
    service,
    round,
    finalStopIdx,
    destWalkSec,
    destWalkMeters,
    origin,
    destination,
    departureTime,
    margin,
    farePerBoard,
    source,
    delays,
    originWalkByStop,
    parent,
    parentBus,
  } = params;

  const city = index.city;
  const patterns = index.patternsByService[service];

  // Reconstruir cadena de BusParent desde la ronda final hacia atrás
  const rawBuses: BusParent[] = [];
  let r = round;
  let currStop = finalStopIdx;

  while (r > 0) {
    const p = parent[r][currStop];
    if (!p) {
      r--;
      continue;
    }

    if (p.kind === 'transferWalk') {
      // Buscar el padreBus en la ronda r (o inferior si vino de otra ronda)
      let bp = parentBus[r][p.fromStopIdx];
      let br = r;
      while (!bp && br > 1) {
        br--;
        bp = parentBus[br][p.fromStopIdx];
      }
      if (!bp) return null;
      rawBuses.push({ ...bp });
      currStop = bp.boardStopIdx;
      r = br - 1;
    } else {
      rawBuses.push({ ...p });
      currStop = p.boardStopIdx;
      r--;
    }
  }

  if (rawBuses.length === 0) return null;
  rawBuses.reverse();

  // Sección 5.3: Ajuste del paradero de subida de menor caminata
  // 1) Primer tramo en bus: entre paraderos del mismo viaje alcanzables desde origen, menor caminata
  {
    const first = rawBuses[0];
    const pat = patterns[first.patternIdx];
    const trip = pat.trips[first.tripIdx];
    let bestPos = first.boardPos;
    let bestWalk = originWalkByStop.get(first.boardStopIdx)?.seconds ?? Infinity;

    for (let pos = 0; pos < first.alightPos; pos++) {
      if (!canBoard(pat, pos)) continue;
      const sIdx = pat.stops[pos];
      const ow = originWalkByStop.get(sIdx);
      if (!ow || ow.seconds >= bestWalk) continue;
      const dep = getTripDeparture(city, trip, pos, delays);
      if (dep >= departureTime + ow.seconds + margin) {
        bestWalk = ow.seconds;
        bestPos = pos;
      }
    }

    if (bestPos !== first.boardPos) {
      first.boardPos = bestPos;
      first.boardStopIdx = pat.stops[bestPos];
      first.departure = getTripDeparture(city, trip, bestPos, delays);
    }
  }

  // 2) Trasbordos: entre paraderos del siguiente viaje alcanzables desde prev.alightStopIdx, menor caminata
  for (let i = 1; i < rawBuses.length; i++) {
    const prev = rawBuses[i - 1];
    const next = rawBuses[i];
    const nextPat = patterns[next.patternIdx];
    const nextTrip = nextPat.trips[next.tripIdx];

    const walkFromPrev = new Map<number, number>();
    walkFromPrev.set(prev.alightStopIdx, 0);
    for (const [toIdx, sec] of city.footpaths[prev.alightStopIdx]) {
      walkFromPrev.set(toIdx, sec);
    }

    let bestPos = next.boardPos;
    let bestWalk = walkFromPrev.get(next.boardStopIdx) ?? Infinity;

    for (let pos = 0; pos < next.alightPos; pos++) {
      if (!canBoard(nextPat, pos)) continue;
      const sIdx = nextPat.stops[pos];
      const w = walkFromPrev.get(sIdx);
      if (w === undefined || w >= bestWalk) continue;
      const dep = getTripDeparture(city, nextTrip, pos, delays);
      if (dep >= prev.arrival + w + margin) {
        bestWalk = w;
        bestPos = pos;
      }
    }

    if (bestPos !== next.boardPos) {
      next.boardPos = bestPos;
      next.boardStopIdx = nextPat.stops[bestPos];
      next.departure = getTripDeparture(city, nextTrip, bestPos, delays);
    }
  }

  // Construir piernas finales (walk -> bus -> [walk] -> bus -> walk)
  const legs: Leg[] = [];
  let totalWalkSeconds = 0;

  // Caminata inicial
  const firstStop = city.stops[rawBuses[0].boardStopIdx];
  const firstWalk = originWalkByStop.get(rawBuses[0].boardStopIdx) ?? {
    meters: Math.round(
      flatDistanceMeters(origin.lat, origin.lon, firstStop[2], firstStop[3])
    ),
    seconds: walkSeconds(
      flatDistanceMeters(origin.lat, origin.lon, firstStop[2], firstStop[3])
    ),
  };

  if (firstWalk.seconds > 0) {
    legs.push({
      kind: 'walk',
      from: origin,
      to: { lat: firstStop[2], lon: firstStop[3] },
      seconds: firstWalk.seconds,
      meters: Math.round(firstWalk.meters),
    });
    totalWalkSeconds += firstWalk.seconds;
  }

  for (let i = 0; i < rawBuses.length; i++) {
    const bp = rawBuses[i];
    const pat = patterns[bp.patternIdx];
    const trip = pat.trips[bp.tripIdx];
    const boardStop = city.stops[bp.boardStopIdx];
    const alightStop = city.stops[bp.alightStopIdx];

    if (i > 0) {
      const prevAlight = city.stops[rawBuses[i - 1].alightStopIdx];
      if (rawBuses[i - 1].alightStopIdx !== bp.boardStopIdx) {
        const dist = flatDistanceMeters(
          prevAlight[2],
          prevAlight[3],
          boardStop[2],
          boardStop[3]
        );
        const sec = walkSeconds(dist);
        legs.push({
          kind: 'walk',
          from: { lat: prevAlight[2], lon: prevAlight[3] },
          to: { lat: boardStop[2], lon: boardStop[3] },
          seconds: sec,
          meters: Math.round(dist),
        });
        totalWalkSeconds += sec;
      }
    }

    const stopIds: string[] = [];
    for (let pos = bp.boardPos; pos <= bp.alightPos; pos++) {
      stopIds.push(city.stops[pat.stops[pos]][0]);
    }

    const busLeg: BusLeg = {
      kind: 'bus',
      route: pat.routeName,
      routeId: pat.routeId,
      routeColor: pat.routeColor,
      headsign: pat.headsign,
      tripId: trip[0],
      shapeId: trip[4],
      boardStop: boardStop[0],
      boardStopName: boardStop[1],
      alightStop: alightStop[0],
      alightStopName: alightStop[1],
      departure: bp.departure,
      arrival: bp.arrival,
      stops: stopIds,
    };
    legs.push(busLeg);
  }

  // Caminata final desde último paradero al destino
  const lastAlightIdx = rawBuses[rawBuses.length - 1].alightStopIdx;
  const lastAlightStop = city.stops[lastAlightIdx];
  const finalDist =
    lastAlightIdx === finalStopIdx
      ? destWalkMeters
      : flatDistanceMeters(
          lastAlightStop[2],
          lastAlightStop[3],
          destination.lat,
          destination.lon
        );
  const finalSec =
    lastAlightIdx === finalStopIdx ? destWalkSec : walkSeconds(finalDist);

  if (finalSec > 0) {
    legs.push({
      kind: 'walk',
      from: { lat: lastAlightStop[2], lon: lastAlightStop[3] },
      to: destination,
      seconds: finalSec,
      meters: Math.round(finalDist),
    });
    totalWalkSeconds += finalSec;
  }

  // Hora óptima de salida desde casa para alcanzar la primera micro con el margen de 60 s
  const leaveAt = Math.max(
    departureTime,
    rawBuses[0].departure - firstWalk.seconds - margin
  );
  const arriveAt = rawBuses[rawBuses.length - 1].arrival + finalSec;

  return {
    label: 'fastest',
    leaveAt,
    arriveAt,
    transfers: rawBuses.length - 1,
    walkSeconds: totalWalkSeconds,
    fare: rawBuses.length * farePerBoard,
    legs,
    source,
  };
}
