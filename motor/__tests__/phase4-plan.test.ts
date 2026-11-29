import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { buildCityIndex } from '../src/indexCity';
import { plan } from '../src/plan';
import { formatTimeHHMM, parseHHMMToSeconds } from '../src/geometry';
import type { BusLeg, CityConfig, CityData } from '../src/types';

const DATA_DIR = path.resolve(process.cwd(), 'datos/antofagasta');
const city = JSON.parse(
  fs.readFileSync(path.join(DATA_DIR, 'ciudad.json'), 'utf8')
) as CityData;
const config = JSON.parse(
  fs.readFileSync(path.join(DATA_DIR, 'config.json'), 'utf8')
) as CityConfig;

const index = buildCityIndex(city);
const inacap = {
  lat: config.campus.referencePoint.lat,
  lon: config.campus.referencePoint.lon,
};

function stopPoint(stopId: string) {
  const idx = index.stopIdToIdx.get(stopId);
  if (idx === undefined) throw new Error(`Paradero no encontrado: ${stopId}`);
  return { lat: city.stops[idx][2], lon: city.stops[idx][3] };
}

function routesOf(j: { legs: Array<{ kind: string; route?: string }> }) {
  return j.legs
    .filter((l): l is BusLeg => l.kind === 'bus')
    .map((l) => l.route);
}

describe('Fase 4 — Clasificador de 3 alternativas, regla 5 min y "llegar a las"', () => {
  it('Caso 2 (PF-92, L, 07:00): descarta E01+107Y1 (07:58) y muestra 119 directa (07:59)', () => {
    const journeys = plan(
      index,
      {
        origin: stopPoint('PF-92'),
        destination: inacap,
        date: '2026-11-30', // lunes (fuera de vigencia -> reference)
        time: parseHHMMToSeconds('07:00'),
        mode: 'depart',
        passenger: 'student',
      },
      config
    );

    expect(journeys.length).toBeGreaterThan(0);
    expect(journeys.length).toBeLessThanOrEqual(3);
    expect(journeys[0].source).toBe('reference');
    expect(routesOf(journeys[0])).toEqual(['119']);
    expect(formatTimeHHMM(journeys[0].arriveAt)).toBe('07:59');
    expect(journeys[0].fare).toBe(210);
  });

  it('Caso 3 (6-25-NS, L, 18:00): descarta 108+102 (18:33) y muestra 119 directa (18:35)', () => {
    const journeys = plan(
      index,
      {
        origin: stopPoint('6-25-NS'),
        destination: inacap,
        date: '2026-11-30',
        time: parseHHMMToSeconds('18:00'),
        mode: 'depart',
        passenger: 'adult',
      },
      config
    );

    expect(journeys.length).toBeGreaterThan(0);
    expect(routesOf(journeys[0])).toEqual(['119']);
    expect(formatTimeHHMM(journeys[0].arriveAt)).toBe('18:35');
    expect(journeys[0].fare).toBe(650);
  });

  it('modo "arrive" (quiero llegar a las 08:30): entrega hasta 3 alternativas que llegan <= 08:30 sin repetidas', () => {
    const target = parseHHMMToSeconds('08:30');
    const journeys = plan(
      index,
      {
        origin: stopPoint('51-5-NS'),
        destination: inacap,
        date: '2026-11-30',
        time: target,
        mode: 'arrive',
      },
      config
    );

    expect(journeys.length).toBeGreaterThan(0);
    expect(journeys.length).toBeLessThanOrEqual(3);
    for (const j of journeys) {
      expect(j.arriveAt).toBeLessThanOrEqual(target);
    }

    // Sin secuencias de viajes repetidas
    const sigs = journeys.map((j) =>
      j.legs
        .filter((l): l is BusLeg => l.kind === 'bus')
        .map((l) => l.tripId)
        .join('|')
    );
    expect(new Set(sigs).size).toBe(sigs.length);
  });

  it('si caminar todo es igual o mejor, devuelve opción "walk"', () => {
    const nearInacap = stopPoint('11-5-NS'); // a 53 m de INACAP
    const journeys = plan(
      index,
      {
        origin: nearInacap,
        destination: inacap,
        date: '2026-11-30',
        time: parseHHMMToSeconds('08:00'),
        mode: 'depart',
      },
      config
    );

    expect(journeys).toHaveLength(1);
    expect(journeys[0].label).toBe('walk');
    expect(journeys[0].fare).toBe(0);
  });

  it('cuando ya no quedan micros hoy (23:55), muestra la primera del día siguiente marcada nextDay', () => {
    const journeys = plan(
      index,
      {
        origin: stopPoint('51-5-NS'),
        destination: inacap,
        date: '2026-11-30',
        time: parseHHMMToSeconds('23:55'),
        mode: 'depart',
      },
      config
    );

    expect(journeys.length).toBeGreaterThan(0);
    expect(journeys[0].nextDay).toBe(true);
  });

  it('calcula las 3 alternativas en menos de 500 ms (meta sección 12.2)', () => {
    const t0 = performance.now();
    const journeys = plan(
      index,
      {
        origin: stopPoint('51-5-NS'),
        destination: inacap,
        date: '2026-11-30',
        time: parseHHMMToSeconds('07:30'),
        mode: 'depart',
      },
      config
    );
    const elapsed = performance.now() - t0;

    expect(journeys.length).toBeGreaterThan(0);
    expect(elapsed).toBeLessThan(500);
  });
});
