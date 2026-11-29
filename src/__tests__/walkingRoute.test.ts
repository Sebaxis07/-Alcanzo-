import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  clearWalkingRouteCache,
  fetchWalkingRoute,
} from '../services/walkingRoute';

describe('walkingRoute (OSRM street routing)', () => {
  afterEach(() => {
    clearWalkingRouteCache();
    vi.restoreAllMocks();
  });

  it('parsea GeoJSON [lon, lat] a [lat, lon] y reutiliza caché en llamadas repetidas', async () => {
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({
        code: 'Ok',
        routes: [
          {
            distance: 480,
            duration: 390,
            geometry: {
              type: 'LineString',
              coordinates: [
                [-70.400, -23.604],
                [-70.399, -23.602],
                [-70.400, -23.600],
              ],
            },
          },
        ],
      }),
    });
    vi.stubGlobal('fetch', fetchMock);

    const from = { lat: -23.604, lon: -70.400 };
    const to = { lat: -23.600, lon: -70.400 };

    const first = await fetchWalkingRoute(from, to, { isOnline: true });
    expect(first.source).toBe('osrm');
    expect(first.distanceMeters).toBe(480);
    expect(first.coordinates).toEqual([
      [-23.604, -70.400],
      [-23.602, -70.399],
      [-23.600, -70.400],
    ]);

    const second = await fetchWalkingRoute(from, to, { isOnline: true });
    expect(second).toEqual(first);
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('cae a línea recta en modo offline sin hacer peticiones de red', async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal('fetch', fetchMock);

    const res = await fetchWalkingRoute(
      { lat: -23.604, lon: -70.400 },
      { lat: -23.600, lon: -70.400 },
      { isOnline: false }
    );

    expect(res.source).toBe('fallback');
    expect(res.coordinates).toHaveLength(2);
    expect(fetchMock).not.toHaveBeenCalled();
  });
});
