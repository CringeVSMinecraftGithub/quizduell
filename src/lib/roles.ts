import { USER_ROLES, type UserRole } from '../types';

export const FOUNDER_USERNAME_LOWER = 'beolerger';

export const ROLE_LABELS: Record<UserRole, string> = {
  founder: 'Founder',
  manager: 'Manager',
  admin: 'Admin',
  moderator: 'Moderator',
  user: 'Spieler',
};

export const ROLE_RANK: Record<UserRole, number> = {
  user: 0,
  moderator: 1,
  admin: 2,
  manager: 3,
  founder: 4,
};

export const ROLE_BADGE_CLASSES: Record<UserRole, string> = {
  founder: 'bg-rose-950/90 border-rose-400 text-rose-200',
  manager: 'bg-amber-950/90 border-amber-400/80 text-amber-200',
  admin: 'bg-red-950/90 border-red-400/80 text-red-200',
  moderator: 'bg-sky-950/90 border-sky-400/70 text-sky-200',
  user: 'bg-slate-900 border-slate-700 text-slate-300',
};

export function isValidUserRole(val: unknown): val is UserRole {
  return typeof val === 'string' && USER_ROLES.includes(val as UserRole);
}

/**
 * Resolves the authoritative role of an account.
 * Strictly ensures ONLY username "Beolerger" (case-insensitive) ever holds "founder".
 */
export function resolveEffectiveRole(
  username: string,
  storedRole?: unknown,
  legacyIsAdmin?: boolean
): UserRole {
  if (username.toLowerCase() === FOUNDER_USERNAME_LOWER) return 'founder';
  if (isValidUserRole(storedRole) && storedRole !== 'founder') return storedRole;
  if (legacyIsAdmin) return 'manager';
  return 'user';
}

export function isStaffRole(role: UserRole): boolean {
  return role !== 'user';
}

export function canViewModeration(role: UserRole): boolean {
  return role === 'founder' || role === 'manager' || role === 'admin' || role === 'moderator';
}

export function canManageAccounts(role: UserRole): boolean {
  return role === 'founder' || role === 'manager' || role === 'admin';
}

export function canManageContent(role: UserRole): boolean {
  return role === 'founder' || role === 'manager' || role === 'admin';
}

export function canAssignRoles(role: UserRole): boolean {
  return role === 'founder' || role === 'manager';
}

export function canDeleteSanctions(role: UserRole): boolean {
  return role === 'founder' || role === 'manager';
}

export function canManageRooms(role: UserRole): boolean {
  return role === 'founder' || role === 'manager' || role === 'admin';
}

export function getAssignableRoles(actorRole: UserRole): UserRole[] {
  if (actorRole === 'founder') return ['manager', 'admin', 'moderator', 'user'];
  if (actorRole === 'manager') return ['admin', 'moderator', 'user'];
  return [];
}

/**
 * Returns true if actor may manage/moderate/ban target.
 * Nobody can ever act on Founder / Beolerger.
 */
export function canModerateTarget(
  actorRole: UserRole,
  targetRole: UserRole,
  targetUsername: string
): boolean {
  if (targetUsername.toLowerCase() === FOUNDER_USERNAME_LOWER || targetRole === 'founder') {
    return false;
  }
  if (!canViewModeration(actorRole)) return false;
  return ROLE_RANK[actorRole] > ROLE_RANK[targetRole];
}
