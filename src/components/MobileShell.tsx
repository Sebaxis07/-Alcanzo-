import type { ReactNode } from 'react';
import { WifiOff } from 'lucide-react';

interface MobileShellProps {
  children: ReactNode;
  isOnline: boolean;
  header?: ReactNode;
  bottomNav?: ReactNode;
  sidebar?: ReactNode;
  variant?: 'app' | 'onboarding';
}

export function MobileShell({
  children,
  isOnline,
  header,
  bottomNav,
  sidebar,
  variant = 'app',
}: MobileShellProps) {
  if (variant === 'onboarding') {
    return (
      <div className="h-dvh lg:min-h-dvh w-full bg-[#E5E9F0] sm:py-6 sm:px-4 lg:py-8 lg:px-8 flex justify-center lg:items-center overflow-hidden lg:overflow-auto">
        <div className="relative flex flex-col w-full max-w-[440px] lg:max-w-[920px] h-full sm:h-[840px] lg:h-auto lg:min-h-[620px] lg:max-h-[860px] bg-[#F2F4F7] sm:rounded-[30px] sm:border-2 sm:border-[#CFD7E2] sm:shadow-[0_24px_60px_-24px_rgba(24,32,44,0.28)] overflow-hidden">
          {!isOnline && (
            <div
              role="status"
              className="flex items-center gap-2 px-4 py-2.5 bg-[#FEF3C7] border-b-2 border-[#F59E0B]/40 text-[#92400E] text-xs font-semibold shrink-0"
            >
              <WifiOff className="w-4 h-4 shrink-0" />
              <span>
                Sin internet: mostramos tus datos guardados. Las búsquedas y mapas requieren conexión.
              </span>
            </div>
          )}

          <main className="flex-1 flex flex-col overflow-y-auto">
            {children}
          </main>
        </div>
      </div>
    );
  }

  return (
    <div className="h-dvh w-full bg-[#E5E9F0] sm:py-6 sm:px-4 lg:p-0 flex justify-center lg:justify-start overflow-hidden">
      <div className="relative flex flex-col lg:flex-row w-full max-w-[440px] lg:max-w-none h-full sm:h-[840px] lg:h-dvh bg-[#F2F4F7] sm:rounded-[30px] lg:rounded-none sm:border-2 lg:border-0 sm:border-[#CFD7E2] sm:shadow-[0_24px_60px_-24px_rgba(24,32,44,0.28)] lg:shadow-none overflow-hidden">
        {sidebar}

        <div className="flex-1 flex flex-col min-w-0 h-full overflow-hidden">
          {header}

          {!isOnline && (
            <div
              role="status"
              className="flex items-center gap-2 px-4 lg:px-6 py-2.5 bg-[#FEF3C7] border-b-2 border-[#F59E0B]/40 text-[#92400E] text-xs font-semibold shrink-0"
            >
              <WifiOff className="w-4 h-4 shrink-0" />
              <span>
                Sin internet: el cálculo de micros funciona offline. Los mapas y búsquedas de dirección requieren conexión.
              </span>
            </div>
          )}

          <main className="flex-1 flex flex-col overflow-y-auto">
            {children}
          </main>

          {bottomNav}
        </div>
      </div>
    </div>
  );
}
