export type AvatarId =
  | 'bus'
  | 'compass'
  | 'bolt'
  | 'shield'
  | 'star'
  | 'owl';

export interface UserAccount {
  id: string;
  name: string;
  email: string;
  passwordHash: string;
  avatar: AvatarId;
  createdAt: string;
}

export interface ActiveSession {
  userId: string;
  name: string;
  email: string;
  avatar: AvatarId;
}

export type MissionKind = 'daily' | 'side';

export type BadgeId =
  | 'collector_lines'
  | 'transfer_king'
  | 'perfect_week'
  | 'offline_pro'
  | 'route_veteran';

export interface MissionDefinition {
  id: string;
  kind: MissionKind;
  title: string;
  description: string;
  target: number;
  xpReward: number;
  badgeId?: BadgeId;
}

export interface MissionProgressView {
  definition: MissionDefinition;
  current: number;
  completed: boolean;
  claimed: boolean;
}

export interface CompletedTripRecord {
  id: string;
  date: string; // YYYY-MM-DD
  timestamp: string;
  direction: 'to-campus' | 'to-home';
  routes: string[];
  transfers: number;
  walkMeters: number;
  fare: number;
  xpEarned: number;
}

export interface DailyCounters {
  date: string; // YYYY-MM-DD
  toCampusCount: number;
  toHomeCount: number;
  earlyArrivalCount: number;
  walkMeters: number;
  checkedStops: boolean;
  claimedIds: string[];
}

export interface PlayerProgress {
  xp: number;
  streakDays: number;
  lastTripDate: string | null;
  totalTrips: number;
  totalWalkMeters: number;
  linesUsed: string[];
  transferTrips: number;
  offlinePlans: number;
  claimedSideMissions: string[];
  unlockedBadges: BadgeId[];
  daily: DailyCounters;
  history: CompletedTripRecord[];
}

export interface LevelInfo {
  level: number;
  rank: string;
  currentXp: number;
  levelMinXp: number;
  nextLevelXp: number | null;
  progressPct: number;
  xpToNext: number;
}

export interface TripRewardBonus {
  label: string;
  xp: number;
}

export interface TripRewardSummary {
  baseXp: number;
  bonuses: TripRewardBonus[];
  streakMultiplier: number;
  totalXp: number;
  previousLevel: number;
  newLevel: number;
  leveledUp: boolean;
  newRank: string;
  newLines: string[];
  newlyCompletedMissions: string[];
}
