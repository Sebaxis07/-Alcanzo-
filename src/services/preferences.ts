import {
  DEFAULT_PREFERENCES,
  type ThemeMode,
  type UserPreferences,
} from '../types/preferences';
import type { AppConfig } from '../types/app';
import type { ActiveSession, PlayerProgress } from '../types/gamification';
import { loadConfig, saveConfig } from './storage';
import { loadProgress, saveProgress } from './gamification';
import { GUEST_OWNER_ID } from './auth';

export const PREFERENCES_KEY = 'micro_preferences_v1';

export function loadPreferences(): UserPreferences {
  try {
    const raw = window.localStorage.getItem(PREFERENCES_KEY);
    if (!raw) return { ...DEFAULT_PREFERENCES };
    const parsed = JSON.parse(raw) as Partial<UserPreferences>;
    return {
      ...DEFAULT_PREFERENCES,
      ...parsed,
    };
  } catch {
    return { ...DEFAULT_PREFERENCES };
  }
}

export function savePreferences(prefs: UserPreferences): void {
  try {
    window.localStorage.setItem(PREFERENCES_KEY, JSON.stringify(prefs));
  } catch {
    // ignore quota errors
  }
}

export function clearPreferences(): void {
  try {
    window.localStorage.removeItem(PREFERENCES_KEY);
  } catch {
    // ignore
  }
}

export function applyThemeToDocument(theme: ThemeMode): void {
  if (typeof document === 'undefined') return;
  const root = document.documentElement;
  const prefersDark =
    typeof window !== 'undefined' &&
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(prefers-color-scheme: dark)').matches;

  const shouldBeDark = theme === 'dark' || (theme === 'auto' && prefersDark);
  root.classList.toggle('dark', shouldBeDark);
}

export async function requestPersistentStorage(): Promise<boolean> {
  try {
    if (
      typeof navigator !== 'undefined' &&
      navigator.storage &&
      typeof navigator.storage.persist === 'function'
    ) {
      return await navigator.storage.persist();
    }
  } catch {
    // ignore unsupported environments
  }
  return false;
}

export interface ProfileBackupPayload {
  app: 'alcanzo';
  version: number;
  exportedAt: string;
  config: AppConfig | null;
  preferences: UserPreferences;
  progress: PlayerProgress;
  accountSummary: { name: string; avatar: string } | null;
}

export function buildBackupPayload(
  session: ActiveSession | null,
  progress: PlayerProgress,
  preferences: UserPreferences
): ProfileBackupPayload {
  return {
    app: 'alcanzo',
    version: 1,
    exportedAt: new Date().toISOString(),
    config: loadConfig(),
    preferences,
    progress,
    accountSummary: session
      ? { name: session.name, avatar: session.avatar }
      : null,
  };
}

export function restoreBackupPayload(
  rawText: string,
  ownerId: string
):
  | {
      ok: true;
      config: AppConfig | null;
      preferences: UserPreferences;
      progress: PlayerProgress;
    }
  | { ok: false; error: string } {
  try {
    const parsed = JSON.parse(rawText) as Partial<ProfileBackupPayload>;
    if (!parsed || parsed.app !== 'alcanzo' || !parsed.progress) {
      return {
        ok: false,
        error: 'El archivo no corresponde a un respaldo válido de ¿Alcanzo?.',
      };
    }

    const nextPrefs: UserPreferences = {
      ...DEFAULT_PREFERENCES,
      ...(parsed.preferences ?? {}),
    };
    savePreferences(nextPrefs);

    const nextProgress: PlayerProgress = {
      ...loadProgress(ownerId || GUEST_OWNER_ID),
      ...parsed.progress,
    };
    saveProgress(ownerId || GUEST_OWNER_ID, nextProgress);

    let nextConfig = loadConfig();
    if (parsed.config && parsed.config.onboardingCompleted) {
      saveConfig(parsed.config);
      nextConfig = parsed.config;
    }

    return {
      ok: true,
      config: nextConfig,
      preferences: nextPrefs,
      progress: nextProgress,
    };
  } catch {
    return {
      ok: false,
      error: 'No se pudo leer el archivo JSON de respaldo.',
    };
  }
}
