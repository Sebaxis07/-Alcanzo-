import { useMemo, useState } from 'react';
import {
  AlertTriangle,
  Building2,
  Check,
  Home,
  Loader2,
  MapPin,
  Pencil,
} from 'lucide-react';
import type { Campus, City, Coordinates, HomeLocation } from '../types/app';
import { calculateDistanceKm, formatDistanceKm, isHomeTooFar } from '../utils/distance';
import { reverseGeocode } from '../services/geocoding';
import { StepHeader } from '../components/StepHeader';
import { DraggableMap } from '../components/DraggableMap';

interface ConfirmScreenProps {
  city: City;
  campus: Campus;
  home: HomeLocation;
  isOnline: boolean;
  onUpdateHome: (home: HomeLocation) => void;
  onSave: () => void;
  onCorrect: () => void;
  onBack: () => void;
  isEditMode?: boolean;
}

export function ConfirmScreen({
  city,
  campus,
  home,
  isOnline,
  onUpdateHome,
  onSave,
  onCorrect,
  onBack,
  isEditMode = false,
}: ConfirmScreenProps) {
  const [updatingPin, setUpdatingPin] = useState(false);

  const distanceKm = useMemo(
    () => calculateDistanceKm({ lat: home.lat, lng: home.lng }, campus.coords),
    [home.lat, home.lng, campus.coords]
  );

  const tooFar = useMemo(
    () => isHomeTooFar({ lat: home.lat, lng: home.lng }, campus.coords),
    [home.lat, home.lng, campus.coords]
  );

  const handleMovePin = async (coords: Coordinates) => {
    onUpdateHome({
      ...home,
      lat: coords.lat,
      lng: coords.lng,
      source: 'pin',
    });

    if (!isOnline) return;

    setUpdatingPin(true);
    try {
      const nextAddress = await reverseGeocode(coords.lat, coords.lng);
      onUpdateHome({
        address: nextAddress,
        lat: coords.lat,
        lng: coords.lng,
        source: 'pin',
      });
    } finally {
      setUpdatingPin(false);
    }
  };

  return (
    <div className="flex-1 flex flex-col animate-step-in">
      <StepHeader
        stepLabel={isEditMode ? 'Confirmar cambios' : 'Confirmar configuración'}
        currentStep={3}
        totalSteps={3}
        onBack={onBack}
      />

      <div className="px-4 lg:px-8 pb-6 flex-1 flex flex-col justify-between gap-4">
        <div className="space-y-3.5">
          <div>
            <h1 className="font-display text-2xl font-extrabold text-[#18202C] tracking-tight">
              Revisa y confirma
            </h1>
            <p className="mt-1 text-xs font-medium text-[#526071]">
              Puedes mover el pin en el mapa si quieres ajustar la entrada de tu casa.
            </p>
          </div>

          <div className="flex flex-col lg:grid lg:grid-cols-[1.2fr_1fr] lg:gap-5 gap-3.5 items-start">
          <DraggableMap
            homeCoords={{ lat: home.lat, lng: home.lng }}
            campusCoords={campus.coords}
            campusName={campus.name}
            isOnline={isOnline}
            onMoveHome={handleMovePin}
          />

          <div className="space-y-3 w-full">

          {/* Far home warning */}
          {tooFar && (
            <div
              role="alert"
              className="rounded-2xl p-3.5 bg-[#FEF3C7] border-2 border-[#F59E0B]/50 flex items-start gap-2.5"
            >
              <AlertTriangle className="w-5 h-5 text-[#B45309] shrink-0 mt-0.5" />
              <div className="text-xs text-[#92400E]">
                <p className="font-bold">
                  Tu casa quedó a {formatDistanceKm(distanceKm)} de la sede
                </p>
                <p className="mt-0.5 leading-snug">
                  Parece muy lejos. Revisa que el pin o la dirección correspondan a {city.name} antes de guardar.
                </p>
              </div>
            </div>
          )}

          {/* Summary card */}
          <div className="card-tactile rounded-2xl p-4 space-y-3">
            <div className="flex items-start gap-3">
              <div className="w-8 h-8 rounded-xl bg-[#EEF1F5] text-[#526071] flex items-center justify-center shrink-0">
                <MapPin className="w-4 h-4 text-[#D61F2C]" />
              </div>
              <div className="min-w-0">
                <p className="text-[11px] font-bold uppercase tracking-wider text-[#526071]">
                  Ciudad
                </p>
                <p className="text-sm font-bold text-[#18202C]">{city.name}</p>
              </div>
            </div>

            <div className="h-px bg-[#E6EBF1]" />

            <div className="flex items-start gap-3">
              <div className="w-8 h-8 rounded-xl bg-[#EEF1F5] text-[#526071] flex items-center justify-center shrink-0">
                <Building2 className="w-4 h-4 text-[#18202C]" />
              </div>
              <div className="min-w-0">
                <p className="text-[11px] font-bold uppercase tracking-wider text-[#526071]">
                  Sede
                </p>
                <p className="text-sm font-bold text-[#18202C]">{campus.name}</p>
                <p className="text-xs text-[#526071]">{campus.address}</p>
              </div>
            </div>

            <div className="h-px bg-[#E6EBF1]" />

            <div className="flex items-start gap-3">
              <div className="w-8 h-8 rounded-xl bg-[#FDECEE] text-[#D61F2C] flex items-center justify-center shrink-0">
                <Home className="w-4 h-4" />
              </div>
              <div className="min-w-0 flex-1">
                <div className="flex items-center justify-between gap-2">
                  <p className="text-[11px] font-bold uppercase tracking-wider text-[#526071]">
                    Casa
                  </p>
                  <span className="text-[11px] font-bold text-[#526071] bg-[#EEF1F5] px-2 py-0.5 rounded-lg">
                    ~{formatDistanceKm(distanceKm)} de la sede
                  </span>
                </div>
                <p className="text-sm font-bold text-[#18202C] flex items-center gap-1.5">
                  <span className="truncate">{home.address}</span>
                  {updatingPin && (
                    <Loader2 className="w-3.5 h-3.5 text-[#D61F2C] animate-spin shrink-0" />
                  )}
                </p>
              </div>
            </div>
          </div>
          </div>
          </div>
        </div>

        {/* Actions */}
        <div className="grid grid-cols-2 gap-2.5 pt-1 lg:max-w-[380px] lg:ml-auto lg:w-full">
          <button
            type="button"
            onClick={onCorrect}
            className="btn-tactile-gray py-3.5 px-4 rounded-2xl font-display font-bold text-sm flex items-center justify-center gap-1.5 cursor-pointer"
          >
            <Pencil className="w-4 h-4 text-[#526071]" />
            <span>Corregir</span>
          </button>

          <button
            type="button"
            onClick={onSave}
            className="btn-tactile-red py-3.5 px-4 rounded-2xl font-display font-bold text-sm flex items-center justify-center gap-1.5 cursor-pointer"
          >
            <Check className="w-4 h-4 stroke-[3]" />
            <span>Guardar</span>
          </button>
        </div>
      </div>
    </div>
  );
}
