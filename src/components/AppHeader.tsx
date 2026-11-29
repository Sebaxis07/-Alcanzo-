import { Flame, LogIn, MapPin, Sparkles, Wifi, WifiOff } from 'lucide-react';
import type { Campus, City, NavTab } from '../types/app';
import type { ActiveSession, PlayerProgress } from '../types/gamification';
import { getLevelInfo } from '../services/gamification';
import { AvatarBadge } from './AvatarBadge';
import { BrandMark } from './BrandMark';

interface AppHeaderProps {
  activeTab: NavTab;
  city: City;
  campus: Campus;
  isOnline: boolean;
  session: ActiveSession | null;
  progress: PlayerProgress;
  claimableCount: number;
  onSelectTab: (tab: NavTab) => void;
  onOpenAuth: () => void;
}

const TAB_TITLES: Record<NavTab, string> = {
  home: 'Inicio',
  trip: 'Planificar viaje',
  buses: 'Micros y paraderos',
  profile: 'Perfil y Misiones',
};

export function AppHeader({
  activeTab,
  city,
  campus,
  isOnline,
  session,
  progress,
  claimableCount,
  onSelectTab,
  onOpenAuth,
}: AppHeaderProps) {
  const levelInfo = getLevelInfo(progress.xp);

  return (
    <header className="shrink-0 bg-white border-b-2 border-[#DCE2EA] px-4 lg:px-8 py-2.5 lg:py-3 flex items-center justify-between gap-3 z-20">
      {/* Left: Brand on mobile, Section + Campus context on desktop */}
      <div className="flex items-center gap-2.5 min-w-0">
        <button
          type="button"
          onClick={() => onSelectTab('home')}
          className="lg:hidden inline-flex items-center text-left cursor-pointer min-w-0"
        >
          <BrandMark subtitle={city.name} size="sm" />
        </button>

        {/* Desktop breadcrumb / title */}
        <div className="hidden lg:flex items-center gap-3 min-w-0">
          <span className="font-display font-extrabold text-base text-[#18202C]">
            {TAB_TITLES[activeTab]}
          </span>
          <span className="h-4 w-px bg-[#D8DEE6]" />
          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-xl bg-[#F2F4F7] border border-[#DCE2EA] text-xs font-bold text-[#526071] truncate">
            <MapPin className="w-3.5 h-3.5 text-[#D61F2C] shrink-0" />
            <span className="truncate">
              {campus.name} · {city.name}
            </span>
          </span>
        </div>
      </div>

      {/* Right: Online pill (desktop) + Player quick badge */}
      <div className="flex items-center gap-2 shrink-0">
        <div
          className={`hidden md:inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl text-[11px] font-bold border ${
            isOnline
              ? 'bg-[#F2F4F7] border-[#DCE2EA] text-[#526071]'
              : 'bg-[#FEF3C7] border-[#F59E0B]/40 text-[#92400E]'
          }`}
        >
          {isOnline ? (
            <>
              <Wifi className="w-3.5 h-3.5 text-[#16A34A]" />
              <span>Offline listo</span>
            </>
          ) : (
            <>
              <WifiOff className="w-3.5 h-3.5 text-[#B45309]" />
              <span>Sin conexión</span>
            </>
          )}
        </div>

        {!session && (
          <button
            type="button"
            onClick={onOpenAuth}
            className="hidden sm:inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#F2F4F7] hover:bg-[#E6EBF1] border border-[#D3DAE3] text-xs font-bold text-[#18202C] cursor-pointer"
          >
            <LogIn className="w-3.5 h-3.5 text-[#D61F2C]" />
            <span>Entrar</span>
          </button>
        )}

        <button
          type="button"
          onClick={() => onSelectTab('profile')}
          aria-label="Abrir perfil y misiones"
          className="relative inline-flex items-center gap-2 pl-1.5 pr-3 py-1 rounded-2xl bg-[#F2F4F7] hover:bg-[#EAEFF5] border-2 border-[#DCE2EA] transition-colors cursor-pointer"
        >
          <AvatarBadge avatar={session?.avatar ?? 'bus'} size="sm" />
          <div className="text-left leading-tight">
            <div className="flex items-center gap-1">
              <span className="font-display font-extrabold text-xs text-[#18202C] max-w-[90px] truncate">
                {session ? session.name : 'Invitado'}
              </span>
              {progress.streakDays > 0 && (
                <span className="inline-flex items-center text-[10px] font-extrabold text-[#D61F2C]">
                  <Flame className="w-3 h-3" />
                  {progress.streakDays}
                </span>
              )}
            </div>
            <p className="text-[10px] font-bold text-[#D61F2C]">
              Nv. {levelInfo.level} · {levelInfo.currentXp} XP
            </p>
          </div>

          {claimableCount > 0 && (
            <span className="inline-flex items-center justify-center min-w-[18px] h-[18px] px-1 rounded-full bg-[#D61F2C] text-white text-[10px] font-extrabold">
              <Sparkles className="w-2.5 h-2.5 mr-0.5" />
              {claimableCount}
            </span>
          )}
        </button>
      </div>
    </header>
  );
}
