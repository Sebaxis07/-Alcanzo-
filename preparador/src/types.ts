export type ServiceId = 'L' | 'S' | 'D';

export type CityStop = [id: string, name: string, lat: number, lon: number];

export type CityTripTuple = [
  tripId: string,
  service: ServiceId,
  start: number,
  profile: number,
  shape: string,
];

export interface CityPattern {
  routeId: string;
  direction: 0 | 1;
  stops: number[];
  pickup?: number[];
  dropOff?: number[];
  trips: CityTripTuple[];
}

export interface CityRouteMeta {
  name: string;
  color: string;
  headsigns: string[];
}

export interface CityData {
  stops: CityStop[];
  patterns: CityPattern[];
  profiles: number[][];
  footpaths: [to: number, seconds: number][][];
  routes: Record<string, CityRouteMeta>;
  validity: { from: string; to: string };
}

export type ShapesData = Record<string, [lat: number, lon: number][]>;

export interface CityConfig {
  cityId: string;
  cityName: string;
  timezone: string;
  referenceNotice: string;
  validity: { from: string; to: string };
  campus: {
    id: string;
    name: string;
    address: string;
    referencePoint: {
      lat: number;
      lon: number;
      label: string;
      needsFieldConfirmation: boolean;
    };
  };
  fares: {
    effectiveFrom: string;
    electronicPaymentFrom: string;
    transferDiscountConfirmed: boolean;
    adult: number;
    senior: number;
    student: number;
  };
  holidays: Record<string, string[]>;
  parameters: {
    walkMetersPerDegree: number;
    walkSpeedMps: number;
    walkDetourFactor: number;
    originDestRadiusMeters: number;
    transferRadiusMeters: number;
    boardMarginSeconds: number;
    maxBuses: number;
  };
}

export interface GtfsStats {
  routesCount: number;
  stopsCount: number;
  tripsTotal: number;
  tripsByService: Record<ServiceId, number>;
  stopTimesRows: number;
  uniqueStopSequences: number;
  repeatedStopsInTrip: number;
  overtakingPairs: number;
  approximateTimepointPct: number;
  tripsWithoutShape: number;
  fifoGroupsByService: Record<ServiceId, number>;
  uniqueProfiles: number;
  footpathEdges: number;
  isolatedStops: number;
  validity: { from: string; to: string };
}
