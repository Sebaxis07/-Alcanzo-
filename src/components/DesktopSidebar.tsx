import {
  Building2,
  Bus,
  Flame,
  Home,
  Navigation,
  ShieldCheck,
  Trophy,
  Wifi,
  WifiOff,
} from 'lucide-react';
import type { Campus, City, NavTab } from '../types/app';
import type { ActiveSession, PlayerProgress } from '../types/gamification';
import { getLevelInfo } from '../services/gamification';
import { AvatarBadge } from './AvatarBadge';
import { BrandMark } from './BrandMark';

interface DesktopSidebarProps {
  activeTab: NavTab;
  city: City;
  campus: Campus;
  isOnline: boolean;
  session: ActiveSession | null;
  progress: PlayerProgress;
  claimableCount?: number;
  onSelectTab: (tab: NavTab) => void;
}

const ITEMS: Array<{
  id: NavTab;
  label: string;
  description: string;
  icon: typeof Home;
}> = [
  { id: 'home', label: 'Inicio', description: 'Resumen y accesos', icon: Home },
  { id: 'trip', label: 'Viaje', description: '3 alternativas', icon: Navigation },
  { id: 'buses', label: 'Micros', description: 'Paraderos y líneas', icon: Bus },
  { id: 'profile', label: 'Perfil', description: 'Niveles, misiones y ajustes', icon: Trophy },
];

export function DesktopSidebar({
  activeTab,
  city,
  campus,
  isOnline,
  session,
  progress,
  claimableCount = 0,
  onSelectTab,
}: DesktopSidebarProps) {
  const levelInfo = getLevelInfo(progress.xp);

  return (
    <aside
      aria-label="Navegación de escritorio"
      className="hidden lg:flex flex-col w-[274px] shrink-0 bg-white border-r-2 border-[#DCE2EA] h-full p-5 justify-between overflow-y-auto"
    >
      <div className="space-y-4">
        {/* Brand header */}
        <div className="flex items-center justify-between">
          <BrandMark subtitle="Tu micro a clases" size="md" />
        </div>

        {/* Player mini card */}
        <button
          type="button"
          onClick={() => onSelectTab('profile')}
          className="w-full text-left rounded-2xl bg-[#F2F4F7] hover:bg-[#EAEFF5] border-2 border-[#DCE2EA] p-3 transition-colors cursor-pointer space-y-2"
        >
          <div className="flex items-center gap-2.5">
            <AvatarBadge avatar={session?.avatar ?? 'bus'} size="sm" />
            <div className="min-w-0 flex-1">
              <p className="font-display font-bold text-xs text-[#18202C] truncate">
                {session ? session.name : 'Viajero Invitado'}
              </p>
              <p className="text-[10px] font-bold text-[#D61F2C]">
                Nv. {levelInfo.level} · {levelInfo.currentXp} XP
              </p>
            </div>
            {progress.streakDays > 0 && (
              <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-lg bg-[#FDECEE] text-[#D61F2C] text-[10px] font-extrabold">
                <Flame className="w-3 h-3" />
                {progress.streakDays}
              </span>
            )}
          </div>
          <div className="h-1.5 rounded-full bg-[#DCE2EA] overflow-hidden">
            <div
              className="h-full rounded-full bg-[#D61F2C]"
              style={{ width: `${Math.max(5, levelInfo.progressPct)}%` }}
            />
          </div>
        </button>

        {/* Active campus pill */}
        <div className="rounded-2xl bg-[#F2F4F7] border border-[#DCE2EA] px-3 py-2.5">
          <div className="flex items-center gap-2.5">
            <div className="w-7 h-7 rounded-lg bg-[#18202C] text-white flex items-center justify-center shrink-0">
              <Building2 className="w-3.5 h-3.5" />
            </div>
            <div className="min-w-0">
              <p className="text-[10px] font-bold uppercase tracking-wider text-[#526071]">
                {city.name}
              </p>
              <p className="font-display font-bold text-xs text-[#18202C] truncate">
                {campus.name}
              </p>
            </div>
          </div>
        </div>

        {/* Navigation links */}
        <nav className="space-y-1" aria-label="Menú lateral">
          {ITEMS.map((item) => {
            const Icon = item.icon;
            const isActive = activeTab === item.id;
            const showBadge = item.id === 'profile' && claimableCount > 0;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onSelectTab(item.id)}
                aria-current={isActive ? 'page' : undefined}
                className={`w-full flex items-center justify-between gap-2 px-3.5 py-2.5 rounded-2xl text-left transition-all cursor-pointer ${
                  isActive
                    ? 'bg-[#FDECEE] text-[#D61F2C] border-2 border-[#D61F2C]/30 shadow-[inset_0_-3px_0_rgba(214,31,44,0.16)]'
                    : 'text-[#526071] border-2 border-transparent hover:bg-[#F2F4F7] hover:text-[#18202C]'
                }`}
              >
                <div className="flex items-center gap-3 min-w-0">
                  <Icon
                    className={`w-5 h-5 shrink-0 ${
                      isActive ? 'stroke-[2.5]' : 'stroke-[2]'
                    }`}
                  />
                  <div className="min-w-0">
                    <p className="font-display font-bold text-sm leading-tight">
                      {item.label}
                    </p>
                    <p className="text-[11px] font-medium opacity-80 truncate">
                      {item.description}
                    </p>
                  </div>
                </div>
                {showBadge && (
                  <span className="px-2 py-0.5 rounded-full bg-[#D61F2C] text-white text-[10px] font-extrabold">
                    {claimableCount}
                  </span>
                )}
              </button>
            );
          })}
        </nav>
      </div>

      {/* Footer status */}
      <div className="space-y-2.5 pt-4 border-t border-[#E6EBF1]">
        <div
          className={`flex items-center gap-2 px-3 py-2 rounded-xl text-[11px] font-bold ${
            isOnline
              ? 'bg-[#F2F4F7] text-[#526071]'
              : 'bg-[#FEF3C7] text-[#92400E]'
          }`}
        >
          {isOnline ? (
            <>
              <Wifi className="w-3.5 h-3.5 text-[#16A34A]" />
              <span>Conectado · Motor offline listo</span>
            </>
          ) : (
            <>
              <WifiOff className="w-3.5 h-3.5 text-[#B45309]" />
              <span>Modo sin conexión activo</span>
            </>
          )}
        </div>

        <div className="flex items-start gap-2 px-1 text-[11px] text-[#526071] leading-snug">
          <ShieldCheck className="w-3.5 h-3.5 shrink-0 mt-0.5" />
          <span>Datos guardados solo en este dispositivo.</span>
        </div>
      </div>
    </aside>
  );
}
