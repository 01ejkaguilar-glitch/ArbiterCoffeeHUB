import { z } from 'zod';
import type { AuthUser } from '@/types/api';

export const STAFF_ROLES = ['barista', 'kitchen-staff', 'workforce-manager', 'admin', 'super-admin'] as const;
export const MANAGER_ROLES = ['workforce-manager', 'admin', 'super-admin'] as const;
export const ADMIN_ROLES = ['admin', 'super-admin'] as const;
export const SUPER_ADMIN_ROLES = ['super-admin'] as const;

export function hasAnyRole(user: AuthUser | null | undefined, allowed: readonly string[]): boolean {
  if (!user) return false;
  if (allowed.includes(user.role)) return true;
  return (user.roles ?? []).some((r) => allowed.includes(r));
}

export function defaultStaffPath(user: AuthUser | null | undefined): string {
  if (hasAnyRole(user, ['barista', 'admin', 'super-admin'])) return '/staff/barista';
  if (hasAnyRole(user, ['kitchen-staff'])) return '/staff/kitchen';
  return '/staff/me';
}

export function defaultManagePath(user: AuthUser | null | undefined): string {
  if (hasAnyRole(user, ADMIN_ROLES)) return '/manage/admin';
  return '/manage/workforce';
}

/** Mirrors Laravel RegisterUserRequest / ResetPassword / ChangePassword complexity rules. */
export const PASSWORD_REGEX = /^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)(?=.*[^A-Za-z0-9]).{8,}$/;

export const PH_PHONE_REGEX = /^(\+63|0)[0-9]{10}$/;

export const strongPasswordSchema = z
  .string()
  .min(8, 'Password must be at least 8 characters.')
  .regex(/[a-z]/, 'Include at least one lowercase letter.')
  .regex(/[A-Z]/, 'Include at least one uppercase letter.')
  .regex(/\d/, 'Include at least one number.')
  .regex(/[^A-Za-z0-9]/, 'Include at least one special character.');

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
