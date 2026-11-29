import { ArrowRight, Bus, MapPin, ShieldCheck, Sparkles } from 'lucide-react';
import { BrandMark } from '../components/BrandMark';

interface WelcomeScreenProps {
  onStart: () => void;
  onOpenLogin?: () => void;
}

export function WelcomeScreen({ onStart, onOpenLogin }: WelcomeScreenProps) {
  return (
    <div className="flex-1 flex flex-col justify-between px-5 lg:px-10 py-7 lg:py-9 animate-step-in">
      <div className="flex items-center justify-between">
        <BrandMark subtitle="Tu micro a clases" size="md" />
        <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-xl bg-[#E6EBF1] text-[11px] font-bold text-[#526071]">
          <Sparkles className="w-3.5 h-3.5 text-[#D61F2C]" />
          Menos de 1 min
        </span>
      </div>

      <div className="my-auto py-6 flex flex-col lg:grid lg:grid-cols-2 lg:gap-10 items-center text-center lg:text-left">
        {/* Corporate-gamified route emblem */}
        <div className="relative w-full max-w-[300px] lg:max-w-[360px] mb-7 lg:mb-0 lg:order-2 lg:justify-self-center">
          <div className="card-tactile rounded-3xl p-5 bg-white relative overflow-hidden">
            <div className="absolute -top-8 -right-8 w-24 h-24 rounded-full bg-[#FDECEE]" />
            <div className="relative flex items-center justify-between gap-2 mb-4">
              <div className="flex flex-col items-center gap-1">
                <div className="w-12 h-12 rounded-2xl bg-[#F2F4F7] border-2 border-[#D3DAE3] flex items-center justify-center text-[#18202C]">
                  <MapPin className="w-6 h-6 text-[#D61F2C]" />
                </div>
                <span className="text-[11px] font-bold text-[#526071]">Casa</span>
              </div>

              <div className="flex-1 flex flex-col items-center px-1">
                <div className="w-full h-1.5 rounded-full bg-[#E6EBF1] relative overflow-hidden">
                  <div className="h-full w-2/3 rounded-full bg-[#D61F2C]" />
                </div>
                <div className="mt-2 flex items-center gap-1.5">
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-[#F2F4F7] border border-[#DCE2EA] text-[10px] font-bold text-[#18202C]">
                    <Bus className="w-3 h-3 text-[#D61F2C]" />
                    Micros
                  </span>
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-[#F2F4F7] border border-[#DCE2EA] text-[10px] font-bold text-[#18202C]">
                    <MapPin className="w-3 h-3 text-[#18202C]" />
                    Paraderos
                  </span>
                </div>
              </div>

              <div className="flex flex-col items-center gap-1">
                <div className="w-12 h-12 rounded-2xl bg-[#18202C] border-2 border-[#18202C] flex items-center justify-center text-white font-display font-extrabold text-sm">
                  SEDE
                </div>
                <span className="text-[11px] font-bold text-[#526071]">Destino</span>
              </div>
            </div>

            <div className="flex items-center justify-between px-3 py-2 rounded-2xl bg-[#F2F4F7] border border-[#DCE2EA] text-left">
              <span className="text-[11px] font-semibold text-[#526071]">
                3 pasos rápidos
              </span>
              <span className="text-[11px] font-bold text-[#D61F2C]">
                Ciudad → Sede → Casa
              </span>
            </div>
          </div>
        </div>

        <div className="lg:order-1 flex flex-col items-center lg:items-start">
          <h1 className="font-display text-[28px] lg:text-[36px] leading-[1.12] font-extrabold text-[#18202C] tracking-tight max-w-[320px] lg:max-w-[420px]">
            Compara cómo ir y volver de tu sede
          </h1>
          <p className="mt-3 text-sm lg:text-base text-[#526071] max-w-[300px] lg:max-w-[400px] leading-relaxed">
            Guarda tu sede y tu casa una sola vez para tener tus recorridos en micro siempre a mano, incluso sin internet.
          </p>
        </div>
      </div>

      <div className="space-y-3 lg:max-w-[360px]">
        <button
          type="button"
          onClick={onStart}
          className="btn-tactile-red w-full py-4 px-5 rounded-2xl font-display font-bold text-base flex items-center justify-center gap-2 cursor-pointer"
        >
          <span>Comenzar</span>
          <ArrowRight className="w-5 h-5" />
        </button>

        {onOpenLogin && (
          <button
            type="button"
            onClick={onOpenLogin}
            className="btn-tactile-gray w-full py-3 px-4 rounded-2xl font-display font-bold text-xs text-[#18202C] cursor-pointer"
          >
            Ya tengo cuenta · Iniciar sesión
          </button>
        )}

        <div className="flex items-center justify-center gap-1.5 text-[11px] text-[#526071] font-medium">
          <ShieldCheck className="w-3.5 h-3.5 text-[#526071]" />
          <span>Sin cuenta · Tus datos se guardan solo en tu teléfono</span>
        </div>
      </div>
    </div>
  );
}
