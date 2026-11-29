import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { buildCityIndex } from '../../motor/src/indexCity';
import type { CityConfig, CityData } from '../../motor/src/types';
import {
  buildRouteSummaries,
  getNearbyStopsWithRoutes,
  getRouteDirectionDetail,
} from '../services/routeExplorer';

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
const washingtonIdx = index.stopIdToIdx.get('51-5-NS')!;
const washington = {
  lat: city.stops[washingtonIdx][2],
  lon: city.stops[washingtonIdx][3],
};

describe('Explorador interactivo de recorridos y paraderos (Antofagasta)', () => {
  it('lista las 31 rutas reales y marca la línea 119 como directa casa <-> sede', () => {
    const summaries = buildRouteSummaries(index, washington, inacap);
    expect(summaries).toHaveLength(31);

    const r119 = summaries.find((r) => r.name === '119');
    expect(r119).toBeDefined();
    expect(r119!.passesNearCampus).toBe(true);
    expect(r119!.passesNearHome).toBe(true);
    expect(r119!.isDirectHomeCampus).toBe(true);
  });

  it('calcula el detalle completo de la línea 119 (paraderos, horarios, frecuencia y trazado)', () => {
    const summaries = buildRouteSummaries(index, washington, inacap);
    const r119 = summaries.find((r) => r.name === '119')!;

    const detail = getRouteDirectionDetail(
      index,
      r119.routeId,
      r119.directions[0],
      'L',
      7 * 3600,
      washington,
      inacap
    );

    expect(detail).not.toBeNull();
    expect(detail!.stops.length).toBeGreaterThan(20);
    expect(detail!.firstDeparture).not.toBeNull();
    expect(detail!.lastDeparture).not.toBeNull();
    expect(detail!.firstDeparture!).toBeLessThan(detail!.lastDeparture!);
    expect(detail!.durationMinutes).toBeGreaterThan(10);
    expect(detail!.medianHeadwayMinutes).toBeGreaterThan(0);
    expect(detail!.shapeId.length).toBeGreaterThan(0);
    expect(detail!.nextDepartures.length).toBeGreaterThan(0);
  });

  it('obtiene paraderos cercanos a INACAP con sus líneas clicables (102, 107, 111, 119)', () => {
    const stops = getNearbyStopsWithRoutes(index, inacap, 'L', 7 * 3600, 900, 6);
    expect(stops.length).toBeGreaterThan(0);

    const stopNS = stops.find((s) => s.stopId === '11-5-NS');
    expect(stopNS).toBeDefined();
    const routeNames = stopNS!.routes.map((r) => r.name);
    expect(routeNames).toEqual(expect.arrayContaining(['102', '107', '111', '119']));
  });
});
