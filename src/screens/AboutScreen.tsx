import { useState } from 'react';
import {
  ArrowLeft,
  Bug,
  Check,
  Copy,
  Database,
  Info,
  ShieldCheck,
} from 'lucide-react';
import type { Campus, City } from '../types/app';
import { BrandMark } from '../components/BrandMark';

interface AboutScreenProps {
  city: City;
  campus: Campus;
  isOnline: boolean;
  onBack: () => void;
}

export const APP_VERSION = '1.0.0';

export function AboutScreen({
  city,
  campus,
  isOnline,
  onBack,
}: AboutScreenProps) {
  const [copied, setCopied] = useState(false);

  const diagnosticText = [
    `App: ¿Alcanzo? v${APP_VERSION}`,
    `Ciudad / Sede: ${city.name} — ${campus.name}`,
    `Estado de red: ${isOnline ? 'En línea' : 'Sin conexión'}`,
    `Horarios: Referencia GTFS DTPR 2025`,
    `Descripción del problema: `,
  ].join('\n');

  const handleCopyReport = async () => {
    try {
      await navigator.clipboard.writeText(diagnosticText);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2500);
    } catch {
      // Fallback mailto si clipboard no está disponible
      window.location.href = `mailto:soporte@alcanzo.cl?subject=${encodeURIComponent(
        'Reporte de error — ¿Alcanzo?'
      )}&body=${encodeURIComponent(diagnosticText)}`;
    }
  };

  return (
    <div className="flex-1 flex flex-col px-4 lg:px-8 pt-4 lg:pt-7 pb-8 gap-5 w-full lg:max-w-[900px] lg:mx-auto animate-step-in">
      <div className="flex items-center gap-3">
        <button
          type="button"
          onClick={onBack}
          aria-label="Volver a Ajustes"
          className="btn-tactile-gray inline-flex items-center justify-center min-w-[44px] min-h-[44px] rounded-2xl shrink-0 cursor-pointer"
        >
          <ArrowLeft className="w-5 h-5 text-[#18202C]" />
        </button>
        <div>
          <span className="text-[11px] font-bold uppercase tracking-wider text-[#D61F2C]">
            Información
          </span>
          <h1 className="font-display text-2xl font-extrabold text-[#18202C] leading-tight">
            Acerca de ¿Alcanzo?
          </h1>
        </div>
      </div>

      <div className="card-tactile rounded-3xl p-5 bg-white flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <BrandMark subtitle="Tu micro a clases" size="lg" />
        <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-xl bg-[#F2F4F7] border border-[#DCE2EA] text-xs font-bold text-[#18202C] self-start sm:self-auto">
          <Info className="w-4 h-4 text-[#D61F2C]" />
          <span>Versión {APP_VERSION}</span>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 items-start">
        {/* Privacidad real y honesta */}
        <section className="card-tactile rounded-3xl p-5 bg-white space-y-3">
          <h2 className="font-display font-extrabold text-sm text-[#18202C] flex items-center gap-2">
            <ShieldCheck className="w-4 h-4 text-[#D61F2C]" />
            <span>Privacidad: qué queda en tu teléfono y qué se envía</span>
          </h2>

          <p className="text-xs text-[#526071] leading-relaxed">
            <strong>En tu dispositivo:</strong> tu casa, sede, preferencias, cuenta local, nivel, XP, misiones e historial se guardan únicamente en <code className="px-1 py-0.5 rounded bg-[#EEF1F5]">localStorage</code>. Esta app no tiene servidor propio ni crea cuentas en la nube.
          </p>

          <p className="text-xs text-[#526071] leading-relaxed">
            <strong>Cálculo de micros:</strong> el motor RAPTOR corre 100% dentro de tu teléfono, incluso sin internet. No envía tu ubicación a ningún servidor para calcular rutas.
          </p>

          <div className="rounded-2xl bg-[#F2F4F7] border border-[#DCE2EA] p-3 space-y-1.5 text-xs text-[#526071]">
            <p className="font-bold text-[#18202C]">
              Qué sí se envía por internet cuando usas estas funciones:
            </p>
            <ul className="list-disc pl-4 space-y-1 leading-snug">
              <li>
                <strong>Buscar dirección o mover el pin:</strong> el texto que escribes o las coordenadas del pin se envían a <strong>Photon (Komoot)</strong> y/o <strong>Nominatim (OpenStreetMap)</strong> para obtener la dirección.
              </li>
              <li>
                <strong>Ver el mapa:</strong> tu navegador descarga las imágenes del mapa desde <strong>tile.openstreetmap.org</strong>, que recibe tu IP y el área visible.
              </li>
              <li>
                <strong>Tipografías:</strong> al cargar en línea, el navegador solicita fuentes a <strong>Google Fonts</strong>.
              </li>
            </ul>
          </div>
        </section>

        {/* Fuentes y Reportar error */}
        <div className="space-y-4">
          <section className="card-tactile rounded-3xl p-5 bg-white space-y-2.5">
            <h2 className="font-display font-extrabold text-sm text-[#18202C] flex items-center gap-2">
              <Database className="w-4 h-4 text-[#D61F2C]" />
              <span>Fuentes de datos</span>
            </h2>
            <ul className="list-disc pl-4 space-y-1.5 text-xs text-[#526071] leading-relaxed">
              <li>
                <strong>Horarios y paraderos de Antofagasta:</strong> archivo GTFS oficial de la División de Transporte Público Regional (DTPR), vigencia 01/01/2025 a 31/12/2025 (mostrados siempre como <em>Horario de referencia 2025</em>).
              </li>
              <li>
                <strong>Mapas y búsqueda de calles:</strong> colaboradores de OpenStreetMap (ODbL) y Photon.
              </li>
              <li>
                <strong>Tarifas 2026:</strong> montos anunciados desde el 28/02/2026 ($650 adulto, $210 estudiante, $320 adulto mayor; estimados por subida).
              </li>
            </ul>
          </section>

          <section className="card-tactile rounded-3xl p-5 bg-white space-y-3">
            <h2 className="font-display font-extrabold text-sm text-[#18202C] flex items-center gap-2">
              <Bug className="w-4 h-4 text-[#D61F2C]" />
              <span>Reportar un error</span>
            </h2>
            <p className="text-xs text-[#526071] leading-relaxed">
              ¿Cambiaron un paradero, falta un recorrido o falló algo en la app? Copia los datos técnicos para adjuntarlos a tu reporte.
            </p>
            <button
              type="button"
              onClick={() => void handleCopyReport()}
              className="btn-tactile-red w-full min-h-[44px] px-4 py-2.5 rounded-2xl font-display font-bold text-xs inline-flex items-center justify-center gap-2 cursor-pointer"
            >
              {copied ? (
                <>
                  <Check className="w-4 h-4 stroke-[3]" />
                  <span>Datos del reporte copiados</span>
                </>
              ) : (
                <>
                  <Copy className="w-4 h-4" />
                  <span>Copiar reporte de error</span>
                </>
              )}
            </button>
          </section>
        </div>
      </div>
    </div>
  );
}
