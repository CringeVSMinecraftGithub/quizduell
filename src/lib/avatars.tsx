import { useEffect, useState } from 'react';
import { Hammer } from 'lucide-react';
import type { UserRole } from '../types';
import { isStaffRole, ROLE_BADGE_CLASSES, ROLE_LABELS } from './roles';

interface PlayerAvatarProps {
  src?: string | null;
  name?: string;
  size?: 'xs' | 'sm' | 'md' | 'lg' | 'xl';
  className?: string;
}

function getInitials(name?: string): string {
  const clean = (name ?? '').trim();
  if (!clean) return '?';
  const parts = clean.split(/\s+/).filter(Boolean);
  if (parts.length >= 2) {
    return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
  }
  return clean.slice(0, 2).toUpperCase();
}

function isSafeAvatarSrc(src?: string | null): boolean {
  if (!src) return false;
  return src.startsWith('/api/avatars/') || src.startsWith('blob:') || /^data:image\/(png|jpeg|webp|gif);base64,/i.test(src);
}

export function PlayerAvatar({ src, name, size = 'md', className = '' }: PlayerAvatarProps) {
  const [imgError, setImgError] = useState(false);

  useEffect(() => {
    setImgError(false);
  }, [src]);

  const boxSize =
    size === 'xs'
      ? 'w-7 h-7 text-[10px]'
      : size === 'sm'
        ? 'w-9 h-9 text-xs'
        : size === 'lg'
          ? 'w-14 h-14 text-lg'
          : size === 'xl'
            ? 'w-20 h-20 text-2xl'
            : 'w-11 h-11 text-sm';

  const showImage = isSafeAvatarSrc(src) && !imgError;

  return (
    <div
      className={`${boxSize} rounded-full border border-sky-400/35 bg-[#122342] text-sky-100 font-bold flex items-center justify-center shrink-0 overflow-hidden shadow-inner select-none ${className}`}
      title={name}
    >
      {showImage ? (
        <img
          src={src!}
          alt={name ? `Profilbild von ${name}` : 'Profilbild'}
          className="w-full h-full object-cover"
          onError={() => setImgError(true)}
        />
      ) : (
        <span>{getInitials(name)}</span>
      )}
    </div>
  );
}

interface RoleBadgeIconProps {
  role?: UserRole;
  size?: 'xs' | 'sm';
  className?: string;
}

/**
 * Red Banhammer icon displayed next to Founder / Manager / Admin / Moderator names.
 */
export function RoleBadgeIcon({ role, size = 'sm', className = '' }: RoleBadgeIconProps) {
  if (!role || !isStaffRole(role)) return null;
  const label = ROLE_LABELS[role];
  const iconClass = size === 'xs' ? 'w-3.5 h-3.5' : 'w-4 h-4';
  return (
    <span
      className={`inline-flex items-center justify-center shrink-0 text-rose-500 drop-shadow-[0_0_6px_rgba(244,63,94,0.65)] ${className}`}
      title={label}
      aria-label={label}
    >
      <Hammer className={`${iconClass} stroke-[2.5]`} />
    </span>
  );
}

export function RolePill({ role }: { role: UserRole }) {
  return (
    <span
      className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full border text-[11px] font-bold tracking-wide whitespace-nowrap ${ROLE_BADGE_CLASSES[role]}`}
    >
      {isStaffRole(role) && <Hammer className="w-3 h-3 text-rose-400 stroke-[2.5]" />}
      {ROLE_LABELS[role]}
    </span>
  );
}
