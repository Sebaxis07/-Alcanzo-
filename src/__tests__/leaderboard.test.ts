import { beforeEach, describe, expect, it } from 'vitest';
import {
  buildLeaderboard,
  buildTransportStats,
  type LeaderboardCategory,
} from '../services/leaderboard';
import { createEmptyProgress, saveProgress } from '../services/gamification';
import { registerAccount } from '../services/auth';

describe('Leaderboard multi-categoría y estadísticas de transporte', () => {
  beforeEach(() => {
    window.localStorage.clear();
  });

  it('ordena correctamente en todas las categorías y calcula gapToNext', () => {
    const myProgress = {
      ...createEmptyProgress('2026-11-29'),
      xp: 400,
      streakDays: 6,
      totalTrips: 5,
      totalWalkMeters: 4500,
      linesUsed: ['119', '102', '107', '111', 'E01'],
    };

    const categories: LeaderboardCategory[] = [
      'xp',
      'streak',
      'trips',
      'walk',
      'lines',
    ];

    for (const cat of categories) {
      const res = buildLeaderboard({
        activeSession: {
          userId: 'u1',
          name: 'Sebaxis',
          email: 'seba@test.cl',
          avatar: 'bolt',
        },
        activeProgress: myProgress,
        category: cat,
        scope: 'league',
      });

      // Verificar orden descendente por metricValue
      for (let i = 1; i < res.entries.length; i++) {
        expect(res.entries[i - 1].metricValue).toBeGreaterThanOrEqual(
          res.entries[i].metricValue
        );
      }

      expect(res.currentUser).not.toBeNull();
      if (cat === 'lines') {
        // 5 líneas supera a todos los rivales de práctica (máx 4) -> puesto #1
        expect(res.currentUser!.position).toBe(1);
        expect(res.gapToNext).toBeNull();
      } else {
        expect(res.gapToNext).not.toBeNull();
      }
    }
  });

  it('en scope local muestra solo cuentas reales del dispositivo (isDemo = false)', async () => {
    const r1 = await registerAccount({
      name: 'Ana',
      email: 'ana@test.cl',
      password: '1234',
      avatar: 'star',
    });
    const r2 = await registerAccount({
      name: 'Seba',
      email: 'seba@test.cl',
      password: '1234',
      avatar: 'bolt',
    });
    expect(r1.ok && r2.ok).toBe(true);
    if (!r1.ok || !r2.ok) return;

    saveProgress(r1.session.userId, { ...createEmptyProgress(), xp: 350 });
    const sebaProg = { ...createEmptyProgress(), xp: 520 };
    saveProgress(r2.session.userId, sebaProg);

    const board = buildLeaderboard({
      activeSession: r2.session,
      activeProgress: sebaProg,
      category: 'xp',
      scope: 'local',
    });

    expect(board.entries).toHaveLength(2);
    expect(board.entries.every((e) => e.isDemo === false)).toBe(true);
    expect(board.entries[0].name).toBe('Seba');
    expect(board.entries[1].name).toBe('Ana');
  });

  it('calcula correctamente las líneas más usadas y modalidad de viaje', () => {
    const progress = {
      ...createEmptyProgress('2026-11-29'),
      history: [
        {
          id: '1',
          date: '2026-11-29',
          timestamp: '2026-11-29T08:00:00',
          direction: 'to-campus' as const,
          routes: ['119'],
          transfers: 0,
          walkMeters: 300,
          fare: 210,
          xpEarned: 120,
        },
        {
          id: '2',
          date: '2026-11-29',
          timestamp: '2026-11-29T15:30:00',
          direction: 'to-home' as const,
          routes: ['119', '102'],
          transfers: 1,
          walkMeters: 420,
          fare: 420,
          xpEarned: 135,
        },
        {
          id: '3',
          date: '2026-11-29',
          timestamp: '2026-11-29T20:15:00',
          direction: 'to-home' as const,
          routes: [],
          transfers: 0,
          walkMeters: 700,
          fare: 0,
          xpEarned: 115,
        },
      ],
    };

    const stats = buildTransportStats({
      activeProgress: progress,
      scope: 'local',
    });

    expect(stats.isDemoData).toBe(false);
    expect(stats.totalTrips).toBe(3);
    expect(stats.directTrips).toBe(1);
    expect(stats.transferTrips).toBe(1);
    expect(stats.walkOnlyTrips).toBe(1);
    expect(stats.favoriteLine).toBe('119');
    expect(stats.lines[0].route).toBe('119');
    expect(stats.lines[0].count).toBe(2);
    expect(stats.timeSlots).toEqual({ morning: 1, afternoon: 1, evening: 1 });
  });
});
