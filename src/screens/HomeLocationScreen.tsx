import { useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  Check,
  Crosshair,
  Home,
  Loader2,
  MapPin,
  Search,
  WifiOff,
} from 'lucide-react';
import type { AddressSuggestion, City, HomeLocation } from '../types/app';
import { reverseGeocode, searchAddresses } from '../services/geocoding';
import { StepHeader } from '../components/StepHeader';

interface HomeLocationScreenProps {
  city: City;
  isOnline: boolean;
  initialHome?: HomeLocation | null;
  onSelectHome: (home: HomeLocation) => void;
  onBack: () => void;
  isEditMode?: boolean;
}

type Mode = 'choose' | 'gps-confirm' | 'manual';

export function HomeLocationScreen({
  city,
  isOnline,
  initialHome,
  onSelectHome,
  onBack,
  isEditMode = false,
}: HomeLocationScreenProps) {
  const [mode, setMode] = useState<Mode>('choose');
  const [gpsLoading, setGpsLoading] = useState(false);
  const [gpsNotice, setGpsNotice] = useState<string | null>(null);
  const [gpsCandidate, setGpsCandidate] = useState<HomeLocation | null>(null);

  const [query, setQuery] = useState(initialHome?.address ?? '');
  const [suggestions, setSuggestions] = useState<AddressSuggestion[]>([]);
  const [searching, setSearching] = useState(false);
  const [searchError, setSearchError] = useState<string | null>(null);

  const inputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (mode === 'manual') {
      const timer = window.setTimeout(() => {
        inputRef.current?.focus();
      }, 60);
      return () => window.clearTimeout(timer);
    }
  }, [mode]);

  useEffect(() => {
    if (mode !== 'manual') return;

    const trimmed = query.trim();
    if (trimmed.length < 3) {
      setSuggestions([]);
      setSearchError(null);
      setSearching(false);
      return;
    }

    if (!isOnline) {
      setSuggestions([]);
      setSearching(false);
      setSearchError('Sin internet: conéctate para ver sugerencias de direcciones.');
      return;
    }

    const controller = new AbortController();
    const timer = window.setTimeout(async () => {
      setSearching(true);
      setSearchError(null);
      try {
        const results = await searchAddresses(trimmed, city, controller.signal);
        setSuggestions(results);
      } catch (err) {
        if ((err as Error).name !== 'AbortError') {
          setSearchError('No pudimos cargar sugerencias ahora. Intenta nuevamente.');
          setSuggestions([]);
        }
      } finally {
        setSearching(false);
      }
    }, 350);

    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [query, mode, city, isOnline]);

  const handleUseLocation = () => {
    setGpsNotice(null);

    if (typeof navigator === 'undefined' || !('geolocation' in navigator)) {
      setGpsNotice('Tu dispositivo no soporta GPS. Escribe tu dirección para continuar.');
      setMode('manual');
      return;
    }

    setGpsLoading(true);
    navigator.geolocation.getCurrentPosition(
      async (position) => {
        const lat = position.coords.latitude;
        const lng = position.coords.longitude;
        let address = `Ubicación actual (${lat.toFixed(4)}, ${lng.toFixed(4)})`;

        if (isOnline) {
          address = await reverseGeocode(lat, lng);
        }

        setGpsCandidate({
          address,
          lat,
          lng,
          source: 'gps',
        });
        setGpsLoading(false);
        setMode('gps-confirm');
      },
      (error) => {
        setGpsLoading(false);
        if (error.code === error.PERMISSION_DENIED) {
          setGpsNotice('Permiso de ubicación denegado. Puedes escribir tu dirección sin problema.');
        } else {
          setGpsNotice('No pudimos obtener tu ubicación GPS. Escribe tu dirección para continuar.');
        }
        setMode('manual');
      },
      {
        enableHighAccuracy: true,
        timeout: 10000,
        maximumAge: 30000,
      }
    );
  };

  const handlePickSuggestion = (suggestion: AddressSuggestion) => {
    const fullAddress =
      suggestion.secondary && suggestion.secondary !== 'Chile'
        ? `${suggestion.label}, ${suggestion.secondary}`
        : suggestion.label;

    onSelectHome({
      address: fullAddress,
      lat: suggestion.lat,
      lng: suggestion.lng,
      source: 'search',
    });
  };

  const handleManualFallbackContinue = () => {
    const trimmed = query.trim();
    if (!trimmed) return;
    onSelectHome({
      address: `${trimmed}, ${city.name}`,
      lat: city.center.lat,
      lng: city.center.lng,
      source: 'search',
    });
  };

  return (
    <div className="flex-1 flex flex-col animate-step-in">
      <StepHeader
        stepLabel={isEditMode ? 'Editar casa' : 'Paso 3 de 3 · Casa'}
        currentStep={3}
        totalSteps={3}
        onBack={() => {
          if (mode === 'gps-confirm') {
            setMode('choose');
            return;
          }
          onBack();
        }}
      />

      <div className="px-4 pb-6 flex-1 flex flex-col">
        <div className="mb-5">
          <h1 className="font-display text-2xl font-extrabold text-[#18202C] tracking-tight">
            ¿Dónde está tu casa?
          </h1>
          <p className="mt-1.5 text-xs font-medium text-[#526071] flex items-center gap-1.5">
            <MapPin className="w-3.5 h-3.5 text-[#D61F2C] shrink-0" />
            <span>Usamos tu ubicación para calcular el recorrido</span>
          </p>
        </div>

        {/* GPS confirmation dialog ("¿Estás en tu casa ahora?") */}
        {mode === 'gps-confirm' && gpsCandidate && (
          <div className="card-tactile rounded-3xl p-5 space-y-4 animate-step-in">
            <div className="flex items-start gap-3">
              <div className="w-11 h-11 rounded-2xl bg-[#FDECEE] text-[#D61F2C] flex items-center justify-center shrink-0">
                <Home className="w-5 h-5" />
              </div>
              <div>
                <h2 className="font-display font-extrabold text-lg text-[#18202C]">
                  ¿Estás en tu casa ahora?
                </h2>
                <p className="mt-1 text-xs font-medium text-[#526071]">
                  Detectamos esta ubicación:
                </p>
                <p className="mt-1 text-sm font-bold text-[#18202C]">
                  {gpsCandidate.address}
                </p>
              </div>
            </div>

            <div className="space-y-2.5 pt-1">
              <button
                type="button"
                onClick={() => onSelectHome(gpsCandidate)}
                className="btn-tactile-red w-full py-3.5 px-4 rounded-2xl font-display font-bold text-sm flex items-center justify-center gap-2 cursor-pointer"
              >
                <Check className="w-4 h-4 stroke-[3]" />
                <span>Sí, estoy en mi casa</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  setGpsCandidate(null);
                  setMode('manual');
                }}
                className="btn-tactile-gray w-full py-3.5 px-4 rounded-2xl font-display font-bold text-sm cursor-pointer"
              >
                No, escribir otra dirección
              </button>
            </div>
          </div>
        )}

        {/* Primary choice buttons */}
        {mode === 'choose' && (
          <div className="space-y-3">
            <button
              type="button"
              disabled={gpsLoading}
              onClick={handleUseLocation}
              className="btn-tactile-red w-full py-4 px-5 rounded-2xl font-display font-bold text-base flex items-center justify-center gap-2.5 cursor-pointer"
            >
              {gpsLoading ? (
                <>
                  <Loader2 className="w-5 h-5 animate-spin" />
                  <span>Buscando tu ubicación...</span>
                </>
              ) : (
                <>
                  <Crosshair className="w-5 h-5" />
                  <span>Usar mi ubicación</span>
                </>
              )}
            </button>

            <button
              type="button"
              disabled={gpsLoading}
              onClick={() => {
                setGpsNotice(null);
                setMode('manual');
              }}
              className="btn-tactile-gray w-full py-4 px-5 rounded-2xl font-display font-bold text-base flex items-center justify-center gap-2.5 cursor-pointer"
            >
              <Search className="w-5 h-5 text-[#526071]" />
              <span>Escribir dirección</span>
            </button>

            <div className="mt-4 rounded-2xl bg-[#E8EDF3] border border-[#D3DAE3] p-3.5 text-xs text-[#526071] leading-relaxed">
              Si no estás en tu casa ahora o prefieres no compartir tu GPS, puedes escribir tu calle y ajustar el pin en el siguiente paso.
            </div>
          </div>
        )}

        {/* Manual address search with live suggestions */}
        {mode === 'manual' && (
          <div className="space-y-3 animate-step-in">
            {gpsNotice && (
              <div
                role="status"
                className="flex items-start gap-2.5 p-3.5 rounded-2xl bg-[#FEF3C7] border-2 border-[#F59E0B]/35 text-[#92400E] text-xs font-semibold"
              >
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                <span>{gpsNotice}</span>
              </div>
            )}

            <div className="relative">
              <Search className="w-4 h-4 text-[#526071] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                ref={inputRef}
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder={`Ej: Av. Providencia 1234, ${city.name}`}
                aria-label="Escribir dirección de casa"
                className="w-full pl-10 pr-10 py-3.5 rounded-2xl bg-white border-2 border-[#D3DAE3] focus:border-[#D61F2C] focus:outline-none text-sm font-medium text-[#18202C] placeholder:text-[#8290A2]"
              />
              {searching && (
                <Loader2 className="w-4 h-4 text-[#D61F2C] animate-spin absolute right-3.5 top-1/2 -translate-y-1/2" />
              )}
            </div>

            {searchError && (
              <div className="flex items-start gap-2 p-3 rounded-2xl bg-white border-2 border-[#DCE2EA] text-xs font-semibold text-[#526071]">
                <WifiOff className="w-4 h-4 text-[#B45309] shrink-0 mt-0.5" />
                <span>{searchError}</span>
              </div>
            )}

            {/* Suggestions list */}
            {suggestions.length > 0 && (
              <div
                role="listbox"
                aria-label="Sugerencias de direcciones"
                className="space-y-2"
              >
                {suggestions.map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    role="option"
                    onClick={() => handlePickSuggestion(item)}
                    className="card-tactile card-tactile-interactive w-full text-left rounded-2xl px-3.5 py-3 flex items-start gap-3 cursor-pointer"
                  >
                    <div className="w-8 h-8 rounded-xl bg-[#FDECEE] text-[#D61F2C] flex items-center justify-center shrink-0 mt-0.5">
                      <MapPin className="w-4 h-4" />
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="text-sm font-bold text-[#18202C] truncate">
                        {item.label}
                      </p>
                      <p className="text-xs font-medium text-[#526071] truncate">
                        {item.secondary}
                      </p>
                    </div>
                  </button>
                ))}
              </div>
            )}

            {/* Helpful fallback if user typed an address and wants to place pin manually */}
            {query.trim().length >= 4 && !searching && suggestions.length === 0 && (
              <button
                type="button"
                onClick={handleManualFallbackContinue}
                className="btn-tactile-red w-full py-3.5 px-4 rounded-2xl font-display font-bold text-sm cursor-pointer"
              >
                Ubicar "{query.trim()}" en el mapa
              </button>
            )}

            <button
              type="button"
              onClick={handleUseLocation}
              disabled={gpsLoading}
              className="btn-tactile-gray w-full py-3 px-4 rounded-2xl font-display font-bold text-xs flex items-center justify-center gap-2 cursor-pointer"
            >
              <Crosshair className="w-4 h-4 text-[#D61F2C]" />
              <span>Intentar con mi ubicación GPS</span>
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
