import { useEffect, useMemo, useState } from 'react';
import { Bus, Loader2, MapPin, Search } from 'lucide-react';
import { flatDistanceMeters } from '../../motor/src/geometry';
import type { CityConfig, CityData } from '../../motor/src/types';
import type { Campus, City } from '../types/app';
import { loadAntofagastaBundle } from '../services/transitEngine';

interface BusesScreenProps {
  city: City;
  campus: Campus;
  isOnline: boolean;
  onCheckedStops?: () => void;
}

export function BusesScreen({ city, campus, onCheckedStops }: BusesScreenProps) {
  const [cityData, setCityData] = useState<CityData | null>(null);
  const [cityConfig, setCityConfig] = useState<CityConfig | null>(null);
  const [loading, setLoading] = useState(false);
  const [query, setQuery] = useState('');

  useEffect(() => {
    onCheckedStops?.();
  }, [onCheckedStops]);

  useEffect(() => {
    if (!city.hasBusData) return;
    let cancelled = false;
    setLoading(true);
    loadAntofagastaBundle()
      .then((bundle) => {
        if (cancelled) return;
        setCityData(bundle.city);
        setCityConfig(bundle.config);
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [city.hasBusData]);

  const nearbyStops = useMemo(() => {
    if (!cityData) return [];
    const list = cityData.stops
      .map((s) => ({
        id: s[0],
        name: s[1],
        meters: Math.round(
          flatDistanceMeters(campus.coords.lat, campus.coords.lng, s[2], s[3])
        ),
      }))
      .filter((s) => s.meters <= 900)
      .sort((a, b) => a.meters - b.meters)
      .slice(0, 6);
    return list;
  }, [cityData, campus.coords.lat, campus.coords.lng]);

  const routesList = useMemo(() => {
    if (!cityData) return [];
    const q = query.trim().toLowerCase();
    return Object.entries(cityData.routes)
      .map(([id, meta]) => ({ id, ...meta }))
      .filter(
        (r) =>
          !q ||
          r.name.toLowerCase().includes(q) ||
          r.headsigns.some((h) => h.toLowerCase().includes(q))
      )
      .sort((a, b) => a.name.localeCompare(b.name, 'es', { numeric: true }));
  }, [cityData, query]);

  return (
    <div className="flex-1 flex flex-col px-4 lg:px-8 pt-5 lg:pt-7 pb-6 gap-4 w-full lg:max-w-[1260px] lg:mx-auto animate-step-in">
      <div>
        <span className="text-[11px] font-bold uppercase tracking-wider text-[#D61F2C]">
          Transporte público · {city.name}
        </span>
        <h1 className="font-display text-2xl lg:text-[28px] font-extrabold text-[#18202C] tracking-tight">
          Micros y paraderos
        </h1>
      </div>

      {!city.hasBusData ? (
        <div className="card-tactile rounded-3xl p-5 text-center space-y-3">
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
      ) : loading ? (
        <div className="card-tactile rounded-2xl p-6 flex items-center justify-center gap-2 text-sm font-bold text-[#526071]">
          <Loader2 className="w-5 h-5 text-[#D61F2C] animate-spin" />
          <span>Cargando paraderos y recorridos...</span>
        </div>
      ) : (
        <>
          {cityConfig && (
            <div className="px-3 py-2 rounded-xl bg-[#FEF3C7] border border-[#F59E0B]/40 text-[11px] font-bold text-[#92400E]">
              {cityConfig.referenceNotice}
            </div>
          )}

          {/* Desktop 2-column split: nearby stops + 31 routes grid */}
          <div className="flex flex-col lg:grid lg:grid-cols-[360px_1fr] lg:gap-6 gap-4 items-start">
          {/* Nearby stops to INACAP */}
          <section className="space-y-2 w-full">
            <h2 className="font-display font-extrabold text-xs uppercase tracking-wider text-[#526071] px-1">
              Paraderos cercanos a {campus.name}
            </h2>
            <div className="space-y-2">
              {nearbyStops.map((st) => (
                <div
                  key={st.id}
                  className="card-tactile rounded-2xl px-3.5 py-2.5 flex items-center justify-between gap-2"
                >
                  <div className="flex items-start gap-2.5 min-w-0">
                    <MapPin className="w-4 h-4 text-[#D61F2C] shrink-0 mt-0.5" />
                    <div className="min-w-0">
                      <p className="text-xs font-bold text-[#18202C] truncate">
                        {st.name}
                      </p>
                      <p className="text-[11px] font-semibold text-[#526071]">
                        Código {st.id}
                      </p>
                    </div>
                  </div>
                  <span className="shrink-0 px-2 py-0.5 rounded-lg bg-[#EEF1F5] text-[11px] font-bold text-[#18202C]">
                    {st.meters} m
                  </span>
                </div>
              ))}
            </div>
          </section>

          {/* Searchable 31 routes */}
          <section className="space-y-2">
            <h2 className="font-display font-extrabold text-xs uppercase tracking-wider text-[#526071] px-1">
              Recorridos ({routesList.length})
            </h2>

            <div className="relative">
              <Search className="w-4 h-4 text-[#526071] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Buscar línea (ej. 119, 102, E01)..."
                aria-label="Buscar recorrido"
                className="w-full pl-10 pr-4 py-2.5 rounded-2xl bg-white border-2 border-[#D3DAE3] focus:border-[#D61F2C] focus:outline-none text-xs font-medium text-[#18202C]"
              />
            </div>

            <div className="grid grid-cols-2 lg:grid-cols-3 gap-2.5">
              {routesList.map((r) => (
                <div
                  key={r.id}
                  className="card-tactile rounded-2xl p-3 flex flex-col gap-1"
                >
                  <span
                    className="self-start px-2.5 py-0.5 rounded-lg text-xs font-extrabold text-white"
                    style={{ backgroundColor: r.color || '#D61F2C' }}
                  >
                    {r.name}
                  </span>
                  <p className="text-[11px] font-medium text-[#526071] line-clamp-2">
                    {r.headsigns.join(' · ') || 'Recorrido Antofagasta'}
                  </p>
                </div>
              ))}
            </div>
          </section>
          </div>
        </>
      )}
    </div>
  );
}
