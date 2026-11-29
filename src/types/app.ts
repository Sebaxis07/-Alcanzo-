export interface Coordinates {
  lat: number;
  lng: number;
}

export interface City {
  id: string;
  name: string;
  zone: 'Norte' | 'Región Metropolitana' | 'Centro Sur' | 'Sur y Austral';
  order: number;
  hasBusData: boolean;
  center: Coordinates;
}

export interface Campus {
  id: string;
  cityId: string;
  name: string;
  address: string;
  coords: Coordinates;
}

export interface HomeLocation {
  address: string;
  lat: number;
  lng: number;
  source: 'gps' | 'search' | 'pin';
}

export interface AppConfig {
  cityId: string;
  campusId: string;
  home: HomeLocation;
  onboardingCompleted: boolean;
  updatedAt: string;
}

export type NavTab = 'home' | 'trip' | 'buses' | 'profile';

export type TripDirection = 'to-campus' | 'to-home';

export interface AddressSuggestion {
  id: string;
  label: string;
  secondary: string;
  lat: number;
  lng: number;
}
