import { Fragment, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  Bell,
  Bus,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  ChevronUp,
  Clock,
  Footprints,
  Info,
  LocateFixed,
  MapPin,
  Navigation,
  RefreshCw,
  Sparkles,
  Trophy,
  X,
  XCircle,
} from 'lucide-react';
import { formatTimeHHMM } from '../../motor/src/geometry';
import type { BusLeg, CityData, Journey, Point, ShapesData } from '../../motor/src/types';
import type { TripRewardSummary } from '../types/gamification';
import {
  advanceGuideStep,
  confirmBoarded,
  createGuideState,
  processGpsUpdate,
  type GpsSample,
  type GuideContext,
} from '../../guia/src/guideMachine';
import { attachWakeLock, playAlertBeep } from '../../guia/src/wakeLock';
import { useLiveLocation } from '../hooks/useLiveLocation';
import {
  getLiveBusesForLeg,
  type LiveBusVehicle,
} from '../services/liveBuses';
import { RouteMap } from '../components/RouteMap';

interface GuideScreenProps {
  journey: Journey;
  cityData: CityData;
  shapes: ShapesData;
  referenceNotice: string;
  isOnline: boolean;
  hasAccount: boolean;
  keepScreenAwake?: boolean;
  soundAlerts?: boolean;
  onTripArrived: (journey: Journey) => TripRewardSummary;
  onOpenProfile: () => void;
  onRecalculate: () => void;
  onFinish: () => void;
}

function nowDaySeconds(): number {
  const d = new Date();
  return d.getHours() * 3600 + d.getMinutes() * 60 + d.getSeconds();
}

function formatMinutes(seconds: number): number {
  return Math.max(1, Math.round(seconds / 60));
}

export function GuideScreen({
  journey,
  cityData,
  shapes,
  referenceNotice,
  isOnline,
  hasAccount,
  keepScreenAwake = true,
  soundAlerts = true,
  onTripArrived,
  onOpenProfile,
  onRecalculate,
  onFinish,
}: GuideScreenProps) {
  const [guide, setGuide] = useState(() => createGuideState(journey));
  const [showGpsHint, setShowGpsHint] = useState(false);
  const [showReferenceNotice, setShowReferenceNotice] = useState(true);
  const [showStepsList, setShowStepsList] = useState(false);
  const [liveBuses, setLiveBuses] = useState<LiveBusVehicle[]>([]);
  const [reward, setReward] = useState<TripRewardSummary | null>(null);
  const rewardedRef = useRef(false);

  // Registrar recompensa una sola vez al alcanzar el estado 'arrived'
  useEffect(() => {
    if (guide.phase === 'arrived' && !rewardedRef.current) {
      rewardedRef.current = true;
      const summary = onTripArrived(journey);
      setReward(summary);
    }
  }, [guide.phase, journey, onTripArrived]);

  const stopCoordsById = useMemo(() => {
    const map = new Map<string, Point>();
    for (const s of cityData.stops) {
      map.set(s[0], { lat: s[2], lon: s[3] });
    }
    return map;
  }, [cityData]);

  const guideCtx: GuideContext = useMemo(
    () => ({ stopCoordsById, shapes }),
    [stopCoordsById, shapes]
  );

  // Reiniciar si cambia el journey (ej. al recalcular)
  useEffect(() => {
    rewardedRef.current = false;
    setReward(null);
    setGuide(createGuideState(journey));
  }, [journey]);

  // Mantener pantalla encendida con Wake Lock solo si el usuario lo dejó activado
  useEffect(() => {
    if (!keepScreenAwake) return;
    return attachWakeLock();
  }, [keepScreenAwake]);

  // Reproducir aviso sonoro al entrar en "Prepárate para bajar" o "Llegaste" si el sonido está activado
  useEffect(() => {
    if (guide.shouldAlertSound && soundAlerts) {
      playAlertBeep();
    }
  }, [guide.shouldAlertSound, guide.phase, soundAlerts]);

  // Detección automática y resiliente de ubicación (GPS + fallback Wi-Fi/red)
  const handleGpsSample = useCallback(
    (sample: GpsSample) => {
      setShowGpsHint(false);
      setGuide((prev) =>
        processGpsUpdate(prev, sample, nowDaySeconds(), guideCtx)
      );
    },
    [guideCtx]
  );

  const {
    status: locationStatus,
    errorMessage: gpsError,
    retry: retryLocation,
  } = useLiveLocation(handleGpsSample);

  const currentLeg = guide.journey.legs[guide.legIndex];
  const nextBusLeg =
    guide.journey.legs[guide.legIndex + 1]?.kind === 'bus'
      ? (guide.journey.legs[guide.legIndex + 1] as BusLeg)
      : null;

  const trackedBusLeg: BusLeg | null =
    currentLeg?.kind === 'bus'
      ? currentLeg
      : guide.phase === 'walk_to_stop'
        ? nextBusLeg
        : null;

  // Ubicación de micros en mapa (API GTFS-RT si está configurada o estimación sobre trazado)
  useEffect(() => {
    if (!trackedBusLeg || guide.phase === 'arrived') {
      setLiveBuses([]);
      return;
    }

    let cancelled = false;
    const controller = new AbortController();

    const refresh = () => {
      getLiveBusesForLeg(
        trackedBusLeg,
        shapes,
        stopCoordsById,
        nowDaySeconds(),
        { isOnline, signal: controller.signal }
      ).then((vehicles) => {
        if (!cancelled) setLiveBuses(vehicles);
      });
    };

    refresh();
    const intervalId = window.setInterval(refresh, 10_000);

    return () => {
      cancelled = true;
      controller.abort();
      window.clearInterval(intervalId);
    };
  }, [trackedBusLeg, shapes, stopCoordsById, isOnline, guide.phase]);

  const userPos = guide.lastValidSample
    ? { lat: guide.lastValidSample.lat, lon: guide.lastValidSample.lon }
    : null;

  const totalSteps = guide.journey.legs.length;
  const currentStepNumber = Math.min(guide.legIndex + 1, totalSteps);
  const totalTripMinutes =
    journey.arriveAt > journey.leaveAt
      ? formatMinutes(journey.arriveAt - journey.leaveAt)
      : null;

  const showMissedBusAction =
    guide.phase === 'walk_to_stop' || guide.phase === 'waiting';

  const onBoardProgress =
    currentLeg?.kind === 'bus'
      ? (() => {
          const totalStops = Math.max(1, currentLeg.stops.length - 1);
          const completed = Math.max(0, totalStops - guide.stopsRemaining);
          return {
            totalStops,
            pct: Math.min(100, Math.max(6, Math.round((completed / totalStops) * 100))),
          };
        })()
      : null;

  return (
    <div className="flex-1 flex flex-col min-h-full w-full lg:max-w-[1360px] lg:mx-auto lg:px-8 lg:py-6 animate-step-in">
      {/* Header compacto sin acciones duplicadas */}
      <header className="px-4 pt-3 pb-2.5 lg:px-0 lg:pt-0 lg:pb-4 shrink-0">
        <div className="flex items-center justify-between gap-2.5">
          <button
            type="button"
            onClick={onFinish}
            aria-label="Terminar guía y volver"
            className="btn-tactile-gray inline-flex items-center justify-center w-10 h-10 rounded-2xl shrink-0 cursor-pointer"
          >
            <ArrowLeft className="w-5 h-5 text-[#18202C]" />
          </button>

          <div className="flex-1 min-w-0">
            <div className="flex items-center gap-1.5">
              <span className="text-[10px] font-extrabold uppercase tracking-wider text-[#D61F2C]">
                Guía paso a paso
              </span>
              {totalSteps > 0 && guide.phase !== 'arrived' && (
                <span className="text-[10px] font-bold text-[#526071]">
                  · Paso {currentStepNumber}/{totalSteps}
                </span>
              )}
            </div>
            <div className="flex items-baseline gap-2 min-w-0">
              <p className="font-display font-extrabold text-base lg:text-xl text-[#18202C] truncate">
                Llegada est. {formatTimeHHMM(journey.arriveAt)}
              </p>
              {totalTripMinutes !== null && (
                <span className="text-[11px] font-bold text-[#526071] shrink-0">
                  ({totalTripMinutes} min)
                </span>
              )}
            </div>
          </div>

          {/* Indicador compacto de estado GPS */}
          <button
            type="button"
            onClick={() => {
              if (gpsError) setShowGpsHint((v) => !v);
            }}
            aria-label={
              locationStatus === 'active'
                ? 'GPS activo'
                : gpsError
                  ? 'Modo manual: ver detalle del GPS'
                  : 'Buscando señal GPS'
            }
            className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl text-[11px] font-extrabold shrink-0 border transition-colors ${
              locationStatus === 'active'
                ? 'bg-[#DCFCE7] border-[#86EFAC] text-[#15803D]'
                : gpsError
                  ? 'bg-[#FEF3C7] border-[#F59E0B]/50 text-[#92400E] cursor-pointer'
                  : 'bg-white border-[#D8DEE6] text-[#526071]'
            }`}
          >
            <span
              className={`w-2 h-2 rounded-full ${
                locationStatus === 'active'
                  ? 'bg-[#16A34A]'
                  : gpsError
                    ? 'bg-[#D97706]'
                    : 'bg-[#94A3B8] animate-pulse'
              }`}
            />
            <span>
              {locationStatus === 'active'
                ? 'GPS'
                : gpsError
                  ? 'Manual'
                  : 'GPS…'}
            </span>
          </button>
        </div>

        {/* Detalle desplegable de GPS manual con botón de reintento */}
        {gpsError && showGpsHint && (
          <div className="mt-2 px-3 py-2 rounded-xl bg-white border border-[#D8DEE6] flex items-center justify-between gap-2 text-[11px] font-medium text-[#526071]">
            <span className="min-w-0 flex-1">{gpsError}</span>
            <button
              type="button"
              onClick={retryLocation}
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[#FDECEE] text-[#D61F2C] font-extrabold text-[11px] shrink-0 cursor-pointer hover:bg-[#FAD4D8]"
            >
              <LocateFixed className="w-3 h-3" />
              <span>Reintentar</span>
            </button>
            <button
              type="button"
              onClick={() => setShowGpsHint(false)}
              aria-label="Cerrar aviso de GPS"
              className="text-[#526071] hover:text-[#18202C] p-0.5 shrink-0 cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        )}

        {/* Aviso compacto de horario de referencia 2025 */}
        {journey.source === 'reference' && showReferenceNotice && (
          <div className="mt-2 px-2.5 py-1.5 rounded-xl bg-[#FEF3C7]/90 border border-[#F59E0B]/40 flex items-center justify-between gap-2 text-[11px] font-semibold text-[#92400E]">
            <div className="flex items-center gap-1.5 min-w-0">
              <Info className="w-3.5 h-3.5 shrink-0" />
              <span className="truncate">{referenceNotice}</span>
            </div>
            <button
              type="button"
              onClick={() => setShowReferenceNotice(false)}
              aria-label="Ocultar aviso de horario"
              className="text-[#92400E]/80 hover:text-[#92400E] p-0.5 shrink-0 cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        )}
      </header>

      {/* Cuerpo principal: Mapa protagonista arriba en móvil, 2 columnas en desktop */}
      <div className="flex-1 flex flex-col lg:grid lg:grid-cols-[420px_1fr] lg:gap-6 min-h-0">
        {/* Mapa (protagonista en móvil, columna derecha en desktop) */}
        <div
          className={`lg:order-2 flex-1 relative ${
            guide.phase === 'arrived'
              ? 'min-h-[160px] lg:min-h-[460px]'
              : 'min-h-[250px] lg:min-h-[480px]'
          }`}
        >
          <RouteMap
            journey={journey}
            shapes={shapes}
            stopCoords={stopCoordsById}
            userPosition={userPos}
            isOnline={isOnline}
            activeLegIndex={guide.phase === 'arrived' ? undefined : guide.legIndex}
            guidePhase={guide.phase}
            liveBuses={liveBuses}
            focusActiveLeg={guide.phase !== 'arrived'}
            showFocusControls
            heightClass={
              guide.phase === 'arrived'
                ? 'h-full min-h-[160px] lg:h-[calc(100dvh-10.5rem)] lg:min-h-[460px]'
                : 'h-full min-h-[250px] lg:h-[calc(100dvh-10.5rem)] lg:min-h-[480px]'
            }
            containerClassName="guide-map-sheet-offset rounded-none border-y border-[#CFD7E2] lg:rounded-3xl lg:border-2 lg:border-[#CFD7E2]"
          />
        </div>

        {/* Panel inferior anclado en móvil / columna izquierda en desktop */}
        <section className="lg:order-1 relative z-20 -mt-4 lg:mt-0 bg-[#F2F4F7] lg:bg-transparent rounded-t-[26px] lg:rounded-none border-t-2 border-[#CFD7E2] lg:border-0 shadow-[0_-10px_28px_-14px_rgba(24,32,44,0.22)] lg:shadow-none px-4 pt-2.5 pb-4 lg:p-0 flex flex-col gap-3 shrink-0">
          {/* Indicador visual de hoja inferior en móvil */}
          <div className="w-10 h-1 rounded-full bg-[#C5CDD8] mx-auto lg:hidden" />

          {/* Barra de progreso paso a paso + desplegable de recorrido completo */}
          {totalSteps > 0 && (
            <div className="flex items-center justify-between gap-2">
              <div
                className="flex items-center gap-1 overflow-x-auto no-scrollbar py-0.5 min-w-0"
                aria-label="Progreso del recorrido"
              >
                {guide.journey.legs.map((leg, idx) => {
                  const isDone =
                    guide.phase === 'arrived' || idx < guide.legIndex;
                  const isCurrent =
                    guide.phase !== 'arrived' && idx === guide.legIndex;

                  return (
                    <Fragment key={idx}>
                      {idx > 0 && (
                        <ChevronRight className="w-3 h-3 text-[#94A3B8] shrink-0" />
                      )}
                      <span
                        className={`inline-flex items-center gap-1 px-2 py-1 rounded-lg text-[11px] font-extrabold shrink-0 border ${
                          isCurrent
                            ? 'bg-[#FDECEE] border-[#D61F2C] text-[#D61F2C]'
                            : isDone
                              ? 'bg-[#DCFCE7] border-[#86EFAC] text-[#15803D]'
                              : 'bg-white border-[#D8DEE6] text-[#526071]'
                        }`}
                      >
                        {isDone ? (
                          <Check className="w-3 h-3" />
                        ) : leg.kind === 'walk' ? (
                          <Footprints className="w-3 h-3" />
                        ) : (
                          <Bus className="w-3 h-3" />
                        )}
                        <span>
                          {leg.kind === 'walk' ? 'A pie' : leg.route}
                        </span>
                      </span>
                    </Fragment>
                  );
                })}
              </div>

              <button
                type="button"
                onClick={() => setShowStepsList((prev) => !prev)}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-white border border-[#D8DEE6] text-[11px] font-bold text-[#18202C] hover:bg-[#F7F9FB] shrink-0 cursor-pointer"
                aria-expanded={showStepsList}
              >
                <span>Pasos</span>
                {showStepsList ? (
                  <ChevronUp className="w-3.5 h-3.5 text-[#526071]" />
                ) : (
                  <ChevronDown className="w-3.5 h-3.5 text-[#526071]" />
                )}
              </button>
            </div>
          )}

          {/* Resumen desplegable de todos los tramos */}
          {showStepsList && (
            <div className="rounded-2xl bg-white border-2 border-[#DCE2EA] p-3 space-y-2 max-h-[190px] overflow-y-auto">
              {guide.journey.legs.map((leg, idx) => {
                const isDone =
                  guide.phase === 'arrived' || idx < guide.legIndex;
                const isCurrent =
                  guide.phase !== 'arrived' && idx === guide.legIndex;

                return (
                  <div
                    key={idx}
                    className={`flex items-start gap-2.5 text-xs rounded-xl p-2 ${
                      isCurrent
                        ? 'bg-[#FFF8F8] border border-[#D61F2C]/35'
                        : 'bg-[#F8FAFC]'
                    }`}
                  >
                    <span
                      className={`mt-0.5 inline-flex items-center justify-center w-5 h-5 rounded-full text-[10px] font-extrabold shrink-0 ${
                        isCurrent
                          ? 'bg-[#D61F2C] text-white'
                          : isDone
                            ? 'bg-[#16A34A] text-white'
                            : 'bg-[#E2E8F0] text-[#526071]'
                      }`}
                    >
                      {isDone ? <Check className="w-3 h-3" /> : idx + 1}
                    </span>

                    <div className="min-w-0 flex-1">
                      {leg.kind === 'walk' ? (
                        <>
                          <p className="font-bold text-[#18202C]">
                            {idx === guide.journey.legs.length - 1
                              ? 'Caminar al destino'
                              : 'Caminar al paradero'}
                          </p>
                          <p className="text-[11px] text-[#526071]">
                            {leg.meters} m · ~{formatMinutes(leg.seconds)} min
                          </p>
                        </>
                      ) : (
                        <>
                          <p className="font-bold text-[#18202C] truncate">
                            Micro {leg.route} · {leg.boardStopName}
                          </p>
                          <p className="text-[11px] text-[#526071] truncate">
                            Bajar en {leg.alightStopName} ·{' '}
                            {Math.max(1, leg.stops.length - 1)} paraderos (
                            {formatTimeHHMM(leg.departure)}–
                            {formatTimeHHMM(leg.arrival)})
                          </p>
                        </>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {/* Alertas contextuales de GPS (Sección 7) */}
          {guide.prompt === 'boarded' && (
            <div className="card-tactile-selected rounded-2xl p-3.5 space-y-2">
              <p className="font-display font-bold text-sm text-[#18202C]">
                ¿Ya te subiste a la micro?
              </p>
              <button
                type="button"
                onClick={() => setGuide((prev) => confirmBoarded(prev))}
                className="btn-tactile-red w-full py-2.5 rounded-xl font-display font-bold text-xs cursor-pointer"
              >
                Sí, ya me subí
              </button>
            </div>
          )}

          {guide.prompt === 'missed_bus' && (
            <div className="rounded-2xl p-3.5 bg-[#FEF3C7] border-2 border-[#F59E0B]/50 space-y-2">
              <p className="font-display font-bold text-sm text-[#92400E]">
                ¿Pasó la micro? (5 min desde la hora de referencia)
              </p>
              <button
                type="button"
                onClick={onRecalculate}
                className="btn-tactile-red w-full py-2.5 rounded-xl font-display font-bold text-xs cursor-pointer"
              >
                Recalcular próxima micro
              </button>
            </div>
          )}

          {guide.prompt === 'off_route' && (
            <div className="rounded-2xl p-3.5 bg-[#FEF3C7] border-2 border-[#F59E0B]/50 space-y-2">
              <div className="flex items-center gap-2 text-[#92400E]">
                <AlertTriangle className="w-4 h-4 shrink-0" />
                <p className="font-display font-bold text-sm">
                  Te alejaste del recorrido
                </p>
              </div>
              <button
                type="button"
                onClick={onRecalculate}
                className="btn-tactile-red w-full py-2.5 rounded-xl font-display font-bold text-xs cursor-pointer"
              >
                Recalcular desde aquí
              </button>
            </div>
          )}

          {/* Tarjeta principal de fase */}
          <div
            className={`rounded-3xl p-4 space-y-3 ${
              guide.phase === 'prepare_alight'
                ? 'bg-[#D61F2C] text-white border-2 border-[#93121C] shadow-md'
                : 'card-tactile bg-white'
            }`}
          >
            {guide.phase === 'walk_to_stop' && currentLeg?.kind === 'walk' && (
              <>
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5 text-[#D61F2C]">
                    <Footprints className="w-4 h-4 shrink-0" />
                    <span className="text-[11px] font-extrabold uppercase tracking-wider">
                      Caminando al paradero
                    </span>
                  </div>
                  <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-lg bg-[#F2F4F7] text-[11px] font-extrabold text-[#18202C] shrink-0">
                    <Clock className="w-3 h-3 text-[#526071]" />~
                    {formatMinutes(currentLeg.seconds)} min ·{' '}
                    {guide.distanceToTargetMeters ?? currentLeg.meters} m
                  </span>
                </div>

                <h2 className="font-display font-extrabold text-xl text-[#18202C] leading-snug">
                  {nextBusLeg ? nextBusLeg.boardStopName : 'Paradero de subida'}
                </h2>

                {nextBusLeg && (
                  <div className="flex items-center justify-between gap-2 px-3 py-2 rounded-2xl bg-[#F8FAFC] border border-[#E2E8F0]">
                    <div className="flex items-center gap-2 min-w-0">
                      <span
                        className="px-2 py-0.5 rounded-lg text-[11px] font-extrabold text-white shrink-0"
                        style={{
                          backgroundColor: nextBusLeg.routeColor || '#D61F2C',
                        }}
                      >
                        Micro {nextBusLeg.route}
                      </span>
                      <span className="text-xs font-semibold text-[#526071] truncate">
                        {nextBusLeg.headsign || 'Próxima salida'}
                      </span>
                    </div>
                    <span className="text-xs font-extrabold text-[#18202C] shrink-0">
                      ~{formatTimeHHMM(nextBusLeg.departure)}
                    </span>
                  </div>
                )}

                <button
                  type="button"
                  onClick={() => setGuide((prev) => advanceGuideStep(prev))}
                  className="btn-tactile-red w-full py-3 rounded-2xl font-display font-bold text-sm cursor-pointer"
                >
                  Ya llegué al paradero
                </button>
              </>
            )}

            {guide.phase === 'waiting' && currentLeg?.kind === 'bus' && (
              <>
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5 text-[#D61F2C]">
                    <Bus className="w-4 h-4 shrink-0" />
                    <span className="text-[11px] font-extrabold uppercase tracking-wider">
                      Esperando la micro
                    </span>
                  </div>
                  <span
                    className="px-2.5 py-1 rounded-xl text-xs font-extrabold text-white shrink-0"
                    style={{
                      backgroundColor: currentLeg.routeColor || '#D61F2C',
                    }}
                  >
                    Línea {currentLeg.route}
                  </span>
                </div>

                <h2 className="font-display font-extrabold text-xl text-[#18202C] leading-snug">
                  {currentLeg.boardStopName}
                </h2>

                <div className="flex flex-wrap items-center gap-2 text-xs font-semibold text-[#526071]">
                  <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-xl bg-[#F2F4F7] text-[#18202C]">
                    <MapPin className="w-3.5 h-3.5 text-[#D61F2C]" />
                    Letrero: {currentLeg.headsign || currentLeg.route}
                  </span>
                  <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-xl bg-[#F2F4F7] text-[#18202C]">
                    <Clock className="w-3.5 h-3.5 text-[#526071]" />
                    Sale ~{formatTimeHHMM(currentLeg.departure)}
                  </span>
                  {liveBuses.length > 0 && (
                    <span
                      className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-xl text-[11px] font-extrabold ${
                        liveBuses[0].source === 'realtime'
                          ? 'bg-[#DCFCE7] text-[#15803D]'
                          : 'bg-[#FEF3C7] text-[#92400E]'
                      }`}
                    >
                      <span
                        className={`w-1.5 h-1.5 rounded-full ${
                          liveBuses[0].source === 'realtime'
                            ? 'bg-[#16A34A]'
                            : 'bg-[#D97706]'
                        }`}
                      />
                      {liveBuses[0].source === 'realtime'
                        ? `Micro ${currentLeg.route} en vivo en el mapa`
                        : `Micro ${currentLeg.route} estimada en el mapa`}
                    </span>
                  )}
                </div>

                <button
                  type="button"
                  onClick={() => setGuide((prev) => confirmBoarded(prev))}
                  className="btn-tactile-red w-full py-3.5 rounded-2xl font-display font-bold text-sm cursor-pointer"
                >
                  Ya me subí
                </button>
              </>
            )}

            {guide.phase === 'on_board' && currentLeg?.kind === 'bus' && (
              <>
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5 text-[#D61F2C]">
                    <Navigation className="w-4 h-4 shrink-0" />
                    <span className="text-[11px] font-extrabold uppercase tracking-wider">
                      A bordo · Línea {currentLeg.route}
                    </span>
                  </div>
                  <span className="px-2.5 py-1 rounded-xl bg-[#FDECEE] text-[#D61F2C] text-xs font-extrabold shrink-0">
                    Faltan {guide.stopsRemaining}{' '}
                    {guide.stopsRemaining === 1 ? 'paradero' : 'paraderos'}
                  </span>
                </div>

                {onBoardProgress && (
                  <div className="w-full h-2 rounded-full bg-[#E6EBF1] overflow-hidden">
                    <div
                      className="h-full rounded-full transition-all duration-300"
                      style={{
                        width: `${onBoardProgress.pct}%`,
                        backgroundColor: currentLeg.routeColor || '#D61F2C',
                      }}
                    />
                  </div>
                )}

                <div>
                  <p className="text-[11px] font-bold uppercase tracking-wider text-[#526071]">
                    Bájate en
                  </p>
                  <h2 className="font-display font-extrabold text-lg text-[#18202C] leading-snug">
                    {currentLeg.alightStopName}
                  </h2>
                  <p className="text-xs font-medium text-[#526071] mt-0.5">
                    Llegada programada al paradero:{' '}
                    <strong className="text-[#18202C]">
                      {formatTimeHHMM(currentLeg.arrival)}
                    </strong>
                  </p>
                </div>

                <button
                  type="button"
                  onClick={() => setGuide((prev) => advanceGuideStep(prev))}
                  className="btn-tactile-gray w-full py-2.5 rounded-2xl font-display font-bold text-xs cursor-pointer"
                >
                  Ya estoy por bajar
                </button>
              </>
            )}

            {guide.phase === 'prepare_alight' && currentLeg?.kind === 'bus' && (
              <>
                <div className="flex items-center gap-2">
                  <Bell className="w-5 h-5 animate-bounce shrink-0" />
                  <span className="text-xs font-extrabold uppercase tracking-wider">
                    ¡Prepárate para bajar!
                  </span>
                </div>
                <h2 className="font-display font-extrabold text-2xl leading-tight">
                  {currentLeg.alightStopName}
                </h2>
                <p className="text-xs font-semibold text-white/90">
                  Quedan {guide.stopsRemaining}{' '}
                  {guide.stopsRemaining === 1 ? 'paradero' : 'paraderos'} · Toca
                  el timbre pronto
                </p>
                <button
                  type="button"
                  onClick={() => setGuide((prev) => advanceGuideStep(prev))}
                  className="w-full py-3 rounded-2xl bg-white text-[#D61F2C] font-display font-extrabold text-sm shadow-sm cursor-pointer active:translate-y-px"
                >
                  Ya me bajé
                </button>
              </>
            )}

            {guide.phase === 'walking' && currentLeg?.kind === 'walk' && (
              <>
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5 text-[#D61F2C]">
                    <Footprints className="w-4 h-4 shrink-0" />
                    <span className="text-[11px] font-extrabold uppercase tracking-wider">
                      Caminando al destino
                    </span>
                  </div>
                  <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-lg bg-[#F2F4F7] text-[11px] font-extrabold text-[#18202C] shrink-0">
                    <Clock className="w-3 h-3 text-[#526071]" />~
                    {formatMinutes(currentLeg.seconds)} min ·{' '}
                    {guide.distanceToTargetMeters ?? currentLeg.meters} m
                  </span>
                </div>

                <h2 className="font-display font-extrabold text-xl text-[#18202C]">
                  Último tramo a pie
                </h2>

                <button
                  type="button"
                  onClick={() => setGuide((prev) => advanceGuideStep(prev))}
                  className="btn-tactile-red w-full py-3 rounded-2xl font-display font-bold text-sm cursor-pointer"
                >
                  Marcar llegada
                </button>
              </>
            )}

            {guide.phase === 'arrived' && (
              <div className="text-center py-1 space-y-3">
                <CheckCircle2 className="w-12 h-12 mx-auto text-[#16A34A]" />
                <div>
                  <h2 className="font-display font-extrabold text-2xl text-[#18202C]">
                    ¡Llegaste!
                  </h2>
                  <p className="text-xs text-[#526071] mt-0.5">
                    Recorrido completado · Costo estimado $
                    {journey.fare.toLocaleString('es-CL')}
                  </p>
                </div>

                {reward && (
                  <div className="rounded-2xl bg-[#FFF8F8] border-2 border-[#D61F2C]/30 p-3.5 text-left space-y-2">
                    <div className="flex items-center justify-between">
                      <span className="inline-flex items-center gap-1.5 text-xs font-extrabold text-[#D61F2C]">
                        <Sparkles className="w-4 h-4" />
                        <span>Recompensa del viaje</span>
                      </span>
                      <span className="font-display font-extrabold text-lg text-[#D61F2C]">
                        +{reward.totalXp} XP
                      </span>
                    </div>

                    <div className="space-y-1 text-[11px] font-semibold text-[#526071]">
                      <div className="flex justify-between">
                        <span>Viaje completado</span>
                        <span className="text-[#18202C]">
                          +{reward.baseXp} XP
                        </span>
                      </div>
                      {reward.bonuses.map((b, idx) => (
                        <div key={idx} className="flex justify-between">
                          <span>{b.label}</span>
                          <span className="text-[#18202C]">+{b.xp} XP</span>
                        </div>
                      ))}
                      {reward.streakMultiplier > 1 && (
                        <div className="flex justify-between text-[#D61F2C]">
                          <span>Multiplicador de racha</span>
                          <span>×{reward.streakMultiplier}</span>
                        </div>
                      )}
                    </div>

                    {reward.leveledUp && (
                      <div className="mt-1 px-3 py-2 rounded-xl bg-[#D61F2C] text-white text-xs font-extrabold flex items-center justify-center gap-1.5">
                        <Trophy className="w-4 h-4" />
                        <span>
                          ¡Subiste a Nivel {reward.newLevel} · {reward.newRank}!
                        </span>
                      </div>
                    )}

                    {reward.newlyCompletedMissions.length > 0 && (
                      <div className="px-3 py-2 rounded-xl bg-[#FEF3C7] text-[#92400E] text-[11px] font-bold">
                        Misión lista para reclamar:{' '}
                        {reward.newlyCompletedMissions.join(', ')}
                      </div>
                    )}
                  </div>
                )}

                <div className="grid grid-cols-1 gap-2 pt-1">
                  <button
                    type="button"
                    onClick={onOpenProfile}
                    className="btn-tactile-red w-full py-3 rounded-2xl font-display font-bold text-sm cursor-pointer"
                  >
                    {hasAccount
                      ? 'Ver mi nivel y misiones'
                      : 'Crear cuenta y guardar mis XP'}
                  </button>
                  <button
                    type="button"
                    onClick={onFinish}
                    className="btn-tactile-gray w-full py-2.5 rounded-2xl font-display font-bold text-xs cursor-pointer"
                  >
                    Volver al inicio
                  </button>
                </div>
              </div>
            )}
          </div>

          {/* Acciones secundarias contextuales (sin Terminar duplicado) */}
          {guide.phase !== 'arrived' && (
            <div
              className={`grid gap-2.5 ${
                showMissedBusAction ? 'grid-cols-2' : 'grid-cols-1'
              }`}
            >
              {showMissedBusAction && (
                <button
                  type="button"
                  onClick={onRecalculate}
                  className="btn-tactile-gray py-2.5 px-3 rounded-2xl font-display font-bold text-xs flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <XCircle className="w-4 h-4 text-[#D61F2C] shrink-0" />
                  <span>No pasó la micro</span>
                </button>
              )}
              <button
                type="button"
                onClick={onRecalculate}
                className="btn-tactile-gray py-2.5 px-3 rounded-2xl font-display font-bold text-xs flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <RefreshCw className="w-4 h-4 text-[#18202C] shrink-0" />
                <span>Recalcular ruta</span>
              </button>
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
