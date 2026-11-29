import { useEffect, useRef, useState } from 'react';
import {
  ArrowLeft,
  Building2,
  CalendarClock,
  ChevronRight,
  Clock,
  Download,
  Footprints,
  Home,
  Info,
  MapPin,
  Moon,
  Smartphone,
  Sun,
  Trash2,
  Upload,
  Volume2,
  Wallet,
} from 'lucide-react';
import type { Campus, City, HomeLocation } from '../types/app';
import type {
  ArriveEarlyMinutes,
  ThemeMode,
  UserPreferences,
  WalkPace,
} from '../types/preferences';
import {
  FARE_LABEL,
  THEME_LABEL,
  WALK_PACE_LABEL,
} from '../types/preferences';
import type { PassengerType } from '../../motor/src/types';

export interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

interface SettingsScreenProps {
  city: City;
  campus: Campus;
  home: HomeLocation;
  preferences: UserPreferences;
  installPrompt: BeforeInstallPromptEvent | null;
  isStandalone: boolean;
  storagePersisted: boolean | null;
  onUpdatePreferences: (patch: Partial<UserPreferences>) => void;
  onEditHome: () => void;
  onEditCampusWithCity: () => void;
  onBackupProfile: () => void;
  onRestoreProfile: (fileText: string) => { ok: boolean; message: string };
  onOpenAbout: () => void;
  onResetAll: () => void;
  onBack: () => void;
}

type GeoPermissionState = 'granted' | 'prompt' | 'denied' | 'unsupported';

const ARRIVE_EARLY_OPTIONS: ArriveEarlyMinutes[] = [0, 5, 10, 15];
const WALK_PACE_OPTIONS: WalkPace[] = ['slow', 'normal', 'fast'];
const FARE_OPTIONS: PassengerType[] = ['adult', 'student', 'senior'];
const THEME_OPTIONS: ThemeMode[] = ['auto', 'light', 'dark'];

export function SettingsScreen({
  city,
  campus,
  home,
  preferences,
  installPrompt,
  isStandalone,
  storagePersisted,
  onUpdatePreferences,
  onEditHome,
  onEditCampusWithCity,
  onBackupProfile,
  onRestoreProfile,
  onOpenAbout,
  onResetAll,
  onBack,
}: SettingsScreenProps) {
  const [confirmingReset, setConfirmingReset] = useState(false);
  const [geoPerm, setGeoPerm] = useState<GeoPermissionState>('prompt');
  const [installMessage, setInstallMessage] = useState<string | null>(null);
  const [backupFeedback, setBackupFeedback] = useState<{
    ok: boolean;
    text: string;
  } | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    let active = true;
    const checkGeo = async () => {
      if (typeof navigator === 'undefined' || !('geolocation' in navigator)) {
        if (active) setGeoPerm('unsupported');
        return;
      }
      try {
        if (navigator.permissions && navigator.permissions.query) {
          const status = await navigator.permissions.query({
            name: 'geolocation',
          });
          if (!active) return;
          setGeoPerm(status.state as GeoPermissionState);
          status.onchange = () => {
            if (active) setGeoPerm(status.state as GeoPermissionState);
          };
        }
      } catch {
        // Safari/iOS no soporta permissions.query para geolocation
      }
    };
    void checkGeo();
    return () => {
      active = false;
    };
  }, []);

  const handleRequestLocationPermission = () => {
    if (typeof navigator === 'undefined' || !('geolocation' in navigator)) {
      setGeoPerm('unsupported');
      return;
    }
    navigator.geolocation.getCurrentPosition(
      () => setGeoPerm('granted'),
      (err) => {
        if (err.code === err.PERMISSION_DENIED) {
          setGeoPerm('denied');
        }
      },
      { timeout: 8000 }
    );
  };

  const handleInstallApp = async () => {
    if (installPrompt) {
      await installPrompt.prompt();
      const choice = await installPrompt.userChoice;
      setInstallMessage(
        choice.outcome === 'accepted'
          ? 'Instalación iniciada en tu dispositivo.'
          : 'Puedes instalarla cuando quieras desde aquí.'
      );
      return;
    }
    setInstallMessage(
      'En iPhone (Safari): toca Compartir y luego "Agregar a inicio". En Android/PC: abre el menú del navegador y elige "Instalar app".'
    );
  };

  const handleRestoreFileChange = async (
    e: React.ChangeEvent<HTMLInputElement>
  ) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    const text = await file.text();
    const res = onRestoreProfile(text);
    setBackupFeedback({ ok: res.ok, text: res.message });
  };

  const geoLabel =
    geoPerm === 'granted'
      ? 'Permitido'
      : geoPerm === 'denied'
        ? 'Bloqueado'
        : geoPerm === 'unsupported'
          ? 'No disponible'
          : 'Preguntar al usar';

  return (
    <div className="flex-1 flex flex-col px-4 lg:px-8 pt-4 lg:pt-7 pb-8 gap-5 w-full lg:max-w-[980px] lg:mx-auto animate-step-in">
      {/* Header with back button >= 44px */}
      <div className="flex items-center gap-3">
        <button
          type="button"
          onClick={onBack}
          aria-label="Volver a Perfil"
          className="btn-tactile-gray inline-flex items-center justify-center min-w-[44px] min-h-[44px] rounded-2xl shrink-0 cursor-pointer"
        >
          <ArrowLeft className="w-5 h-5 text-[#18202C]" />
        </button>
        <div>
          <span className="text-[11px] font-bold uppercase tracking-wider text-[#D61F2C]">
            Configuración
          </span>
          <h1 className="font-display text-2xl font-extrabold text-[#18202C] leading-tight">
            Ajustes
          </h1>
        </div>
      </div>

      {/* Desktop centered 2-column grid */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5 items-start">
        {/* COLUMN 1: Mi trayecto + Preferencias */}
        <div className="space-y-5">
          {/* MI TRAYECTO */}
          <section aria-label="Mi trayecto" className="space-y-2.5">
            <h2 className="font-display font-extrabold text-xs uppercase tracking-wider text-[#526071] px-1">
              Mi trayecto
            </h2>

            <div className="space-y-2.5">
              {/* Casa */}
              <button
                type="button"
                onClick={onEditHome}
                className="card-tactile card-tactile-interactive w-full min-h-[64px] text-left rounded-2xl p-4 flex items-center gap-3.5 cursor-pointer"
              >
                <div className="w-10 h-10 rounded-xl bg-[#FDECEE] text-[#D61F2C] flex items-center justify-center shrink-0">
                  <Home className="w-5 h-5" />
                </div>
                <div className="min-w-0 flex-1">
                  <p className="text-[11px] font-bold uppercase tracking-wider text-[#526071]">
                    Casa (dirección y pin)
                  </p>
                  <p className="font-display font-bold text-sm text-[#18202C] truncate">
                    {home.address}
                  </p>
                </div>
                <ChevronRight className="w-5 h-5 text-[#526071] shrink-0" />
              </button>

              {/* Sede (incluye ciudad, sin fila aparte) */}
              <button
                type="button"
                onClick={onEditCampusWithCity}
                className="card-tactile card-tactile-interactive w-full min-h-[64px] text-left rounded-2xl p-4 flex items-center gap-3.5 cursor-pointer"
              >
                <div className="w-10 h-10 rounded-xl bg-[#EEF1F5] text-[#18202C] flex items-center justify-center shrink-0">
                  <Building2 className="w-5 h-5" />
                </div>
                <div className="min-w-0 flex-1">
                  <p className="text-[11px] font-bold uppercase tracking-wider text-[#526071]">
                    Sede y ciudad
                  </p>
                  <p className="font-display font-bold text-sm text-[#18202C] truncate">
                    {campus.name} · {city.name}
                  </p>
                  <p className="text-xs text-[#526071] truncate">
                    {campus.address}
                  </p>
                </div>
                <ChevronRight className="w-5 h-5 text-[#526071] shrink-0" />
              </button>
            </div>
          </section>

          {/* PREFERENCIAS (conectadas al motor y precios) */}
          <section aria-label="Preferencias" className="space-y-2.5">
            <h2 className="font-display font-extrabold text-xs uppercase tracking-wider text-[#526071] px-1">
              Preferencias de viaje
            </h2>

            <div className="card-tactile rounded-3xl p-4 bg-white space-y-4">
              {/* Llegar antes */}
              <div className="space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-2 text-xs font-bold text-[#18202C]">
                    <Clock className="w-4 h-4 text-[#D61F2C]" />
                    <span>Llegar antes</span>
                  </span>
                  <span className="text-xs font-extrabold text-[#D61F2C]">
                    {preferences.arriveEarlyMinutes === 0
                      ? 'Justo a la hora'
                      : `${preferences.arriveEarlyMinutes} min antes`}
                  </span>
                </div>
                <div className="grid grid-cols-4 gap-1.5">
                  {ARRIVE_EARLY_OPTIONS.map((mins) => {
                    const active = preferences.arriveEarlyMinutes === mins;
                    return (
                      <button
                        key={mins}
                        type="button"
                        onClick={() =>
                          onUpdatePreferences({ arriveEarlyMinutes: mins })
                        }
                        className={`min-h-[44px] rounded-xl font-display font-bold text-xs border-2 cursor-pointer ${
                          active
                            ? 'bg-[#D61F2C] text-white border-[#93121C]'
                            : 'bg-[#F2F4F7] text-[#18202C] border-transparent hover:border-[#CFD7E2]'
                        }`}
                      >
                        {mins} min
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="h-px bg-[#E6EBF1]" />

              {/* Ritmo al caminar */}
              <div className="space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-2 text-xs font-bold text-[#18202C]">
                    <Footprints className="w-4 h-4 text-[#D61F2C]" />
                    <span>Ritmo al caminar</span>
                  </span>
                  <span className="text-xs font-extrabold text-[#D61F2C]">
                    {WALK_PACE_LABEL[preferences.walkPace]}
                  </span>
                </div>
                <div className="grid grid-cols-3 gap-1.5">
                  {WALK_PACE_OPTIONS.map((pace) => {
                    const active = preferences.walkPace === pace;
                    return (
                      <button
                        key={pace}
                        type="button"
                        onClick={() => onUpdatePreferences({ walkPace: pace })}
                        className={`min-h-[44px] rounded-xl font-display font-bold text-xs border-2 cursor-pointer ${
                          active
                            ? 'bg-[#D61F2C] text-white border-[#93121C]'
                            : 'bg-[#F2F4F7] text-[#18202C] border-transparent hover:border-[#CFD7E2]'
                        }`}
                      >
                        {WALK_PACE_LABEL[pace]}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="h-px bg-[#E6EBF1]" />

              {/* Tarifa */}
              <div className="space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-2 text-xs font-bold text-[#18202C]">
                    <Wallet className="w-4 h-4 text-[#D61F2C]" />
                    <span>Tarifa</span>
                  </span>
                  <span className="text-xs font-extrabold text-[#D61F2C]">
                    {FARE_LABEL[preferences.fareType]}
                  </span>
                </div>
                <div className="grid grid-cols-3 gap-1.5">
                  {FARE_OPTIONS.map((fare) => {
                    const active = preferences.fareType === fare;
                    const shortLabel =
                      fare === 'adult'
                        ? 'Adulto'
                        : fare === 'student'
                          ? 'Estudiante'
                          : 'A. mayor';
                    const price =
                      fare === 'adult'
                        ? '$650'
                        : fare === 'student'
                          ? '$210'
                          : '$320';
                    return (
                      <button
                        key={fare}
                        type="button"
                        onClick={() => onUpdatePreferences({ fareType: fare })}
                        className={`min-h-[44px] py-1.5 px-2 rounded-xl font-display font-bold text-xs border-2 flex flex-col items-center justify-center leading-tight cursor-pointer ${
                          active
                            ? 'bg-[#D61F2C] text-white border-[#93121C]'
                            : 'bg-[#F2F4F7] text-[#18202C] border-transparent hover:border-[#CFD7E2]'
                        }`}
                      >
                        <span>{shortLabel}</span>
                        <span className="text-[10px] opacity-85">{price}</span>
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>
          </section>
        </div>

        {/* COLUMN 2: App + Mis datos + Acerca de */}
        <div className="space-y-5">
          {/* APP */}
          <section aria-label="App" className="space-y-2.5">
            <h2 className="font-display font-extrabold text-xs uppercase tracking-wider text-[#526071] px-1">
              App
            </h2>

            <div className="card-tactile rounded-3xl p-4 bg-white space-y-4">
              {/* Apariencia */}
              <div className="space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-2 text-xs font-bold text-[#18202C]">
                    {preferences.theme === 'dark' ? (
                      <Moon className="w-4 h-4 text-[#D61F2C]" />
                    ) : (
                      <Sun className="w-4 h-4 text-[#D61F2C]" />
                    )}
                    <span>Apariencia</span>
                  </span>
                  <span className="text-xs font-extrabold text-[#D61F2C]">
                    {THEME_LABEL[preferences.theme]}
                  </span>
                </div>
                <div className="grid grid-cols-3 gap-1.5">
                  {THEME_OPTIONS.map((t) => {
                    const active = preferences.theme === t;
                    return (
                      <button
                        key={t}
                        type="button"
                        onClick={() => onUpdatePreferences({ theme: t })}
                        className={`min-h-[44px] rounded-xl font-display font-bold text-xs border-2 cursor-pointer ${
                          active
                            ? 'bg-[#D61F2C] text-white border-[#93121C]'
                            : 'bg-[#F2F4F7] text-[#18202C] border-transparent hover:border-[#CFD7E2]'
                        }`}
                      >
                        {THEME_LABEL[t]}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="h-px bg-[#E6EBF1]" />

              {/* Pantalla encendida durante el viaje */}
              <div className="flex items-center justify-between gap-3 min-h-[44px]">
                <div className="min-w-0">
                  <p className="text-xs font-bold text-[#18202C] flex items-center gap-2">
                    <Smartphone className="w-4 h-4 text-[#526071]" />
                    <span>Pantalla encendida en viaje</span>
                  </p>
                  <p className="text-[11px] text-[#526071] mt-0.5">
                    {preferences.keepScreenAwake ? 'Activada' : 'Desactivada'} · evita bloqueo en la guía
                  </p>
                </div>
                <button
                  type="button"
                  role="switch"
                  aria-checked={preferences.keepScreenAwake}
                  aria-label="Pantalla encendida durante el viaje"
                  onClick={() =>
                    onUpdatePreferences({
                      keepScreenAwake: !preferences.keepScreenAwake,
                    })
                  }
                  className={`min-w-[54px] min-h-[44px] inline-flex items-center px-1 rounded-full transition-colors cursor-pointer ${
                    preferences.keepScreenAwake
                      ? 'bg-[#D61F2C] justify-end'
                      : 'bg-[#CFD7E2] justify-start'
                  }`}
                >
                  <span className="w-7 h-7 rounded-full bg-white shadow-sm block" />
                </button>
              </div>

              <div className="h-px bg-[#E6EBF1]" />

              {/* Sonido de aviso */}
              <div className="flex items-center justify-between gap-3 min-h-[44px]">
                <div className="min-w-0">
                  <p className="text-xs font-bold text-[#18202C] flex items-center gap-2">
                    <Volume2 className="w-4 h-4 text-[#526071]" />
                    <span>Sonido de aviso</span>
                  </p>
                  <p className="text-[11px] text-[#526071] mt-0.5">
                    {preferences.soundAlerts ? 'Activado' : 'Silenciado'} · alerta al preparar bajada
                  </p>
                </div>
                <button
                  type="button"
                  role="switch"
                  aria-checked={preferences.soundAlerts}
                  aria-label="Sonido de aviso"
                  onClick={() =>
                    onUpdatePreferences({
                      soundAlerts: !preferences.soundAlerts,
                    })
                  }
                  className={`min-w-[54px] min-h-[44px] inline-flex items-center px-1 rounded-full transition-colors cursor-pointer ${
                    preferences.soundAlerts
                      ? 'bg-[#D61F2C] justify-end'
                      : 'bg-[#CFD7E2] justify-start'
                  }`}
                >
                  <span className="w-7 h-7 rounded-full bg-white shadow-sm block" />
                </button>
              </div>

              <div className="h-px bg-[#E6EBF1]" />

              {/* Estado del permiso de ubicación */}
              <div className="space-y-2">
                <div className="flex items-center justify-between gap-2 min-h-[44px]">
                  <div className="min-w-0">
                    <p className="text-xs font-bold text-[#18202C] flex items-center gap-2">
                      <MapPin className="w-4 h-4 text-[#D61F2C]" />
                      <span>Permiso de ubicación</span>
                    </p>
                    <p className="text-[11px] font-semibold text-[#526071] mt-0.5">
                      Estado actual: <strong>{geoLabel}</strong>
                    </p>
                  </div>
                  {geoPerm === 'prompt' && (
                    <button
                      type="button"
                      onClick={handleRequestLocationPermission}
                      className="btn-tactile-gray min-h-[44px] px-3 rounded-xl text-xs font-bold cursor-pointer shrink-0"
                    >
                      Permitir
                    </button>
                  )}
                </div>

                {geoPerm === 'denied' && (
                  <div className="rounded-2xl bg-[#FEF3C7] border border-[#F59E0B]/40 p-3 text-[11px] text-[#92400E] leading-snug">
                    <strong>Ubicación bloqueada:</strong> para activarla, toca el candado junto a la dirección en tu navegador → <em>Permisos / Ubicación → Permitir</em> y recarga. En iPhone: <em>Ajustes → Privacidad → Localización → Safari</em>.
                  </div>
                )}
              </div>

              <div className="h-px bg-[#E6EBF1]" />

              {/* Fecha de los horarios */}
              <div className="flex items-center justify-between gap-2 min-h-[44px]">
                <span className="inline-flex items-center gap-2 text-xs font-bold text-[#18202C]">
                  <CalendarClock className="w-4 h-4 text-[#526071]" />
                  <span>Horarios cargados</span>
                </span>
                <span className="px-2.5 py-1 rounded-xl bg-[#FEF3C7] text-[#92400E] text-[11px] font-extrabold">
                  Horario de referencia 2025
                </span>
              </div>
            </div>
          </section>

          {/* MIS DATOS */}
          <section aria-label="Mis datos" className="space-y-2.5">
            <h2 className="font-display font-extrabold text-xs uppercase tracking-wider text-[#526071] px-1">
              Mis datos
            </h2>

            <div className="card-tactile rounded-3xl p-4 bg-white space-y-3">
              {/* Instalar app */}
              <div className="flex items-center justify-between gap-3 min-h-[44px]">
                <div className="min-w-0">
                  <p className="text-xs font-bold text-[#18202C]">
                    Instalar app en tu dispositivo
                  </p>
                  <p className="text-[11px] text-[#526071]">
                    {isStandalone
                      ? 'Ya está instalada como PWA'
                      : storagePersisted
                        ? 'Almacenamiento persistente activo'
                        : 'Funciona sin internet al instalarla'}
                  </p>
                </div>
                {!isStandalone && (
                  <button
                    type="button"
                    onClick={() => void handleInstallApp()}
                    className="btn-tactile-gray min-h-[44px] px-3.5 rounded-xl font-display font-bold text-xs shrink-0 cursor-pointer"
                  >
                    Instalar
                  </button>
                )}
              </div>

              {installMessage && (
                <p className="text-[11px] font-semibold text-[#526071] bg-[#F2F4F7] rounded-xl p-2.5">
                  {installMessage}
                </p>
              )}

              <div className="h-px bg-[#E6EBF1]" />

              {/* Respaldar y restaurar perfil */}
              <div className="space-y-2">
                <p className="text-xs font-bold text-[#18202C]">
                  Respaldar y restaurar perfil
                </p>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      onBackupProfile();
                      setBackupFeedback({
                        ok: true,
                        text: 'Respaldo JSON descargado en tu dispositivo.',
                      });
                    }}
                    className="btn-tactile-gray min-h-[44px] px-3 rounded-xl font-display font-bold text-xs inline-flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    <Download className="w-4 h-4 text-[#D61F2C]" />
                    <span>Respaldar</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    className="btn-tactile-gray min-h-[44px] px-3 rounded-xl font-display font-bold text-xs inline-flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    <Upload className="w-4 h-4 text-[#18202C]" />
                    <span>Restaurar</span>
                  </button>
                </div>

                <input
                  ref={fileInputRef}
                  type="file"
                  accept="application/json,.json"
                  onChange={(e) => void handleRestoreFileChange(e)}
                  className="hidden"
                />

                {backupFeedback && (
                  <p
                    className={`text-[11px] font-bold rounded-xl p-2.5 ${
                      backupFeedback.ok
                        ? 'bg-[#DCFCE7] text-[#166534]'
                        : 'bg-[#FDECEE] text-[#D61F2C]'
                    }`}
                  >
                    {backupFeedback.text}
                  </p>
                )}
              </div>

              <div className="h-px bg-[#E6EBF1]" />

              {/* Acerca de (pantalla aparte) */}
              <button
                type="button"
                onClick={onOpenAbout}
                className="w-full min-h-[44px] flex items-center justify-between gap-3 text-left rounded-xl hover:bg-[#F2F4F7] px-2 -mx-2 transition-colors cursor-pointer"
              >
                <div className="flex items-center gap-2.5">
                  <Info className="w-4 h-4 text-[#D61F2C]" />
                  <div>
                    <p className="text-xs font-bold text-[#18202C]">
                      Acerca de ¿Alcanzo?
                    </p>
                    <p className="text-[11px] text-[#526071]">
                      Privacidad, fuentes, versión y reportar error
                    </p>
                  </div>
                </div>
                <ChevronRight className="w-4 h-4 text-[#526071]" />
              </button>
            </div>

            {/* BORRAR TODO en rojo al final, explicando qué se pierde */}
            {!confirmingReset ? (
              <button
                type="button"
                onClick={() => setConfirmingReset(true)}
                className="btn-tactile-red w-full min-h-[48px] px-4 rounded-2xl font-display font-bold text-sm flex items-center justify-center gap-2 cursor-pointer"
              >
                <Trash2 className="w-4 h-4" />
                <span>Borrar todo</span>
              </button>
            ) : (
              <div className="card-tactile-selected rounded-2xl p-4 space-y-3 animate-step-in">
                <p className="font-display font-extrabold text-sm text-[#D61F2C]">
                  ¿Borrar todos tus datos de este dispositivo?
                </p>
                <p className="text-xs text-[#526071] leading-relaxed">
                  Esta acción no se puede deshacer. <strong>Perderás:</strong> tu casa y sede guardadas, tus preferencias de viaje, tu cuenta local, tu nivel y XP, tu racha de días, tus misiones, medallas y el historial de viajes.
                </p>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => setConfirmingReset(false)}
                    className="btn-tactile-gray min-h-[44px] px-3 rounded-xl font-display font-bold text-xs cursor-pointer"
                  >
                    Cancelar
                  </button>
                  <button
                    type="button"
                    onClick={onResetAll}
                    className="btn-tactile-red min-h-[44px] px-3 rounded-xl font-display font-bold text-xs cursor-pointer"
                  >
                    Sí, borrar todo
                  </button>
                </div>
              </div>
            )}
          </section>
        </div>
      </div>
    </div>
  );
}
