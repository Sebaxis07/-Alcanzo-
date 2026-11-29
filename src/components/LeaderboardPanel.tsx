import { useMemo, useState } from 'react';
import {
  BarChart3,
  Bus,
  Clock,
  Compass,
  Crown,
  Flame,
  Footprints,
  Trophy,
  Users,
} from 'lucide-react';
import type { ActiveSession, PlayerProgress } from '../types/gamification';
import {
  buildLeaderboard,
  buildTransportStats,
  type LeaderboardCategory,
  type LeaderboardScope,
} from '../services/leaderboard';
import { AvatarBadge } from './AvatarBadge';

interface LeaderboardPanelProps {
  session: ActiveSession | null;
  progress: PlayerProgress;
  onGoToTrip?: () => void;
}

const CATEGORIES: Array<{
  id: LeaderboardCategory;
  label: string;
  icon: typeof Trophy;
}> = [
  { id: 'xp', label: 'Top XP', icon: Trophy },
  { id: 'streak', label: 'Racha', icon: Flame },
  { id: 'trips', label: 'Viajes', icon: Bus },
  { id: 'walk', label: 'Caminata', icon: Footprints },
  { id: 'lines', label: 'Líneas', icon: Compass },
];

export function LeaderboardPanel({
  session,
  progress,
  onGoToTrip,
}: LeaderboardPanelProps) {
  const [category, setCategory] = useState<LeaderboardCategory>('xp');
  const [scope, setScope] = useState<LeaderboardScope>('league');

  const board = useMemo(
    () =>
      buildLeaderboard({
        activeSession: session,
        activeProgress: progress,
        category,
        scope,
      }),
    [session, progress, category, scope]
  );

  const stats = useMemo(
    () => buildTransportStats({ activeProgress: progress, scope }),
    [progress, scope]
  );

  const topThree = board.entries.slice(0, 3);
  const directPct =
    stats.totalTrips > 0
      ? Math.round((stats.directTrips / stats.totalTrips) * 100)
      : 0;
  const transferPct =
    stats.totalTrips > 0
      ? Math.round((stats.transferTrips / stats.totalTrips) * 100)
      : 0;
  const walkPct =
    stats.totalTrips > 0
      ? Math.max(0, 100 - directPct - transferPct)
      : 0;

  return (
    <div className="space-y-4">
      {/* Scope switch + transparency badge */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
        <div className="inline-flex p-1 rounded-2xl bg-[#E6EBF1] border border-[#D3DAE3] self-start">
          <button
            type="button"
            onClick={() => setScope('league')}
            className={`px-3 py-1.5 rounded-xl font-display font-bold text-xs cursor-pointer ${
              scope === 'league'
                ? 'bg-white text-[#D61F2C] shadow-xs border border-[#D8DEE6]'
                : 'text-[#526071]'
            }`}
          >
            Liga Antofagasta (práctica)
          </button>
          <button
            type="button"
            onClick={() => setScope('local')}
            className={`px-3 py-1.5 rounded-xl font-display font-bold text-xs cursor-pointer ${
              scope === 'local'
                ? 'bg-white text-[#D61F2C] shadow-xs border border-[#D8DEE6]'
                : 'text-[#526071]'
            }`}
          >
            Este dispositivo (real)
          </button>
        </div>

        <span className="text-[11px] font-semibold text-[#526071] flex items-center gap-1.5">
          <Users className="w-3.5 h-3.5 text-[#D61F2C]" />
          {scope === 'league'
            ? 'Rivales de práctica + tus viajes reales'
            : 'Solo cuentas reales guardadas aquí'}
        </span>
      </div>

      {/* Category pills */}
      <div className="flex items-center gap-2 overflow-x-auto pb-1">
        {CATEGORIES.map((cat) => {
          const Icon = cat.icon;
          const active = category === cat.id;
          return (
            <button
              key={cat.id}
              type="button"
              onClick={() => setCategory(cat.id)}
              className={`shrink-0 inline-flex items-center gap-1.5 px-3.5 py-2 rounded-2xl font-display font-bold text-xs border-2 transition-all cursor-pointer ${
                active
                  ? 'bg-[#D61F2C] text-white border-[#93121C] shadow-[0_3px_0_#93121C]'
                  : 'bg-white text-[#526071] border-[#DCE2EA] hover:border-[#B9C4D2]'
              }`}
            >
              <Icon className="w-3.5 h-3.5" />
              <span>{cat.label}</span>
            </button>
          );
        })}
      </div>

      {/* Main 2-column desktop split: Left = Podium + Table | Right = Transport Stats */}
      <div className="flex flex-col lg:grid lg:grid-cols-[1.25fr_1fr] lg:gap-6 gap-5 items-start">
        {/* LEFT: Podium + Current user banner + Full ranking */}
        <div className="space-y-4 w-full">
          {/* Podium (top 3) */}
          {topThree.length > 0 && (
            <section
              aria-label="Podio"
              className="card-tactile rounded-3xl p-4 bg-white"
            >
              <div className="flex items-center justify-between mb-3">
                <h2 className="font-display font-extrabold text-xs uppercase tracking-wider text-[#526071] flex items-center gap-1.5">
                  <Crown className="w-4 h-4 text-[#F59E0B]" />
                  <span>Podio de la categoría</span>
                </h2>
              </div>

              <div className="grid grid-cols-3 gap-2.5 items-end">
                {topThree.map((entry) => {
                  const medalBg =
                    entry.position === 1
                      ? 'bg-[#FEF3C7] border-[#F59E0B] text-[#B45309]'
                      : entry.position === 2
                        ? 'bg-[#F1F5F9] border-[#94A3B8] text-[#475569]'
                        : 'bg-[#FFEDD5] border-[#EA580C]/60 text-[#C2410C]';

                  return (
                    <div
                      key={entry.id}
                      className={`rounded-2xl p-3 text-center flex flex-col items-center gap-1.5 border-2 ${
                        entry.isCurrentUser
                          ? 'bg-[#FFF8F8] border-[#D61F2C]'
                          : 'bg-[#F8FAFC] border-[#DCE2EA]'
                      } ${entry.position === 1 ? 'py-4' : ''}`}
                    >
                      <span
                        className={`px-2 py-0.5 rounded-full text-[10px] font-extrabold border ${medalBg}`}
                      >
                        #{entry.position}
                      </span>
                      <AvatarBadge
                        avatar={entry.avatar}
                        size={entry.position === 1 ? 'md' : 'sm'}
                      />
                      <p className="font-display font-extrabold text-xs text-[#18202C] truncate max-w-full">
                        {entry.name}
                      </p>
                      <p className="font-display font-extrabold text-xs text-[#D61F2C]">
                        {entry.metricLabel}
                      </p>
                      <p className="text-[10px] font-semibold text-[#526071]">
                        Nv. {entry.level}
                      </p>
                    </div>
                  );
                })}
              </div>
            </section>
          )}

          {/* Current user position summary */}
          {board.currentUser && (
            <div className="card-tactile-selected rounded-2xl p-3.5 flex items-center justify-between gap-3">
              <div className="min-w-0">
                <p className="font-display font-extrabold text-sm text-[#18202C]">
                  Tu puesto: #{board.currentUser.position} ·{' '}
                  <span className="text-[#D61F2C]">
                    {board.currentUser.metricLabel}
                  </span>
                </p>
                <p className="text-xs text-[#526071] mt-0.5">
                  {board.gapToNext
                    ? `Te faltan ${board.gapToNext.diffLabel} para superar a ${board.gapToNext.targetName} (#${board.gapToNext.targetPosition})`
                    : '¡Vas liderando esta categoría!'}
                </p>
              </div>
              {onGoToTrip && (
                <button
                  type="button"
                  onClick={onGoToTrip}
                  className="btn-tactile-red shrink-0 py-2 px-3 rounded-xl font-display font-bold text-xs cursor-pointer"
                >
                  Sumar XP
                </button>
              )}
            </div>
          )}

          {/* Full leaderboard list */}
          <section className="card-tactile rounded-3xl p-3.5 bg-white space-y-2">
            {board.entries.map((entry) => (
              <div
                key={entry.id}
                className={`rounded-2xl px-3 py-2.5 flex items-center justify-between gap-3 border-2 ${
                  entry.isCurrentUser
                    ? 'bg-[#FFF8F8] border-[#D61F2C]'
                    : 'bg-[#F8FAFC] border-transparent'
                }`}
              >
                <div className="flex items-center gap-3 min-w-0">
                  <span
                    className={`w-7 text-center font-display font-extrabold text-sm shrink-0 ${
                      entry.position <= 3
                        ? 'text-[#D61F2C]'
                        : 'text-[#526071]'
                    }`}
                  >
                    #{entry.position}
                  </span>
                  <AvatarBadge avatar={entry.avatar} size="sm" />
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5">
                      <p className="font-display font-bold text-sm text-[#18202C] truncate">
                        {entry.name}
                      </p>
                      {entry.isCurrentUser && (
                        <span className="px-1.5 py-0.5 rounded-md bg-[#D61F2C] text-white text-[9px] font-extrabold uppercase">
                          Tú
                        </span>
                      )}
                      {entry.isDemo && (
                        <span className="px-1.5 py-0.5 rounded-md bg-[#E6EBF1] text-[#526071] text-[9px] font-bold">
                          Práctica
                        </span>
                      )}
                    </div>
                    <p className="text-[11px] font-medium text-[#526071] truncate">
                      Nv. {entry.level} · {entry.rankTitle}
                      {entry.favoriteLine ? ` · Micro ${entry.favoriteLine}` : ''}
                    </p>
                  </div>
                </div>

                <div className="text-right shrink-0">
                  <p className="font-display font-extrabold text-sm text-[#18202C]">
                    {entry.metricLabel}
                  </p>
                  <p className="text-[10px] font-semibold text-[#526071]">
                    {entry.totalTrips} viajes
                  </p>
                </div>
              </div>
            ))}
          </section>
        </div>

        {/* RIGHT: Transport usage stats ("¿Qué transporte se usa más?") */}
        <div className="space-y-4 w-full">
          <section
            aria-label="Transporte más usado"
            className="card-tactile rounded-3xl p-4 lg:p-5 bg-white space-y-4"
          >
            <div className="flex items-center justify-between gap-2">
              <h2 className="font-display font-extrabold text-sm text-[#18202C] flex items-center gap-2">
                <BarChart3 className="w-4 h-4 text-[#D61F2C]" />
                <span>Transporte más usado</span>
              </h2>
              {stats.isDemoData && (
                <span className="px-2 py-0.5 rounded-lg bg-[#FEF3C7] text-[#92400E] text-[10px] font-bold">
                  Liga práctica
                </span>
              )}
            </div>

            {stats.totalTrips === 0 ? (
              <div className="rounded-2xl bg-[#F2F4F7] p-4 text-center space-y-1.5">
                <Bus className="w-7 h-7 mx-auto text-[#526071]" />
                <p className="font-display font-bold text-xs text-[#18202C]">
                  Aún no hay viajes registrados en este dispositivo
                </p>
                <p className="text-[11px] text-[#526071]">
                  Completa tu primer viaje guiado para ver tus líneas más usadas y horarios.
                </p>
              </div>
            ) : (
              <>
                {/* Top summary strip */}
                <div className="grid grid-cols-2 gap-2.5">
                  <div className="rounded-2xl bg-[#F2F4F7] border border-[#DCE2EA] p-3">
                    <p className="text-[10px] font-bold uppercase text-[#526071]">
                      Línea #1 más usada
                    </p>
                    <p className="font-display font-extrabold text-xl text-[#D61F2C] mt-0.5">
                      {stats.favoriteLine ? `Línea ${stats.favoriteLine}` : 'A pie'}
                    </p>
                  </div>
                  <div className="rounded-2xl bg-[#F2F4F7] border border-[#DCE2EA] p-3">
                    <p className="text-[10px] font-bold uppercase text-[#526071]">
                      Viajes analizados
                    </p>
                    <p className="font-display font-extrabold text-xl text-[#18202C] mt-0.5">
                      {stats.totalTrips}
                    </p>
                  </div>
                </div>

                {/* Bus lines bar chart */}
                {stats.lines.length > 0 && (
                  <div className="space-y-2.5">
                    <p className="text-[11px] font-extrabold uppercase tracking-wider text-[#526071]">
                      Ranking de líneas
                    </p>
                    {stats.lines.map((line) => (
                      <div key={line.route} className="space-y-1">
                        <div className="flex items-center justify-between text-xs">
                          <span className="inline-flex items-center gap-1.5 font-bold text-[#18202C]">
                            <span
                              className="px-2 py-0.5 rounded-md text-[10px] font-extrabold text-white"
                              style={{ backgroundColor: line.color }}
                            >
                              {line.route}
                            </span>
                            <span>{line.count} viajes</span>
                          </span>
                          <span className="font-display font-extrabold text-xs text-[#526071]">
                            {line.pct}%
                          </span>
                        </div>
                        <div className="h-2.5 rounded-full bg-[#EEF1F5] overflow-hidden">
                          <div
                            className="h-full rounded-full transition-all duration-300"
                            style={{
                              width: `${Math.max(6, line.pct)}%`,
                              backgroundColor: line.color,
                            }}
                          />
                        </div>
                      </div>
                    ))}
                  </div>
                )}

                <div className="h-px bg-[#E6EBF1]" />

                {/* Trip modality breakdown: Direct vs Transfer vs Walk */}
                <div className="space-y-2">
                  <p className="text-[11px] font-extrabold uppercase tracking-wider text-[#526071]">
                    Modalidad de viaje
                  </p>
                  <div className="h-3 rounded-full overflow-hidden flex bg-[#E6EBF1]">
                    {directPct > 0 && (
                      <div
                        className="bg-[#D61F2C] h-full"
                        style={{ width: `${directPct}%` }}
                        title={`Micro directa: ${directPct}%`}
                      />
                    )}
                    {transferPct > 0 && (
                      <div
                        className="bg-[#18202C] h-full"
                        style={{ width: `${transferPct}%` }}
                        title={`Con trasbordo: ${transferPct}%`}
                      />
                    )}
                    {walkPct > 0 && (
                      <div
                        className="bg-[#94A3B8] h-full"
                        style={{ width: `${walkPct}%` }}
                        title={`A pie: ${walkPct}%`}
                      />
                    )}
                  </div>
                  <div className="grid grid-cols-3 gap-1.5 text-[11px] font-bold">
                    <div className="flex items-center gap-1 text-[#18202C]">
                      <span className="w-2.5 h-2.5 rounded-full bg-[#D61F2C]" />
                      <span>Directa {directPct}%</span>
                    </div>
                    <div className="flex items-center gap-1 text-[#18202C]">
                      <span className="w-2.5 h-2.5 rounded-full bg-[#18202C]" />
                      <span>Trasb. {transferPct}%</span>
                    </div>
                    <div className="flex items-center gap-1 text-[#526071]">
                      <span className="w-2.5 h-2.5 rounded-full bg-[#94A3B8]" />
                      <span>A pie {walkPct}%</span>
                    </div>
                  </div>
                </div>

                <div className="h-px bg-[#E6EBF1]" />

                {/* Time slots */}
                <div className="space-y-2">
                  <p className="text-[11px] font-extrabold uppercase tracking-wider text-[#526071] flex items-center gap-1.5">
                    <Clock className="w-3.5 h-3.5 text-[#D61F2C]" />
                    <span>Horarios más activos</span>
                  </p>
                  <div className="grid grid-cols-3 gap-2 text-center">
                    <div className="rounded-xl bg-[#F2F4F7] p-2">
                      <p className="font-display font-extrabold text-sm text-[#18202C]">
                        {stats.timeSlots.morning}
                      </p>
                      <p className="text-[10px] font-semibold text-[#526071]">
                        Mañana
                      </p>
                    </div>
                    <div className="rounded-xl bg-[#F2F4F7] p-2">
                      <p className="font-display font-extrabold text-sm text-[#18202C]">
                        {stats.timeSlots.afternoon}
                      </p>
                      <p className="text-[10px] font-semibold text-[#526071]">
                        Tarde
                      </p>
                    </div>
                    <div className="rounded-xl bg-[#F2F4F7] p-2">
                      <p className="font-display font-extrabold text-sm text-[#18202C]">
                        {stats.timeSlots.evening}
                      </p>
                      <p className="text-[10px] font-semibold text-[#526071]">
                        Noche
                      </p>
                    </div>
                  </div>
                </div>
              </>
            )}
          </section>
        </div>
      </div>
    </div>
  );
}
