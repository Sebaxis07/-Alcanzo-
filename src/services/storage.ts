import type { AppConfig } from '../types/app';
import { getCampusById, getCityById } from '../data/campuses';

export const STORAGE_KEY = 'micro_app_config_v1';

export function loadConfig(): AppConfig | null {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return null;

    const parsed = JSON.parse(raw) as Partial<AppConfig>;
    if (
      !parsed ||
      typeof parsed.cityId !== 'string' ||
      typeof parsed.campusId !== 'string' ||
      !parsed.home ||
      typeof parsed.home.address !== 'string' ||
      typeof parsed.home.lat !== 'number' ||
      typeof parsed.home.lng !== 'number' ||
      Number.isNaN(parsed.home.lat) ||
      Number.isNaN(parsed.home.lng) ||
      parsed.onboardingCompleted !== true
    ) {
      return null;
    }

    const city = getCityById(parsed.cityId);
    const campus = getCampusById(parsed.campusId);
    if (!city || !campus || campus.cityId !== city.id) {
      return null;
    }

    return {
      cityId: parsed.cityId,
      campusId: parsed.campusId,
      home: {
        address: parsed.home.address,
        lat: parsed.home.lat,
        lng: parsed.home.lng,
        source: parsed.home.source ?? 'search',
      },
      onboardingCompleted: true,
      updatedAt: parsed.updatedAt ?? new Date().toISOString(),
    };
  } catch {
    return null;
  }
}

export function saveConfig(config: AppConfig): void {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(config));
  } catch {
    // Ignore quota/storage errors in private contexts
  }
}

export function clearConfig(): void {
  try {
    window.localStorage.removeItem(STORAGE_KEY);
  } catch {
    // Ignore storage errors
  }
}
