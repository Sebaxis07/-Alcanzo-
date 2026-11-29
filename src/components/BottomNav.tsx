import { Bus, Home, Navigation, Trophy } from 'lucide-react';
import type { NavTab } from '../types/app';

interface BottomNavProps {
  activeTab: NavTab;
  claimableCount?: number;
  onSelectTab: (tab: NavTab) => void;
}

const ITEMS: Array<{ id: NavTab; label: string; icon: typeof Home }> = [
  { id: 'home', label: 'Inicio', icon: Home },
  { id: 'trip', label: 'Viaje', icon: Navigation },
  { id: 'buses', label: 'Micros', icon: Bus },
  { id: 'profile', label: 'Perfil', icon: Trophy },
];

export function BottomNav({
  activeTab,
  claimableCount = 0,
  onSelectTab,
}: BottomNavProps) {
  return (
    <nav
      aria-label="Navegación principal"
      className="lg:hidden shrink-0 bg-white border-t-2 border-[#DCE2EA] px-2 pt-2 pb-[calc(0.55rem+env(safe-area-inset-bottom))]"
    >
      <div className="grid grid-cols-4 gap-1.5">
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
              className={`relative min-h-[48px] flex flex-col items-center justify-center gap-1 py-2 px-1 rounded-2xl transition-all cursor-pointer ${
                isActive
                  ? 'bg-[#FDECEE] text-[#D61F2C] border-2 border-[#D61F2C]/25 shadow-[inset_0_-2px_0_rgba(214,31,44,0.16)]'
                  : 'text-[#526071] border-2 border-transparent hover:bg-[#F2F4F7]'
              }`}
            >
              <Icon className={`w-5 h-5 ${isActive ? 'stroke-[2.5]' : 'stroke-[2]'}`} />
              <span className="text-[11px] font-bold leading-none">{item.label}</span>
              {showBadge && (
                <span className="absolute top-1 right-3 min-w-[16px] h-4 px-1 rounded-full bg-[#D61F2C] text-white text-[10px] font-extrabold flex items-center justify-center">
                  {claimableCount}
                </span>
              )}
            </button>
          );
        })}
      </div>
    </nav>
  );
}
