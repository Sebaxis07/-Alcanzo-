import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  estimateBusPositionForLeg,
  fetchRealtimeBuses,
} from '../services/liveBuses';
import type { BusLeg, Point, ShapesData } from '../../motor/src/types';

const stopCoords = new Map<string, Point>([
  ['S1', { lat: -23.600, lon: -70.400 }],
  ['S2', { lat: -23.595, lon: -70.400 }],
  ['S3', { lat: -23.590, lon: -70.400 }],
]);

const shapes: ShapesData = {
  SH1: [
    [-23.610, -70.400],
    [-23.605, -70.400],
    [-23.600, -70.400],
    [-23.595, -70.400],
    [-23.590, -70.400],
  ],
};

const sampleLeg: BusLeg = {
  kind: 'bus',
  route: '102',
  routeId: 'R102',
  routeColor: '#1D4ED8',
  headsign: 'Norte',
  tripId: 'T1',
  shapeId: 'SH1',
  boardStop: 'S1',
  boardStopName: 'Paradero 1',
  alightStop: 'S3',
  alightStopName: 'Paradero 3',
  departure: 18 * 3600 + 600, // 18:10
  arrival: 18 * 3600 + 1200, // 18:20
  stops: ['S1', 'S2', 'S3'],
};

describe('liveBuses (ubicación estimada y conector GTFS-RT)', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('estima la micro aproximándose al paradero sobre el trazado antes de la salida', () => {
    // 18:08 -> faltan 2 minutos (120 s) para llegar a S1 (-23.600)
    const bus = estimateBusPositionForLeg(
      sampleLeg,
      shapes,
      stopCoords,
      18 * 3600 + 480
    );

    expect(bus).not.toBeNull();
    expect(bus!.source).toBe('estimated');
    expect(bus!.route).toBe('102');
    expect(bus!.etaMinutes).toBe(2);
    // Debe estar al sur (antes) de S1 (-23.600), sobre el trazado hacia -23.610
    expect(bus!.lat).toBeLessThan(-23.600);
    expect(bus!.lat).toBeGreaterThanOrEqual(-23.610);
  });

  it('interpola la micro entre subida y bajada cuando está en recorrido', () => {
    // 18:15 -> exactamente a mitad de camino entre S1 (-23.600) y S3 (-23.590)
    const bus = estimateBusPositionForLeg(
      sampleLeg,
      shapes,
      stopCoords,
      18 * 3600 + 900
    );

    expect(bus).not.toBeNull();
    expect(bus!.lat).toBeCloseTo(-23.595, 3);
    expect(bus!.etaMinutes).toBe(0);
  });

  it('parsea posiciones reales desde un endpoint GTFS-RT JSON configurado', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue({
        ok: true,
        json: async () => ({
          entity: [
            {
              id: 'V-102-A',
              vehicle: {
                trip: { route_id: '102' },
                position: { latitude: -23.602, longitude: -70.400, bearing: 15 },
                vehicle: { id: 'BUS-99' },
              },
            },
          ],
        }),
      })
    );

    const vehicles = await fetchRealtimeBuses(sampleLeg, {
      endpoint: 'https://api.example.com/rt',
    });

    expect(vehicles).toHaveLength(1);
    expect(vehicles[0].source).toBe('realtime');
    expect(vehicles[0].id).toBe('BUS-99');
    expect(vehicles[0].lat).toBe(-23.602);
  });
});
