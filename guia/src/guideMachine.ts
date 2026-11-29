import { flatDistanceMeters } from '../../motor/src/geometry';
import type { BusLeg, Journey, Point } from '../../motor/src/types';

export type GuidePhase =
  | 'walk_to_stop'
  | 'waiting'
  | 'on_board'
  | 'prepare_alight'
  | 'walking'
  | 'arrived';

export type GuidePrompt = null | 'boarded' | 'off_route' | 'missed_bus';

export interface GpsSample {
  lat: number;
  lon: number;
  accuracy: number; // metros
  speed?: number | null; // m/s (si el dispositivo lo reporta)
  timestampMs: number;
}

export interface GuideState {
  journey: Journey;
  phase: GuidePhase;
  legIndex: number;
  distanceToTargetMeters: number | null;
  stopsRemaining: number;
  prompt: GuidePrompt;
  offRouteSinceMs: number | null;
  lastValidSample: GpsSample | null;
  shouldAlertSound: boolean;
}

export interface GuideContext {
  stopCoordsById: Map<string, Point>;
  shapes: Record<string, [lat: number, lon: number][]>;
}

const MAX_GPS_ACCURACY_METERS = 80;
const ARRIVE_STOP_RADIUS_METERS = 40;
const ALIGHT_RADIUS_METERS = 60;
const BOARDING_SPEED_MPS = 5;
const OFF_ROUTE_METERS = 150;
const OFF_ROUTE_DURATION_MS = 30_000;
const MISSED_BUS_GRACE_SECONDS = 300; // 5 minutos

/**
 * Distancia mínima de un punto a una polilínea (proyección ortogonal por segmento) en metros.
 */
export function distanceToPolylineMeters(
  point: Point,
  polyline: [number, number][]
): number {
  if (polyline.length === 0) return Infinity;
  if (polyline.length === 1) {
    return flatDistanceMeters(
      point.lat,
      point.lon,
      polyline[0][0],
      polyline[0][1]
    );
  }

  const cosLat = Math.cos((point.lat * Math.PI) / 180);
  const scaleLat = 111_200;
  const scaleLon = 111_200 * cosLat;

  let best = Infinity;
  for (let i = 0; i < polyline.length - 1; i++) {
    const ax = (polyline[i][1] - point.lon) * scaleLon;
    const ay = (polyline[i][0] - point.lat) * scaleLat;
    const bx = (polyline[i + 1][1] - point.lon) * scaleLon;
    const by = (polyline[i + 1][0] - point.lat) * scaleLat;

    const abx = bx - ax;
    const aby = by - ay;
    const lenSq = abx * abx + aby * aby;
    let t = 0;
    if (lenSq > 0) {
      t = Math.max(0, Math.min(1, -(ax * abx + ay * aby) / lenSq));
    }
    const px = ax + t * abx;
    const py = ay + t * aby;
    const d = Math.hypot(px, py);
    if (d < best) best = d;
  }
  return best;
}

export function createGuideState(journey: Journey): GuideState {
  const firstLeg = journey.legs[0];
  let initialPhase: GuidePhase = 'arrived';
  let stopsRemaining = 0;

  if (firstLeg) {
    if (firstLeg.kind === 'walk') {
      const nextLeg = journey.legs[1];
      initialPhase = nextLeg && nextLeg.kind === 'bus' ? 'walk_to_stop' : 'walking';
    } else {
      initialPhase = 'waiting';
      stopsRemaining = Math.max(0, firstLeg.stops.length - 1);
    }
  }

  return {
    journey,
    phase: initialPhase,
    legIndex: 0,
    distanceToTargetMeters: null,
    stopsRemaining,
    prompt: null,
    offRouteSinceMs: null,
    lastValidSample: null,
    shouldAlertSound: false,
  };
}

function getTargetPoint(
  state: GuideState,
  ctx: GuideContext
): Point | null {
  const leg = state.journey.legs[state.legIndex];
  if (!leg) return null;

  if (leg.kind === 'walk') {
    return leg.to;
  }
  if (state.phase === 'waiting') {
    return ctx.stopCoordsById.get(leg.boardStop) ?? null;
  }
  return ctx.stopCoordsById.get(leg.alightStop) ?? null;
}

function estimateStopsRemaining(
  busLeg: BusLeg,
  sample: Point,
  ctx: GuideContext
): number {
  let closestIdx = 0;
  let bestDist = Infinity;

  for (let i = 0; i < busLeg.stops.length; i++) {
    const pt = ctx.stopCoordsById.get(busLeg.stops[i]);
    if (!pt) continue;
    const d = flatDistanceMeters(sample.lat, sample.lon, pt.lat, pt.lon);
    if (d < bestDist) {
      bestDist = d;
      closestIdx = i;
    }
  }

  return Math.max(0, busLeg.stops.length - 1 - closestIdx);
}

/**
 * Acción manual del usuario: "Ya me subí" (pasa de waiting -> on_board).
 */
export function confirmBoarded(state: GuideState): GuideState {
  const leg = state.journey.legs[state.legIndex];
  if (!leg || leg.kind !== 'bus') return state;

  const stopsRemaining = Math.max(0, leg.stops.length - 1);
  const nextPhase: GuidePhase =
    stopsRemaining <= 2 ? 'prepare_alight' : 'on_board';

  return {
    ...state,
    phase: nextPhase,
    stopsRemaining,
    prompt: null,
    offRouteSinceMs: null,
    shouldAlertSound: nextPhase === 'prepare_alight',
  };
}

/**
 * Avanza manualmente al siguiente tramo (útil si el GPS está débil o el usuario ya bajó).
 */
export function advanceGuideStep(state: GuideState): GuideState {
  if (state.phase === 'walk_to_stop') {
    const nextIdx = state.legIndex + 1;
    const nextLeg = state.journey.legs[nextIdx];
    if (nextLeg && nextLeg.kind === 'bus') {
      return {
        ...state,
        phase: 'waiting',
        legIndex: nextIdx,
        stopsRemaining: Math.max(0, nextLeg.stops.length - 1),
        prompt: null,
        offRouteSinceMs: null,
        shouldAlertSound: false,
      };
    }
  }

  if (state.phase === 'waiting') {
    return confirmBoarded(state);
  }

  if (state.phase === 'on_board') {
    return {
      ...state,
      phase: 'prepare_alight',
      stopsRemaining: Math.min(state.stopsRemaining, 2),
      prompt: null,
      shouldAlertSound: true,
    };
  }

  if (state.phase === 'prepare_alight' || state.phase === 'walking') {
    const nextIdx = state.legIndex + 1;
    const nextLeg = state.journey.legs[nextIdx];
    if (!nextLeg) {
      return {
        ...state,
        phase: 'arrived',
        distanceToTargetMeters: 0,
        stopsRemaining: 0,
        prompt: null,
        offRouteSinceMs: null,
        shouldAlertSound: true,
      };
    }

    if (nextLeg.kind === 'walk') {
      const afterWalk = state.journey.legs[nextIdx + 1];
      return {
        ...state,
        phase: afterWalk && afterWalk.kind === 'bus' ? 'walk_to_stop' : 'walking',
        legIndex: nextIdx,
        prompt: null,
        offRouteSinceMs: null,
        shouldAlertSound: false,
      };
    }

    return {
      ...state,
      phase: 'waiting',
      legIndex: nextIdx,
      stopsRemaining: Math.max(0, nextLeg.stops.length - 1),
      prompt: null,
      offRouteSinceMs: null,
      shouldAlertSound: false,
    };
  }

  return state;
}

/**
 * Procesa una nueva lectura GPS y/o avance de reloj actual (en segundos del día)
 * aplicando todas las reglas de la Sección 7.
 */
export function processGpsUpdate(
  state: GuideState,
  sample: GpsSample,
  currentDaySeconds: number,
  ctx: GuideContext
): GuideState {
  if (state.phase === 'arrived') return state;

  // Regla 1: ignorar lecturas GPS con precisión peor que 80 m
  if (sample.accuracy > MAX_GPS_ACCURACY_METERS) {
    return checkMissedBus(state, currentDaySeconds);
  }

  const leg = state.journey.legs[state.legIndex];
  if (!leg) return { ...state, phase: 'arrived' };

  const target = getTargetPoint(state, ctx);
  const distToTarget = target
    ? Math.round(
        flatDistanceMeters(sample.lat, sample.lon, target.lat, target.lon)
      )
    : null;

  // Calcular velocidad estimada si el dispositivo no la provee
  let speedMps = typeof sample.speed === 'number' && sample.speed >= 0
    ? sample.speed
    : 0;
  if (
    (!sample.speed || sample.speed < 0) &&
    state.lastValidSample &&
    sample.timestampMs > state.lastValidSample.timestampMs
  ) {
    const dtSec = (sample.timestampMs - state.lastValidSample.timestampMs) / 1000;
    if (dtSec > 0) {
      const movedMeters = flatDistanceMeters(
        state.lastValidSample.lat,
        state.lastValidSample.lon,
        sample.lat,
        sample.lon
      );
      speedMps = movedMeters / dtSec;
    }
  }

  let next: GuideState = {
    ...state,
    distanceToTargetMeters: distToTarget,
    lastValidSample: sample,
    shouldAlertSound: false,
  };

  // Transiciones por estado
  if (state.phase === 'walk_to_stop') {
    if (distToTarget !== null && distToTarget <= ARRIVE_STOP_RADIUS_METERS) {
      return advanceGuideStep(next);
    }
    return next;
  }

  if (state.phase === 'walking') {
    if (distToTarget !== null && distToTarget <= ARRIVE_STOP_RADIUS_METERS) {
      return advanceGuideStep(next);
    }
    return next;
  }

  if (state.phase === 'waiting' && leg.kind === 'bus') {
    const polyline = ctx.shapes[leg.shapeId] ?? [];
    const distToRoute =
      polyline.length > 0 ? distanceToPolylineMeters(sample, polyline) : 0;

    // Regla: si se mueve > 5 m/s siguiendo el trazado, preguntar "¿Ya te subiste?"
    if (speedMps > BOARDING_SPEED_MPS && distToRoute <= 80) {
      next = { ...next, prompt: 'boarded' };
      return next;
    }

    return checkMissedBus(next, currentDaySeconds);
  }

  if (
    (state.phase === 'on_board' || state.phase === 'prepare_alight') &&
    leg.kind === 'bus'
  ) {
    const stopsRemaining = estimateStopsRemaining(leg, sample, ctx);
    next = { ...next, stopsRemaining };

    // Regla: a más de 150 m del trazado por 30 s -> preguntar y recalcular
    const polyline = ctx.shapes[leg.shapeId] ?? [];
    if (polyline.length > 0) {
      const distToRoute = distanceToPolylineMeters(sample, polyline);
      if (distToRoute > OFF_ROUTE_METERS) {
        const since = state.offRouteSinceMs ?? sample.timestampMs;
        const elapsed = sample.timestampMs - since;
        next = {
          ...next,
          offRouteSinceMs: since,
          prompt: elapsed >= OFF_ROUTE_DURATION_MS ? 'off_route' : next.prompt,
        };
      } else {
        next = {
          ...next,
          offRouteSinceMs: null,
          prompt: next.prompt === 'off_route' ? null : next.prompt,
        };
      }
    }

    if (
      state.phase === 'prepare_alight' &&
      distToTarget !== null &&
      distToTarget <= ALIGHT_RADIUS_METERS
    ) {
      return advanceGuideStep(next);
    }

    if (state.phase === 'on_board' && stopsRemaining <= 2) {
      return {
        ...next,
        phase: 'prepare_alight',
        shouldAlertSound: true,
      };
    }

    return next;
  }

  return next;
}

function checkMissedBus(
  state: GuideState,
  currentDaySeconds: number
): GuideState {
  if (state.phase !== 'waiting') return state;
  const leg = state.journey.legs[state.legIndex];
  if (!leg || leg.kind !== 'bus') return state;

  if (currentDaySeconds >= leg.departure + MISSED_BUS_GRACE_SECONDS) {
    return {
      ...state,
      prompt: 'missed_bus',
    };
  }
  return state;
}
