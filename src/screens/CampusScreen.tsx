import { useEffect, useState } from 'react';
import { Building2, Check, MapPin, ArrowRight } from 'lucide-react';
import { getCampusesByCityId } from '../data/campuses';
import type { Campus, City } from '../types/app';
import { StepHeader } from '../components/StepHeader';

interface CampusScreenProps {
  city: City;
  selectedCampusId: string | null;
  onConfirmCampus: (campus: Campus) => void;
  onBack: () => void;
  isEditMode?: boolean;
}

export function CampusScreen({
  city,
  selectedCampusId,
  onConfirmCampus,
  onBack,
  isEditMode = false,
}: CampusScreenProps) {
  const campuses = getCampusesByCityId(city.id);
  const isSingleCampus = campuses.length === 1;

  const [pickedId, setPickedId] = useState<string | null>(() => {
    if (selectedCampusId && campuses.some((c) => c.id === selectedCampusId)) {
      return selectedCampusId;
    }
    return isSingleCampus ? campuses[0].id : null;
  });

  useEffect(() => {
    if (isSingleCampus && campuses[0]) {
      setPickedId(campuses[0].id);
    } else if (selectedCampusId && campuses.some((c) => c.id === selectedCampusId)) {
      setPickedId(selectedCampusId);
    } else {
      setPickedId(null);
    }
  }, [city.id, isSingleCampus, selectedCampusId]);

  const selectedCampus = campuses.find((c) => c.id === pickedId) ?? null;

  return (
    <div className="flex-1 flex flex-col animate-step-in">
      <StepHeader
        stepLabel={isEditMode ? 'Editar sede' : 'Paso 2 de 3 · Sede'}
        currentStep={2}
        totalSteps={3}
        onBack={onBack}
      />

      <div className="px-4 lg:px-8 pb-6 flex-1 flex flex-col justify-between gap-4">
        <div>
          <div className="mb-4">
            <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-xl bg-[#E6EBF1] text-[11px] font-bold text-[#526071] mb-2">
              <MapPin className="w-3.5 h-3.5 text-[#D61F2C]" />
              <span>{city.name}</span>
            </div>
            <h1 className="font-display text-2xl font-extrabold text-[#18202C] tracking-tight">
              ¿Cuál es tu sede?
            </h1>
            <p className="mt-1 text-xs font-medium text-[#526071]">
              {isSingleCampus
                ? 'Esta ciudad tiene una sola sede. Ya viene marcada para que solo confirmes.'
                : `Elige entre las ${campuses.length} sedes disponibles en ${city.name}.`}
            </p>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-2.5">
            {campuses.map((campus) => {
              const isSelected = campus.id === pickedId;
              return (
                <button
                  key={campus.id}
                  type="button"
                  onClick={() => setPickedId(campus.id)}
                  aria-pressed={isSelected}
                  className={`w-full text-left rounded-2xl p-4 flex items-start gap-3.5 cursor-pointer ${
                    isSelected
                      ? 'card-tactile-selected'
                      : 'card-tactile card-tactile-interactive'
                  }`}
                >
                  <div
                    className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 mt-0.5 ${
                      isSelected
                        ? 'bg-[#D61F2C] text-white'
                        : 'bg-[#EEF1F5] text-[#526071]'
                    }`}
                  >
                    <Building2 className="w-5 h-5" />
                  </div>

                  <div className="flex-1 min-w-0">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-display font-bold text-[15px] text-[#18202C]">
                        {campus.name}
                      </span>
                      <span
                        className={`w-6 h-6 rounded-full border-2 flex items-center justify-center shrink-0 ${
                          isSelected
                            ? 'bg-[#D61F2C] border-[#D61F2C] text-white'
                            : 'border-[#C5CDD8] bg-white'
                        }`}
                      >
                        {isSelected && <Check className="w-3.5 h-3.5 stroke-[3]" />}
                      </span>
                    </div>
                    <p className="mt-1 text-xs font-medium text-[#526071] leading-snug">
                      {campus.address}
                    </p>
                  </div>
                </button>
              );
            })}
          </div>
        </div>

        <div className="pt-2 sticky bottom-0 bg-gradient-to-t from-[#F2F4F7] via-[#F2F4F7] to-transparent">
          <button
            type="button"
            disabled={!selectedCampus}
            onClick={() => selectedCampus && onConfirmCampus(selectedCampus)}
            className="btn-tactile-red w-full py-3.5 px-5 rounded-2xl font-display font-bold text-base flex items-center justify-center gap-2 cursor-pointer"
          >
            <span>{isSingleCampus ? 'Confirmar sede' : 'Continuar'}</span>
            <ArrowRight className="w-5 h-5" />
          </button>
        </div>
      </div>
    </div>
  );
}
