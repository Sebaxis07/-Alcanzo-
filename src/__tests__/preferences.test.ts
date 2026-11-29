import fs from 'node:fs';
import path from 'node:path';
import { beforeEach, describe, expect, it } from 'vitest';
import { buildCityIndex } from '../../motor/src/indexCity';
import { plan } from '../../motor/src/plan';
import { parseHHMMToSeconds } from '../../motor/src/geometry';
import type { CityConfig, CityData } from '../../motor/src/types';
import {
  buildBackupPayload,
  loadPreferences,
  restoreBackupPayload,
  savePreferences,
} from '../services/preferences';
import { createEmptyProgress } from '../services/gamification';
import { DEFAULT_PREFERENCES, WALK_PACE_MPS } from '../types/preferences';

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

describe('Preferencias y respaldo de perfil', () => {
  beforeEach(() => {
    window.localStorage.clear();
  });

  it('guarda, respalda y restaura preferencias y progreso en JSON', () => {
    const customPrefs = {
      ...DEFAULT_PREFERENCES,
      arriveEarlyMinutes: 10 as const,
      walkPace: 'fast' as const,
      fareType: 'adult' as const,
      theme: 'dark' as const,
      maxWalkMeters: 600 as const,
      maxTransfers: 1 as const,
    };
    savePreferences(customPrefs);
    expect(loadPreferences()).toEqual(customPrefs);

    const progress = { ...createEmptyProgress('2026-11-29'), xp: 420, totalTrips: 4 };
    const payload = buildBackupPayload(null, progress, customPrefs);

    window.localStorage.clear();
    const restored = restoreBackupPayload(JSON.stringify(payload), 'guest');
    expect(restored.ok).toBe(true);
    if (!restored.ok) return;
    expect(restored.preferences.arriveEarlyMinutes).toBe(10);
    expect(restored.preferences.theme).toBe('dark');
    expect(restored.progress.xp).toBe(420);
  });

  it('el motor RAPTOR aplica arriveEarlySeconds, walkSpeedMps, maxTransfers y tarifa', () => {
    const target0830 = parseHHMMToSeconds('08:30');
    const early10 = 10 * 60;

    const journeys = plan(
      index,
      {
        origin: washington,
        destination: inacap,
        date: '2026-11-30',
        time: target0830,
        mode: 'arrive',
        passenger: 'senior',
        arriveEarlySeconds: early10,
        walkSpeedMps: WALK_PACE_MPS.slow,
        maxTransfers: 0,
      },
      config
    );

    expect(journeys.length).toBeGreaterThan(0);
    for (const j of journeys) {
      expect(j.arriveAt).toBeLessThanOrEqual(target0830 - early10);
      expect(j.transfers).toBe(0);
      expect(j.fare).toBe(320); // tarifa adulto mayor
    }
  });
});
