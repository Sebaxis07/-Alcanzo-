import fs from 'node:fs/promises';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { prepareAntofagastaGtfs } from '../src/buildCity';
import {
  flatDistanceMeters,
  parseGtfsTimeToSeconds,
  walkSeconds,
} from '../src/geometry';
import type { CityConfig, CityData, ServiceId, ShapesData } from '../src/types';

const ROOT = process.cwd();
const ZIP_PATH = path.resolve(ROOT, 'antofagasta.zip');
const DATA_DIR = path.resolve(ROOT, 'datos/antofagasta');

describe('Fase 1 — Geometría plana y horas GTFS', () => {
  it('calcula distancia plana y tiempo a pie según sección 5.1', () => {
    // Paradero 11-5-NS respecto al punto de referencia INACAP (-23.55977, -70.39928)
    const d0 = flatDistanceMeters(-23.55977, -70.39928, -23.55977, -70.39928);
    expect(d0).toBe(0);
    expect(walkSeconds(0)).toBe(0);
    expect(walkSeconds(120)).toBe(Math.ceil((120 * 1.3) / 1.2));
  });

  it('parsea horas GTFS normales y >= 24:00:00', () => {
    expect(parseGtfsTimeToSeconds('07:00:00')).toBe(25_200);
    expect(parseGtfsTimeToSeconds('24:15:30')).toBe(87_330);
    expect(parseGtfsTimeToSeconds('25:00:00')).toBe(90_000);
    expect(parseGtfsTimeToSeconds('')).toBeNull();
    expect(parseGtfsTimeToSeconds('12:75:00')).toBeNull();
  });
});

describe('Fase 1 — Preparador y validador sobre antofagasta.zip', () => {
  it('reproduce exactamente las cifras de las secciones 2, 4 y 5.1', async () => {
    const result = await prepareAntofagastaGtfs(ZIP_PATH);
    const { stats, city } = result;

    // Sección 2
    expect(stats.validity).toEqual({ from: '2025-01-01', to: '2025-12-31' });
    expect(stats.routesCount).toBe(31);
    expect(stats.stopsCount).toBe(746);
    expect(stats.tripsTotal).toBe(9_312);
    expect(stats.tripsByService).toEqual({ L: 4_074, S: 2_913, D: 2_325 });
    expect(stats.stopTimesRows).toBe(787_493);
    expect(stats.uniqueStopSequences).toBe(46);
    expect(stats.repeatedStopsInTrip).toBe(0);
    expect(stats.overtakingPairs).toBeGreaterThanOrEqual(9);
    expect(Math.round(stats.approximateTimepointPct)).toBe(96);
    expect(stats.tripsWithoutShape).toBe(0);

    // Sección 4
    expect(stats.fifoGroupsByService).toEqual({ L: 50, S: 34, D: 33 });
    expect(stats.uniqueProfiles).toBe(445);

    // Sección 5.1
    expect(stats.footpathEdges).toBe(4_992);
    expect(stats.isolatedStops).toBe(9);

    // Invariante FIFO estricto en cada patrón y servicio (requisito RAPTOR)
    for (const pat of city.patterns) {
      for (const service of ['L', 'S', 'D'] as ServiceId[]) {
        const trips = pat.trips.filter((t) => t[1] === service);
        for (let i = 1; i < trips.length; i++) {
          const prev = trips[i - 1];
          const curr = trips[i];
          expect(prev[2]).toBeLessThanOrEqual(curr[2]);

          const prevProf = city.profiles[prev[3]];
          const currProf = city.profiles[curr[3]];
          for (let s = 0; s < pat.stops.length; s++) {
            const prevArr = prev[2] + prevProf[s * 2];
            const prevDep = prev[2] + prevProf[s * 2 + 1];
            const currArr = curr[2] + currProf[s * 2];
            const currDep = curr[2] + currProf[s * 2 + 1];
            expect(prevArr).toBeLessThanOrEqual(currArr);
            expect(prevDep).toBeLessThanOrEqual(currDep);
          }
        }
      }
    }
  }, 30_000);

  it('generó datos/antofagasta/{ciudad,trazados,config}.json válidos y paraderos INACAP cercanos', async () => {
    const [cityRaw, shapesRaw, configRaw] = await Promise.all([
      fs.readFile(path.join(DATA_DIR, 'ciudad.json'), 'utf8'),
      fs.readFile(path.join(DATA_DIR, 'trazados.json'), 'utf8'),
      fs.readFile(path.join(DATA_DIR, 'config.json'), 'utf8'),
    ]);

    const city = JSON.parse(cityRaw) as CityData;
    const shapes = JSON.parse(shapesRaw) as ShapesData;
    const config = JSON.parse(configRaw) as CityConfig;

    expect(city.stops).toHaveLength(746);
    expect(city.profiles).toHaveLength(445);
    expect(Object.keys(shapes).length).toBeGreaterThan(0);

    // Verificar paraderos INACAP 11-5-NS (~53 m) y 11-5-SN (~62 m)
    const ref = config.campus.referencePoint;
    const stopNS = city.stops.find((s) => s[0] === '11-5-NS');
    const stopSN = city.stops.find((s) => s[0] === '11-5-SN');
    expect(stopNS).toBeDefined();
    expect(stopSN).toBeDefined();

    const distNS = flatDistanceMeters(ref.lat, ref.lon, stopNS![2], stopNS![3]);
    const distSN = flatDistanceMeters(ref.lat, ref.lon, stopSN![2], stopSN![3]);
    expect(Math.round(distNS)).toBeGreaterThanOrEqual(50);
    expect(Math.round(distNS)).toBeLessThanOrEqual(58);
    expect(Math.round(distSN)).toBeGreaterThanOrEqual(58);
    expect(Math.round(distSN)).toBeLessThanOrEqual(66);

    // Tarifas 2026 y aviso de referencia 2025
    expect(config.fares.adult).toBe(650);
    expect(config.fares.senior).toBe(320);
    expect(config.fares.student).toBe(210);
    expect(config.referenceNotice).toBe(
      'Horario de referencia 2025: confirma en el paradero'
    );
  });
});
