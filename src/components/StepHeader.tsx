import { ArrowLeft } from 'lucide-react';

interface StepHeaderProps {
  stepLabel: string;
  currentStep: number;
  totalSteps?: number;
  onBack: () => void;
  backLabel?: string;
}

export function StepHeader({
  stepLabel,
  currentStep,
  totalSteps = 3,
  onBack,
  backLabel = 'Volver atrás',
}: StepHeaderProps) {
  const segments = Array.from({ length: totalSteps }, (_, idx) => idx + 1);

  return (
    <header className="px-4 pt-4 pb-3 bg-[#F2F4F7] sticky top-0 z-20">
      <div className="flex items-center justify-between gap-3">
        <button
          type="button"
          onClick={onBack}
          aria-label={backLabel}
          className="btn-tactile-gray inline-flex items-center justify-center w-11 h-11 rounded-2xl shrink-0"
        >
          <ArrowLeft className="w-5 h-5 text-[#18202C]" />
        </button>

        <div className="flex-1 flex flex-col gap-1.5">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-bold uppercase tracking-[0.08em] text-[#526071]">
              {stepLabel}
            </span>
            <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-bold bg-[#FDECEE] text-[#D61F2C]">
              {Math.min(currentStep, totalSteps)} / {totalSteps}
            </span>
          </div>

          <div className="grid gap-1.5" style={{ gridTemplateColumns: `repeat(${totalSteps}, minmax(0, 1fr))` }}>
            {segments.map((seg) => {
              const isCompleted = seg < currentStep;
              const isActive = seg === currentStep;
              return (
                <div
                  key={seg}
                  className="h-2.5 rounded-full bg-[#DCE2EA] overflow-hidden border border-[#CFD7E2]"
                >
                  <div
                    className={`h-full rounded-full transition-all duration-300 ${
                      isCompleted
                        ? 'w-full bg-[#D61F2C]'
                        : isActive
                        ? 'w-full bg-[#D61F2C] shadow-[inset_0_-2px_0_rgba(0,0,0,0.16)]'
                        : 'w-0'
                    }`}
                  />
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </header>
  );
}
