import { useEffect, useMemo, useState } from 'react';
import {
  Building2,
  Bus,
  ChevronRight,
  Home,
  Loader2,
  MapPin,
  Search,
  Sparkles,
} from 'lucide-react';
import { formatTimeHHMM } from '../../motor/src/geometry';
import {
  type CityIndex,
  resolveServiceForDate,
} from '../../motor/src/indexCity';
import type { CityConfig, ServiceId, ShapesData } from '../../motor/src/types';
import type { Campus, City, HomeLocation } from '../types/app';
import {
  loadAntofagastaBundle,
  loadAntofagastaShapes,
} from '../services/transitEngine';
import {
  buildRouteSummaries,
  getNearbyStopsWithRoutes,
  type RouteSummary,
} from '../services/routeExplorer';
import { RouteDetailPanel } from '../components/RouteDetailPanel';

interface BusesScreenProps {
  city: City;
  campus: Campus;
  home: HomeLocation;
  isOnline: boolean;
  onCheckedStops?: () => void;
}

type MainView = 'routes' | 'stops';
type RouteFilter = 'all' | 'direct' | 'campus' | 'home';
type StopAnchor = 'campus' | 'home';

function todayIsoDate(): string {
  const d = new Date();
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function nowDaySeconds(): number {
  const d = new Date();
  return d.getHours() * 3600 + d.getMinutes() * 60;
}

export function BusesScreen({
  city,
  campus,
  home,
  isOnline,
  onCheckedStops,
}: BusesScreenProps) {
  const [index, setIndex] = useState<CityIndex | null>(null);
  const [cityConfig, setCityConfig] = useState<CityConfig | null>(null);
  const [shapes, setShapes] = useState<ShapesData>({});
  const [loading, setLoading] = useState(false);

  const [mainView, setMainView] = useState<MainView>('routes');
  const [routeFilter, setRouteFilter] = useState<RouteFilter>('all');
  const [stopAnchor, setStopAnchor] = useState<StopAnchor>('campus');
  const [query, setQuery] = useState('');
  const [selectedRouteId, setSelectedRouteId] = useState<string | null>(null);

  useEffect(() => {
    onCheckedStops?.();
  }, [onCheckedStops]);

  useEffect(() => {
    if (!city.hasBusData) return;
    let cancelled = false;
    setLoading(true);
    Promise.all([
      loadAntofagastaBundle(),
      loadAntofagastaShapes().catch(() => ({} as ShapesData)),
    ])
      .then(([bundle, loadedShapes]) => {
        if (cancelled) return;
        setIndex(bundle.index);
        setCityConfig(bundle.config);
        setShapes(loadedShapes);
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [city.hasBusData]);

  const homePoint = useMemo(
    () => ({ lat: home.lat, lon: home.lng }),
    [home.lat, home.lng]
  );
  const campusPoint = useMemo(
    () => ({ lat: campus.coords.lat, lon: campus.coords.lng }),
    [campus.coords.lat, campus.coords.lng]
  );

  const todayService: ServiceId = useMemo(() => {
    if (!index) return 'L';
    return resolveServiceForDate(
      todayIsoDate(),
      index.city,
      cityConfig ?? undefined
    ).service;
  }, [index, cityConfig]);

  const allRoutes = useMemo(() => {
    if (!index) return [];
    return buildRouteSummaries(index, homePoint, campusPoint);
  }, [index, homePoint, campusPoint]);

  const filteredRoutes = useMemo(() => {
    const q = query.trim().toLowerCase();
    return allRoutes.filter((r) => {
      if (routeFilter === 'direct' && !r.isDirectHomeCampus) return false;
      if (routeFilter === 'campus' && !r.passesNearCampus) return false;
      if (routeFilter === 'home' && !r.passesNearHome) return false;
      if (!q) return true;
      return (
        r.name.toLowerCase().includes(q) ||
        r.headsigns.some((h) => h.toLowerCase().includes(q))
      );
    });
  }, [allRoutes, routeFilter, query]);

  const nearbyStops = useMemo(() => {
    if (!index) return [];
    const anchorPoint = stopAnchor === 'campus' ? campusPoint : homePoint;
    return getNearbyStopsWithRoutes(
      index,
      anchorPoint,
      todayService,
      nowDaySeconds(),
      900,
      10
    );
  }, [index, stopAnchor, campusPoint, homePoint, todayService]);

  const selectedRoute: RouteSummary | null = useMemo(() => {
    if (selectedRouteId) {
      return allRoutes.find((r) => r.routeId === selectedRouteId) ?? null;
    }
    return null;
  }, [allRoutes, selectedRouteId]);

  // En desktop, si no hay micro seleccionada todavía, preseleccionar la primera filtrada para el panel derecho
  const desktopRoute = selectedRoute ?? filteredRoutes[0] ?? allRoutes[0] ?? null;

  const directCount = allRoutes.filter((r) => r.isDirectHomeCampus).length;
  const campusCount = allRoutes.filter((r) => r.passesNearCampus).length;
  const homeCount = allRoutes.filter((r) => r.passesNearHome).length;

  const referenceNotice =
    cityConfig?.referenceNotice ??
    'Horario de referencia 2025: confirma en el paradero';

  // En móvil, si el usuario tocó una micro, mostramos la vista completa de detalle
  if (selectedRoute && index) {
    return (
      <div className="flex-1 flex flex-col px-4 lg:px-8 pt-4 lg:pt-7 pb-6 w-full lg:max-w-[1320px] lg:mx-auto">
        {/* Mobile full detail */}
        <div className="lg:hidden">
          <RouteDetailPanel
            key={selectedRoute.routeId}
            route={selectedRoute}
            index={index}
            shapes={shapes}
            homePoint={homePoint}
            campusPoint={campusPoint}
            isOnline={isOnline}
            referenceNotice={referenceNotice}
            initialService={todayService}
            onBack={() => setSelectedRouteId(null)}
          />
        </div>

        {/* Desktop Master-Detail */}
        <div className="hidden lg:grid lg:grid-cols-[420px_1fr] lg:gap-6 items-start">
          <div className="space-y-3.5">
            <div>
              <span className="text-[11px] font-bold uppercase tracking-wider text-[#D61F2C]">
                Transporte público · {city.name}
              </span>
              <h1 className="font-display text-[28px] font-extrabold text-[#18202C] tracking-tight">
                Micros y paraderos
              </h1>
            </div>

            <div className="grid grid-cols-2 gap-1.5 p-1 rounded-2xl bg-[#E6EBF1] border border-[#D3DAE3]">
              <button
                type="button"
                onClick={() => setMainView('routes')}
                className={`min-h-[42px] rounded-xl font-display font-bold text-xs cursor-pointer ${
                  mainView === 'routes'
                    ? 'bg-white text-[#D61F2C] shadow-xs border border-[#D8DEE6]'
                    : 'text-[#526071]'
                }`}
              >
                Recorridos ({allRoutes.length})
              </button>
              <button
                type="button"
                onClick={() => setMainView('stops')}
                className={`min-h-[42px] rounded-xl font-display font-bold text-xs cursor-pointer ${
                  mainView === 'stops'
                    ? 'bg-white text-[#D61F2C] shadow-xs border border-[#D8DEE6]'
                    : 'text-[#526071]'
                }`}
              >
                Paraderos cercanos
              </button>
            </div>

            {mainView === 'routes' ? (
              <RoutesListSection
                routes={filteredRoutes}
                selectedRouteId={selectedRoute.routeId}
                query={query}
                filter={routeFilter}
                counts={{
                  all: allRoutes.length,
                  direct: directCount,
                  campus: campusCount,
                  home: homeCount,
                }}
                onQueryChange={setQuery}
                onFilterChange={setRouteFilter}
                onSelectRoute={setSelectedRouteId}
              />
            ) : (
              <NearbyStopsSection
                stops={nearbyStops}
                anchor={stopAnchor}
                campusName={campus.name}
                onChangeAnchor={setStopAnchor}
                onSelectRoute={(rid) => setSelectedRouteId(rid)}
              />
            )}
          </div>

          <div className="sticky top-6">
            <RouteDetailPanel
              key={selectedRoute.routeId}
              route={selectedRoute}
              index={index}
              shapes={shapes}
              homePoint={homePoint}
              campusPoint={campusPoint}
              isOnline={isOnline}
              referenceNotice={referenceNotice}
              initialService={todayService}
            />
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="flex-1 flex flex-col px-4 lg:px-8 pt-5 lg:pt-7 pb-6 gap-4 w-full lg:max-w-[1320px] lg:mx-auto animate-step-in">
      <div>
        <span className="text-[11px] font-bold uppercase tracking-wider text-[#D61F2C]">
          Transporte público · {city.name}
        </span>
        <h1 className="font-display text-2xl lg:text-[28px] font-extrabold text-[#18202C] tracking-tight">
          Micros y paraderos
        </h1>
      </div>

      {!city.hasBusData ? (
        <div className="card-tactile rounded-3xl p-5 text-center space-y-3 max-w-lg">
          <div className="w-14 h-14 mx-auto rounded-2xl bg-[#FEF3C7] border-2 border-[#F59E0B]/40 text-[#B45309] flex items-center justify-center">
            <Bus className="w-7 h-7" />
          </div>
          <h2 className="font-display font-extrabold text-lg text-[#18202C]">
            Micros próximamente en {city.name}
          </h2>
          <p className="text-xs text-[#526071] leading-relaxed">
            Aún estamos cargando los recorridos y paraderos cercanos a <strong>{campus.name}</strong>. Por ahora el motor propio está activo en Antofagasta.
          </p>
        </div>
      ) : loading || !index ? (
        <div className="card-tactile rounded-2xl p-6 flex items-center justify-center gap-2 text-sm font-bold text-[#526071]">
          <Loader2 className="w-5 h-5 text-[#D61F2C] animate-spin" />
          <span>Cargando recorridos y paraderos...</span>
        </div>
      ) : (
        <div className="flex flex-col lg:grid lg:grid-cols-[420px_1fr] lg:gap-6 gap-4 items-start">
          {/* Left / Main column */}
          <div className="space-y-3.5 w-full">
            <div className="px-3 py-2 rounded-xl bg-[#FEF3C7] border border-[#F59E0B]/40 text-[11px] font-bold text-[#92400E]">
              {referenceNotice}
            </div>

            {/* Switch: Recorridos | Paraderos cercanos */}
            <div className="grid grid-cols-2 gap-1.5 p-1 rounded-2xl bg-[#E6EBF1] border border-[#D3DAE3]">
              <button
                type="button"
                onClick={() => setMainView('routes')}
                className={`min-h-[44px] rounded-xl font-display font-bold text-xs cursor-pointer ${
                  mainView === 'routes'
                    ? 'bg-white text-[#D61F2C] shadow-xs border border-[#D8DEE6]'
                    : 'text-[#526071]'
                }`}
              >
                Recorridos ({allRoutes.length})
              </button>
              <button
                type="button"
                onClick={() => setMainView('stops')}
                className={`min-h-[44px] rounded-xl font-display font-bold text-xs cursor-pointer ${
                  mainView === 'stops'
                    ? 'bg-white text-[#D61F2C] shadow-xs border border-[#D8DEE6]'
                    : 'text-[#526071]'
                }`}
              >
                Paraderos cercanos
              </button>
            </div>

            {mainView === 'routes' ? (
              <RoutesListSection
                routes={filteredRoutes}
                selectedRouteId={desktopRoute?.routeId ?? null}
                query={query}
                filter={routeFilter}
                counts={{
                  all: allRoutes.length,
                  direct: directCount,
                  campus: campusCount,
                  home: homeCount,
                }}
                onQueryChange={setQuery}
                onFilterChange={setRouteFilter}
                onSelectRoute={setSelectedRouteId}
              />
            ) : (
              <NearbyStopsSection
                stops={nearbyStops}
                anchor={stopAnchor}
                campusName={campus.name}
                onChangeAnchor={setStopAnchor}
                onSelectRoute={(rid) => setSelectedRouteId(rid)}
              />
            )}
          </div>

          {/* Right column (desktop only): Inspector of selected/first route */}
          {desktopRoute && (
            <div className="hidden lg:block sticky top-6 w-full">
              <RouteDetailPanel
                key={desktopRoute.routeId}
                route={desktopRoute}
                index={index}
                shapes={shapes}
                homePoint={homePoint}
                campusPoint={campusPoint}
                isOnline={isOnline}
                referenceNotice={referenceNotice}
                initialService={todayService}
              />
            </div>
          )}
        </div>
      )}
    </div>
  );
}

function RoutesListSection(props: {
  routes: RouteSummary[];
  selectedRouteId: string | null;
  query: string;
  filter: RouteFilter;
  counts: { all: number; direct: number; campus: number; home: number };
  onQueryChange: (q: string) => void;
  onFilterChange: (f: RouteFilter) => void;
  onSelectRoute: (routeId: string) => void;
}) {
  const {
    routes,
    selectedRouteId,
    query,
    filter,
    counts,
    onQueryChange,
    onFilterChange,
    onSelectRoute,
  } = props;

  const filterChips: Array<{ id: RouteFilter; label: string }> = [
    { id: 'all', label: `Todas (${counts.all})` },
    { id: 'direct', label: `Casa ↔ Sede (${counts.direct})` },
    { id: 'campus', label: `Tu sede (${counts.campus})` },
    { id: 'home', label: `Tu casa (${counts.home})` },
  ];

  return (
    <div className="space-y-3">
      {/* Search */}
      <div className="relative">
        <Search className="w-4 h-4 text-[#526071] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
        <input
          type="search"
          value={query}
          onChange={(e) => onQueryChange(e.target.value)}
          placeholder="Buscar línea (ej. 119, 102, E01)..."
          aria-label="Buscar recorrido"
          className="w-full min-h-[44px] pl-10 pr-4 py-2.5 rounded-2xl bg-white border-2 border-[#D3DAE3] focus:border-[#D61F2C] focus:outline-none text-xs font-medium text-[#18202C]"
        />
      </div>

      {/* Filter pills */}
      <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
        {filterChips.map((chip) => {
          const active = filter === chip.id;
          return (
            <button
              key={chip.id}
              type="button"
              onClick={() => onFilterChange(chip.id)}
              className={`shrink-0 min-h-[38px] px-3 rounded-xl font-display font-bold text-[11px] border-2 cursor-pointer ${
                active
                  ? 'bg-[#D61F2C] text-white border-[#93121C]'
                  : 'bg-white text-[#526071] border-[#DCE2EA]'
              }`}
            >
              {chip.label}
            </button>
          );
        })}
      </div>

      {/* Interactive route cards */}
      {routes.length === 0 ? (
        <div className="card-tactile rounded-2xl p-5 text-center text-xs font-semibold text-[#526071]">
          No hay recorridos que coincidan con ese filtro.
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-1 gap-2.5">
          {routes.map((r) => {
            const isSelected = r.routeId === selectedRouteId;
            return (
              <button
                key={r.routeId}
                type="button"
                onClick={() => onSelectRoute(r.routeId)}
                className={`w-full text-left rounded-2xl p-3.5 flex items-center justify-between gap-3 cursor-pointer ${
                  isSelected
                    ? 'card-tactile-selected'
                    : 'card-tactile card-tactile-interactive'
                }`}
              >
                <div className="min-w-0 flex-1 space-y-1.5">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span
                      className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-xl text-xs font-extrabold text-white"
                      style={{ backgroundColor: r.color }}
                    >
                      <Bus className="w-3.5 h-3.5" />
                      {r.name}
                    </span>

                    {r.isDirectHomeCampus ? (
                      <span className="inline-flex items-center gap-0.5 px-2 py-0.5 rounded-lg bg-[#DCFCE7] text-[#166534] text-[10px] font-extrabold">
                        <Sparkles className="w-2.5 h-2.5" />
                        Directa
                      </span>
                    ) : (
                      <>
                        {r.passesNearCampus && (
                          <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-md bg-[#EEF1F5] text-[#18202C] text-[10px] font-bold">
                            <Building2 className="w-2.5 h-2.5" />
                            Sede
                          </span>
                        )}
                        {r.passesNearHome && (
                          <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-md bg-[#FDECEE] text-[#D61F2C] text-[10px] font-bold">
                            <Home className="w-2.5 h-2.5" />
                            Casa
                          </span>
                        )}
                      </>
                    )}
                  </div>

                  <p className="text-xs font-semibold text-[#18202C] truncate">
                    {r.headsigns.join(' · ') || 'Recorrido Antofagasta'}
                  </p>
                  <p className="text-[11px] font-medium text-[#526071]">
                    {r.stopCount} paraderos ·{' '}
                    {r.directions.length > 1 ? 'Ida y vuelta' : '1 sentido'} · Toca para ver recorrido
                  </p>
                </div>

                <ChevronRight className="w-5 h-5 text-[#526071] shrink-0" />
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}

function NearbyStopsSection(props: {
  stops: ReturnType<typeof getNearbyStopsWithRoutes>;
  anchor: StopAnchor;
  campusName: string;
  onChangeAnchor: (a: StopAnchor) => void;
  onSelectRoute: (routeId: string) => void;
}) {
  const { stops, anchor, campusName, onChangeAnchor, onSelectRoute } = props;

  return (
    <div className="space-y-3">
      <div className="grid grid-cols-2 gap-1.5">
        <button
          type="button"
          onClick={() => onChangeAnchor('campus')}
          className={`min-h-[44px] px-3 rounded-2xl font-display font-bold text-xs inline-flex items-center justify-center gap-1.5 border-2 cursor-pointer ${
            anchor === 'campus'
              ? 'bg-[#18202C] text-white border-[#18202C]'
              : 'bg-white text-[#526071] border-[#DCE2EA]'
          }`}
        >
          <Building2 className="w-3.5 h-3.5" />
          <span className="truncate">Cerca de {campusName}</span>
        </button>
        <button
          type="button"
          onClick={() => onChangeAnchor('home')}
          className={`min-h-[44px] px-3 rounded-2xl font-display font-bold text-xs inline-flex items-center justify-center gap-1.5 border-2 cursor-pointer ${
            anchor === 'home'
              ? 'bg-[#D61F2C] text-white border-[#93121C]'
              : 'bg-white text-[#526071] border-[#DCE2EA]'
          }`}
        >
          <Home className="w-3.5 h-3.5" />
          <span>Cerca de tu casa</span>
        </button>
      </div>

      {stops.length === 0 ? (
        <div className="card-tactile rounded-2xl p-5 text-center text-xs font-semibold text-[#526071]">
          No hay paraderos registrados a menos de 900 m de este punto.
        </div>
      ) : (
        <div className="space-y-2.5">
          {stops.map((st) => (
            <div
              key={st.stopId}
              className="card-tactile rounded-2xl p-3.5 bg-white space-y-2.5"
            >
              <div className="flex items-start justify-between gap-2">
                <div className="flex items-start gap-2 min-w-0">
                  <MapPin className="w-4 h-4 text-[#D61F2C] shrink-0 mt-0.5" />
                  <div className="min-w-0">
                    <p className="text-xs font-bold text-[#18202C] leading-snug">
                      {st.name}
                    </p>
                    <p className="text-[11px] font-semibold text-[#526071]">
                      Código {st.stopId} · ~{st.walkMinutes} min a pie
                    </p>
                  </div>
                </div>
                <span className="shrink-0 px-2 py-0.5 rounded-lg bg-[#EEF1F5] text-[11px] font-bold text-[#18202C]">
                  {st.meters} m
                </span>
              </div>

              {st.routes.length > 0 && (
                <div className="flex items-center gap-1.5 flex-wrap">
                  {st.routes.map((r) => (
                    <button
                      key={r.routeId}
                      type="button"
                      onClick={() => onSelectRoute(r.routeId)}
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-xl text-[11px] font-extrabold text-white cursor-pointer hover:opacity-90"
                      style={{ backgroundColor: r.color }}
                      title={`Ver recorrido línea ${r.name}`}
                    >
                      <span>{r.name}</span>
                      {r.nextDeparture !== null && (
                        <span className="text-[10px] font-bold opacity-90">
                          · {formatTimeHHMM(r.nextDeparture)}
                        </span>
                      )}
                    </button>
                  ))}
                </div>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
