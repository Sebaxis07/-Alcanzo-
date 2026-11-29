import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { buildCityIndex } from '../src/indexCity';
import { runRaptor } from '../src/raptor';
import { buildCsaIndex, runCsaEarliestArrival } from '../src/csa';
import { formatTimeHHMM, parseHHMMToSeconds } from '../src/geometry';
import type { BusLeg, CityConfig, CityData, ServiceId } from '../src/types';

const DATA_DIR = path.resolve(process.cwd(), 'datos/antofagasta');
const city = JSON.parse(
  fs.readFileSync(path.join(DATA_DIR, 'ciudad.json'), 'utf8')
) as CityData;
const config = JSON.parse(
  fs.readFileSync(path.join(DATA_DIR, 'config.json'), 'utf8')
) as CityConfig;

const index = buildCityIndex(city);
const csaIndex = buildCsaIndex(index);

const inacap = {
  lat: config.campus.referencePoint.lat,
  lon: config.campus.referencePoint.lon,
};

function stopPoint(stopId: string) {
  const idx = index.stopIdToIdx.get(stopId);
  if (idx === undefined) throw new Error(`Paradero no encontrado: ${stopId}`);
  return { lat: city.stops[idx][2], lon: city.stops[idx][3] };
}

function busRoutesOf(journey: { legs: Array<{ kind: string; route?: string }> }) {
  return journey.legs
    .filter((l): l is BusLeg => l.kind === 'bus')
    .map((l) => l.route);
}

describe('Fase 3 — 6 casos de referencia (sección 12.1)', () => {
  const cases: Array<{
    id: number;
    originStop: string;
    service: ServiceId;
    depart: string;
    expectedArrival: string;
    expectedRoutes: string[];
  }> = [
    {
      id: 1,
      originStop: '51-5-NS',
      service: 'L',
      depart: '07:00',
      expectedArrival: '07:44',
      expectedRoutes: ['119'],
    },
    {
      id: 2,
      originStop: 'PF-92',
      service: 'L',
      depart: '07:00',
      expectedArrival: '07:58',
      expectedRoutes: ['E01', '107Y1'],
    },
    {
      id: 3,
      originStop: '6-25-NS',
      service: 'L',
      depart: '18:00',
      expectedArrival: '18:33',
      expectedRoutes: ['108', '102'],
    },
    {
      id: 4,
      originStop: '43-40-SN',
      service: 'L',
      depart: '07:30',
      expectedArrival: '07:44',
      expectedRoutes: ['119'],
    },
    {
      id: 5,
      originStop: '51-5-NS',
      service: 'S',
      depart: '16:30',
      expectedArrival: '17:10',
      expectedRoutes: ['119'],
    },
    {
      id: 6,
      originStop: 'PF-419',
      service: 'L',
      depart: '06:45',
      expectedArrival: '07:59',
      expectedRoutes: ['111', '119'],
    },
  ];

  for (const c of cases) {
    it(`Caso ${c.id}: ${c.originStop} (${c.service}, ${c.depart}) → llega ${c.expectedArrival} (${c.expectedRoutes.join(' + ')})`, () => {
      const res = runRaptor(
        index,
        stopPoint(c.originStop),
        inacap,
        parseHHMMToSeconds(c.depart),
        c.service
      );
      expect(res.journeys.length).toBeGreaterThan(0);
      const fastest = res.journeys.reduce((a, b) =>
        a.arriveAt <= b.arriveAt ? a : b
      );
      expect(formatTimeHHMM(fastest.arriveAt)).toBe(c.expectedArrival);
      expect(busRoutesOf(fastest)).toEqual(c.expectedRoutes);
    });
  }
});

describe('Fase 3 — Verificación cruzada RAPTOR vs CSA (1.000 consultas al azar)', () => {
  it('coincide con Connection Scan independiente en 1.000 consultas aleatorias', () => {
    // PRNG determinista (LCG) para reproducibilidad exacta
    let seed = 20261128;
    const rand = () => {
      seed = (seed * 1664525 + 1013904223) >>> 0;
      return seed / 0x100000000;
    };

    const services: ServiceId[] = ['L', 'S', 'D'];
    const numStops = city.stops.length;
    let exactMatches = 0;
    let discrepancies: string[] = [];

    for (let i = 0; i < 1000; i++) {
      const s1 = Math.floor(rand() * numStops);
      let s2 = Math.floor(rand() * numStops);
      if (s2 === s1) s2 = (s2 + 1) % numStops;

      const origin = { lat: city.stops[s1][2], lon: city.stops[s1][3] };
      const dest = { lat: city.stops[s2][2], lon: city.stops[s2][3] };
      const service = services[Math.floor(rand() * services.length)];
      // Entre 06:00 y 22:00
      const depTime = 6 * 3600 + Math.floor(rand() * 16 * 3600);

      const raptorRes = runRaptor(index, origin, dest, depTime, service, {
        maxBuses: 6, // sin tope de 3 para comparar igualdad matemática exacta con CSA
      });
      const csaRes = runCsaEarliestArrival(
        index,
        csaIndex,
        origin,
        dest,
        depTime,
        service
      );

      if (raptorRes.earliestArrival === csaRes.earliestArrival) {
        exactMatches++;
      } else {
        discrepancies.push(
          `#${i} (${service} ${formatTimeHHMM(depTime)}): RAPTOR=${raptorRes.earliestArrival} vs CSA=${csaRes.earliestArrival}`
        );
      }
    }

    expect(discrepancies).toEqual([]);
    expect(exactMatches).toBe(1000);
  }, 30_000);
});

describe('Fase 3 — Red sintética (casos borde: >24:00, último viaje, trasbordo al límite)', () => {
  const syntheticCity: CityData = {
    stops: [
      ['A', 'Paradero A', -23.6, -70.4],
      ['B', 'Paradero B', -23.59, -70.4],
      ['C', 'Paradero C', -23.589, -70.4], // a ~111 m de B -> walkSeconds = ceil(111.2 * 1.3 / 1.2) = 121 s
      ['D', 'Paradero D', -23.57, -70.4],
    ],
    routes: {
      R1: { name: 'L1', color: '#D61F2C', headsigns: ['Norte'] },
      R2: { name: 'L2', color: '#18202C', headsigns: ['Norte'] },
    },
    profiles: [
      [0, 0, 600, 600], // 10 min entre paradas
    ],
    patterns: [
      {
        routeId: 'R1',
        direction: 0,
        stops: [0, 1],
        trips: [
          ['T1', 'L', 23 * 3600 + 50 * 60, 0, 'S1'], // 23:50 -> 24:00 (86400)
        ],
      },
      {
        routeId: 'R2',
        direction: 0,
        stops: [2, 3],
        trips: [
          // Trasbordo exacto al límite: llega B 86400 + caminata 121 s + margen 60 s = 86581 s (24:03:01)
          ['T2-justo', 'L', 86581, 0, 'S2'], // 24:03:01 -> 24:13:01
        ],
      },
    ],
    footpaths: [
      [],
      [[2, 121]],
      [[1, 121]],
      [],
    ],
    validity: { from: '2025-01-01', to: '2025-12-31' },
  };

  const synIndex = buildCityIndex(syntheticCity);

  it('soporta horas sobre 24:00 y trasbordo exacto al límite de 60 s', () => {
    const res = runRaptor(
      synIndex,
      { lat: -23.6, lon: -70.4 },
      { lat: -23.57, lon: -70.4 },
      23 * 3600 + 49 * 60, // 23:49:00 (margen exacto 60 s para 23:50:00)
      'L'
    );
    expect(res.journeys.length).toBe(1);
    expect(res.journeys[0].transfers).toBe(1);
    expect(res.journeys[0].arriveAt).toBe(86581 + 600);
    expect(busRoutesOf(res.journeys[0])).toEqual(['L1', 'L2']);
  });

  it('no alcanza el último viaje si falta 1 segundo para el margen de 60 s', () => {
    const res = runRaptor(
      synIndex,
      { lat: -23.6, lon: -70.4 },
      { lat: -23.57, lon: -70.4 },
      23 * 3600 + 49 * 60 + 1, // 23:49:01 -> no alcanza 23:50:00 con margen 60 s
      'L'
    );
    expect(res.journeys.length).toBe(0);
  });
});
