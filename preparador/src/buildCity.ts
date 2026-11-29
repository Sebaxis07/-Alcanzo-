import fs from 'node:fs/promises';
import path from 'node:path';
import {
  flatDistanceMeters,
  METERS_PER_DEGREE,
  ORIGIN_DEST_RADIUS_METERS,
  parseGtfsTimeToSeconds,
  TRANSFER_RADIUS_METERS,
  WALK_DETOUR_FACTOR,
  WALK_SPEED_MPS,
  walkSeconds,
} from './geometry';
import type {
  CityConfig,
  CityData,
  CityPattern,
  CityRouteMeta,
  CityStop,
  CityTripTuple,
  GtfsStats,
  ServiceId,
  ShapesData,
} from './types';
import { readGtfsTableAll, streamGtfsTable } from './zip';

interface RawTrip {
  tripId: string;
  routeId: string;
  serviceId: ServiceId;
  direction: 0 | 1;
  headsign: string;
  shapeId: string;
}

interface RawStopTime {
  stopIdx: number;
  seq: number;
  arr: number;
  dep: number;
  pickup: number;
  dropOff: number;
}

interface PreparedTrip {
  tripId: string;
  service: ServiceId;
  start: number;
  shape: string;
  arrs: number[];
  deps: number[];
  profileIdx: number;
}

function formatGtfsDate(yyyymmdd: string): string {
  const clean = yyyymmdd.trim();
  if (/^\d{8}$/.test(clean)) {
    return `${clean.slice(0, 4)}-${clean.slice(4, 6)}-${clean.slice(6, 8)}`;
  }
  return clean;
}

function roundCoord(value: number): number {
  return Math.round(value * 100_000) / 100_000;
}

function isValidLatLon(lat: number, lon: number): boolean {
  return (
    Number.isFinite(lat) &&
    Number.isFinite(lon) &&
    lat >= -90 &&
    lat <= 90 &&
    lon >= -180 &&
    lon <= 180
  );
}

function isFifoCompatible(prev: PreparedTrip, next: PreparedTrip): boolean {
  const len = prev.arrs.length;
  for (let i = 0; i < len; i++) {
    if (prev.arrs[i] > next.arrs[i] || prev.deps[i] > next.deps[i]) {
      return false;
    }
  }
  return true;
}

export interface PrepareResult {
  city: CityData;
  shapes: ShapesData;
  config: CityConfig;
  stats: GtfsStats;
}

export async function prepareAntofagastaGtfs(
  zipPath: string
): Promise<PrepareResult> {
  // 1. Leer tablas de catálogo y validación básica
  const [feedInfoRes, calendarRes, routesRes, stopsRes, tripsRes, shapesRes] =
    await Promise.all([
      readGtfsTableAll(zipPath, 'feed_info.txt'),
      readGtfsTableAll(zipPath, 'calendar.txt'),
      readGtfsTableAll(zipPath, 'routes.txt'),
      readGtfsTableAll(zipPath, 'stops.txt'),
      readGtfsTableAll(zipPath, 'trips.txt'),
      readGtfsTableAll(zipPath, 'shapes.txt'),
    ]);

  if (!routesRes.found) throw new Error('GTFS inválido: falta routes.txt');
  if (!stopsRes.found) throw new Error('GTFS inválido: falta stops.txt');
  if (!tripsRes.found) throw new Error('GTFS inválido: falta trips.txt');
  if (!calendarRes.found) throw new Error('GTFS inválido: falta calendar.txt');

  // Vigencia
  let validFrom = '';
  let validTo = '';
  if (feedInfoRes.found && feedInfoRes.rows.length > 0) {
    validFrom = formatGtfsDate(feedInfoRes.rows[0].feed_start_date ?? '');
    validTo = formatGtfsDate(feedInfoRes.rows[0].feed_end_date ?? '');
  }

  const validServices = new Set<string>();
  for (const row of calendarRes.rows) {
    const sid = (row.service_id ?? '').trim();
    if (!sid) throw new Error('calendar.txt contiene service_id vacío');
    validServices.add(sid);
    if (!validFrom && row.start_date) validFrom = formatGtfsDate(row.start_date);
    if (!validTo && row.end_date) validTo = formatGtfsDate(row.end_date);
  }

  // Routes
  const routes: Record<string, CityRouteMeta> = {};
  const routeHeadsigns = new Map<string, Set<string>>();
  for (const row of routesRes.rows) {
    const routeId = (row.route_id ?? '').trim();
    if (!routeId) throw new Error('routes.txt contiene route_id vacío');
    const name =
      (row.route_short_name ?? '').trim() ||
      (row.route_long_name ?? '').trim() ||
      routeId;
    const rawColor = (row.route_color ?? '').trim().replace(/^#/, '');
    routes[routeId] = {
      name,
      color: rawColor ? `#${rawColor}` : '#D61F2C',
      headsigns: [],
    };
    routeHeadsigns.set(routeId, new Set());
  }

  // Stops
  const stops: CityStop[] = [];
  const stopIdToIdx = new Map<string, number>();
  for (const row of stopsRes.rows) {
    const stopId = (row.stop_id ?? '').trim();
    const stopName = (row.stop_name ?? '').trim();
    const lat = Number(row.stop_lat);
    const lon = Number(row.stop_lon);

    if (!stopId) throw new Error('stops.txt contiene stop_id vacío');
    if (stopIdToIdx.has(stopId)) {
      throw new Error(`stops.txt contiene stop_id duplicado: ${stopId}`);
    }
    if (!isValidLatLon(lat, lon)) {
      throw new Error(
        `stops.txt contiene coordenadas inválidas en ${stopId}: (${row.stop_lat}, ${row.stop_lon})`
      );
    }

    stopIdToIdx.set(stopId, stops.length);
    stops.push([stopId, stopName, lat, lon]);
  }

  // Shapes
  const rawShapes = new Map<
    string,
    Array<{ seq: number; lat: number; lon: number }>
  >();
  if (shapesRes.found) {
    for (const row of shapesRes.rows) {
      const shapeId = (row.shape_id ?? '').trim();
      const lat = Number(row.shape_pt_lat);
      const lon = Number(row.shape_pt_lon);
      const seq = Number(row.shape_pt_sequence);
      if (!shapeId || !isValidLatLon(lat, lon) || !Number.isFinite(seq)) {
        throw new Error(`shapes.txt contiene fila inválida en shape_id=${shapeId}`);
      }
      let arr = rawShapes.get(shapeId);
      if (!arr) {
        arr = [];
        rawShapes.set(shapeId, arr);
      }
      arr.push({ seq, lat: roundCoord(lat), lon: roundCoord(lon) });
    }
  }

  const shapes: ShapesData = {};
  for (const [shapeId, pts] of rawShapes.entries()) {
    pts.sort((a, b) => a.seq - b.seq);
    shapes[shapeId] = pts.map((p) => [p.lat, p.lon]);
  }

  // Trips
  const tripsById = new Map<string, RawTrip>();
  const tripsByService: Record<ServiceId, number> = { L: 0, S: 0, D: 0 };
  let tripsWithoutShape = 0;

  for (const row of tripsRes.rows) {
    const tripId = (row.trip_id ?? '').trim();
    const routeId = (row.route_id ?? '').trim();
    const serviceId = (row.service_id ?? '').trim() as ServiceId;
    const dirRaw = Number(row.direction_id ?? '0');
    const direction: 0 | 1 = dirRaw === 1 ? 1 : 0;
    const headsign = (row.trip_headsign ?? '').trim();
    const shapeId = (row.shape_id ?? '').trim();

    if (!tripId) throw new Error('trips.txt contiene trip_id vacío');
    if (tripsById.has(tripId)) {
      throw new Error(`trips.txt contiene trip_id duplicado: ${tripId}`);
    }
    if (!routes[routeId]) {
      throw new Error(`trips.txt referencia route_id inexistente: ${routeId}`);
    }
    if (!validServices.has(serviceId)) {
      throw new Error(`trips.txt referencia service_id inexistente: ${serviceId}`);
    }
    if (serviceId !== 'L' && serviceId !== 'S' && serviceId !== 'D') {
      throw new Error(`service_id no soportado: ${serviceId}`);
    }
    if (!shapeId || !shapes[shapeId]) {
      tripsWithoutShape++;
    }

    if (headsign) {
      routeHeadsigns.get(routeId)!.add(headsign);
    }

    tripsByService[serviceId]++;
    tripsById.set(tripId, {
      tripId,
      routeId,
      serviceId,
      direction,
      headsign,
      shapeId,
    });
  }

  for (const [routeId, set] of routeHeadsigns.entries()) {
    routes[routeId].headsigns = Array.from(set).sort();
  }

  // 2. Streaming de stop_times.txt (63 MB)
  const stopTimesByTrip = new Map<string, RawStopTime[]>();
  let stopTimesRows = 0;
  let approximateTimepoints = 0;

  const stopTimesStream = await streamGtfsTable(
    zipPath,
    'stop_times.txt',
    (row, lineNumber) => {
      stopTimesRows++;
      const tripId = (row.trip_id ?? '').trim();
      const stopId = (row.stop_id ?? '').trim();

      if (!tripsById.has(tripId)) {
        throw new Error(
          `stop_times.txt línea ${lineNumber}: trip_id inexistente (${tripId})`
        );
      }
      const stopIdx = stopIdToIdx.get(stopId);
      if (stopIdx === undefined) {
        throw new Error(
          `stop_times.txt línea ${lineNumber}: stop_id inexistente (${stopId})`
        );
      }

      const arr = parseGtfsTimeToSeconds(row.arrival_time ?? '');
      const dep = parseGtfsTimeToSeconds(row.departure_time ?? '');
      if (arr === null || dep === null) {
        throw new Error(
          `stop_times.txt línea ${lineNumber}: hora vacía o inválida (${row.arrival_time} / ${row.departure_time})`
        );
      }
      if (dep < arr) {
        throw new Error(
          `stop_times.txt línea ${lineNumber}: departure_time < arrival_time en ${tripId}`
        );
      }

      const seq = Number(row.stop_sequence);
      if (!Number.isInteger(seq)) {
        throw new Error(
          `stop_times.txt línea ${lineNumber}: stop_sequence inválido (${row.stop_sequence})`
        );
      }

      const pickup = row.pickup_type?.trim() ? Number(row.pickup_type) : 0;
      const dropOff = row.drop_off_type?.trim() ? Number(row.drop_off_type) : 0;
      if ((row.timepoint ?? '').trim() === '0') {
        approximateTimepoints++;
      }

      let list = stopTimesByTrip.get(tripId);
      if (!list) {
        list = [];
        stopTimesByTrip.set(tripId, list);
      }
      list.push({ stopIdx, seq, arr, dep, pickup, dropOff });
    }
  );

  if (!stopTimesStream.found) {
    throw new Error('GTFS inválido: falta stop_times.txt');
  }

  // 3. Validar cada viaje, deduplicar perfiles y agrupar en patrones
  const uniqueStopSeqSet = new Set<string>();
  let repeatedStopsInTrip = 0;

  const profiles: number[][] = [];
  const profileKeyToIdx = new Map<string, number>();

  interface PatternBucket {
    routeId: string;
    direction: 0 | 1;
    stops: number[];
    pickup: number[];
    dropOff: number[];
    tripsByService: Record<ServiceId, PreparedTrip[]>;
  }

  const patternBuckets = new Map<string, PatternBucket>();

  for (const trip of tripsById.values()) {
    const rawStops = stopTimesByTrip.get(trip.tripId);
    if (!rawStops || rawStops.length < 2) {
      throw new Error(
        `Viaje ${trip.tripId} tiene menos de 2 paraderos en stop_times.txt`
      );
    }

    rawStops.sort((a, b) => a.seq - b.seq);

    const stopIndices: number[] = new Array(rawStops.length);
    const pickups: number[] = new Array(rawStops.length);
    const dropOffs: number[] = new Array(rawStops.length);
    const arrs: number[] = new Array(rawStops.length);
    const deps: number[] = new Array(rawStops.length);
    const seenStops = new Set<number>();

    for (let i = 0; i < rawStops.length; i++) {
      const st = rawStops[i];
      if (i > 0 && st.arr < rawStops[i - 1].dep) {
        throw new Error(
          `Horas desordenadas en viaje ${trip.tripId} (seq ${rawStops[i - 1].seq} -> ${st.seq})`
        );
      }
      if (seenStops.has(st.stopIdx)) {
        repeatedStopsInTrip++;
      }
      seenStops.add(st.stopIdx);

      stopIndices[i] = st.stopIdx;
      pickups[i] = st.pickup;
      dropOffs[i] = st.dropOff;
      arrs[i] = st.arr;
      deps[i] = st.dep;
    }

    const seqKey = stopIndices.join(',');
    uniqueStopSeqSet.add(seqKey);

    const start = deps[0];
    const relProfile: number[] = new Array(rawStops.length * 2);
    for (let i = 0; i < rawStops.length; i++) {
      relProfile[i * 2] = arrs[i] - start;
      relProfile[i * 2 + 1] = deps[i] - start;
    }

    const profileKey = relProfile.join(',');
    let profileIdx = profileKeyToIdx.get(profileKey);
    if (profileIdx === undefined) {
      profileIdx = profiles.length;
      profileKeyToIdx.set(profileKey, profileIdx);
      profiles.push(relProfile);
    }

    const patternKey = `${trip.routeId}|${trip.direction}|${seqKey}|${pickups.join(',')}|${dropOffs.join(',')}`;
    let bucket = patternBuckets.get(patternKey);
    if (!bucket) {
      bucket = {
        routeId: trip.routeId,
        direction: trip.direction,
        stops: stopIndices,
        pickup: pickups,
        dropOff: dropOffs,
        tripsByService: { L: [], S: [], D: [] },
      };
      patternBuckets.set(patternKey, bucket);
    }

    bucket.tripsByService[trip.serviceId].push({
      tripId: trip.tripId,
      service: trip.serviceId,
      start,
      shape: trip.shapeId,
      arrs,
      deps,
      profileIdx,
    });
  }

  // 4. Detectar adelantamientos y repartir en grupos FIFO (ningún viaje adelanta a otro)
  let overtakingPairs = 0;
  const fifoGroupsByService: Record<ServiceId, number> = { L: 0, S: 0, D: 0 };
  const patterns: CityPattern[] = [];

  for (const bucket of patternBuckets.values()) {
    const groupsPerService: Record<ServiceId, PreparedTrip[][]> = {
      L: [],
      S: [],
      D: [],
    };

    for (const service of ['L', 'S', 'D'] as ServiceId[]) {
      const list = bucket.tripsByService[service];
      if (list.length === 0) continue;

      // Ordenar por hora de salida inicial (y llegada final como desempate)
      list.sort((a, b) => {
        if (a.start !== b.start) return a.start - b.start;
        const aEnd = a.arrs[a.arrs.length - 1];
        const bEnd = b.arrs[b.arrs.length - 1];
        if (aEnd !== bEnd) return aEnd - bEnd;
        return a.tripId.localeCompare(b.tripId);
      });

      // Contar pares de viajes con adelantamiento dentro del patrón y servicio
      for (let i = 0; i < list.length; i++) {
        for (let j = i + 1; j < list.length; j++) {
          if (!isFifoCompatible(list[i], list[j])) {
            overtakingPairs++;
          }
        }
      }

      // Reparto greedy en grupos sin adelantamientos
      const groups: PreparedTrip[][] = [];
      for (const t of list) {
        let placed = false;
        for (const group of groups) {
          const last = group[group.length - 1];
          if (isFifoCompatible(last, t)) {
            group.push(t);
            placed = true;
            break;
          }
        }
        if (!placed) {
          groups.push([t]);
        }
      }

      groupsPerService[service] = groups;
      fifoGroupsByService[service] += groups.length;
    }

    const maxGroups = Math.max(
      groupsPerService.L.length,
      groupsPerService.S.length,
      groupsPerService.D.length
    );

    const hasNonDefaultPickup = bucket.pickup.some((v) => v !== 0);
    const hasNonDefaultDropOff = bucket.dropOff.some((v) => v !== 0);

    for (let g = 0; g < maxGroups; g++) {
      const mergedTrips: CityTripTuple[] = [];
      for (const service of ['L', 'S', 'D'] as ServiceId[]) {
        const grp = groupsPerService[service][g];
        if (!grp) continue;
        for (const t of grp) {
          mergedTrips.push([t.tripId, t.service, t.start, t.profileIdx, t.shape]);
        }
      }

      const pat: CityPattern = {
        routeId: bucket.routeId,
        direction: bucket.direction,
        stops: bucket.stops,
        trips: mergedTrips,
      };
      if (hasNonDefaultPickup) pat.pickup = bucket.pickup;
      if (hasNonDefaultDropOff) pat.dropOff = bucket.dropOff;

      patterns.push(pat);
    }
  }

  // 5. Caminatas entre paraderos (<= 300 m)
  const footpaths: [to: number, seconds: number][][] = new Array(stops.length);
  let footpathEdges = 0;
  let isolatedStops = 0;

  for (let i = 0; i < stops.length; i++) {
    const [, , lat1, lon1] = stops[i];
    const neighbors: [to: number, seconds: number][] = [];

    for (let j = 0; j < stops.length; j++) {
      if (i === j) continue;
      const [, , lat2, lon2] = stops[j];
      const dist = flatDistanceMeters(lat1, lon1, lat2, lon2);
      if (dist <= TRANSFER_RADIUS_METERS) {
        neighbors.push([j, walkSeconds(dist)]);
      }
    }

    neighbors.sort((a, b) => a[1] - b[1]);
    footpaths[i] = neighbors;
    footpathEdges += neighbors.length;
    if (neighbors.length === 0) {
      isolatedStops++;
    }
  }

  const validity = { from: validFrom, to: validTo };

  const city: CityData = {
    stops,
    patterns,
    profiles,
    footpaths,
    routes,
    validity,
  };

  // 6. Configuración de ciudad (Antofagasta + INACAP + tarifas 2026 + feriados Chile 2026)
  const config: CityConfig = {
    cityId: 'antofagasta',
    cityName: 'Antofagasta',
    timezone: 'America/Santiago',
    referenceNotice: 'Horario de referencia 2025: confirma en el paradero',
    validity,
    campus: {
      id: 'antofagasta-sede',
      name: 'INACAP Sede Antofagasta',
      address: 'Av. Edmundo Pérez Zujovic 11092',
      referencePoint: {
        lat: -23.55977,
        lon: -70.39928,
        label: 'Paradero Benito Ocampo / Inacap (OSM)',
        needsFieldConfirmation: true,
      },
    },
    fares: {
      effectiveFrom: '2026-02-28',
      electronicPaymentFrom: '2026-07-01',
      transferDiscountConfirmed: false,
      adult: 650,
      senior: 320,
      student: 210,
    },
    holidays: {
      '2026': [
        '2026-01-01', // Año Nuevo
        '2026-04-03', // Viernes Santo
        '2026-04-04', // Sábado Santo
        '2026-05-01', // Día Nacional del Trabajo
        '2026-05-21', // Día de las Glorias Navales
        '2026-06-21', // Día Nacional de los Pueblos Indígenas
        '2026-06-29', // San Pedro y San Pablo
        '2026-07-16', // Día de la Virgen del Carmen
        '2026-08-15', // Asunción de la Virgen
        '2026-09-18', // Independencia Nacional
        '2026-09-19', // Día de las Glorias del Ejército
        '2026-10-12', // Encuentro de Dos Mundos
        '2026-10-31', // Día de las Iglesias Evangélicas y Protestantes
        '2026-11-01', // Día de Todos los Santos
        '2026-12-08', // Inmaculada Concepción
        '2026-12-25', // Navidad
      ],
    },
    parameters: {
      walkMetersPerDegree: METERS_PER_DEGREE,
      walkSpeedMps: WALK_SPEED_MPS,
      walkDetourFactor: WALK_DETOUR_FACTOR,
      originDestRadiusMeters: ORIGIN_DEST_RADIUS_METERS,
      transferRadiusMeters: TRANSFER_RADIUS_METERS,
      boardMarginSeconds: 60,
      maxBuses: 3,
    },
  };

  const stats: GtfsStats = {
    routesCount: Object.keys(routes).length,
    stopsCount: stops.length,
    tripsTotal: tripsById.size,
    tripsByService,
    stopTimesRows,
    uniqueStopSequences: uniqueStopSeqSet.size,
    repeatedStopsInTrip,
    overtakingPairs,
    approximateTimepointPct:
      stopTimesRows > 0
        ? Math.round((approximateTimepoints / stopTimesRows) * 1000) / 10
        : 0,
    tripsWithoutShape,
    fifoGroupsByService,
    uniqueProfiles: profiles.length,
    footpathEdges,
    isolatedStops,
    validity,
  };

  return { city, shapes, config, stats };
}

export async function writePreparedFiles(
  result: PrepareResult,
  outputDir: string,
  publicMirrorDir?: string
): Promise<{ cityBytes: number; shapesBytes: number; configBytes: number }> {
  await fs.mkdir(outputDir, { recursive: true });

  const cityJson = JSON.stringify(result.city);
  const shapesJson = JSON.stringify(result.shapes);
  const configJson = JSON.stringify(result.config, null, 2);

  await Promise.all([
    fs.writeFile(path.join(outputDir, 'ciudad.json'), cityJson, 'utf8'),
    fs.writeFile(path.join(outputDir, 'trazados.json'), shapesJson, 'utf8'),
    fs.writeFile(path.join(outputDir, 'config.json'), configJson, 'utf8'),
  ]);

  if (publicMirrorDir) {
    await fs.mkdir(publicMirrorDir, { recursive: true });
    await Promise.all([
      fs.writeFile(path.join(publicMirrorDir, 'ciudad.json'), cityJson, 'utf8'),
      fs.writeFile(path.join(publicMirrorDir, 'trazados.json'), shapesJson, 'utf8'),
      fs.writeFile(path.join(publicMirrorDir, 'config.json'), configJson, 'utf8'),
    ]);
  }

  return {
    cityBytes: Buffer.byteLength(cityJson, 'utf8'),
    shapesBytes: Buffer.byteLength(shapesJson, 'utf8'),
    configBytes: Buffer.byteLength(configJson, 'utf8'),
  };
}
