import type {
  CityConfig,
  CityData,
  CityPattern,
  CityTripTuple,
  ServiceId,
  ShapesData,
} from '../../preparador/src/types';

export type { CityConfig, CityData, CityPattern, CityTripTuple, ServiceId, ShapesData };

export type Point = {
  lat: number;
  lon: number;
};

export type PassengerType = 'adult' | 'senior' | 'student';

/**
 * Capa opcional de retrasos en segundos por tripId (para futuro GTFS Realtime).
 * Positivo = retraso, negativo = adelanto.
 */
export type DelayMap = Record<string, number>;

export type Query = {
  origin: Point;
  destination: Point;
  date: string; // YYYY-MM-DD
  time: number; // segundos desde 00:00:00
  mode: 'depart' | 'arrive';
  passenger?: PassengerType;
  serviceOverride?: ServiceId;
  delays?: DelayMap;
  walkSpeedMps?: number;
  arriveEarlySeconds?: number;
  maxWalkMeters?: number;
  maxTransfers?: number;
};

export type WalkLeg = {
  kind: 'walk';
  from: Point;
  to: Point;
  seconds: number;
  meters: number;
};

export type BusLeg = {
  kind: 'bus';
  route: string;
  routeId: string;
  routeColor: string;
  headsign: string;
  tripId: string;
  shapeId: string;
  boardStop: string;
  boardStopName: string;
  alightStop: string;
  alightStopName: string;
  departure: number;
  arrival: number;
  stops: string[];
};

export type Leg = WalkLeg | BusLeg;

export type Journey = {
  label: 'fastest' | 'middle' | 'later' | 'walk';
  leaveAt: number;
  arriveAt: number;
  transfers: number;
  walkSeconds: number;
  fare: number;
  legs: Leg[];
  source: 'reference' | 'schedule' | 'realtime';
  nextDay?: boolean;
};

export const DEFAULT_PARAMS = {
  originDestRadiusMeters: 900,
  transferRadiusMeters: 300,
  boardMarginSeconds: 60,
  maxBuses: 3,
} as const;
