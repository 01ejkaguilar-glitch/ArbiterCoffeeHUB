import type { AuthUser } from '@/types/api';

export const STAFF_ROLES = ['barista', 'kitchen-staff', 'workforce-manager', 'admin', 'super-admin'] as const;
export const MANAGER_ROLES = ['workforce-manager', 'admin', 'super-admin'] as const;
export const ADMIN_ROLES = ['admin', 'super-admin'] as const;
export const SUPER_ADMIN_ROLES = ['super-admin'] as const;

export const MANAGEMENT_PERMISSIONS = [
  'view employees',
  'manage employees',
  'manage inventory',
  'view analytics',
  'view orders',
  'manage orders',
  'view customers',
  'manage customers',
  'manage inbox',
  'manage products',
  'manage announcements',
  'manage settings',
] as const;

export function hasAnyRole(user: AuthUser | null | undefined, allowed: readonly string[]): boolean {
  if (!user) return false;
  if (allowed.includes(user.role)) return true;
  return (user.roles ?? []).some((r) => allowed.includes(r));
}

export function hasPermission(user: AuthUser | null | undefined, permission: string): boolean {
  if (!user) return false;
  if (hasAnyRole(user, SUPER_ADMIN_ROLES)) return true;
  if (user.permissions === undefined) return true;
  return user.permissions.includes(permission);
}

export function hasAnyPermission(user: AuthUser | null | undefined, permissions: readonly string[]): boolean {
  if (!user) return false;
  if (hasAnyRole(user, SUPER_ADMIN_ROLES)) return true;
  if (!Array.isArray(user.permissions)) return false;
  return permissions.some((p) => user.permissions!.includes(p));
}

/**
 * Checks whether an internal staff/management user can access a feature.
 * - `super-admin` always passes (anti-lockout invariant).
 * - Non-staff accounts (customers) are always denied.
 * - When `user.permissions` is loaded, enforces the exact permission toggle
 *   so granting/revoking permissions works across all staff/management roles.
 * - Otherwise falls back to `fallbackRoles` (legacy payloads without permissions).
 */
export function canAccessFeature(
  user: AuthUser | null | undefined,
  permissions: readonly string[],
  fallbackRoles: readonly string[],
): boolean {
  if (!user) return false;
  if (hasAnyRole(user, SUPER_ADMIN_ROLES)) return true;
  if (!hasAnyRole(user, STAFF_ROLES)) return false;
  if (Array.isArray(user.permissions)) {
    return permissions.some((p) => user.permissions!.includes(p));
  }
  return hasAnyRole(user, fallbackRoles);
}

export function canAccessManagement(user: AuthUser | null | undefined): boolean {
  return canAccessFeature(user, MANAGEMENT_PERMISSIONS, MANAGER_ROLES);
}

export function defaultStaffPath(user: AuthUser | null | undefined): string {
  if (canAccessFeature(user, ['use barista queue'], ['barista', 'admin', 'super-admin'])) return '/staff/barista';
  if (canAccessFeature(user, ['use pos'], ['barista', 'admin', 'super-admin'])) return '/staff/pos';
  if (canAccessFeature(user, ['use kitchen kds'], ['kitchen-staff', 'admin', 'super-admin'])) return '/staff/kitchen';
  return '/staff/me';
}

export function defaultManagePath(user: AuthUser | null | undefined): string {
  if (hasAnyRole(user, ADMIN_ROLES) && canAccessFeature(user, ['view analytics'], ADMIN_ROLES)) {
    return '/manage/admin';
  }

  const candidates: Array<{ path: string; permissions: readonly string[]; fallbackRoles: readonly string[] }> = [
    { path: '/manage/workforce', permissions: ['view employees', 'manage employees'], fallbackRoles: MANAGER_ROLES },
    { path: '/manage/workforce/inventory', permissions: ['manage inventory', 'view employees', 'manage employees'], fallbackRoles: MANAGER_ROLES },
    { path: '/manage/admin', permissions: ['view analytics'], fallbackRoles: ADMIN_ROLES },
    { path: '/manage/admin/orders', permissions: ['view orders', 'manage orders'], fallbackRoles: ADMIN_ROLES },
    { path: '/manage/admin/users', permissions: ['view customers', 'manage customers'], fallbackRoles: ADMIN_ROLES },
    { path: '/manage/admin/inbox', permissions: ['manage inbox'], fallbackRoles: ADMIN_ROLES },
    { path: '/manage/admin/catalog', permissions: ['manage products'], fallbackRoles: ADMIN_ROLES },
    { path: '/manage/admin/announcements', permissions: ['manage announcements'], fallbackRoles: ADMIN_ROLES },
    { path: '/manage/admin/reports', permissions: ['view analytics'], fallbackRoles: ADMIN_ROLES },
    { path: '/manage/admin/settings', permissions: ['manage settings'], fallbackRoles: ADMIN_ROLES },
  ];

  const match = candidates.find((c) => canAccessFeature(user, c.permissions, c.fallbackRoles));
  return match?.path ?? '/manage/workforce';
}

/** Mirrors Laravel RegisterUserRequest / ResetPassword / ChangePassword complexity rules. */
export const PASSWORD_REGEX = /^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)(?=.*[^A-Za-z0-9]).{8,}$/;

export const PH_PHONE_REGEX = /^(\+63|0)[0-9]{10}$/;

export interface PasswordChecks {
  minLength: boolean;
  lowercase: boolean;
  uppercase: boolean;
  number: boolean;
  special: boolean;
}

export function checkPasswordStrength(password: string): PasswordChecks {
  return {
    minLength: password.length >= 8,
    lowercase: /[a-z]/.test(password),
    uppercase: /[A-Z]/.test(password),
    number: /\d/.test(password),
    special: /[^A-Za-z0-9]/.test(password),
  };
}

/** Prevents open-redirect bugs on `?next=` query params. */
export function safeRedirectPath(raw: string | null | undefined, fallback = '/account'): string {
  if (!raw) return fallback;
  const trimmed = raw.trim();
  if (!trimmed.startsWith('/') || trimmed.startsWith('//') || trimmed.startsWith('/\\')) {
    return fallback;
  }
  return trimmed;
}
