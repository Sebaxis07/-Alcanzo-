import { useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  ArrowDownUp,
  Building2,
  Bus,
  Clock,
  Footprints,
  Home,
  Loader2,
  Map as MapIcon,
  Play,
  SlidersHorizontal,
} from 'lucide-react';
import { formatTimeHHMM, parseHHMMToSeconds } from '../../motor/src/geometry';
import type {
  BusLeg,
  CityConfig,
  CityData,
  Journey,
  Point,
  ShapesData,
} from '../../motor/src/types';
import type { Campus, City, HomeLocation, TripDirection } from '../types/app';
import {
  WALK_PACE_MPS,
  type UserPreferences,
} from '../types/preferences';
import { calculateDistanceKm, formatDistanceKm } from '../utils/distance';
import {
  loadAntofagastaBundle,
  loadAntofagastaShapes,
  planTransitTrip,
} from '../services/transitEngine';
import { RouteMap } from '../components/RouteMap';

interface TripScreenProps {
  city: City;
  campus: Campus;
  home: HomeLocation;
  direction: TripDirection;
  isOnline: boolean;
  preferences: UserPreferences;
  onUpdatePreferences: (patch: Partial<UserPreferences>) => void;
  onChangeDirection: (dir: TripDirection) => void;
  onStartGuide: (
    journey: Journey,
    config: CityConfig,
    meta: { direction: TripDirection; wasOnTimeTarget: boolean }
  ) => void;
  onOfflinePlan?: () => void;
}

const LABEL_TEXT: Record<Journey['label'], string> = {
  fastest: 'Más rápida',
  middle: 'Intermedia',
  later: 'Llega más tarde',
  walk: 'A pie',
};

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

export function TripScreen({
  city,
  campus,
  home,
  direction,
  isOnline,
  preferences,
  onUpdatePreferences,
  onChangeDirection,
  onStartGuide,
  onOfflinePlan,
}: TripScreenProps) {
  const [timeMode, setTimeMode] = useState<'now' | 'arrive'>('now');
  const [targetTimeStr, setTargetTimeStr] = useState('08:30');
  const [showOptions, setShowOptions] = useState(false);

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [journeys, setJourneys] = useState<Journey[]>([]);
  const [selectedIdx, setSelectedIdx] = useState(0);
  const [elapsedMs, setElapsedMs] = useState<number | null>(null);
  const [cityConfig, setCityConfig] = useState<CityConfig | null>(null);
  const [cityData, setCityData] = useState<CityData | null>(null);
  const [shapes, setShapes] = useState<ShapesData>({});

  const isGoingToCampus = direction === 'to-campus';
  const distanceKm = calculateDistanceKm(
    { lat: home.lat, lng: home.lng },
    campus.coords
  );

  useEffect(() => {
    if (!city.hasBusData) {
      setJourneys([]);
      setError(null);
      setLoading(false);
      return;
    }

    let cancelled = false;
    setLoading(true);
    setError(null);

    const origin = isGoingToCampus
      ? { lat: home.lat, lon: home.lng }
      : { lat: campus.coords.lat, lon: campus.coords.lng };
    const destination = isGoingToCampus
      ? { lat: campus.coords.lat, lon: campus.coords.lng }
      : { lat: home.lat, lon: home.lng };

    const timeSec =
      timeMode === 'now' ? nowSeconds() : parseHHMMToSeconds(targetTimeStr);

    Promise.all([
      planTransitTrip({
        origin,
        destination,
        date: todayIsoDate(),
        time: timeSec,
        mode: timeMode === 'now' ? 'depart' : 'arrive',
        passenger: preferences.fareType,
        walkSpeedMps: WALK_PACE_MPS[preferences.walkPace],
        arriveEarlySeconds: preferences.arriveEarlyMinutes * 60,
        maxWalkMeters: preferences.maxWalkMeters,
        maxTransfers: preferences.maxTransfers,
      }),
      loadAntofagastaBundle(),
      loadAntofagastaShapes().catch(() => ({} as ShapesData)),
    ])
      .then(([res, bundle, loadedShapes]) => {
        if (cancelled) return;
        setJourneys(res.journeys);
        setSelectedIdx(0);
        setElapsedMs(res.elapsedMs);
        setCityConfig(res.config);
        setCityData(bundle.city);
        setShapes(loadedShapes);
        if (!isOnline && res.journeys.length > 0) {
          onOfflinePlan?.();
        }
      })
      .catch((err) => {
        if (cancelled) return;
        setError(
          err instanceof Error
            ? err.message
            : 'No se pudieron calcular recorridos.'
        );
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [
    city.id,
    city.hasBusData,
    campus.coords.lat,
    campus.coords.lng,
    home.lat,
    home.lng,
    isGoingToCampus,
    timeMode,
    targetTimeStr,
    preferences.fareType,
    preferences.walkPace,
    preferences.arriveEarlyMinutes,
    preferences.maxWalkMeters,
    preferences.maxTransfers,
  ]);

  const stopCoords = useMemo(() => {
    const map = new Map<string, Point>();
    if (!cityData) return map;
    for (const s of cityData.stops) {
      map.set(s[0], { lat: s[2], lon: s[3] });
    }
    return map;
  }, [cityData]);

  const activeJourney = journeys[selectedIdx] ?? journeys[0] ?? null;

  return (
    <div className="flex-1 flex flex-col px-4 lg:px-8 pt-5 lg:pt-7 pb-6 gap-4 w-full lg:max-w-[1360px] lg:mx-auto animate-step-in">
      <div className="flex items-center justify-between gap-2">
        <div>
          <span className="text-[11px] font-bold uppercase tracking-wider text-[#D61F2C]">
            Motor local · {city.name}
          </span>
          <h1 className="font-display text-2xl lg:text-[28px] font-extrabold text-[#18202C] tracking-tight">
            {isGoingToCampus ? 'Ir a la sede' : 'Volver a casa'}
          </h1>
        </div>
        {elapsedMs !== null && city.hasBusData && (
          <span className="px-2.5 py-1 rounded-xl bg-[#E6EBF1] text-[11px] font-bold text-[#526071]">
            {elapsedMs} ms · offline
          </span>
        )}
      </div>

      {!city.hasBusData ? (
        <div className="card-tactile rounded-3xl p-6 text-center space-y-2.5 max-w-lg">
          <div className="w-12 h-12 mx-auto rounded-2xl bg-[#FEF3C7] text-[#B45309] flex items-center justify-center">
            <Bus className="w-6 h-6" />
          </div>
          <h2 className="font-display font-extrabold text-base text-[#18202C]">
            Micros próximamente en {city.name}
          </h2>
          <p className="text-xs text-[#526071] leading-relaxed">
            Por ahora el motor propio de micros está activo para <strong>Antofagasta</strong>. Distancia lineal guardada: {formatDistanceKm(distanceKm)}.
          </p>
        </div>
      ) : (
        <div className="flex flex-col lg:grid lg:grid-cols-[430px_1fr] lg:gap-6 lg:items-start">
          {/* Left column: Controls + 3 alternatives */}
          <div className="space-y-3.5">
            {/* Direction toggle */}
            <div className="grid grid-cols-2 gap-2 p-1.5 rounded-2xl bg-[#E6EBF1] border border-[#D3DAE3]">
              <button
                type="button"
                onClick={() => onChangeDirection('to-campus')}
                className={`py-2 px-3 rounded-xl font-display font-bold text-xs transition-all cursor-pointer ${
                  isGoingToCampus
                    ? 'bg-white text-[#D61F2C] shadow-sm border border-[#D8DEE6]'
                    : 'text-[#526071]'
                }`}
              >
                Ir a la sede
              </button>
              <button
                type="button"
                onClick={() => onChangeDirection('to-home')}
                className={`py-2 px-3 rounded-xl font-display font-bold text-xs transition-all cursor-pointer ${
                  !isGoingToCampus
                    ? 'bg-white text-[#D61F2C] shadow-sm border border-[#D8DEE6]'
                    : 'text-[#526071]'
                }`}
              >
                Volver a casa
              </button>
            </div>

            {/* Origin -> Destination compact card */}
            <div className="card-tactile rounded-2xl p-3.5 space-y-2">
              <div className="flex items-center gap-2.5">
                <div className="w-7 h-7 rounded-lg bg-[#FDECEE] text-[#D61F2C] flex items-center justify-center shrink-0">
                  {isGoingToCampus ? (
                    <Home className="w-3.5 h-3.5" />
                  ) : (
                    <Building2 className="w-3.5 h-3.5" />
                  )}
                </div>
                <p className="text-xs font-bold text-[#18202C] truncate flex-1">
                  {isGoingToCampus ? home.address : campus.name}
                </p>
                <button
                  type="button"
                  onClick={() =>
                    onChangeDirection(isGoingToCampus ? 'to-home' : 'to-campus')
                  }
                  aria-label="Invertir origen y destino"
                  className="w-7 h-7 rounded-lg bg-[#F2F4F7] border border-[#DCE2EA] flex items-center justify-center text-[#526071] cursor-pointer"
                >
                  <ArrowDownUp className="w-3.5 h-3.5 text-[#D61F2C]" />
                </button>
              </div>

              <div className="flex items-center gap-2.5">
                <div className="w-7 h-7 rounded-lg bg-[#18202C] text-white flex items-center justify-center shrink-0">
                  {isGoingToCampus ? (
                    <Building2 className="w-3.5 h-3.5" />
                  ) : (
                    <Home className="w-3.5 h-3.5" />
                  )}
                </div>
                <p className="text-xs font-bold text-[#18202C] truncate flex-1">
                  {isGoingToCampus ? campus.name : home.address}
                </p>
              </div>
            </div>

            {/* Time mode + Opciones (máx. caminata y transbordos) */}
            <div className="card-tactile rounded-2xl p-3 space-y-2.5">
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setTimeMode('now')}
                  className={`flex-1 min-h-[44px] py-2 px-2.5 rounded-xl text-xs font-bold border-2 cursor-pointer ${
                    timeMode === 'now'
                      ? 'bg-[#FDECEE] border-[#D61F2C] text-[#D61F2C]'
                      : 'bg-[#F2F4F7] border-transparent text-[#526071]'
                  }`}
                >
                  Salgo ahora
                </button>
                <button
                  type="button"
                  onClick={() => setTimeMode('arrive')}
                  className={`flex-1 min-h-[44px] py-2 px-2.5 rounded-xl text-xs font-bold border-2 cursor-pointer ${
                    timeMode === 'arrive'
                      ? 'bg-[#FDECEE] border-[#D61F2C] text-[#D61F2C]'
                      : 'bg-[#F2F4F7] border-transparent text-[#526071]'
                  }`}
                >
                  Llegar a las
                </button>
                {timeMode === 'arrive' && (
                  <input
                    type="time"
                    value={targetTimeStr}
                    onChange={(e) => setTargetTimeStr(e.target.value)}
                    aria-label="Hora de llegada deseada"
                    className="min-h-[44px] px-2.5 py-1.5 rounded-xl bg-white border-2 border-[#D3DAE3] text-xs font-bold text-[#18202C]"
                  />
                )}
              </div>

              {timeMode === 'arrive' && preferences.arriveEarlyMinutes > 0 && (
                <p className="text-[11px] font-semibold text-[#526071] px-1">
                  Con tu holgura de {preferences.arriveEarlyMinutes} min antes (ajustable en Perfil → Ajustes).
                </p>
              )}

              <div className="flex items-center justify-between gap-2 pt-0.5">
                <span className="text-[11px] font-semibold text-[#526071]">
                  Máx. {preferences.maxWalkMeters} m ·{' '}
                  {preferences.maxTransfers === 0
                    ? 'Solo directa'
                    : `Hasta ${preferences.maxTransfers} transb.`}
                </span>
                <button
                  type="button"
                  onClick={() => setShowOptions((v) => !v)}
                  aria-expanded={showOptions}
                  className={`min-h-[44px] px-3 rounded-xl text-xs font-bold inline-flex items-center gap-1.5 border-2 cursor-pointer ${
                    showOptions
                      ? 'bg-[#18202C] text-white border-[#18202C]'
                      : 'bg-[#EEF1F5] text-[#18202C] border-transparent'
                  }`}
                >
                  <SlidersHorizontal className="w-3.5 h-3.5" />
                  <span>Opciones</span>
                </button>
              </div>

              {showOptions && (
                <div className="pt-2 border-t border-[#E6EBF1] space-y-3 animate-step-in">
                  <div className="space-y-1.5">
                    <div className="flex justify-between text-[11px] font-bold">
                      <span className="text-[#18202C]">Máximo de caminata</span>
                      <span className="text-[#D61F2C]">
                        {preferences.maxWalkMeters} m
                      </span>
                    </div>
                    <div className="grid grid-cols-3 gap-1.5">
                      {([400, 600, 900] as const).map((m) => (
                        <button
                          key={m}
                          type="button"
                          onClick={() =>
                            onUpdatePreferences({ maxWalkMeters: m })
                          }
                          className={`min-h-[44px] rounded-xl text-xs font-bold border-2 cursor-pointer ${
                            preferences.maxWalkMeters === m
                              ? 'bg-[#D61F2C] text-white border-[#93121C]'
                              : 'bg-[#F2F4F7] text-[#18202C] border-transparent'
                          }`}
                        >
                          {m} m
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="space-y-1.5">
                    <div className="flex justify-between text-[11px] font-bold">
                      <span className="text-[#18202C]">Máximo de transbordos</span>
                      <span className="text-[#D61F2C]">
                        {preferences.maxTransfers === 0
                          ? 'Solo directa'
                          : `Hasta ${preferences.maxTransfers}`}
                      </span>
                    </div>
                    <div className="grid grid-cols-3 gap-1.5">
                      {(
                        [
                          { val: 0, label: 'Directa (0)' },
                          { val: 1, label: 'Hasta 1' },
                          { val: 2, label: 'Hasta 2' },
                        ] as const
                      ).map((opt) => (
                        <button
                          key={opt.val}
                          type="button"
                          onClick={() =>
                            onUpdatePreferences({ maxTransfers: opt.val })
                          }
                          className={`min-h-[44px] rounded-xl text-xs font-bold border-2 cursor-pointer ${
                            preferences.maxTransfers === opt.val
                              ? 'bg-[#D61F2C] text-white border-[#93121C]'
                              : 'bg-[#F2F4F7] text-[#18202C] border-transparent'
                          }`}
                        >
                          {opt.label}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>
              )}
            </div>

            {/* Mandatory 2025 reference notice */}
            <div
              role="note"
              className="px-3 py-2 rounded-xl bg-[#FEF3C7] border border-[#F59E0B]/40 text-[11px] font-bold text-[#92400E] flex items-center gap-2"
            >
              <Clock className="w-3.5 h-3.5 shrink-0" />
              <span>
                {cityConfig?.referenceNotice ??
                  'Horario de referencia 2025: confirma en el paradero'}
              </span>
            </div>

            {loading && (
              <div className="card-tactile rounded-2xl p-6 flex items-center justify-center gap-2.5 text-sm font-bold text-[#526071]">
                <Loader2 className="w-5 h-5 text-[#D61F2C] animate-spin" />
                <span>Calculando alternativas en micro...</span>
              </div>
            )}

            {error && (
              <div className="card-tactile rounded-2xl p-4 flex items-start gap-2.5 text-xs font-semibold text-[#92400E] bg-[#FEF3C7]/60">
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                <span>{error}</span>
              </div>
            )}

            {!loading && !error && journeys.length === 0 && (
              <div className="card-tactile rounded-2xl p-5 text-center space-y-1.5">
                <p className="font-display font-bold text-sm text-[#18202C]">
                  No encontramos recorridos en micro para ese horario
                </p>
                <p className="text-xs text-[#526071]">
                  Prueba con otra hora o revisa que tu casa esté dentro del área urbana de Antofagasta.
                </p>
              </div>
            )}

            {/* 3 alternatives list */}
            {!loading && !error && journeys.length > 0 && (
              <div className="space-y-3">
                {journeys.map((j, idx) => {
                  const busLegs = j.legs.filter(
                    (l): l is BusLeg => l.kind === 'bus'
                  );
                  const walkMins = Math.max(1, Math.round(j.walkSeconds / 60));
                  const isSelected = idx === selectedIdx;

                  return (
                    <article
                      key={`${j.label}-${idx}`}
                      onClick={() => setSelectedIdx(idx)}
                      className={`rounded-3xl p-4 space-y-3 cursor-pointer ${
                        isSelected
                          ? 'card-tactile-selected'
                          : 'card-tactile card-tactile-interactive'
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <div className="flex items-center gap-1.5 flex-wrap">
                            <span
                              className={`px-2 py-0.5 rounded-lg text-[10px] font-extrabold uppercase tracking-wider ${
                                isSelected
                                  ? 'bg-[#D61F2C] text-white'
                                  : 'bg-[#EEF1F5] text-[#18202C]'
                              }`}
                            >
                              {LABEL_TEXT[j.label]}
                            </span>
                            {j.nextDay && (
                              <span className="px-2 py-0.5 rounded-lg bg-[#FEF3C7] text-[#B45309] text-[10px] font-bold">
                                Día siguiente
                              </span>
                            )}
                          </div>
                          <p className="mt-1.5 font-display font-extrabold text-lg text-[#18202C]">
                            Sal {formatTimeHHMM(j.leaveAt)} → Llega{' '}
                            {formatTimeHHMM(j.arriveAt)}
                          </p>
                        </div>

                        <div className="text-right shrink-0">
                          <p className="font-display font-extrabold text-sm text-[#18202C]">
                            ${j.fare.toLocaleString('es-CL')}
                          </p>
                          <p className="text-[10px] font-semibold text-[#526071]">
                            estimado
                          </p>
                        </div>
                      </div>

                      {busLegs.length > 0 ? (
                        <div className="space-y-2">
                          <div className="flex items-center gap-1.5 flex-wrap">
                            {busLegs.map((leg, i) => (
                              <span
                                key={`${leg.tripId}-${i}`}
                                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-xl text-xs font-extrabold text-white"
                                style={{
                                  backgroundColor: leg.routeColor || '#D61F2C',
                                }}
                              >
                                <Bus className="w-3.5 h-3.5" />
                                <span>{leg.route}</span>
                              </span>
                            ))}
                            <span className="text-[11px] font-semibold text-[#526071] ml-1">
                              {j.transfers === 0
                                ? 'Directa'
                                : `${j.transfers} trasbordo${j.transfers > 1 ? 's' : ''}`}
                            </span>
                          </div>

                          <div className="rounded-2xl bg-[#F2F4F7] p-2.5 space-y-1.5 text-xs text-[#18202C]">
                            {busLegs.map((leg, i) => (
                              <div
                                key={`${leg.tripId}-detail-${i}`}
                                className="leading-snug"
                              >
                                <span className="font-bold text-[#D61F2C]">
                                  {leg.route}:
                                </span>{' '}
                                sube en <strong>{leg.boardStopName}</strong> (
                                {formatTimeHHMM(leg.departure)}) y baja en{' '}
                                <strong>{leg.alightStopName}</strong> (
                                {formatTimeHHMM(leg.arrival)})
                              </div>
                            ))}
                          </div>
                        </div>
                      ) : (
                        <p className="text-xs font-semibold text-[#526071]">
                          Caminar directo es tan rápido o mejor que esperar micro.
                        </p>
                      )}

                      <div className="flex items-center justify-between gap-2 pt-0.5">
                        <span className="inline-flex items-center gap-1 text-xs font-semibold text-[#526071]">
                          <Footprints className="w-3.5 h-3.5 text-[#526071]" />
                          <span>{walkMins} min caminando (aprox.)</span>
                        </span>

                        {cityConfig && (
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              onStartGuide(j, cityConfig, {
                                direction,
                                wasOnTimeTarget: timeMode === 'arrive',
                              });
                            }}
                            className="btn-tactile-red py-2 px-4 rounded-xl font-display font-bold text-xs inline-flex items-center gap-1.5 cursor-pointer"
                          >
                            <Play className="w-3.5 h-3.5 fill-current" />
                            <span>Iniciar</span>
                          </button>
                        )}
                      </div>
                    </article>
                  );
                })}
              </div>
            )}
          </div>

          {/* Right column (desktop only): Live route preview map */}
          <div className="hidden lg:flex flex-col gap-3 sticky top-6">
            <div className="card-tactile rounded-3xl p-4 bg-white space-y-3">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <MapIcon className="w-4 h-4 text-[#D61F2C]" />
                  <h2 className="font-display font-extrabold text-sm text-[#18202C]">
                    {activeJourney
                      ? `Vista previa · ${LABEL_TEXT[activeJourney.label]}`
                      : 'Mapa del recorrido'}
                  </h2>
                </div>
                {activeJourney && (
                  <span className="text-xs font-bold text-[#526071]">
                    {formatTimeHHMM(activeJourney.leaveAt)} →{' '}
                    {formatTimeHHMM(activeJourney.arriveAt)}
                  </span>
                )}
              </div>

              {activeJourney ? (
                <RouteMap
                  journey={activeJourney}
                  shapes={shapes}
                  stopCoords={stopCoords}
                  isOnline={isOnline}
                  heightClass="h-[calc(100dvh-13rem)] min-h-[460px]"
                />
              ) : (
                <div className="h-[460px] rounded-2xl bg-[#E8EDF3] border-2 border-[#DCE2EA] flex items-center justify-center text-sm font-semibold text-[#526071]">
                  Selecciona o calcula una ruta para ver el trazado en el mapa.
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
