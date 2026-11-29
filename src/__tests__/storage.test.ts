import { beforeEach, describe, expect, it } from 'vitest';
import { clearConfig, loadConfig, saveConfig, STORAGE_KEY } from '../services/storage';
import type { AppConfig } from '../types/app';

describe('Persistencia local en localStorage', () => {
  beforeEach(() => {
    window.localStorage.clear();
  });

  it('guarda, lee y borra la configuración correctamente', () => {
    const sample: AppConfig = {
      cityId: 'santiago',
      campusId: 'stgo-centro',
      home: {
        address: 'Av. Providencia 1234, Providencia',
        lat: -33.4288,
        lng: -70.6177,
        source: 'search',
      },
      onboardingCompleted: true,
      updatedAt: '2026-11-28T16:00:00.000Z',
    };

    saveConfig(sample);
    const loaded = loadConfig();
    expect(loaded).toEqual(sample);

    clearConfig();
    expect(loadConfig()).toBeNull();
  });

  it('ignora datos corruptos o inconsistentes en localStorage', () => {
    window.localStorage.setItem(STORAGE_KEY, '{json-roto');
    expect(loadConfig()).toBeNull();

    window.localStorage.setItem(
      STORAGE_KEY,
      JSON.stringify({
        cityId: 'arica',
        campusId: 'stgo-centro',
        home: { address: 'Test', lat: -18.47, lng: -70.31 },
        onboardingCompleted: true,
      })
    );
    expect(loadConfig()).toBeNull();
  });
});
