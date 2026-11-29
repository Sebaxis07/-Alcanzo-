import { Bus, Compass, Moon, Shield, Star, Zap } from 'lucide-react';
import type { AvatarId } from '../types/gamification';

export const AVATAR_OPTIONS: Array<{
  id: AvatarId;
  label: string;
  bg: string;
  fg: string;
}> = [
  { id: 'bus', label: 'Micro Express', bg: '#FDECEE', fg: '#D61F2C' },
  { id: 'compass', label: 'Brújula', bg: '#EEF1F5', fg: '#18202C' },
  { id: 'bolt', label: 'Rayo', bg: '#FEF3C7', fg: '#B45309' },
  { id: 'shield', label: 'Escudo', bg: '#E6EBF1', fg: '#18202C' },
  { id: 'star', label: 'Estrella', bg: '#FDECEE', fg: '#D61F2C' },
  { id: 'owl', label: 'Búho', bg: '#E8EDF3', fg: '#334155' },
];

interface AvatarBadgeProps {
  avatar: AvatarId;
  size?: 'sm' | 'md' | 'lg';
}

export function AvatarBadge({ avatar, size = 'md' }: AvatarBadgeProps) {
  const opt =
    AVATAR_OPTIONS.find((a) => a.id === avatar) ?? AVATAR_OPTIONS[0];

  const boxClass =
    size === 'sm'
      ? 'w-9 h-9 rounded-xl'
      : size === 'lg'
        ? 'w-16 h-16 rounded-3xl'
        : 'w-12 h-12 rounded-2xl';
  const iconClass =
    size === 'sm' ? 'w-4 h-4' : size === 'lg' ? 'w-8 h-8' : 'w-6 h-6';

  const Icon =
    avatar === 'compass'
      ? Compass
      : avatar === 'bolt'
        ? Zap
        : avatar === 'shield'
          ? Shield
          : avatar === 'star'
            ? Star
            : avatar === 'owl'
              ? Moon
              : Bus;

  return (
    <div
      className={`${boxClass} flex items-center justify-center shrink-0 border-2 border-[#D8DEE6] shadow-[0_3px_0_#C7D0DC]`}
      style={{ backgroundColor: opt.bg, color: opt.fg }}
    >
      <Icon className={iconClass} />
    </div>
  );
}
