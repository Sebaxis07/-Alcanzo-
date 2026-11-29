import type {
  ActiveSession,
  AvatarId,
  PlayerProgress,
} from '../types/gamification';
import { listLocalAccounts } from './auth';
import { getLevelInfo, loadProgress } from './gamification';

export type LeaderboardCategory = 'xp' | 'streak' | 'trips' | 'walk' | 'lines';
export type LeaderboardScope = 'league' | 'local';

export interface LeaderboardEntry {
  id: string;
  name: string;
  avatar: AvatarId;
  xp: number;
  level: number;
  rankTitle: string;
  streakDays: number;
  totalTrips: number;
  walkMeters: number;
  linesCount: number;
  favoriteLine: string | null;
  isCurrentUser: boolean;
  isDemo: boolean;
  position: number;
  metricValue: number;
  metricLabel: string;
}

export interface LeaderboardResult {
  entries: LeaderboardEntry[];
  currentUser: LeaderboardEntry | null;
  gapToNext: {
    targetName: string;
    targetPosition: number;
    diffLabel: string;
  } | null;
}

export interface LineUsageStat {
  route: string;
  color: string;
  count: number;
  pct: number;
}

export interface TransportStats {
  totalTrips: number;
  directTrips: number;
  transferTrips: number;
  walkOnlyTrips: number;
  favoriteLine: string | null;
  lines: LineUsageStat[];
  timeSlots: {
    morning: number; // < 12:00
    afternoon: number; // 12:00 - 18:59
    evening: number; // >= 19:00
  };
  isDemoData: boolean;
}

// Colores oficiales de líneas reales del GTFS de Antofagasta
const ROUTE_COLORS: Record<string, string> = {
  '119': '#D61F2C',
  '102': '#005BAA',
  '107': '#0E7C7B',
  '111': '#B45309',
  '103': '#6D28D9',
  '104': '#1D4ED8',
  '108': '#047857',
  '114': '#BE185D',
  '121': '#0369A1',
  '129': '#4338CA',
  E01: '#16A34A',
};

interface DemoRival {
  id: string;
  name: string;
  avatar: AvatarId;
  xp: number;
  streakDays: number;
  totalTrips: number;
  walkMeters: number;
  linesUsed: string[];
  favoriteLine: string;
}

const PRACTICE_RIVALS: DemoRival[] = [
  {
    id: 'demo_camila',
    name: 'Camila R.',
    avatar: 'star',
    xp: 1120,
    streakDays: 8,
    totalTrips: 14,
    walkMeters: 6400,
    linesUsed: ['119', '102', '107', 'E01'],
    favoriteLine: '119',
  },
  {
    id: 'demo_matias',
    name: 'Matías V.',
    avatar: 'compass',
    xp: 840,
    streakDays: 5,
    totalTrips: 11,
    walkMeters: 5200,
    linesUsed: ['102', '107', '119'],
    favoriteLine: '102',
  },
  {
    id: 'demo_vale',
    name: 'Valentina M.',
    avatar: 'bolt',
    xp: 560,
    streakDays: 4,
    totalTrips: 7,
    walkMeters: 3900,
    linesUsed: ['119', '111'],
    favoriteLine: '119',
  },
  {
    id: 'demo_diego',
    name: 'Diego P.',
    avatar: 'shield',
    xp: 310,
    streakDays: 3,
    totalTrips: 4,
    walkMeters: 2100,
    linesUsed: ['107', 'E01'],
    favoriteLine: '107',
  },
  {
    id: 'demo_sofia',
    name: 'Sofía G.',
    avatar: 'owl',
    xp: 165,
    streakDays: 2,
    totalTrips: 2,
    walkMeters: 1150,
    linesUsed: ['111'],
    favoriteLine: '111',
  },
  {
    id: 'demo_benja',
    name: 'Benja L.',
    avatar: 'bus',
    xp: 90,
    streakDays: 1,
    totalTrips: 1,
    walkMeters: 620,
    linesUsed: ['119'],
    favoriteLine: '119',
  },
];

function getMetric(
  entry: Omit<LeaderboardEntry, 'position' | 'metricValue' | 'metricLabel'>,
  category: LeaderboardCategory
): { value: number; label: string } {
  switch (category) {
    case 'xp':
      return {
        value: entry.xp,
        label: `${entry.xp.toLocaleString('es-CL')} XP`,
      };
    case 'streak':
      return {
        value: entry.streakDays,
        label: `${entry.streakDays} día${entry.streakDays === 1 ? '' : 's'}`,
      };
    case 'trips':
      return {
        value: entry.totalTrips,
        label: `${entry.totalTrips} viaje${entry.totalTrips === 1 ? '' : 's'}`,
      };
    case 'walk':
      return {
        value: entry.walkMeters,
        label: `${(entry.walkMeters / 1000).toFixed(1)} km`,
      };
    case 'lines':
      return {
        value: entry.linesCount,
        label: `${entry.linesCount} línea${entry.linesCount === 1 ? '' : 's'}`,
      };
  }
}

function formatDiff(
  diff: number,
  category: LeaderboardCategory
): string {
  const needed = Math.max(1, diff);
  switch (category) {
    case 'xp':
      return `${needed.toLocaleString('es-CL')} XP`;
    case 'streak':
      return `${needed} día${needed === 1 ? '' : 's'} de racha`;
    case 'trips':
      return `${needed} viaje${needed === 1 ? '' : 's'}`;
    case 'walk':
      return needed >= 1000
        ? `${(needed / 1000).toFixed(1)} km`
        : `${Math.round(needed)} m`;
    case 'lines':
      return `${needed} línea${needed === 1 ? '' : 's'} nueva${needed === 1 ? '' : 's'}`;
  }
}

function favoriteLineFromProgress(p: PlayerProgress): string | null {
  if (p.history.length === 0) return p.linesUsed[0] ?? null;
  const counts = new Map<string, number>();
  for (const h of p.history) {
    for (const r of h.routes) {
      counts.set(r, (counts.get(r) ?? 0) + 1);
    }
  }
  let best: string | null = null;
  let bestCount = 0;
  for (const [r, c] of counts.entries()) {
    if (c > bestCount) {
      best = r;
      bestCount = c;
    }
  }
  return best;
}

export function buildLeaderboard(params: {
  activeSession: ActiveSession | null;
  activeProgress: PlayerProgress;
  category: LeaderboardCategory;
  scope: LeaderboardScope;
}): LeaderboardResult {
  const { activeSession, activeProgress, category, scope } = params;

  const rawEntries: Array<
    Omit<LeaderboardEntry, 'position' | 'metricValue' | 'metricLabel'>
  > = [];

  const localAccounts = listLocalAccounts();
  const seenIds = new Set<string>();

  for (const acc of localAccounts) {
    const isCurrent = activeSession?.userId === acc.id;
    const prog = isCurrent ? activeProgress : loadProgress(acc.id);
    const lvl = getLevelInfo(prog.xp);
    seenIds.add(acc.id);
    rawEntries.push({
      id: acc.id,
      name: acc.name,
      avatar: acc.avatar,
      xp: prog.xp,
      level: lvl.level,
      rankTitle: lvl.rank,
      streakDays: prog.streakDays,
      totalTrips: prog.totalTrips,
      walkMeters: prog.totalWalkMeters,
      linesCount: prog.linesUsed.length,
      favoriteLine: favoriteLineFromProgress(prog),
      isCurrentUser: isCurrent,
      isDemo: false,
    });
  }

  // Si es invitado (sin cuenta activa), incluirlo como jugador actual
  if (!activeSession) {
    const lvl = getLevelInfo(activeProgress.xp);
    rawEntries.push({
      id: 'guest',
      name: 'Tú (Invitado)',
      avatar: 'bus',
      xp: activeProgress.xp,
      level: lvl.level,
      rankTitle: lvl.rank,
      streakDays: activeProgress.streakDays,
      totalTrips: activeProgress.totalTrips,
      walkMeters: activeProgress.totalWalkMeters,
      linesCount: activeProgress.linesUsed.length,
      favoriteLine: favoriteLineFromProgress(activeProgress),
      isCurrentUser: true,
      isDemo: false,
    });
  } else if (!seenIds.has(activeSession.userId)) {
    const lvl = getLevelInfo(activeProgress.xp);
    rawEntries.push({
      id: activeSession.userId,
      name: activeSession.name,
      avatar: activeSession.avatar,
      xp: activeProgress.xp,
      level: lvl.level,
      rankTitle: lvl.rank,
      streakDays: activeProgress.streakDays,
      totalTrips: activeProgress.totalTrips,
      walkMeters: activeProgress.totalWalkMeters,
      linesCount: activeProgress.linesUsed.length,
      favoriteLine: favoriteLineFromProgress(activeProgress),
      isCurrentUser: true,
      isDemo: false,
    });
  }

  if (scope === 'league') {
    for (const r of PRACTICE_RIVALS) {
      const lvl = getLevelInfo(r.xp);
      rawEntries.push({
        id: r.id,
        name: r.name,
        avatar: r.avatar,
        xp: r.xp,
        level: lvl.level,
        rankTitle: lvl.rank,
        streakDays: r.streakDays,
        totalTrips: r.totalTrips,
        walkMeters: r.walkMeters,
        linesCount: r.linesUsed.length,
        favoriteLine: r.favoriteLine,
        isCurrentUser: false,
        isDemo: true,
      });
    }
  }

  const withMetrics = rawEntries.map((item) => {
    const m = getMetric(item, category);
    return {
      ...item,
      metricValue: m.value,
      metricLabel: m.label,
      position: 0,
    };
  });

  withMetrics.sort((a, b) => {
    if (b.metricValue !== a.metricValue) return b.metricValue - a.metricValue;
    if (b.xp !== a.xp) return b.xp - a.xp;
    if (a.isCurrentUser !== b.isCurrentUser) return a.isCurrentUser ? -1 : 1;
    return a.name.localeCompare(b.name, 'es');
  });

  const entries: LeaderboardEntry[] = withMetrics.map((e, idx) => ({
    ...e,
    position: idx + 1,
  }));

  const currentIdx = entries.findIndex((e) => e.isCurrentUser);
  const currentUser = currentIdx >= 0 ? entries[currentIdx] : null;
  let gapToNext: LeaderboardResult['gapToNext'] = null;

  if (currentUser && currentIdx > 0) {
    const above = entries[currentIdx - 1];
    const diff = above.metricValue - currentUser.metricValue + 1;
    gapToNext = {
      targetName: above.name,
      targetPosition: above.position,
      diffLabel: formatDiff(diff, category),
    };
  }

  return { entries, currentUser, gapToNext };
}

export function buildTransportStats(params: {
  activeProgress: PlayerProgress;
  scope: LeaderboardScope;
}): TransportStats {
  const { activeProgress, scope } = params;

  const lineCounts = new Map<string, number>();
  let totalTrips = 0;
  let directTrips = 0;
  let transferTrips = 0;
  let walkOnlyTrips = 0;
  const timeSlots = { morning: 0, afternoon: 0, evening: 0 };

  const ingestHistory = (progress: PlayerProgress) => {
    for (const h of progress.history) {
      totalTrips++;
      if (h.routes.length === 0) {
        walkOnlyTrips++;
      } else if (h.transfers > 0) {
        transferTrips++;
      } else {
        directTrips++;
      }

      for (const route of h.routes) {
        lineCounts.set(route, (lineCounts.get(route) ?? 0) + 1);
      }

      const hour = new Date(h.timestamp).getHours();
      if (hour < 12) timeSlots.morning++;
      else if (hour < 19) timeSlots.afternoon++;
      else timeSlots.evening++;
    }
  };

  ingestHistory(activeProgress);

  if (scope === 'league') {
    // Agregar distribución de referencia de la liga de práctica (Antofagasta INACAP)
    const demoLineTrips: Array<[string, number]> = [
      ['119', 22],
      ['102', 14],
      ['107', 11],
      ['111', 8],
      ['E01', 6],
    ];
    for (const [route, count] of demoLineTrips) {
      lineCounts.set(route, (lineCounts.get(route) ?? 0) + count);
    }
    totalTrips += 39;
    directTrips += 29;
    transferTrips += 8;
    walkOnlyTrips += 2;
    timeSlots.morning += 19;
    timeSlots.afternoon += 13;
    timeSlots.evening += 7;
  }

  const totalLineUses = Array.from(lineCounts.values()).reduce(
    (acc, v) => acc + v,
    0
  );

  const lines: LineUsageStat[] = Array.from(lineCounts.entries())
    .map(([route, count]) => ({
      route,
      color: ROUTE_COLORS[route] ?? '#D61F2C',
      count,
      pct: totalLineUses > 0 ? Math.round((count / totalLineUses) * 100) : 0,
    }))
    .sort((a, b) => b.count - a.count)
    .slice(0, 6);

  return {
    totalTrips,
    directTrips,
    transferTrips,
    walkOnlyTrips,
    favoriteLine: lines[0]?.route ?? null,
    lines,
    timeSlots,
    isDemoData: scope === 'league',
  };
}
