import { useMemo, useState } from 'react';
import { Bus, Check, ChevronRight, Search, X } from 'lucide-react';
import { CITIES, getCampusesByCityId, normalizeText } from '../data/campuses';
import type { City } from '../types/app';
import { StepHeader } from '../components/StepHeader';

interface CityScreenProps {
  selectedCityId: string | null;
  onSelectCity: (city: City) => void;
  onBack: () => void;
  isEditMode?: boolean;
}

export function CityScreen({
  selectedCityId,
  onSelectCity,
  onBack,
  isEditMode = false,
}: CityScreenProps) {
  const [query, setQuery] = useState('');

  const filteredCities = useMemo(() => {
    const q = normalizeText(query);
    if (!q) return CITIES;
    return CITIES.filter(
      (city) =>
        normalizeText(city.name).includes(q) ||
        normalizeText(city.zone).includes(q)
    );
  }, [query]);

  return (
    <div className="flex-1 flex flex-col animate-step-in">
      <StepHeader
        stepLabel={isEditMode ? 'Editar ciudad' : 'Paso 1 de 3 · Ciudad'}
        currentStep={1}
        totalSteps={3}
        onBack={onBack}
      />

      <div className="px-4 lg:px-8 pb-6 flex-1 flex flex-col">
        <div className="mb-4">
          <h1 className="font-display text-2xl font-extrabold text-[#18202C] tracking-tight">
            ¿En qué ciudad estudias?
          </h1>
          <p className="mt-1 text-xs font-medium text-[#526071]">
            Ordenadas de norte a sur. Puedes elegir cualquier ciudad.
          </p>
        </div>

        {/* Search input */}
        <div className="relative mb-4">
          <Search className="w-4 h-4 text-[#526071] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Buscar ciudad..."
            aria-label="Buscar ciudad"
            className="w-full pl-10 pr-10 py-3 rounded-2xl bg-white border-2 border-[#D3DAE3] focus:border-[#D61F2C] focus:outline-none text-sm font-medium text-[#18202C] placeholder:text-[#8290A2]"
          />
          {query && (
            <button
              type="button"
              onClick={() => setQuery('')}
              aria-label="Limpiar búsqueda"
              className="absolute right-3 top-1/2 -translate-y-1/2 w-6 h-6 rounded-full bg-[#E6EBF1] flex items-center justify-center text-[#526071]"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}
        </div>

        {/* North-to-south city list */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-2.5 flex-1 content-start">
          {filteredCities.length === 0 ? (
            <div className="card-tactile rounded-2xl p-6 text-center">
              <p className="text-sm font-bold text-[#18202C]">
                No encontramos "{query}"
              </p>
              <p className="text-xs text-[#526071] mt-1">
                Prueba escribiendo otro nombre de ciudad de Chile.
              </p>
            </div>
          ) : (
            filteredCities.map((city) => {
              const isSelected = city.id === selectedCityId;
              const campusCount = getCampusesByCityId(city.id).length;

              return (
                <button
                  key={city.id}
                  type="button"
                  onClick={() => onSelectCity(city)}
                  className={`w-full text-left rounded-2xl px-4 py-3.5 flex items-center justify-between gap-3 cursor-pointer ${
                    isSelected
                      ? 'card-tactile-selected'
                      : 'card-tactile card-tactile-interactive'
                  }`}
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="font-display font-bold text-[15px] text-[#18202C]">
                        {city.name}
                      </span>
                      <span className="text-[11px] font-semibold text-[#526071] bg-[#EEF1F5] px-2 py-0.5 rounded-lg">
                        {campusCount === 1 ? '1 sede' : `${campusCount} sedes`}
                      </span>
                    </div>

                    {!city.hasBusData && (
                      <div className="mt-1.5 inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-[#FEF3C7] border border-[#F59E0B]/30 text-[11px] font-bold text-[#B45309]">
                        <Bus className="w-3 h-3" />
                        <span>Micros próximamente</span>
                      </div>
                    )}
                  </div>

                  <div
                    className={`w-8 h-8 rounded-xl flex items-center justify-center shrink-0 ${
                      isSelected
                        ? 'bg-[#D61F2C] text-white'
                        : 'bg-[#F2F4F7] text-[#526071]'
                    }`}
                  >
                    {isSelected ? (
                      <Check className="w-4 h-4 stroke-[3]" />
                    ) : (
                      <ChevronRight className="w-4 h-4" />
                    )}
                  </div>
                </button>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
}
