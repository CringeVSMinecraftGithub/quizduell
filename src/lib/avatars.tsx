import {
  Brain,
  Coffee,
  Compass,
  Crown,
  Flame,
  Gamepad2,
  Ghost,
  Heart,
  Music,
  Rocket,
  Shield,
  Star,
  Target,
  Trophy,
  User,
  Zap,
  type LucideIcon,
} from 'lucide-react';
import type { AvatarIconId } from '../types';

export interface AvatarOption {
  id: AvatarIconId;
  label: string;
  icon: LucideIcon;
  bgClass: string;
  iconClass: string;
}

export const AVATAR_OPTIONS: AvatarOption[] = [
  { id: 'user', label: 'Standard', icon: User, bgClass: 'bg-slate-800 border-slate-600', iconClass: 'text-slate-100' },
  { id: 'zap', label: 'Blitz', icon: Zap, bgClass: 'bg-amber-950/90 border-amber-400/70', iconClass: 'text-amber-300' },
  { id: 'crown', label: 'Krone', icon: Crown, bgClass: 'bg-yellow-950/90 border-yellow-400/70', iconClass: 'text-yellow-300' },
  { id: 'flame', label: 'Flamme', icon: Flame, bgClass: 'bg-orange-950/90 border-orange-400/70', iconClass: 'text-orange-300' },
  { id: 'star', label: 'Stern', icon: Star, bgClass: 'bg-sky-950/90 border-sky-400/70', iconClass: 'text-sky-300' },
  { id: 'trophy', label: 'Pokal', icon: Trophy, bgClass: 'bg-amber-950/90 border-amber-300/70', iconClass: 'text-amber-200' },
  { id: 'gamepad', label: 'Gaming', icon: Gamepad2, bgClass: 'bg-indigo-950/90 border-indigo-400/70', iconClass: 'text-indigo-300' },
  { id: 'brain', label: 'Genie', icon: Brain, bgClass: 'bg-pink-950/90 border-pink-400/70', iconClass: 'text-pink-300' },
  { id: 'music', label: 'Musik', icon: Music, bgClass: 'bg-violet-950/90 border-violet-400/70', iconClass: 'text-violet-300' },
  { id: 'rocket', label: 'Rakete', icon: Rocket, bgClass: 'bg-rose-950/90 border-rose-400/70', iconClass: 'text-rose-300' },
  { id: 'heart', label: 'Herz', icon: Heart, bgClass: 'bg-rose-950/90 border-rose-500/70', iconClass: 'text-rose-400' },
  { id: 'shield', label: 'Schild', icon: Shield, bgClass: 'bg-emerald-950/90 border-emerald-400/70', iconClass: 'text-emerald-300' },
  { id: 'target', label: 'Fokus', icon: Target, bgClass: 'bg-red-950/90 border-red-400/70', iconClass: 'text-red-300' },
  { id: 'coffee', label: 'Kaffee', icon: Coffee, bgClass: 'bg-stone-900 border-amber-600/70', iconClass: 'text-amber-400' },
  { id: 'ghost', label: 'Geist', icon: Ghost, bgClass: 'bg-cyan-950/90 border-cyan-400/70', iconClass: 'text-cyan-200' },
  { id: 'compass', label: 'Kompass', icon: Compass, bgClass: 'bg-teal-950/90 border-teal-400/70', iconClass: 'text-teal-300' },
];

export function getAvatarOption(id?: string): AvatarOption {
  return AVATAR_OPTIONS.find((opt) => opt.id === id) ?? AVATAR_OPTIONS[0];
}

interface PlayerAvatarProps {
  icon?: AvatarIconId | string;
  size?: 'xs' | 'sm' | 'md' | 'lg';
  className?: string;
}

export function PlayerAvatar({ icon, size = 'md', className = '' }: PlayerAvatarProps) {
  const opt = getAvatarOption(icon);
  const Icon = opt.icon;

  const boxSize =
    size === 'xs'
      ? 'w-7 h-7'
      : size === 'sm'
        ? 'w-9 h-9'
        : size === 'lg'
          ? 'w-14 h-14'
          : 'w-11 h-11';

  const iconSize =
    size === 'xs'
      ? 'w-3.5 h-3.5'
      : size === 'sm'
        ? 'w-4 h-4'
        : size === 'lg'
          ? 'w-7 h-7'
          : 'w-5 h-5';

  return (
    <div
      className={`${boxSize} rounded-full border flex items-center justify-center shrink-0 shadow-inner ${opt.bgClass} ${className}`}
      title={opt.label}
    >
      <Icon className={`${iconSize} ${opt.iconClass}`} />
    </div>
  );
}
