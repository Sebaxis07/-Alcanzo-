import { describe, expect, it } from 'vitest';
import { calculateDistanceKm, isHomeTooFar } from '../utils/distance';

describe('Cálculo de distancia entre casa y sede', () => {
  it('calcula distancia cercana dentro de la misma ciudad', () => {
    const santiagoCentro = { lat: -33.4457, lng: -70.6634 };
    const providencia = { lat: -33.4288, lng: -70.6177 };

    const km = calculateDistanceKm(providencia, santiagoCentro);
    expect(km).toBeGreaterThan(3);
    expect(km).toBeLessThan(7);
    expect(isHomeTooFar(providencia, santiagoCentro)).toBe(false);
  });

  it('detecta cuando la casa queda muy lejos de la sede (> 50 km)', () => {
    const santiagoCentro = { lat: -33.4457, lng: -70.6634 };
    const valparaiso = { lat: -33.0357, lng: -71.5944 };

    expect(isHomeTooFar(valparaiso, santiagoCentro)).toBe(true);
  });
});
