import type { PassengerType } from '../../motor/src/types';

export type ArriveEarlyMinutes = 0 | 5 | 10 | 15;
export type WalkPace = 'slow' | 'normal' | 'fast';
export type ThemeMode = 'auto' | 'light' | 'dark';

export interface UserPreferences {
  arriveEarlyMinutes: ArriveEarlyMinutes;
  walkPace: WalkPace;
  fareType: PassengerType;
  theme: ThemeMode;
  keepScreenAwake: boolean;
  soundAlerts: boolean;
  maxWalkMeters: 400 | 600 | 900;
  maxTransfers: 0 | 1 | 2;
}

export const WALK_PACE_MPS: Record<WalkPace, number> = {
  slow: 0.9,
  normal: 1.2,
  fast: 1.5,
};

export const WALK_PACE_LABEL: Record<WalkPace, string> = {
  slow: 'Lento',
  normal: 'Normal',
  fast: 'Rápido',
};

export const FARE_LABEL: Record<PassengerType, string> = {
  adult: 'Adulto ($650)',
  student: 'Estudiante ($210)',
  senior: 'Adulto mayor ($320)',
};

export const THEME_LABEL: Record<ThemeMode, string> = {
  auto: 'Automática',
  light: 'Clara',
  dark: 'Oscura',
};

export const DEFAULT_PREFERENCES: UserPreferences = {
  arriveEarlyMinutes: 5,
  walkPace: 'normal',
  fareType: 'student',
  theme: 'auto',
  keepScreenAwake: true,
  soundAlerts: true,
  maxWalkMeters: 900,
  maxTransfers: 2,
};
