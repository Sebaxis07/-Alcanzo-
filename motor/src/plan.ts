import {
  type CityIndex,
  nextServiceDay,
  resolveServiceForDate,
} from './indexCity';
import { buildWalkOnlyJourney, runRaptor } from './raptor';
import type {
  BusLeg,
  CityConfig,
  Journey,
  PassengerType,
  Query,
} from './types';

const WINDOW_DEPART_SECONDS = 60 * 60; // 60 min
const WINDOW_ARRIVE_SECONDS = 120 * 60; // 120 min antes
const TRANSFER_MIN_SAVING_SECONDS = 5 * 60; // 5 min

function tripSignature(j: Journey): string {
  return j.legs
    .filter((l): l is BusLeg => l.kind === 'bus')
    .map((l) => l.tripId)
    .join('|');
}

function routesSignature(j: Journey): string {
  return j.legs
    .filter((l): l is BusLeg => l.kind === 'bus')
    .map((l) => l.route)
    .join('+');
}

function dominates(a: Journey, b: Journey): boolean {
  const notWorse =
    a.leaveAt >= b.leaveAt &&
    a.arriveAt <= b.arriveAt &&
    a.transfers <= b.transfers &&
    a.walkSeconds <= b.walkSeconds;
  if (!notWorse) return false;
  return (
    a.leaveAt > b.leaveAt ||
    a.arriveAt < b.arriveAt ||
    a.transfers < b.transfers ||
    a.walkSeconds < b.walkSeconds
  );
}

function resolveFarePerBoard(
  config?: CityConfig,
  passenger: PassengerType = 'student'
): number {
  if (!config) {
    return passenger === 'adult' ? 650 : passenger === 'senior' ? 320 : 210;
  }
  return config.fares[passenger];
}

function deduplicateByTrips(list: Journey[]): Journey[] {
  const bySig = new Map<string, Journey>();
  for (const j of list) {
    const sig = tripSignature(j);
    const prev = bySig.get(sig);
    if (
      !prev ||
      j.walkSeconds < prev.walkSeconds ||
      (j.walkSeconds === prev.walkSeconds && j.leaveAt > prev.leaveAt)
    ) {
      bySig.set(sig, j);
    }
  }
  return Array.from(bySig.values());
}

function filterDominated(list: Journey[]): Journey[] {
  return list.filter((b, i) => {
    for (let k = 0; k < list.length; k++) {
      if (i !== k && dominates(list[k], b)) return false;
    }
    return true;
  });
}

/**
 * Regla 5 de la Sección 6:
 * Descartar un trasbordo extra que ahorre menos de 5 minutos frente a una opción más directa.
 */
function filterWeakTransfers(list: Journey[]): Journey[] {
  return list.filter((candidate) => {
    if (candidate.transfers === 0) return true;
    for (const other of list) {
      if (other === candidate) continue;
      if (
        other.transfers < candidate.transfers &&
        other.arriveAt - candidate.arriveAt < TRANSFER_MIN_SAVING_SECONDS
      ) {
        return false;
      }
    }
    return true;
  });
}

function pickTopThree(candidates: Journey[], sortMode: 'depart' | 'arrive'): Journey[] {
  // Orden de prioridad antes de elegir 3:
  // - en 'depart': llegada más temprana primero
  // - en 'arrive': salida más tardía primero (y luego menos trasbordos / llegada más cercana)
  const ordered = [...candidates].sort((a, b) => {
    if (sortMode === 'arrive') {
      if (b.leaveAt !== a.leaveAt) return b.leaveAt - a.leaveAt;
      if (a.transfers !== b.transfers) return a.transfers - b.transfers;
      return b.arriveAt - a.arriveAt;
    }
    if (a.arriveAt !== b.arriveAt) return a.arriveAt - b.arriveAt;
    if (a.transfers !== b.transfers) return a.transfers - b.transfers;
    return a.walkSeconds - b.walkSeconds;
  });

  // Preferir combinaciones de líneas distintas
  const picked: Journey[] = [];
  const usedRouteSigs = new Set<string>();

  for (const j of ordered) {
    if (picked.length >= 3) break;
    const rSig = routesSignature(j);
    if (!usedRouteSigs.has(rSig)) {
      usedRouteSigs.add(rSig);
      picked.push(j);
    }
  }

  // Si no alcanzan 3, completar con próximas salidas distintas
  if (picked.length < 3) {
    const pickedTripSigs = new Set(picked.map(tripSignature));
    for (const j of ordered) {
      if (picked.length >= 3) break;
      const tSig = tripSignature(j);
      if (!pickedTripSigs.has(tSig)) {
        pickedTripSigs.add(tSig);
        picked.push(j);
      }
    }
  }

  // Ordenar siempre por hora de llegada ascendente y rotular
  picked.sort((a, b) =>
    a.arriveAt !== b.arriveAt ? a.arriveAt - b.arriveAt : a.leaveAt - b.leaveAt
  );

  return picked.map((j, idx) => {
    let label: Journey['label'] = 'fastest';
    if (picked.length === 2) {
      label = idx === 0 ? 'fastest' : 'later';
    } else if (picked.length >= 3) {
      label = idx === 0 ? 'fastest' : idx === 1 ? 'middle' : 'later';
    }
    return { ...j, label };
  });
}

function collectWindowJourneys(
  index: CityIndex,
  query: Query,
  service: 'L' | 'S' | 'D',
  source: 'reference' | 'schedule' | 'realtime',
  farePerBoard: number,
  startTime: number,
  endTime: number,
  maxIterations = 24
): { collected: Journey[]; walkOnly: Journey } {
  const walkOnly = buildWalkOnlyJourney(
    query.origin,
    query.destination,
    query.mode === 'depart' ? query.time : startTime,
    source,
    query.walkSpeedMps
  );

  const maxBuses =
    query.maxTransfers !== undefined
      ? Math.max(1, Math.min(3, query.maxTransfers + 1))
      : undefined;

  const collected: Journey[] = [];
  let cursor = startTime;
  let iterations = 0;

  while (cursor <= endTime && iterations < maxIterations) {
    iterations++;
    const res = runRaptor(
      index,
      query.origin,
      query.destination,
      cursor,
      service,
      {
        farePerBoard,
        source,
        delays: query.delays,
        radiusMeters: query.maxWalkMeters,
        maxBuses,
        walkSpeedMps: query.walkSpeedMps,
      }
    );

    if (res.journeys.length === 0) break;

    let minLeaveAt = Infinity;
    for (const j of res.journeys) {
      collected.push(j);
      if (j.leaveAt < minLeaveAt) {
        minLeaveAt = j.leaveAt;
      }
    }

    // Avanzar justo después de la salida que permitía la primera micro encontrada
    const nextCursor = Math.max(cursor + 60, minLeaveAt + 1);
    if (nextCursor <= cursor) break;
    cursor = nextCursor;
  }

  return { collected, walkOnly };
}

/**
 * API pública del motor (Sección 11): plan(query) -> Journey[]
 */
export function plan(
  index: CityIndex,
  query: Query,
  config?: CityConfig
): Journey[] {
  const hasDelays = Boolean(query.delays && Object.keys(query.delays).length > 0);
  const { service, source } = resolveServiceForDate(
    query.date,
    index.city,
    config,
    query.serviceOverride,
    hasDelays
  );

  const farePerBoard = resolveFarePerBoard(config, query.passenger ?? 'student');

  if (query.mode === 'arrive') {
    const earlyMargin = Math.max(0, query.arriveEarlySeconds ?? 0);
    const effectiveTarget = Math.max(0, query.time - earlyMargin);
    const startWindow = Math.max(0, effectiveTarget - WINDOW_ARRIVE_SECONDS);
    const { collected, walkOnly } = collectWindowJourneys(
      index,
      query,
      service,
      source,
      farePerBoard,
      startWindow,
      effectiveTarget,
      36
    );

    // Filtrar los que llegan a tiempo (arriveAt <= effectiveTarget)
    const onTime = collected.filter((j) => j.arriveAt <= effectiveTarget);

    // Si caminar todo llega a tiempo y es igual o mejor (sale más tarde o dura menos)
    const walkLeaveAt = Math.max(0, effectiveTarget - walkOnly.walkSeconds);
    const walkCandidate: Journey = {
      ...walkOnly,
      label: 'walk',
      leaveAt: walkLeaveAt,
      arriveAt: walkLeaveAt + walkOnly.walkSeconds,
    };

    if (onTime.length === 0) {
      return walkCandidate.walkSeconds <= WINDOW_ARRIVE_SECONDS
        ? [walkCandidate]
        : [];
    }

    const cleaned = filterWeakTransfers(
      filterDominated(deduplicateByTrips(onTime))
    );

    const bestBusLeave = Math.max(...cleaned.map((j) => j.leaveAt));
    if (walkCandidate.leaveAt >= bestBusLeave && walkCandidate.walkSeconds <= 2400) {
      return [walkCandidate];
    }

    return pickTopThree(cleaned, 'arrive');
  }

  // Modo 'depart' ("salgo ahora" / hora específica)
  const { collected, walkOnly } = collectWindowJourneys(
    index,
    query,
    service,
    source,
    farePerBoard,
    query.time,
    query.time + WINDOW_DEPART_SECONDS,
    24
  );

  if (collected.length === 0) {
    // Si ya no quedan micros hoy, mostrar la primera del día siguiente
    const tomorrowService = nextServiceDay(service);
    const nextDayRes = runRaptor(
      index,
      query.origin,
      query.destination,
      0,
      tomorrowService,
      {
        farePerBoard,
        source,
        delays: query.delays,
        radiusMeters: query.maxWalkMeters,
        maxBuses:
          query.maxTransfers !== undefined
            ? Math.max(1, Math.min(3, query.maxTransfers + 1))
            : undefined,
        walkSpeedMps: query.walkSpeedMps,
      }
    );

    if (nextDayRes.journeys.length > 0) {
      const cleanedNext = filterWeakTransfers(
        filterDominated(deduplicateByTrips(nextDayRes.journeys))
      );
      return pickTopThree(cleanedNext, 'depart').map((j) => ({
        ...j,
        nextDay: true,
      }));
    }

    return [{ ...walkOnly, label: 'walk' }];
  }

  const cleaned = filterWeakTransfers(
    filterDominated(deduplicateByTrips(collected))
  );

  // Regla 8: si caminar todo es igual o mejor que la mejor micro, mostrar "A pie"
  const earliestBusArrival = Math.min(...cleaned.map((j) => j.arriveAt));
  if (walkOnly.arriveAt <= earliestBusArrival) {
    return [{ ...walkOnly, label: 'walk' }];
  }

  return pickTopThree(cleaned, 'depart');
}
