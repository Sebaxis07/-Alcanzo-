import { describe, expect, it } from 'vitest';
import {
  confirmBoarded,
  createGuideState,
  processGpsUpdate,
  type GuideContext,
} from '../src/guideMachine';
import type { Journey, Point } from '../../motor/src/types';

const stopCoords = new Map<string, Point>([
  ['S1', { lat: -23.600, lon: -70.400 }],
  ['S2', { lat: -23.595, lon: -70.400 }],
  ['S3', { lat: -23.590, lon: -70.400 }],
  ['S4', { lat: -23.585, lon: -70.400 }],
  ['S5', { lat: -23.580, lon: -70.400 }],
]);

const ctx: GuideContext = {
  stopCoordsById: stopCoords,
  shapes: {
    SH1: [
      [-23.600, -70.400],
      [-23.595, -70.400],
      [-23.590, -70.400],
      [-23.585, -70.400],
      [-23.580, -70.400],
    ],
  },
};

const sampleJourney: Journey = {
  label: 'fastest',
  leaveAt: 7 * 3600,
  arriveAt: 7 * 3600 + 1200,
  transfers: 0,
  walkSeconds: 180,
  fare: 210,
  source: 'reference',
  legs: [
    {
      kind: 'walk',
      from: { lat: -23.601, lon: -70.400 },
      to: { lat: -23.600, lon: -70.400 },
      seconds: 120,
      meters: 111,
    },
    {
      kind: 'bus',
      route: '119',
      routeId: '355',
      routeColor: '#D61F2C',
      headsign: 'Norte',
      tripId: 'T1',
      shapeId: 'SH1',
      boardStop: 'S1',
      boardStopName: 'Paradero 1',
      alightStop: 'S5',
      alightStopName: 'Paradero 5',
      departure: 7 * 3600 + 300, // 07:05
      arrival: 7 * 3600 + 1140,
      stops: ['S1', 'S2', 'S3', 'S4', 'S5'],
    },
    {
      kind: 'walk',
      from: { lat: -23.580, lon: -70.400 },
      to: { lat: -23.5795, lon: -70.400 },
      seconds: 60,
      meters: 55,
    },
  ],
};

describe('Fase 5 — Máquina de estados de guía paso a paso (Sección 7)', () => {
  it('recorre el viaje completo: walk_to_stop -> waiting -> on_board -> prepare_alight -> walking -> arrived', () => {
    let state = createGuideState(sampleJourney);
    expect(state.phase).toBe('walk_to_stop');

    // Ignora lectura GPS imprecisa (> 80 m)
    state = processGpsUpdate(
      state,
      { lat: -23.600, lon: -70.400, accuracy: 95, timestampMs: 1_000 },
      7 * 3600 + 100,
      ctx
    );
    expect(state.phase).toBe('walk_to_stop');

    // Llega a <= 40 m del paradero -> pasa a waiting
    state = processGpsUpdate(
      state,
      { lat: -23.6001, lon: -70.400, accuracy: 15, timestampMs: 2_000 },
      7 * 3600 + 120,
      ctx
    );
    expect(state.phase).toBe('waiting');

    // Usuario toca "Ya me subí" -> on_board (4 paraderos restantes)
    state = confirmBoarded(state);
    expect(state.phase).toBe('on_board');
    expect(state.stopsRemaining).toBe(4);

    // Avanza hasta S3 (quedan 2 paraderos) -> prepare_alight con alerta sonora
    state = processGpsUpdate(
      state,
      { lat: -23.590, lon: -70.400, accuracy: 12, timestampMs: 20_000 },
      7 * 3600 + 700,
      ctx
    );
    expect(state.phase).toBe('prepare_alight');
    expect(state.stopsRemaining).toBe(2);
    expect(state.shouldAlertSound).toBe(true);

    // Llega al paradero de bajada S5 -> pasa a walking
    state = processGpsUpdate(
      state,
      { lat: -23.580, lon: -70.400, accuracy: 10, timestampMs: 40_000 },
      7 * 3600 + 1140,
      ctx
    );
    expect(state.phase).toBe('walking');

    // Llega al destino final (<= 40 m) -> arrived
    state = processGpsUpdate(
      state,
      { lat: -23.5795, lon: -70.400, accuracy: 10, timestampMs: 60_000 },
      7 * 3600 + 1200,
      ctx
    );
    expect(state.phase).toBe('arrived');
  });

  it('detecta velocidad > 5 m/s en espera ("¿Ya te subiste?"), 5 min sin subir y desvío > 150 m por 30 s', () => {
    let state = createGuideState(sampleJourney);
    state = processGpsUpdate(
      state,
      { lat: -23.600, lon: -70.400, accuracy: 10, timestampMs: 1_000 },
      7 * 3600 + 100,
      ctx
    );
    expect(state.phase).toBe('waiting');

    // 5 minutos después de la hora programada (07:05 + 5 min = 07:10) -> missed_bus
    state = processGpsUpdate(
      state,
      { lat: -23.600, lon: -70.400, accuracy: 10, speed: 0, timestampMs: 5_000 },
      7 * 3600 + 600,
      ctx
    );
    expect(state.prompt).toBe('missed_bus');

    // Movimiento > 5 m/s siguiendo el trazado -> boarded prompt
    state = processGpsUpdate(
      state,
      { lat: -23.599, lon: -70.400, accuracy: 10, speed: 8, timestampMs: 8_000 },
      7 * 3600 + 605,
      ctx
    );
    expect(state.prompt).toBe('boarded');

    // Confirma subida y se desvía > 150 m del trazado durante 30 s -> off_route
    state = confirmBoarded(state);
    state = processGpsUpdate(
      state,
      { lat: -23.598, lon: -70.403, accuracy: 10, timestampMs: 10_000 }, // ~300 m al oeste
      7 * 3600 + 610,
      ctx
    );
    expect(state.prompt).toBeNull();

    state = processGpsUpdate(
      state,
      { lat: -23.598, lon: -70.403, accuracy: 10, timestampMs: 41_000 }, // 31 s desviado
      7 * 3600 + 641,
      ctx
    );
    expect(state.prompt).toBe('off_route');
  });
});
