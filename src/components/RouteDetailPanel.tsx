import { useMemo, useState } from 'react';
import {
  ArrowLeft,
  Building2,
  Bus,
  Clock,
  Home,
  MapPin,
  Search,
  Timer,
} from 'lucide-react';
import { formatTimeHHMM } from '../../motor/src/geometry';
import type { CityIndex } from '../../motor/src/indexCity';
import type { Point, ServiceId, ShapesData } from '../../motor/src/types';
import {
  getRouteDirectionDetail,
  type RouteSummary,
} from '../services/routeExplorer';
import { LineMap } from './LineMap';

interface RouteDetailPanelProps {
  route: RouteSummary;
  index: CityIndex;
  shapes: ShapesData;
  homePoint: Point;
  campusPoint: Point;
  isOnline: boolean;
  referenceNotice: string;
  initialService: ServiceId;
  onBack?: () => void;
}

const SERVICE_OPTIONS: Array<{ id: ServiceId; label: string }> = [
  { id: 'L', label: 'Lun–Vie' },
  { id: 'S', label: 'Sábado' },
  { id: 'D', label: 'Dom/Fer' },
];

function nowDaySeconds(): number {
  const d = new Date();
  return d.getHours() * 3600 + d.getMinutes() * 60;
}

export function RouteDetailPanel({
  route,
  index,
  shapes,
  homePoint,
  campusPoint,
  isOnline,
  referenceNotice,
  initialService,
  onBack,
}: RouteDetailPanelProps) {
  const [direction, setDirection] = useState<0 | 1>(route.directions[0] ?? 0);
  const [service, setService] = useState<ServiceId>(initialService);
  const [stopQuery, setStopQuery] = useState('');

  const detail = useMemo(
    () =>
      getRouteDirectionDetail(
        index,
        route.routeId,
        direction,
        service,
        nowDaySeconds(),
        homePoint,
        campusPoint
      ),
    [index, route.routeId, direction, service, homePoint, campusPoint]
  );

  const filteredStops = useMemo(() => {
    if (!detail) return [];
    const q = stopQuery.trim().toLowerCase();
    if (!q) return detail.stops;
    return detail.stops.filter(
      (s) =>
        s.name.toLowerCase().includes(q) || s.stopId.toLowerCase().includes(q)
    );
  }, [detail, stopQuery]);

  const polyline = detail?.shapeId ? (shapes[detail.shapeId] ?? []) : [];

  return (
    <div className="space-y-4 animate-step-in">
      {/* Header */}
      <div className="card-tactile rounded-3xl p-4 bg-white space-y-3">
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-start gap-3 min-w-0">
            {onBack && (
              <button
                type="button"
                onClick={onBack}
                aria-label="Volver a recorridos"
                className="lg:hidden btn-tactile-gray inline-flex items-center justify-center min-w-[44px] min-h-[44px] rounded-2xl shrink-0 cursor-pointer"
              >
                <ArrowLeft className="w-5 h-5 text-[#18202C]" />
              </button>
            )}
            <div className="min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <span
                  className="inline-flex items-center gap-1.5 px-3 py-1 rounded-xl text-sm font-extrabold text-white"
                  style={{ backgroundColor: route.color }}
                >
                  <Bus className="w-4 h-4" />
                  <span>Línea {route.name}</span>
                </span>
                {route.isDirectHomeCampus && (
                  <span className="px-2 py-0.5 rounded-lg bg-[#DCFCE7] text-[#166534] text-[10px] font-extrabold">
                    Directa casa ↔ sede
                  </span>
                )}
              </div>
              <p className="font-display font-bold text-sm text-[#18202C] mt-1.5 truncate">
                {detail?.headsign || route.headsigns.join(' · ') || 'Recorrido Antofagasta'}
              </p>
            </div>
          </div>
        </div>

        {/* Direction + Service controls */}
        <div className="flex flex-col sm:flex-row gap-2">
          {route.directions.length > 1 && (
            <div className="grid grid-cols-2 gap-1 p-1 rounded-2xl bg-[#EEF1F5] border border-[#DCE2EA] flex-1">
              {route.directions.map((dir) => (
                <button
                  key={dir}
                  type="button"
                  onClick={() => setDirection(dir)}
                  className={`min-h-[40px] px-2.5 rounded-xl font-display font-bold text-xs truncate cursor-pointer ${
                    direction === dir
                      ? 'bg-white text-[#D61F2C] shadow-xs border border-[#D8DEE6]'
                      : 'text-[#526071]'
                  }`}
                >
                  {dir === 0 ? 'Ida' : 'Vuelta'}
                  {route.headsigns[dir] ? ` · ${route.headsigns[dir]}` : ''}
                </button>
              ))}
            </div>
          )}

          <div className="grid grid-cols-3 gap-1 p-1 rounded-2xl bg-[#EEF1F5] border border-[#DCE2EA] shrink-0">
            {SERVICE_OPTIONS.map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => setService(opt.id)}
                className={`min-h-[40px] px-2.5 rounded-xl font-display font-bold text-[11px] cursor-pointer ${
                  service === opt.id
                    ? 'bg-[#18202C] text-white'
                    : 'text-[#526071]'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>

        <div className="px-3 py-1.5 rounded-xl bg-[#FEF3C7] border border-[#F59E0B]/40 text-[11px] font-bold text-[#92400E]">
          {referenceNotice}
        </div>
      </div>

      {!detail ? (
        <div className="card-tactile rounded-2xl p-5 text-center text-xs font-semibold text-[#526071]">
          No hay viajes registrados para este sentido y tipo de día.
        </div>
      ) : (
        <>
          {/* Interactive route map */}
          <LineMap
            color={detail.color}
            polyline={polyline}
            stops={detail.stops}
            homePoint={homePoint}
            campusPoint={campusPoint}
            isOnline={isOnline}
          />

          {/* Key metrics strip */}
          <div className="grid grid-cols-3 gap-2.5">
            <div className="card-tactile rounded-2xl p-3 bg-white">
              <p className="text-[10px] font-bold uppercase text-[#526071] flex items-center gap-1">
                <Clock className="w-3 h-3 text-[#D61F2C]" />
                <span>Horario</span>
              </p>
              <p className="font-display font-extrabold text-sm text-[#18202C] mt-1">
                {detail.firstDeparture !== null && detail.lastDeparture !== null
                  ? `${formatTimeHHMM(detail.firstDeparture)} – ${formatTimeHHMM(detail.lastDeparture)}`
                  : '—'}
              </p>
            </div>

            <div className="card-tactile rounded-2xl p-3 bg-white">
              <p className="text-[10px] font-bold uppercase text-[#526071] flex items-center gap-1">
                <Timer className="w-3 h-3 text-[#D61F2C]" />
                <span>Frecuencia</span>
              </p>
              <p className="font-display font-extrabold text-sm text-[#18202C] mt-1">
                {detail.medianHeadwayMinutes
                  ? `c/ ${detail.medianHeadwayMinutes} min`
                  : 'Variable'}
              </p>
            </div>

            <div className="card-tactile rounded-2xl p-3 bg-white">
              <p className="text-[10px] font-bold uppercase text-[#526071] flex items-center gap-1">
                <MapPin className="w-3 h-3 text-[#D61F2C]" />
                <span>Recorrido</span>
              </p>
              <p className="font-display font-extrabold text-sm text-[#18202C] mt-1">
                ~{detail.durationMinutes} min · {detail.stops.length} par.
              </p>
            </div>
          </div>

          {/* Next departures from nearest stop to home (or start) */}
          <div className="card-tactile rounded-2xl p-3.5 bg-white space-y-2">
            <div className="flex items-center justify-between gap-2">
              <p className="text-xs font-bold text-[#18202C] truncate">
                Próximas salidas {detail.referenceStopIsNearHome ? 'cerca de tu casa' : 'desde terminal'}
              </p>
              <span className="text-[10px] font-semibold text-[#526071] truncate max-w-[160px]">
                {detail.referenceStopName}
              </span>
            </div>

            {detail.nextDepartures.length > 0 ? (
              <div className="flex items-center gap-2 flex-wrap">
                {detail.nextDepartures.map((sec) => (
                  <span
                    key={sec}
                    className="px-3 py-1.5 rounded-xl bg-[#FDECEE] text-[#D61F2C] font-display font-extrabold text-xs"
                  >
                    {formatTimeHHMM(sec)}
                  </span>
                ))}
              </div>
            ) : (
              <p className="text-xs text-[#526071]">
                No quedan salidas programadas para hoy en este sentido.
              </p>
            )}
          </div>

          {/* Timeline of all stops */}
          <section className="card-tactile rounded-3xl p-4 bg-white space-y-3">
            <div className="flex items-center justify-between gap-2">
              <h3 className="font-display font-extrabold text-xs uppercase tracking-wider text-[#526071]">
                Paraderos del recorrido ({detail.stops.length})
              </h3>
            </div>

            <div className="relative">
              <Search className="w-4 h-4 text-[#526071] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="search"
                value={stopQuery}
                onChange={(e) => setStopQuery(e.target.value)}
                placeholder="Buscar paradero en esta micro..."
                aria-label="Buscar paradero en esta micro"
                className="w-full min-h-[44px] pl-9 pr-3 rounded-2xl bg-[#F2F4F7] border-2 border-[#DCE2EA] focus:border-[#D61F2C] focus:outline-none text-xs font-medium text-[#18202C]"
              />
            </div>

            <div className="max-h-[340px] overflow-y-auto pr-1 space-y-0">
              {filteredStops.map((st, idx) => {
                const isLast = idx === filteredStops.length - 1;
                return (
                  <div key={`${st.stopId}-${idx}`} className="flex gap-3">
                    {/* Vertical timeline track */}
                    <div className="flex flex-col items-center pt-1.5 shrink-0">
                      <span
                        className={`w-3.5 h-3.5 rounded-full border-2 border-white shadow-xs ${
                          st.nearCampus
                            ? 'bg-[#18202C]'
                            : st.nearHome
                              ? 'bg-[#D61F2C]'
                              : ''
                        }`}
                        style={
                          !st.nearCampus && !st.nearHome
                            ? { backgroundColor: detail.color }
                            : undefined
                        }
                      />
                      {!isLast && (
                        <span
                          className="w-0.5 flex-1 min-h-[28px] opacity-40"
                          style={{ backgroundColor: detail.color }}
                        />
                      )}
                    </div>

                    <div className="pb-3 min-w-0 flex-1">
                      <div className="flex items-start justify-between gap-2">
                        <p className="text-xs font-bold text-[#18202C] leading-snug">
                          {st.name}
                        </p>
                        <span className="shrink-0 text-[10px] font-bold text-[#526071]">
                          +{st.offsetMinutes} min
                        </span>
                      </div>
                      <div className="flex items-center gap-1.5 flex-wrap mt-0.5">
                        <span className="text-[10px] font-semibold text-[#526071]">
                          {st.stopId}
                        </span>
                        {st.nearHome && (
                          <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-md bg-[#FDECEE] text-[#D61F2C] text-[10px] font-extrabold">
                            <Home className="w-2.5 h-2.5" />
                            Cerca de tu casa
                          </span>
                        )}
                        {st.nearCampus && (
                          <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-md bg-[#18202C] text-white text-[10px] font-extrabold">
                            <Building2 className="w-2.5 h-2.5" />
                            Cerca de tu sede
                          </span>
                        )}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </section>
        </>
      )}
    </div>
  );
}
