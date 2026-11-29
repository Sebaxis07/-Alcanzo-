import type { DelayMap, Point, ServiceId } from './types';
import { DEFAULT_PARAMS } from './types';
import {
  canAlight,
  canBoard,
  type CityIndex,
  findFirstTripIdx,
  findNearbyStops,
  getTripArrival,
  getTripDeparture,
} from './indexCity';

export interface DirectBusOption {
  routeName: string;
  routeId: string;
  tripId: string;
  shapeId: string;
  boardStopId: string;
  boardStopIdx: number;
  boardPos: number;
  alightStopId: string;
  alightStopIdx: number;
  alightPos: number;
  walkToBoardSeconds: number;
  walkFromAlightSeconds: number;
  departure: number;
  arrival: number;
  totalArrival: number;
}

/**
 * Fase 2: Encuentra el mejor viaje directo (1 micro, 0 trasbordos) desde un punto de origen
 * a un punto de destino, aplicando margen de 60 s y eligiendo el paradero de subida de menor
 * caminata para un mismo viaje (Sección 5.3).
 */
export function findBestDirectBus(
  index: CityIndex,
  origin: Point,
  destination: Point,
  departureTime: number,
  service: ServiceId,
  options?: {
    radiusMeters?: number;
    boardMarginSeconds?: number;
    delays?: DelayMap;
  }
): DirectBusOption | null {
  const radius = options?.radiusMeters ?? DEFAULT_PARAMS.originDestRadiusMeters;
  const margin = options?.boardMarginSeconds ?? DEFAULT_PARAMS.boardMarginSeconds;
  const delays = options?.delays;

  const originStops = findNearbyStops(index.city, origin, radius);
  const destStops = findNearbyStops(index.city, destination, radius);

  if (originStops.length === 0 || destStops.length === 0) return null;

  const originWalkByStop = new Map<number, number>();
  for (const s of originStops) originWalkByStop.set(s.stopIdx, s.seconds);

  const destWalkByStop = new Map<number, number>();
  for (const s of destStops) destWalkByStop.set(s.stopIdx, s.seconds);

  const patterns = index.patternsByService[service];
  let best: DirectBusOption | null = null;

  for (const pat of patterns) {
    // Recolectar posiciones alcanzables desde origen y destino dentro de este patrón
    const boardPositions: Array<{ pos: number; stopIdx: number; walk: number }> = [];
    const alightPositions: Array<{ pos: number; stopIdx: number; walk: number }> = [];

    for (let pos = 0; pos < pat.stops.length; pos++) {
      const stopIdx = pat.stops[pos];
      const oWalk = originWalkByStop.get(stopIdx);
      if (oWalk !== undefined && canBoard(pat, pos)) {
        boardPositions.push({ pos, stopIdx, walk: oWalk });
      }
      const dWalk = destWalkByStop.get(stopIdx);
      if (dWalk !== undefined && canAlight(pat, pos)) {
        alightPositions.push({ pos, stopIdx, walk: dWalk });
      }
    }

    if (boardPositions.length === 0 || alightPositions.length === 0) continue;

    // Para cada paradero de subida alcanzable, buscar primer viaje disponible
    const bestBoardForTrip = new Map<
      number,
      { boardPos: number; boardStopIdx: number; walk: number; dep: number }
    >();

    for (const bp of boardPositions) {
      const minDep = departureTime + bp.walk + margin;
      const tripIdx = findFirstTripIdx(index.city, pat, bp.pos, minDep, delays);
      if (tripIdx === -1) continue;

      const trip = pat.trips[tripIdx];
      const dep = getTripDeparture(index.city, trip, bp.pos, delays);
      const existing = bestBoardForTrip.get(tripIdx);

      // Sección 5.3: entre paraderos del mismo viaje alcanzables a tiempo, elegir menor caminata
      if (!existing || bp.walk < existing.walk) {
        bestBoardForTrip.set(tripIdx, {
          boardPos: bp.pos,
          boardStopIdx: bp.stopIdx,
          walk: bp.walk,
          dep,
        });
      }
    }

    // Evaluar cada viaje candidato contra los paraderos de bajada posteriores
    for (const [tripIdx, board] of bestBoardForTrip.entries()) {
      const trip = pat.trips[tripIdx];

      // También revisar si otro paradero alcanzable del mismo viaje tiene menor caminata
      let chosenBoard = board;
      for (const bp of boardPositions) {
        if (bp.walk < chosenBoard.walk) {
          const depAtBp = getTripDeparture(index.city, trip, bp.pos, delays);
          if (depAtBp >= departureTime + bp.walk + margin) {
            chosenBoard = {
              boardPos: bp.pos,
              boardStopIdx: bp.stopIdx,
              walk: bp.walk,
              dep: depAtBp,
            };
          }
        }
      }

      for (const ap of alightPositions) {
        if (ap.pos <= chosenBoard.boardPos) continue;
        const arr = getTripArrival(index.city, trip, ap.pos, delays);
        const totalArrival = arr + ap.walk;

        if (
          !best ||
          totalArrival < best.totalArrival ||
          (totalArrival === best.totalArrival &&
            chosenBoard.walk + ap.walk <
              best.walkToBoardSeconds + best.walkFromAlightSeconds)
        ) {
          best = {
            routeName: pat.routeName,
            routeId: pat.routeId,
            tripId: trip[0],
            shapeId: trip[4],
            boardStopId: index.city.stops[chosenBoard.boardStopIdx][0],
            boardStopIdx: chosenBoard.boardStopIdx,
            boardPos: chosenBoard.boardPos,
            alightStopId: index.city.stops[ap.stopIdx][0],
            alightStopIdx: ap.stopIdx,
            alightPos: ap.pos,
            walkToBoardSeconds: chosenBoard.walk,
            walkFromAlightSeconds: ap.walk,
            departure: chosenBoard.dep,
            arrival: arr,
            totalArrival,
          };
        }
      }
    }
  }

  return best;
}
