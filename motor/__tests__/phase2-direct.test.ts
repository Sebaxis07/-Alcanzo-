import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { buildCityIndex } from '../src/indexCity';
import { findBestDirectBus } from '../src/direct';
import { formatTimeHHMM, parseHHMMToSeconds } from '../src/geometry';
import type { CityConfig, CityData } from '../src/types';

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

describe('Fase 2 — Viaje directo entre paraderos (tramos 12.1)', () => {
  it('Caso 1: 51-5-NS (L, 07:00) → línea 119, sube 23-5-SN 07:09, baja 11-5-SN 07:43, llega 07:44', () => {
    const res = findBestDirectBus(
      index,
      stopPoint('51-5-NS'),
      inacap,
      parseHHMMToSeconds('07:00'),
      'L'
    );
    expect(res).not.toBeNull();
    expect(res!.routeName).toBe('119');
    expect(res!.boardStopId).toBe('23-5-SN');
    expect(formatTimeHHMM(res!.departure)).toBe('07:09');
    expect(res!.alightStopId).toBe('11-5-SN');
    expect(formatTimeHHMM(res!.arrival)).toBe('07:43');
    expect(formatTimeHHMM(res!.totalArrival)).toBe('07:44');
  });

  it('Caso 4: 43-40-SN (L, 07:30) → línea 119, sube 43-40-SN 07:33, baja 11-5-SN 07:43, llega 07:44', () => {
    const res = findBestDirectBus(
      index,
      stopPoint('43-40-SN'),
      inacap,
      parseHHMMToSeconds('07:30'),
      'L'
    );
    expect(res).not.toBeNull();
    expect(res!.routeName).toBe('119');
    expect(res!.boardStopId).toBe('43-40-SN');
    expect(formatTimeHHMM(res!.departure)).toBe('07:33');
    expect(res!.alightStopId).toBe('11-5-SN');
    expect(formatTimeHHMM(res!.arrival)).toBe('07:43');
    expect(formatTimeHHMM(res!.totalArrival)).toBe('07:44');
  });

  it('Caso 5: 51-5-NS (S, 16:30) → línea 119, sube 23-5-SN 16:37, baja 11-5-SN 17:09, llega 17:10', () => {
    const res = findBestDirectBus(
      index,
      stopPoint('51-5-NS'),
      inacap,
      parseHHMMToSeconds('16:30'),
      'S'
    );
    expect(res).not.toBeNull();
    expect(res!.routeName).toBe('119');
    expect(res!.boardStopId).toBe('23-5-SN');
    expect(formatTimeHHMM(res!.departure)).toBe('16:37');
    expect(res!.alightStopId).toBe('11-5-SN');
    expect(formatTimeHHMM(res!.arrival)).toBe('17:09');
    expect(formatTimeHHMM(res!.totalArrival)).toBe('17:10');
  });
});
