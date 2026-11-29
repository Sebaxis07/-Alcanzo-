import { useState } from 'react';
import {
  Award,
  BarChart3,
  Bus,
  Check,
  Flame,
  Footprints,
  History,
  LogIn,
  LogOut,
  Settings,
  Trophy,
} from 'lucide-react';
import type {
  ActiveSession,
  BadgeId,
  PlayerProgress,
} from '../types/gamification';
import {
  BADGE_META,
  getLevelInfo,
  getMissionViews,
  getStreakMultiplier,
} from '../services/gamification';
import { AvatarBadge } from '../components/AvatarBadge';
import { LeaderboardPanel } from '../components/LeaderboardPanel';

interface ProfileScreenProps {
  session: ActiveSession | null;
  progress: PlayerProgress;
  initialSubTab?: 'pass' | 'ranking';
  onClaimMission: (missionId: string) => void;
  onOpenAuth: (mode: 'login' | 'register') => void;
  onLogout: () => void;
  onOpenSettings: () => void;
  onGoToTrip?: () => void;
}

const ALL_BADGES: BadgeId[] = [
  'collector_lines',
  'transfer_king',
  'perfect_week',
  'offline_pro',
  'route_veteran',
];

export function ProfileScreen({
  session,
  progress,
  initialSubTab = 'pass',
  onClaimMission,
  onOpenAuth,
  onLogout,
  onOpenSettings,
  onGoToTrip,
}: ProfileScreenProps) {
  const [subTab, setSubTab] = useState<'pass' | 'ranking'>(initialSubTab);
  const levelInfo = getLevelInfo(progress.xp);
  const { daily, side, claimableCount } = getMissionViews(progress);
  const multiplier = getStreakMultiplier(progress.streakDays);

  return (
    <div className="flex-1 flex flex-col px-4 lg:px-8 pt-5 lg:pt-7 pb-6 gap-5 w-full lg:max-w-[1280px] lg:mx-auto animate-step-in">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <span className="text-[11px] font-bold uppercase tracking-wider text-[#D61F2C]">
            Pase de Ruta · ¿Alcanzo?
          </span>
          <h1 className="font-display text-2xl lg:text-[28px] font-extrabold text-[#18202C] tracking-tight">
            {subTab === 'ranking' ? 'Ranking y Transporte' : 'Perfil y Misiones'}
          </h1>
        </div>

        <div className="flex items-center gap-2 self-start sm:self-auto">
          <div className="inline-flex p-1 rounded-2xl bg-[#E6EBF1] border border-[#D3DAE3]">
            <button
              type="button"
              onClick={() => setSubTab('pass')}
              className={`min-h-[40px] inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl font-display font-bold text-xs cursor-pointer ${
                subTab === 'pass'
                  ? 'bg-white text-[#D61F2C] shadow-xs border border-[#D8DEE6]'
                  : 'text-[#526071]'
              }`}
            >
              <Trophy className="w-3.5 h-3.5" />
              <span>Mi Pase</span>
              {claimableCount > 0 && (
                <span className="px-1.5 py-0.5 rounded-full bg-[#D61F2C] text-white text-[10px] font-extrabold leading-none">
                  {claimableCount}
                </span>
              )}
            </button>
            <button
              type="button"
              onClick={() => setSubTab('ranking')}
              className={`min-h-[40px] inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl font-display font-bold text-xs cursor-pointer ${
                subTab === 'ranking'
                  ? 'bg-white text-[#D61F2C] shadow-xs border border-[#D8DEE6]'
                  : 'text-[#526071]'
              }`}
            >
              <BarChart3 className="w-3.5 h-3.5" />
              <span>Leaderboard</span>
            </button>
          </div>

          <button
            type="button"
            onClick={onOpenSettings}
            aria-label="Abrir Ajustes"
            title="Ajustes"
            className="btn-tactile-gray inline-flex items-center justify-center min-w-[44px] min-h-[44px] rounded-2xl text-[#18202C] cursor-pointer shrink-0"
          >
            <Settings className="w-5 h-5" />
          </button>
        </div>
      </div>

      {subTab === 'ranking' ? (
        <LeaderboardPanel
          session={session}
          progress={progress}
          onGoToTrip={onGoToTrip}
        />
      ) : (
      <div className="flex flex-col lg:grid lg:grid-cols-[410px_1fr] lg:gap-6 gap-5 items-start">
        {/* Left column: Traveler Credential + Badges + History */}
        <div className="space-y-4 w-full">
          {/* Traveler Card */}
          <section className="card-tactile rounded-3xl p-5 bg-white space-y-4">
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-3.5 min-w-0">
                <AvatarBadge avatar={session?.avatar ?? 'bus'} size="lg" />
                <div className="min-w-0">
                  <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-lg bg-[#FDECEE] text-[#D61F2C] text-[11px] font-extrabold">
                    <Trophy className="w-3 h-3" />
                    <span>Nivel {levelInfo.level}</span>
                  </div>
                  <h2 className="font-display font-extrabold text-xl text-[#18202C] truncate mt-1">
                    {session ? session.name : 'Viajero Invitado'}
                  </h2>
                  <p className="text-xs font-bold text-[#526071] truncate">
                    {levelInfo.rank}
                  </p>
                </div>
              </div>

              {session ? (
                <button
                  type="button"
                  onClick={onLogout}
                  title="Cerrar sesión"
                  className="btn-tactile-gray p-2.5 rounded-xl text-[#526071] cursor-pointer"
                >
                  <LogOut className="w-4 h-4" />
                </button>
              ) : null}
            </div>

            {/* XP Progress bar */}
            <div className="space-y-1.5">
              <div className="flex items-center justify-between text-xs font-bold">
                <span className="text-[#18202C]">
                  {levelInfo.currentXp.toLocaleString('es-CL')} XP
                </span>
                <span className="text-[#526071]">
                  {levelInfo.nextLevelXp
                    ? `Faltan ${levelInfo.xpToNext} XP para Nv. ${levelInfo.level + 1}`
                    : '¡Nivel máximo alcanzado!'}
                </span>
              </div>
              <div className="h-3.5 rounded-full bg-[#E6EBF1] border border-[#CFD7E2] overflow-hidden">
                <div
                  className="h-full rounded-full bg-[#D61F2C] transition-all duration-500 shadow-[inset_0_-2px_0_rgba(0,0,0,0.18)]"
                  style={{ width: `${Math.max(4, levelInfo.progressPct)}%` }}
                />
              </div>
            </div>

            {/* Stats grid */}
            <div className="grid grid-cols-3 gap-2">
              <div className="rounded-2xl bg-[#F2F4F7] border border-[#DCE2EA] p-2.5 text-center">
                <div className="flex items-center justify-center gap-1 text-[#D61F2C]">
                  <Flame className="w-4 h-4" />
                  <span className="font-display font-extrabold text-base text-[#18202C]">
                    {progress.streakDays}
                  </span>
                </div>
                <p className="text-[10px] font-bold text-[#526071] mt-0.5">
                  Racha {multiplier > 1 ? `(×${multiplier})` : 'días'}
                </p>
              </div>

              <div className="rounded-2xl bg-[#F2F4F7] border border-[#DCE2EA] p-2.5 text-center">
                <div className="flex items-center justify-center gap-1 text-[#18202C]">
                  <Bus className="w-4 h-4 text-[#D61F2C]" />
                  <span className="font-display font-extrabold text-base">
                    {progress.totalTrips}
                  </span>
                </div>
                <p className="text-[10px] font-bold text-[#526071] mt-0.5">
                  Viajes ({progress.linesUsed.length} líneas)
                </p>
              </div>

              <div className="rounded-2xl bg-[#F2F4F7] border border-[#DCE2EA] p-2.5 text-center">
                <div className="flex items-center justify-center gap-1 text-[#18202C]">
                  <Footprints className="w-4 h-4 text-[#526071]" />
                  <span className="font-display font-extrabold text-base">
                    {(progress.totalWalkMeters / 1000).toFixed(1)}
                  </span>
                </div>
                <p className="text-[10px] font-bold text-[#526071] mt-0.5">
                  km a pie
                </p>
              </div>
            </div>

            {/* Guest CTA to create account / login */}
            {!session && (
              <div className="rounded-2xl bg-[#FDECEE] border-2 border-[#D61F2C]/25 p-3.5 space-y-2.5">
                <p className="text-xs font-bold text-[#18202C]">
                  Crea tu cuenta para guardar tu nivel y desbloquear tu perfil de viajero
                </p>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => onOpenAuth('register')}
                    className="btn-tactile-red py-2.5 px-3 rounded-xl font-display font-bold text-xs cursor-pointer"
                  >
                    Crear cuenta
                  </button>
                  <button
                    type="button"
                    onClick={() => onOpenAuth('login')}
                    className="btn-tactile-gray py-2.5 px-3 rounded-xl font-display font-bold text-xs inline-flex items-center justify-center gap-1 cursor-pointer"
                  >
                    <LogIn className="w-3.5 h-3.5" />
                    <span>Iniciar sesión</span>
                  </button>
                </div>
              </div>
            )}
          </section>

          {/* Badges showcase */}
          <section className="card-tactile rounded-3xl p-4 bg-white space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="font-display font-extrabold text-sm text-[#18202C] flex items-center gap-2">
                <Award className="w-4 h-4 text-[#D61F2C]" />
                <span>Medallas ({progress.unlockedBadges.length}/{ALL_BADGES.length})</span>
              </h2>
            </div>

            <div className="grid grid-cols-3 sm:grid-cols-5 lg:grid-cols-3 gap-2">
              {ALL_BADGES.map((badgeId) => {
                const unlocked = progress.unlockedBadges.includes(badgeId);
                const meta = BADGE_META[badgeId];
                return (
                  <div
                    key={badgeId}
                    className={`rounded-2xl p-2.5 text-center border-2 ${
                      unlocked
                        ? 'bg-[#FFF8F8] border-[#D61F2C] text-[#18202C]'
                        : 'bg-[#F2F4F7] border-[#DCE2EA] text-[#8290A2] opacity-75'
                    }`}
                  >
                    <Award
                      className={`w-6 h-6 mx-auto ${
                        unlocked ? 'text-[#D61F2C]' : 'text-[#9AA6B5]'
                      }`}
                    />
                    <p className="mt-1 text-[11px] font-extrabold leading-tight">
                      {meta.title}
                    </p>
                    <p className="text-[10px] font-medium leading-tight mt-0.5">
                      {meta.subtitle}
                    </p>
                  </div>
                );
              })}
            </div>
          </section>

          {/* Recent trips history */}
          {progress.history.length > 0 && (
            <section className="card-tactile rounded-3xl p-4 bg-white space-y-2.5">
              <h2 className="font-display font-extrabold text-sm text-[#18202C] flex items-center gap-2">
                <History className="w-4 h-4 text-[#526071]" />
                <span>Últimos viajes</span>
              </h2>
              <div className="space-y-2">
                {progress.history.slice(0, 5).map((item) => (
                  <div
                    key={item.id}
                    className="rounded-2xl bg-[#F2F4F7] px-3 py-2 flex items-center justify-between gap-2 text-xs"
                  >
                    <div className="min-w-0">
                      <p className="font-bold text-[#18202C] truncate">
                        {item.direction === 'to-campus'
                          ? 'Ir a la sede'
                          : 'Volver a casa'}{' '}
                        {item.routes.length > 0
                          ? `· ${item.routes.join(' + ')}`
                          : '· A pie'}
                      </p>
                      <p className="text-[11px] text-[#526071]">
                        {item.date} · {item.walkMeters} m a pie
                      </p>
                    </div>
                    <span className="shrink-0 px-2 py-0.5 rounded-lg bg-[#FDECEE] text-[#D61F2C] font-extrabold text-[11px]">
                      +{item.xpEarned} XP
                    </span>
                  </div>
                ))}
              </div>
            </section>
          )}
        </div>

        {/* Right column: Daily Missions & Side Quests */}
        <div className="space-y-5 w-full">
          {/* Daily Missions */}
          <section className="space-y-2.5">
            <div className="flex items-center justify-between px-1">
              <h2 className="font-display font-extrabold text-sm uppercase tracking-wider text-[#526071]">
                Misiones diarias
              </h2>
              <span className="text-[11px] font-bold text-[#526071]">
                Se renuevan cada día
              </span>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {daily.map((m) => {
                const pct = Math.round(
                  (m.current / m.definition.target) * 100
                );
                return (
                  <div
                    key={m.definition.id}
                    className={`rounded-2xl p-4 flex flex-col justify-between gap-3 ${
                      m.completed && !m.claimed
                        ? 'card-tactile-selected'
                        : 'card-tactile'
                    }`}
                  >
                    <div>
                      <div className="flex items-start justify-between gap-2">
                        <h3 className="font-display font-bold text-sm text-[#18202C]">
                          {m.definition.title}
                        </h3>
                        <span className="shrink-0 px-2 py-0.5 rounded-lg bg-[#FDECEE] text-[#D61F2C] text-[11px] font-extrabold">
                          +{m.definition.xpReward} XP
                        </span>
                      </div>
                      <p className="text-xs text-[#526071] mt-1 leading-snug">
                        {m.definition.description}
                      </p>
                    </div>

                    <div className="space-y-2">
                      <div className="flex items-center justify-between text-[11px] font-bold text-[#526071]">
                        <span>
                          {m.current} / {m.definition.target}
                        </span>
                        <span>{pct}%</span>
                      </div>
                      <div className="h-2 rounded-full bg-[#E6EBF1] overflow-hidden">
                        <div
                          className="h-full rounded-full bg-[#D61F2C] transition-all"
                          style={{ width: `${pct}%` }}
                        />
                      </div>

                      {m.claimed ? (
                        <div className="inline-flex items-center gap-1 text-xs font-bold text-[#16A34A]">
                          <Check className="w-4 h-4 stroke-[3]" />
                          <span>Reclamada</span>
                        </div>
                      ) : m.completed ? (
                        <button
                          type="button"
                          onClick={() => onClaimMission(m.definition.id)}
                          className="btn-tactile-red w-full py-2 px-3 rounded-xl font-display font-bold text-xs cursor-pointer"
                        >
                          Reclamar +{m.definition.xpReward} XP
                        </button>
                      ) : null}
                    </div>
                  </div>
                );
              })}
            </div>
          </section>

          {/* Side Missions */}
          <section className="space-y-2.5">
            <div className="flex items-center justify-between px-1">
              <h2 className="font-display font-extrabold text-sm uppercase tracking-wider text-[#526071]">
                Misiones secundarias
              </h2>
              <span className="text-[11px] font-bold text-[#D61F2C]">
                Incluyen medalla
              </span>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {side.map((m) => {
                const pct = Math.round(
                  (m.current / m.definition.target) * 100
                );
                return (
                  <div
                    key={m.definition.id}
                    className={`rounded-2xl p-4 flex flex-col justify-between gap-3 ${
                      m.completed && !m.claimed
                        ? 'card-tactile-selected'
                        : 'card-tactile'
                    }`}
                  >
                    <div>
                      <div className="flex items-start justify-between gap-2">
                        <h3 className="font-display font-bold text-sm text-[#18202C]">
                          {m.definition.title}
                        </h3>
                        <span className="shrink-0 px-2 py-0.5 rounded-lg bg-[#EEF1F5] text-[#18202C] text-[11px] font-extrabold">
                          +{m.definition.xpReward} XP
                        </span>
                      </div>
                      <p className="text-xs text-[#526071] mt-1 leading-snug">
                        {m.definition.description}
                      </p>
                    </div>

                    <div className="space-y-2">
                      <div className="flex items-center justify-between text-[11px] font-bold text-[#526071]">
                        <span>
                          {m.current} / {m.definition.target}
                        </span>
                        <span>{pct}%</span>
                      </div>
                      <div className="h-2 rounded-full bg-[#E6EBF1] overflow-hidden">
                        <div
                          className="h-full rounded-full bg-[#18202C] transition-all"
                          style={{ width: `${pct}%` }}
                        />
                      </div>

                      {m.claimed ? (
                        <div className="inline-flex items-center gap-1 text-xs font-bold text-[#16A34A]">
                          <Check className="w-4 h-4 stroke-[3]" />
                          <span>Completada y reclamada</span>
                        </div>
                      ) : m.completed ? (
                        <button
                          type="button"
                          onClick={() => onClaimMission(m.definition.id)}
                          className="btn-tactile-red w-full py-2 px-3 rounded-xl font-display font-bold text-xs cursor-pointer"
                        >
                          Reclamar +{m.definition.xpReward} XP + Medalla
                        </button>
                      ) : null}
                    </div>
                  </div>
                );
              })}
            </div>
          </section>
        </div>
      </div>
      )}
    </div>
  );
}
