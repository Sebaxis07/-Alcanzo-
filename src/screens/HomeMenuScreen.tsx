import { useEffect, useState } from 'react';
import {
  ArrowUpRight,
  Building2,
  Bus,
  Check,
  Clock,
  Flame,
  Footprints,
  Home,
  Loader2,
  MapPin,
  Navigation,
  Play,
  Sparkles,
  Trophy,
} from 'lucide-react';
import {
  flatDistanceMeters,
  formatTimeHHMM,
  walkSeconds,
} from '../../motor/src/geometry';
import type { BusLeg, CityConfig, Journey } from '../../motor/src/types';
import type { Campus, City, HomeLocation, TripDirection } from '../types/app';
import type { ActiveSession, PlayerProgress } from '../types/gamification';
import {
  WALK_PACE_MPS,
  type UserPreferences,
} from '../types/preferences';
import { getLevelInfo, getMissionViews } from '../services/gamification';
import {
  loadAntofagastaBundle,
  planTransitTrip,
} from '../services/transitEngine';
import { calculateDistanceKm, formatDistanceKm } from '../utils/distance';
import { AvatarBadge } from '../components/AvatarBadge';

interface HomeMenuScreenProps {
  city: City;
  campus: Campus;
  home: HomeLocation;
  session: ActiveSession | null;
  progress: PlayerProgress;
  preferences: UserPreferences;
  onGoToCampus: () => void;
  onReturnHome: () => void;
  onOpenBuses: () => void;
  onOpenProfile: (subTab?: 'pass' | 'ranking') => void;
  onClaimMission: (missionId: string) => void;
  onStartGuide: (
    journey: Journey,
    config: CityConfig,
    meta: { direction: TripDirection; wasOnTimeTarget: boolean }
  ) => void;
}

interface NearbyHomeStop {
  id: string;
  name: string;
  meters: number;
  walkMinutes: number;
  routes: Array<{ name: string; color: string }>;
}

function todayIsoDate(): string {
  const d = new Date();
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function nowSeconds(): number {
  const d = new Date();
  return d.getHours() * 3600 + d.getMinutes() * 60;
}

export function HomeMenuScreen({
  city,
  campus,
  home,
  session,
  progress,
  preferences,
  onGoToCampus,
  onReturnHome,
  onOpenBuses,
  onOpenProfile,
  onClaimMission,
  onStartGuide,
}: HomeMenuScreenProps) {
  const [quickDir, setQuickDir] = useState<TripDirection>('to-campus');
  const [nextJourney, setNextJourney] = useState<Journey | null>(null);
  const [cityConfig, setCityConfig] = useState<CityConfig | null>(null);
  const [loadingNext, setLoadingNext] = useState(false);
  const [nearbyStops, setNearbyStops] = useState<NearbyHomeStop[]>([]);

  const distanceKm = calculateDistanceKm(
    { lat: home.lat, lng: home.lng },
    campus.coords
  );
  const levelInfo = getLevelInfo(progress.xp);
  const { daily, side, claimableCount } = getMissionViews(progress);

  // Priorizar hasta 2 misiones diarias (primero las listas para reclamar, luego activas)
  const featuredMissions = [...daily, ...side]
    .filter((m) => !m.claimed)
    .sort((a, b) => {
      if (a.completed !== b.completed) return a.completed ? -1 : 1;
      if (a.definition.kind !== b.definition.kind) {
        return a.definition.kind === 'daily' ? -1 : 1;
      }
      return (
        b.current / b.definition.target - a.current / a.definition.target
      );
    })
    .slice(0, 2);

  // Calcular próxima micro real offline
  useEffect(() => {
    if (!city.hasBusData) {
      setNextJourney(null);
      setCityConfig(null);
      return;
    }

    let cancelled = false;
    setLoadingNext(true);

    const origin =
      quickDir === 'to-campus'
        ? { lat: home.lat, lon: home.lng }
        : { lat: campus.coords.lat, lon: campus.coords.lng };
    const destination =
      quickDir === 'to-campus'
        ? { lat: campus.coords.lat, lon: campus.coords.lng }
        : { lat: home.lat, lon: home.lng };

    planTransitTrip({
      origin,
      destination,
      date: todayIsoDate(),
      time: nowSeconds(),
      mode: 'depart',
      passenger: preferences.fareType,
      walkSpeedMps: WALK_PACE_MPS[preferences.walkPace],
      maxWalkMeters: preferences.maxWalkMeters,
      maxTransfers: preferences.maxTransfers,
    })
      .then((res) => {
        if (cancelled) return;
        setNextJourney(res.journeys[0] ?? null);
        setCityConfig(res.config);
      })
      .catch(() => {
        if (!cancelled) setNextJourney(null);
      })
      .finally(() => {
        if (!cancelled) setLoadingNext(false);
      });

    return () => {
      cancelled = true;
    };
  }, [
    city.hasBusData,
    quickDir,
    home.lat,
    home.lng,
    campus.coords.lat,
    campus.coords.lng,
    preferences.fareType,
    preferences.walkPace,
    preferences.maxWalkMeters,
    preferences.maxTransfers,
  ]);

  // Calcular los 3 paraderos reales más cercanos a la casa con sus líneas
  useEffect(() => {
    if (!city.hasBusData) {
      setNearbyStops([]);
      return;
    }

    let cancelled = false;
    loadAntofagastaBundle()
      .then((bundle) => {
        if (cancelled) return;
        const { city: cData, index } = bundle;

        const candidates = cData.stops
          .map((s, idx) => ({
            idx,
            id: s[0],
            name: s[1],
            meters: Math.round(
              flatDistanceMeters(home.lat, home.lng, s[2], s[3])
            ),
          }))
          .filter((s) => s.meters <= 900)
          .sort((a, b) => a.meters - b.meters)
          .slice(0, 3);

        const enriched: NearbyHomeStop[] = candidates.map((st) => {
          const routeMap = new Map<string, string>();
          for (const svc of ['L', 'S', 'D'] as const) {
            const refs = index.stopPatternsByService[svc][st.idx];
            const pats = index.patternsByService[svc];
            for (const ref of refs) {
              const pat = pats[ref.patternIdx];
              if (!routeMap.has(pat.routeName)) {
                routeMap.set(pat.routeName, pat.routeColor || '#D61F2C');
              }
            }
          }

          const routes = Array.from(routeMap.entries())
            .map(([name, color]) => ({ name, color }))
            .sort((a, b) =>
              a.name.localeCompare(b.name, 'es', { numeric: true })
            )
            .slice(0, 5);

          return {
            id: st.id,
            name: st.name,
            meters: st.meters,
            walkMinutes: Math.max(1, Math.round(walkSeconds(st.meters) / 60)),
            routes,
          };
        });

        setNearbyStops(enriched);
      })
      .catch(() => {
        if (!cancelled) setNearbyStops([]);
      });

    return () => {
      cancelled = true;
    };
  }, [city.hasBusData, home.lat, home.lng]);

  const nextBusLegs = nextJourney
    ? nextJourney.legs.filter((l): l is BusLeg => l.kind === 'bus')
    : [];

  return (
    <div className="flex-1 flex flex-col px-4 lg:px-8 pt-5 lg:pt-7 pb-6 gap-4 lg:gap-6 w-full lg:max-w-[1260px] lg:mx-auto animate-step-in">
      <div className="flex flex-col lg:grid lg:grid-cols-[1.35fr_1fr] lg:gap-6 gap-4 items-start">
        {/* LEFT COLUMN (Desktop) / TOP STACK (Mobile) */}
        <div className="space-y-4 w-full">
          {/* 1. Selected campus banner */}
          <section
            aria-label="Sede elegida"
            className="card-tactile rounded-3xl p-4 lg:p-5 bg-white"
          >
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-start gap-3 min-w-0">
                <div className="w-11 h-11 rounded-2xl bg-[#18202C] text-white flex items-center justify-center shrink-0">
                  <Building2 className="w-5 h-5" />
                </div>
                <div className="min-w-0">
                  <div className="inline-flex items-center gap-1.5">
                    <span className="text-[11px] font-bold uppercase tracking-wider text-[#D61F2C]">
                      Tu sede
                    </span>
                    <span className="text-[11px] font-semibold text-[#526071]">
                      · {city.name}
                    </span>
                  </div>
                  <h1 className="font-display font-extrabold text-lg lg:text-xl text-[#18202C] leading-tight truncate">
                    {campus.name}
                  </h1>
                  <p className="text-xs font-medium text-[#526071] truncate mt-0.5">
                    {campus.address}
                  </p>
                </div>
              </div>

              <span className="shrink-0 inline-flex items-center px-2.5 py-1 rounded-xl bg-[#F2F4F7] border border-[#DCE2EA] text-[11px] font-bold text-[#18202C]">
                {formatDistanceKm(distanceKm)}
              </span>
            </div>

            <div className="mt-3 pt-3 border-t border-[#E6EBF1] flex items-center gap-2 text-xs text-[#526071]">
              <MapPin className="w-3.5 h-3.5 text-[#D61F2C] shrink-0" />
              <span className="truncate font-medium">Casa: {home.address}</span>
            </div>
          </section>

          {/* 2. Live "Próxima micro ahora" card (only when city has bus data) */}
          {city.hasBusData && (
            <section
              aria-label="Próxima micro ahora"
              className="card-tactile-selected rounded-3xl p-4 bg-white space-y-3"
            >
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-1.5">
                  <Clock className="w-4 h-4 text-[#D61F2C]" />
                  <h2 className="font-display font-extrabold text-xs uppercase tracking-wider text-[#D61F2C]">
                    Próxima salida ahora
                  </h2>
                </div>

                <div className="inline-flex p-0.5 rounded-xl bg-[#EEF1F5] border border-[#DCE2EA]">
                  <button
                    type="button"
                    onClick={() => setQuickDir('to-campus')}
                    className={`px-2.5 py-1 rounded-lg text-[11px] font-bold cursor-pointer ${
                      quickDir === 'to-campus'
                        ? 'bg-white text-[#D61F2C] shadow-xs'
                        : 'text-[#526071]'
                    }`}
                  >
                    Ida
                  </button>
                  <button
                    type="button"
                    onClick={() => setQuickDir('to-home')}
                    className={`px-2.5 py-1 rounded-lg text-[11px] font-bold cursor-pointer ${
                      quickDir === 'to-home'
                        ? 'bg-white text-[#D61F2C] shadow-xs'
                        : 'text-[#526071]'
                    }`}
                  >
                    Vuelta
                  </button>
                </div>
              </div>

              {loadingNext ? (
                <div className="py-3 flex items-center gap-2 text-xs font-bold text-[#526071]">
                  <Loader2 className="w-4 h-4 text-[#D61F2C] animate-spin" />
                  <span>Buscando próxima micro offline...</span>
                </div>
              ) : nextJourney ? (
                <>
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        {nextBusLegs.length > 0 ? (
                          nextBusLegs.map((leg, i) => (
                            <span
                              key={`${leg.tripId}-${i}`}
                              className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-xl text-xs font-extrabold text-white"
                              style={{
                                backgroundColor: leg.routeColor || '#D61F2C',
                              }}
                            >
                              <Bus className="w-3.5 h-3.5" />
                              {leg.route}
                            </span>
                          ))
                        ) : (
                          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-xl text-xs font-extrabold bg-[#18202C] text-white">
                            <Footprints className="w-3.5 h-3.5" />
                            A pie
                          </span>
                        )}
                        {nextJourney.nextDay && (
                          <span className="px-2 py-0.5 rounded-lg bg-[#FEF3C7] text-[#B45309] text-[10px] font-bold">
                            Mañana
                          </span>
                        )}
                      </div>

                      <p className="mt-1.5 font-display font-extrabold text-lg text-[#18202C]">
                        Sal {formatTimeHHMM(nextJourney.leaveAt)} → Llegas{' '}
                        {formatTimeHHMM(nextJourney.arriveAt)}
                      </p>

                      {nextBusLegs[0] ? (
                        <p className="text-xs font-medium text-[#526071] truncate">
                          Sube en{' '}
                          <strong className="text-[#18202C]">
                            {nextBusLegs[0].boardStopName}
                          </strong>{' '}
                          · {Math.max(1, Math.round(nextJourney.walkSeconds / 60))}{' '}
                          min a pie (aprox.)
                        </p>
                      ) : (
                        <p className="text-xs font-medium text-[#526071]">
                          Ir caminando es igual o más rápido ahora (aprox.{' '}
                          {Math.max(1, Math.round(nextJourney.walkSeconds / 60))}{' '}
                          min).
                        </p>
                      )}
                    </div>

                    <div className="text-right shrink-0">
                      <p className="font-display font-extrabold text-sm text-[#18202C]">
                        ${nextJourney.fare.toLocaleString('es-CL')}
                      </p>
                      <p className="text-[10px] font-semibold text-[#526071]">
                        est.
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center justify-between gap-2 pt-1">
                    <span className="text-[10px] font-bold text-[#92400E] bg-[#FEF3C7] px-2 py-1 rounded-lg">
                      Horario de referencia 2025
                    </span>

                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={
                          quickDir === 'to-campus' ? onGoToCampus : onReturnHome
                        }
                        className="text-xs font-bold text-[#526071] hover:text-[#18202C] px-2 py-1.5 cursor-pointer"
                      >
                        3 opciones
                      </button>
                      {cityConfig && (
                        <button
                          type="button"
                          onClick={() =>
                            onStartGuide(nextJourney, cityConfig, {
                              direction: quickDir,
                              wasOnTimeTarget: false,
                            })
                          }
                          className="btn-tactile-red py-2 px-3.5 rounded-xl font-display font-bold text-xs inline-flex items-center gap-1.5 cursor-pointer"
                        >
                          <Play className="w-3.5 h-3.5 fill-current" />
                          <span>Iniciar</span>
                        </button>
                      )}
                    </div>
                  </div>
                </>
              ) : (
                <p className="text-xs text-[#526071]">
                  Abre <strong>Ir a la sede</strong> para elegir una hora de llegada.
                </p>
              )}
            </section>
          )}

          {/* 3. Main transit action buttons */}
          <section aria-label="Acciones principales" className="space-y-2.5">
            <h2 className="font-display font-extrabold text-xs uppercase tracking-wider text-[#526071] px-1">
              ¿Qué quieres hacer?
            </h2>

            <div className="grid grid-cols-2 lg:grid-cols-3 gap-3">
              <button
                type="button"
                onClick={onGoToCampus}
                className="btn-tactile-red rounded-3xl p-4 text-left flex flex-col justify-between min-h-[122px] cursor-pointer"
              >
                <div className="flex items-center justify-between w-full">
                  <div className="w-9 h-9 rounded-2xl bg-white/20 flex items-center justify-center">
                    <Navigation className="w-4 h-4 text-white" />
                  </div>
                  <ArrowUpRight className="w-4 h-4 text-white/80" />
                </div>
                <div>
                  <p className="font-display font-extrabold text-base leading-tight">
                    Ir a la sede
                  </p>
                  <p className="text-[11px] text-white/85 font-medium mt-0.5">
                    3 alternativas
                  </p>
                </div>
              </button>

              <button
                type="button"
                onClick={onReturnHome}
                className="btn-tactile-gray rounded-3xl p-4 text-left flex flex-col justify-between min-h-[122px] cursor-pointer"
              >
                <div className="flex items-center justify-between w-full">
                  <div className="w-9 h-9 rounded-2xl bg-[#FDECEE] text-[#D61F2C] flex items-center justify-center">
                    <Home className="w-4 h-4" />
                  </div>
                  <ArrowUpRight className="w-4 h-4 text-[#526071]" />
                </div>
                <div>
                  <p className="font-display font-extrabold text-base text-[#18202C] leading-tight">
                    Volver a casa
                  </p>
                  <p className="text-[11px] text-[#526071] font-medium mt-0.5">
                    3 alternativas
                  </p>
                </div>
              </button>

              <button
                type="button"
                onClick={onOpenBuses}
                className="btn-tactile-gray col-span-2 lg:col-span-1 rounded-3xl p-4 text-left flex lg:flex-col items-center lg:items-stretch justify-between gap-3 lg:min-h-[122px] cursor-pointer"
              >
                <div className="flex lg:justify-between items-center gap-3 lg:w-full min-w-0">
                  <div className="w-10 h-10 lg:w-9 lg:h-9 rounded-2xl bg-[#FEF3C7] text-[#B45309] flex items-center justify-center shrink-0">
                    <Bus className="w-5 h-5 lg:w-4 lg:h-4" />
                  </div>
                  <div className="lg:hidden min-w-0">
                    <p className="font-display font-extrabold text-base text-[#18202C] leading-tight">
                      Micros y paraderos
                    </p>
                    {!city.hasBusData ? (
                      <span className="inline-block mt-0.5 px-2 py-0.5 rounded-lg bg-[#FEF3C7] text-[#B45309] text-[10px] font-bold">
                        Micros próximamente
                      </span>
                    ) : (
                      <p className="text-[11px] text-[#526071] font-medium">
                        31 recorridos en {city.name}
                      </p>
                    )}
                  </div>
                  <ArrowUpRight className="hidden lg:block w-4 h-4 text-[#526071] shrink-0" />
                </div>

                <div className="hidden lg:block">
                  <p className="font-display font-extrabold text-base text-[#18202C] leading-tight">
                    Micros y paraderos
                  </p>
                  {!city.hasBusData ? (
                    <span className="inline-block mt-1 px-2 py-0.5 rounded-lg bg-[#FEF3C7] text-[#B45309] text-[10px] font-bold">
                      Micros próximamente
                    </span>
                  ) : (
                    <p className="text-[11px] text-[#526071] font-medium mt-0.5">
                      31 recorridos
                    </p>
                  )}
                </div>

                <ArrowUpRight className="lg:hidden w-4 h-4 text-[#526071] shrink-0" />
              </button>
            </div>
          </section>

          {/* 4. Real nearby stops around the user's home */}
          {nearbyStops.length > 0 && (
            <section
              aria-label="Paraderos cerca de tu casa"
              className="space-y-2.5"
            >
              <div className="flex items-center justify-between px-1">
                <h2 className="font-display font-extrabold text-xs uppercase tracking-wider text-[#526071]">
                  Paraderos cerca de tu casa
                </h2>
                <button
                  type="button"
                  onClick={onOpenBuses}
                  className="text-xs font-bold text-[#D61F2C] cursor-pointer"
                >
                  Ver todos →
                </button>
              </div>

              <div className="space-y-2">
                {nearbyStops.map((st) => (
                  <div
                    key={st.id}
                    className="card-tactile rounded-2xl p-3 bg-white flex items-start justify-between gap-2.5"
                  >
                    <div className="min-w-0 flex-1 space-y-1.5">
                      <div className="flex items-center gap-1.5">
                        <MapPin className="w-3.5 h-3.5 text-[#D61F2C] shrink-0" />
                        <p className="text-xs font-bold text-[#18202C] truncate">
                          {st.name}
                        </p>
                      </div>
                      <div className="flex items-center gap-1 flex-wrap">
                        {st.routes.map((r) => (
                          <span
                            key={r.name}
                            className="px-2 py-0.5 rounded-md text-[10px] font-extrabold text-white"
                            style={{ backgroundColor: r.color }}
                          >
                            {r.name}
                          </span>
                        ))}
                      </div>
                    </div>

                    <div className="text-right shrink-0">
                      <span className="inline-block px-2 py-0.5 rounded-lg bg-[#EEF1F5] text-[11px] font-bold text-[#18202C]">
                        {st.meters} m
                      </span>
                      <p className="text-[10px] font-semibold text-[#526071] mt-0.5">
                        ~{st.walkMinutes} min
                      </p>
                    </div>
                  </div>
                ))}
              </div>
            </section>
          )}
        </div>

        {/* RIGHT COLUMN (Desktop) / LOWER SECTION (Mobile): Pase de Ruta + Misiones de hoy */}
        <div className="space-y-4 w-full">
          <section
            aria-label="Pase de Ruta y Misiones de hoy"
            className="card-tactile rounded-3xl p-4 lg:p-5 bg-white space-y-4"
          >
            {/* Player level header */}
            <button
              type="button"
              onClick={() => onOpenProfile('pass')}
              className="w-full text-left flex items-center justify-between gap-3 cursor-pointer"
            >
              <div className="flex items-center gap-3 min-w-0 flex-1">
                <AvatarBadge avatar={session?.avatar ?? 'bus'} size="md" />
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="font-display font-extrabold text-base text-[#18202C] truncate">
                      {session ? session.name : 'Viajero Invitado'}
                    </span>
                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-[#FDECEE] text-[#D61F2C] text-[10px] font-extrabold">
                      <Trophy className="w-3 h-3" />
                      Nv. {levelInfo.level}
                    </span>
                    {progress.streakDays > 0 && (
                      <span className="inline-flex items-center gap-0.5 text-[11px] font-extrabold text-[#D61F2C]">
                        <Flame className="w-3.5 h-3.5" />
                        {progress.streakDays}d
                      </span>
                    )}
                  </div>
                  <p className="text-[11px] font-semibold text-[#526071] mt-0.5">
                    {levelInfo.rank} · {levelInfo.currentXp} XP
                  </p>
                </div>
              </div>

              <span className="shrink-0 text-xs font-bold text-[#D61F2C]">
                Perfil →
              </span>
            </button>

            {/* XP progress bar */}
            <div className="space-y-1">
              <div className="h-2.5 rounded-full bg-[#E6EBF1] border border-[#CFD7E2] overflow-hidden">
                <div
                  className="h-full rounded-full bg-[#D61F2C] transition-all duration-300"
                  style={{ width: `${Math.max(5, levelInfo.progressPct)}%` }}
                />
              </div>
              <div className="flex justify-between text-[10px] font-bold text-[#526071]">
                <span>{progress.totalTrips} viajes completados</span>
                <span>
                  {levelInfo.nextLevelXp
                    ? `Faltan ${levelInfo.xpToNext} XP`
                    : 'Nivel máximo'}
                </span>
              </div>
            </div>

            <div className="h-px bg-[#E6EBF1]" />

            {/* Actionable daily missions right on Home */}
            <div className="space-y-2.5">
              <div className="flex items-center justify-between">
                <h2 className="font-display font-extrabold text-xs uppercase tracking-wider text-[#526071] flex items-center gap-1.5">
                  <Sparkles className="w-3.5 h-3.5 text-[#D61F2C]" />
                  <span>Misiones activas</span>
                </h2>
                {claimableCount > 0 && (
                  <span className="px-2 py-0.5 rounded-full bg-[#D61F2C] text-white text-[10px] font-extrabold">
                    {claimableCount} lista{claimableCount > 1 ? 's' : ''}
                  </span>
                )}
              </div>

              {featuredMissions.length === 0 ? (
                <div className="rounded-2xl bg-[#F2F4F7] p-3 flex items-center gap-2 text-xs font-bold text-[#16A34A]">
                  <Check className="w-4 h-4 stroke-[3]" />
                  <span>¡Todas tus misiones activas están reclamadas!</span>
                </div>
              ) : (
                <div className="space-y-2">
                  {featuredMissions.map((m) => {
                    const pct = Math.round(
                      (m.current / m.definition.target) * 100
                    );
                    return (
                      <div
                        key={m.definition.id}
                        className={`rounded-2xl p-3 space-y-2 border-2 ${
                          m.completed
                            ? 'bg-[#FFF8F8] border-[#D61F2C]/40'
                            : 'bg-[#F2F4F7] border-[#E2E7EE]'
                        }`}
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <p className="font-display font-bold text-xs text-[#18202C]">
                              {m.definition.title}
                            </p>
                            <p className="text-[11px] text-[#526071] leading-snug">
                              {m.definition.description}
                            </p>
                          </div>
                          <span className="shrink-0 px-2 py-0.5 rounded-lg bg-white border border-[#DCE2EA] text-[10px] font-extrabold text-[#D61F2C]">
                            +{m.definition.xpReward} XP
                          </span>
                        </div>

                        {m.completed ? (
                          <button
                            type="button"
                            onClick={() => onClaimMission(m.definition.id)}
                            className="btn-tactile-red w-full py-2 px-3 rounded-xl font-display font-bold text-xs cursor-pointer"
                          >
                            Reclamar +{m.definition.xpReward} XP
                          </button>
                        ) : (
                          <div className="flex items-center gap-2">
                            <div className="flex-1 h-1.5 rounded-full bg-[#DCE2EA] overflow-hidden">
                              <div
                                className="h-full rounded-full bg-[#D61F2C]"
                                style={{ width: `${pct}%` }}
                              />
                            </div>
                            <span className="text-[10px] font-bold text-[#526071]">
                              {m.current}/{m.definition.target}
                            </span>
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}

              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => onOpenProfile('pass')}
                  className="btn-tactile-gray py-2.5 px-3 rounded-2xl font-display font-bold text-xs text-[#18202C] cursor-pointer"
                >
                  Misiones y medallas
                </button>
                <button
                  type="button"
                  onClick={() => onOpenProfile('ranking')}
                  className="btn-tactile-gray py-2.5 px-3 rounded-2xl font-display font-bold text-xs text-[#D61F2C] cursor-pointer"
                >
                  Ver Leaderboard →
                </button>
              </div>
            </div>
          </section>
        </div>
      </div>
    </div>
  );
}
