import { beforeEach, describe, expect, it } from 'vitest';
import {
  claimMissionReward,
  createEmptyProgress,
  getLevelInfo,
  getMissionViews,
  loadProgress,
  recordAppEvent,
  recordCompletedTrip,
  saveProgress,
} from '../services/gamification';
import {
  getActiveSession,
  GUEST_OWNER_ID,
  loginAccount,
  logoutAccount,
  registerAccount,
} from '../services/auth';
import type { Journey } from '../../motor/src/types';

function makeSampleJourney(overrides?: Partial<Journey>): Journey {
  return {
    label: 'fastest',
    leaveAt: 7 * 3600 + 30 * 60,
    arriveAt: 8 * 3600 + 15 * 60, // 08:15 (antes de 08:30)
    transfers: 0,
    walkSeconds: 450,
    fare: 210,
    source: 'reference',
    legs: [
      {
        kind: 'walk',
        from: { lat: -23.6, lon: -70.4 },
        to: { lat: -23.598, lon: -70.4 },
        seconds: 350,
        meters: 420,
      },
      {
        kind: 'bus',
        route: '119',
        routeId: '355',
        routeColor: '#D61F2C',
        headsign: 'Norte',
        tripId: 'T1',
        shapeId: 'SH1',
        boardStop: '23-5-SN',
        boardStopName: 'Paradero 1',
        alightStop: '11-5-SN',
        alightStopName: 'INACAP',
        departure: 7 * 3600 + 40 * 60,
        arrival: 8 * 3600 + 10 * 60,
        stops: ['23-5-SN', '11-5-SN'],
      },
      {
        kind: 'walk',
        from: { lat: -23.56, lon: -70.399 },
        to: { lat: -23.55977, lon: -70.39928 },
        seconds: 100,
        meters: 90,
      },
    ],
    ...overrides,
  };
}

describe('Sistema de Gamificación (niveles, XP, racha y misiones)', () => {
  it('calcula niveles y progresión correctamente', () => {
    expect(getLevelInfo(0).level).toBe(1);
    expect(getLevelInfo(199).level).toBe(1);
    expect(getLevelInfo(200).level).toBe(2);
    expect(getLevelInfo(6500).level).toBe(10);
    expect(getLevelInfo(6500).progressPct).toBe(100);
  });

  it('otorga XP con bonos (puntualidad, línea nueva, caminata) y actualiza misiones + cobro idempotente', () => {
    let p = createEmptyProgress('2026-11-30');
    const { nextProgress, summary } = recordCompletedTrip(p, {
      journey: makeSampleJourney(),
      direction: 'to-campus',
      dateStr: '2026-11-30',
      wasOnTimeTarget: true,
    });

    // Base 100 + Puntualidad 25 + Línea nueva (119) 20 + Caminata (510 m >= 400 m) 15 = 160 XP
    expect(summary.totalXp).toBe(160);
    expect(nextProgress.streakDays).toBe(1);
    expect(nextProgress.linesUsed).toEqual(['119']);

    // Misiones diarias completadas: Madrugador (< 08:30) y Paso firme (>= 500 m)
    const views = getMissionViews(nextProgress, '2026-11-30');
    expect(views.claimableCount).toBe(2);

    // Cobrar Madrugador (+60 XP) sube de 160 -> 220 XP (Nivel 2!)
    const claim1 = claimMissionReward(nextProgress, 'daily_earlybird', '2026-11-30');
    expect(claim1.xpAdded).toBe(60);
    expect(getLevelInfo(claim1.nextProgress.xp).level).toBe(2);

    // Cobrar la misma misión una segunda vez no da XP extra (idempotente)
    const claim2 = claimMissionReward(claim1.nextProgress, 'daily_earlybird', '2026-11-30');
    expect(claim2.xpAdded).toBe(0);
  });

  it('desbloquea medalla al reclamar misión secundaria (Modo Offline)', () => {
    let p = createEmptyProgress('2026-11-30');
    p = recordAppEvent(p, 'offline_plan', '2026-11-30');
    const claim = claimMissionReward(p, 'side_offline', '2026-11-30');
    expect(claim.xpAdded).toBe(75);
    expect(claim.badgeUnlocked).toBe('offline_pro');
    expect(claim.nextProgress.unlockedBadges).toContain('offline_pro');
  });
});

describe('Cuentas locales (registro, login, cierre de sesión y migración de invitado)', () => {
  beforeEach(() => {
    window.localStorage.clear();
  });

  it('registra cuenta, migra XP de invitado, cierra sesión y permite volver a entrar', async () => {
    // Acumular progreso como invitado
    const guest = { ...createEmptyProgress('2026-11-30'), xp: 240, totalTrips: 2 };
    saveProgress(GUEST_OWNER_ID, guest);

    const reg = await registerAccount({
      name: 'Seba',
      email: 'seba@inacapmail.cl',
      password: 'mi-clave-segura',
      avatar: 'bolt',
    });
    expect(reg.ok).toBe(true);
    if (!reg.ok) return;

    // Progreso heredado a la cuenta nueva
    const migrated = loadProgress(reg.session.userId);
    expect(migrated.xp).toBe(240);
    expect(migrated.totalTrips).toBe(2);

    // Cerrar sesión y volver a iniciar sesión
    logoutAccount();
    expect(getActiveSession()).toBeNull();

    const wrong = await loginAccount({
      email: 'seba@inacapmail.cl',
      password: 'otra',
    });
    expect(wrong.ok).toBe(false);

    const okLogin = await loginAccount({
      email: 'seba@inacapmail.cl',
      password: 'mi-clave-segura',
    });
    expect(okLogin.ok).toBe(true);
    expect(getActiveSession()?.name).toBe('Seba');
  });
});
