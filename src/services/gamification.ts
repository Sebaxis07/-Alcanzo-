import type { BusLeg, Journey } from '../../motor/src/types';
import type { TripDirection } from '../types/app';
import type {
  BadgeId,
  DailyCounters,
  LevelInfo,
  MissionDefinition,
  MissionProgressView,
  PlayerProgress,
  TripRewardBonus,
  TripRewardSummary,
} from '../types/gamification';

const PROGRESS_PREFIX = 'micro_progress_v1_';

export const LEVELS: Array<{ level: number; minXp: number; rank: string }> = [
  { level: 1, minXp: 0, rank: 'Pasajero Novato' },
  { level: 2, minXp: 200, rank: 'Viajero Urbano' },
  { level: 3, minXp: 500, rank: 'Navegante de Paradero' },
  { level: 4, minXp: 900, rank: 'Experto en Trasbordos' },
  { level: 5, minXp: 1400, rank: 'Piloto de la 119' },
  { level: 6, minXp: 2000, rank: 'Maestro del Recorrido' },
  { level: 7, minXp: 2800, rank: 'Estratega Puntual' },
  { level: 8, minXp: 3800, rank: 'Leyenda de Antofagasta' },
  { level: 9, minXp: 5000, rank: 'Capitán de Ruta' },
  { level: 10, minXp: 6500, rank: 'Inmortal del Transporte' },
];

export const DAILY_MISSIONS: MissionDefinition[] = [
  {
    id: 'daily_roundtrip',
    kind: 'daily',
    title: 'Ida y vuelta completa',
    description: 'Completa 1 viaje a la sede y 1 de vuelta a casa hoy',
    target: 2,
    xpReward: 80,
  },
  {
    id: 'daily_earlybird',
    kind: 'daily',
    title: 'Madrugador',
    description: 'Completa un viaje con llegada antes de las 08:30',
    target: 1,
    xpReward: 60,
  },
  {
    id: 'daily_walk500',
    kind: 'daily',
    title: 'Paso firme',
    description: 'Acumula 500 m caminando en tus viajes de hoy',
    target: 500,
    xpReward: 50,
  },
  {
    id: 'daily_stops',
    kind: 'daily',
    title: 'Radar de paraderos',
    description: 'Revisa los paraderos cercanos en la sección Micros',
    target: 1,
    xpReward: 30,
  },
];

export const SIDE_MISSIONS: MissionDefinition[] = [
  {
    id: 'side_lines_3',
    kind: 'side',
    title: 'Coleccionista de Líneas',
    description: 'Viaja en 3 líneas distintas de Antofagasta (ej. 119, 102, 107)',
    target: 3,
    xpReward: 150,
    badgeId: 'collector_lines',
  },
  {
    id: 'side_transfer',
    kind: 'side',
    title: 'Rey del Trasbordo',
    description: 'Completa un viaje con trasbordo siguiendo la guía',
    target: 1,
    xpReward: 120,
    badgeId: 'transfer_king',
  },
  {
    id: 'side_streak_5',
    kind: 'side',
    title: 'Semana Perfecta',
    description: 'Alcanza una racha de 5 días viajando en micro',
    target: 5,
    xpReward: 250,
    badgeId: 'perfect_week',
  },
  {
    id: 'side_offline',
    kind: 'side',
    title: 'Explorador Offline',
    description: 'Calcula una ruta en micro estando sin internet',
    target: 1,
    xpReward: 75,
    badgeId: 'offline_pro',
  },
  {
    id: 'side_veteran_10',
    kind: 'side',
    title: 'Veterano de Ruta',
    description: 'Completa 10 viajes guiados en total',
    target: 10,
    xpReward: 300,
    badgeId: 'route_veteran',
  },
];

export const BADGE_META: Record<
  BadgeId,
  { title: string; subtitle: string }
> = {
  collector_lines: {
    title: 'Coleccionista',
    subtitle: '3 líneas distintas',
  },
  transfer_king: {
    title: 'Rey Trasbordo',
    subtitle: 'Trasbordo guiado',
  },
  perfect_week: {
    title: 'Semana Perfecta',
    subtitle: 'Racha de 5 días',
  },
  offline_pro: {
    title: 'Modo Offline',
    subtitle: 'Ruta sin red',
  },
  route_veteran: {
    title: 'Veterano',
    subtitle: '10 viajes listos',
  },
};

export function todayDateString(date = new Date()): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function createEmptyDaily(dateStr = todayDateString()): DailyCounters {
  return {
    date: dateStr,
    toCampusCount: 0,
    toHomeCount: 0,
    earlyArrivalCount: 0,
    walkMeters: 0,
    checkedStops: false,
    claimedIds: [],
  };
}

export function createEmptyProgress(dateStr = todayDateString()): PlayerProgress {
  return {
    xp: 0,
    streakDays: 0,
    lastTripDate: null,
    totalTrips: 0,
    totalWalkMeters: 0,
    linesUsed: [],
    transferTrips: 0,
    offlinePlans: 0,
    claimedSideMissions: [],
    unlockedBadges: [],
    daily: createEmptyDaily(dateStr),
    history: [],
  };
}

export function ensureDailyDate(
  progress: PlayerProgress,
  dateStr = todayDateString()
): PlayerProgress {
  if (progress.daily.date === dateStr) return progress;
  return {
    ...progress,
    daily: createEmptyDaily(dateStr),
  };
}

export function getLevelInfo(xp: number): LevelInfo {
  const safeXp = Math.max(0, Math.floor(xp));
  let current = LEVELS[0];
  let next: (typeof LEVELS)[number] | null = LEVELS[1] ?? null;

  for (let i = 0; i < LEVELS.length; i++) {
    if (safeXp >= LEVELS[i].minXp) {
      current = LEVELS[i];
      next = LEVELS[i + 1] ?? null;
    }
  }

  if (!next) {
    return {
      level: current.level,
      rank: current.rank,
      currentXp: safeXp,
      levelMinXp: current.minXp,
      nextLevelXp: null,
      progressPct: 100,
      xpToNext: 0,
    };
  }

  const span = next.minXp - current.minXp;
  const gained = safeXp - current.minXp;
  const progressPct = Math.min(100, Math.max(0, Math.round((gained / span) * 100)));

  return {
    level: current.level,
    rank: current.rank,
    currentXp: safeXp,
    levelMinXp: current.minXp,
    nextLevelXp: next.minXp,
    progressPct,
    xpToNext: next.minXp - safeXp,
  };
}

export function getStreakMultiplier(streakDays: number): number {
  if (streakDays >= 7) return 1.5;
  if (streakDays >= 4) return 1.25;
  if (streakDays >= 2) return 1.1;
  return 1;
}

function diffCalendarDays(fromYmd: string, toYmd: string): number {
  const [y1, m1, d1] = fromYmd.split('-').map(Number);
  const [y2, m2, d2] = toYmd.split('-').map(Number);
  const t1 = Date.UTC(y1, (m1 || 1) - 1, d1 || 1);
  const t2 = Date.UTC(y2, (m2 || 1) - 1, d2 || 1);
  return Math.round((t2 - t1) / 86_400_000);
}

export function getMissionViews(
  rawProgress: PlayerProgress,
  dateStr = todayDateString()
): { daily: MissionProgressView[]; side: MissionProgressView[]; claimableCount: number } {
  const p = ensureDailyDate(rawProgress, dateStr);

  const dailyCurrent = (id: string): number => {
    switch (id) {
      case 'daily_roundtrip':
        return (p.daily.toCampusCount > 0 ? 1 : 0) + (p.daily.toHomeCount > 0 ? 1 : 0);
      case 'daily_earlybird':
        return p.daily.earlyArrivalCount;
      case 'daily_walk500':
        return p.daily.walkMeters;
      case 'daily_stops':
        return p.daily.checkedStops ? 1 : 0;
      default:
        return 0;
    }
  };

  const sideCurrent = (id: string): number => {
    switch (id) {
      case 'side_lines_3':
        return p.linesUsed.length;
      case 'side_transfer':
        return p.transferTrips;
      case 'side_streak_5':
        return p.streakDays;
      case 'side_offline':
        return p.offlinePlans;
      case 'side_veteran_10':
        return p.totalTrips;
      default:
        return 0;
    }
  };

  const daily: MissionProgressView[] = DAILY_MISSIONS.map((def) => {
    const current = Math.min(def.target, dailyCurrent(def.id));
    const claimed = p.daily.claimedIds.includes(def.id);
    return {
      definition: def,
      current,
      completed: current >= def.target,
      claimed,
    };
  });

  const side: MissionProgressView[] = SIDE_MISSIONS.map((def) => {
    const current = Math.min(def.target, sideCurrent(def.id));
    const claimed = p.claimedSideMissions.includes(def.id);
    return {
      definition: def,
      current,
      completed: current >= def.target,
      claimed,
    };
  });

  const claimableCount = [...daily, ...side].filter(
    (m) => m.completed && !m.claimed
  ).length;

  return { daily, side, claimableCount };
}

export function recordCompletedTrip(
  rawProgress: PlayerProgress,
  params: {
    journey: Journey;
    direction: TripDirection;
    dateStr?: string;
    wasOnTimeTarget?: boolean;
  }
): { nextProgress: PlayerProgress; summary: TripRewardSummary } {
  const dateStr = params.dateStr ?? todayDateString();
  const prev = ensureDailyDate(rawProgress, dateStr);
  const beforeViews = getMissionViews(prev, dateStr);
  const beforeCompletedIds = new Set(
    [...beforeViews.daily, ...beforeViews.side]
      .filter((m) => m.completed)
      .map((m) => m.definition.id)
  );

  const busLegs = params.journey.legs.filter(
    (l): l is BusLeg => l.kind === 'bus'
  );
  const routes = Array.from(new Set(busLegs.map((l) => l.route)));
  const walkMeters = params.journey.legs
    .filter((l) => l.kind === 'walk')
    .reduce((acc, l) => acc + l.meters, 0);

  // Actualizar racha
  let nextStreak = prev.streakDays;
  if (!prev.lastTripDate) {
    nextStreak = 1;
  } else {
    const gap = diffCalendarDays(prev.lastTripDate, dateStr);
    if (gap === 0) {
      nextStreak = Math.max(1, prev.streakDays);
    } else if (gap === 1) {
      nextStreak = prev.streakDays + 1;
    } else if (gap > 1) {
      nextStreak = 1;
    }
  }

  // Calcular bonos
  const baseXp = 100;
  const bonuses: TripRewardBonus[] = [];

  if (params.wasOnTimeTarget) {
    bonuses.push({ label: 'Bono puntualidad', xp: 25 });
  }

  const knownLines = new Set(prev.linesUsed);
  const newLines = routes.filter((r) => !knownLines.has(r));
  if (newLines.length > 0) {
    bonuses.push({
      label: `Línea nueva (${newLines.join(', ')})`,
      xp: 20 * newLines.length,
    });
  }

  if (walkMeters >= 400) {
    bonuses.push({ label: 'Caminata saludable', xp: 15 });
  }

  const subtotal = baseXp + bonuses.reduce((sum, b) => sum + b.xp, 0);
  const streakMultiplier = getStreakMultiplier(nextStreak);
  const totalXp = Math.round(subtotal * streakMultiplier);

  const prevLevel = getLevelInfo(prev.xp).level;
  const nextXp = prev.xp + totalXp;
  const nextLevelInfo = getLevelInfo(nextXp);

  const updatedLines = Array.from(new Set([...prev.linesUsed, ...routes]));
  const isEarlyArrival = params.journey.arriveAt <= 8 * 3600 + 30 * 60;

  const nextDaily: DailyCounters = {
    ...prev.daily,
    toCampusCount:
      prev.daily.toCampusCount + (params.direction === 'to-campus' ? 1 : 0),
    toHomeCount:
      prev.daily.toHomeCount + (params.direction === 'to-home' ? 1 : 0),
    earlyArrivalCount: prev.daily.earlyArrivalCount + (isEarlyArrival ? 1 : 0),
    walkMeters: prev.daily.walkMeters + walkMeters,
  };

  const record = {
    id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    date: dateStr,
    timestamp: new Date().toISOString(),
    direction: params.direction,
    routes,
    transfers: params.journey.transfers,
    walkMeters,
    fare: params.journey.fare,
    xpEarned: totalXp,
  };

  const nextProgress: PlayerProgress = {
    ...prev,
    xp: nextXp,
    streakDays: nextStreak,
    lastTripDate: dateStr,
    totalTrips: prev.totalTrips + 1,
    totalWalkMeters: prev.totalWalkMeters + walkMeters,
    linesUsed: updatedLines,
    transferTrips:
      prev.transferTrips + (params.journey.transfers > 0 ? 1 : 0),
    daily: nextDaily,
    history: [record, ...prev.history].slice(0, 20),
  };

  const afterViews = getMissionViews(nextProgress, dateStr);
  const newlyCompletedMissions = [...afterViews.daily, ...afterViews.side]
    .filter((m) => m.completed && !beforeCompletedIds.has(m.definition.id))
    .map((m) => m.definition.title);

  return {
    nextProgress,
    summary: {
      baseXp,
      bonuses,
      streakMultiplier,
      totalXp,
      previousLevel: prevLevel,
      newLevel: nextLevelInfo.level,
      leveledUp: nextLevelInfo.level > prevLevel,
      newRank: nextLevelInfo.rank,
      newLines,
      newlyCompletedMissions,
    },
  };
}

export function recordAppEvent(
  rawProgress: PlayerProgress,
  event: 'checked_stops' | 'offline_plan',
  dateStr = todayDateString()
): PlayerProgress {
  const prev = ensureDailyDate(rawProgress, dateStr);
  if (event === 'checked_stops') {
    if (prev.daily.checkedStops) return prev;
    return {
      ...prev,
      daily: {
        ...prev.daily,
        checkedStops: true,
      },
    };
  }

  return {
    ...prev,
    offlinePlans: prev.offlinePlans + 1,
  };
}

export function claimMissionReward(
  rawProgress: PlayerProgress,
  missionId: string,
  dateStr = todayDateString()
): { nextProgress: PlayerProgress; xpAdded: number; badgeUnlocked?: BadgeId } {
  const prev = ensureDailyDate(rawProgress, dateStr);
  const views = getMissionViews(prev, dateStr);
  const target = [...views.daily, ...views.side].find(
    (m) => m.definition.id === missionId
  );

  if (!target || !target.completed || target.claimed) {
    return { nextProgress: prev, xpAdded: 0 };
  }

  const def = target.definition;
  const nextXp = prev.xp + def.xpReward;

  if (def.kind === 'daily') {
    return {
      nextProgress: {
        ...prev,
        xp: nextXp,
        daily: {
          ...prev.daily,
          claimedIds: [...prev.daily.claimedIds, def.id],
        },
      },
      xpAdded: def.xpReward,
    };
  }

  const nextBadges =
    def.badgeId && !prev.unlockedBadges.includes(def.badgeId)
      ? [...prev.unlockedBadges, def.badgeId]
      : prev.unlockedBadges;

  return {
    nextProgress: {
      ...prev,
      xp: nextXp,
      claimedSideMissions: [...prev.claimedSideMissions, def.id],
      unlockedBadges: nextBadges,
    },
    xpAdded: def.xpReward,
    badgeUnlocked: def.badgeId,
  };
}

export function loadProgress(ownerId: string): PlayerProgress {
  try {
    const raw = window.localStorage.getItem(`${PROGRESS_PREFIX}${ownerId}`);
    if (!raw) return createEmptyProgress();
    const parsed = JSON.parse(raw) as Partial<PlayerProgress>;
    return ensureDailyDate({
      ...createEmptyProgress(),
      ...parsed,
      daily: {
        ...createEmptyDaily(),
        ...(parsed.daily ?? {}),
      },
    });
  } catch {
    return createEmptyProgress();
  }
}

export function saveProgress(ownerId: string, progress: PlayerProgress): void {
  try {
    window.localStorage.setItem(
      `${PROGRESS_PREFIX}${ownerId}`,
      JSON.stringify(progress)
    );
  } catch {
    // ignore quota errors
  }
}
