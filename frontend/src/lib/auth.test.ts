import { describe, expect, it } from 'vitest';
import { ADMIN_ROLES, MANAGER_ROLES, PASSWORD_REGEX, STAFF_ROLES, checkPasswordStrength, defaultManagePath, defaultStaffPath, hasAnyRole, hasPermission, safeRedirectPath } from './auth';

describe('password strength', () => {
  it('accepts strong 8+ char passwords matching backend RegisterUserRequest', () => {
    expect(PASSWORD_REGEX.test('Arb@2026')).toBe(true);
    expect(PASSWORD_REGEX.test('Arbiter@2026!')).toBe(true);
    expect(checkPasswordStrength('Arb@2026')).toEqual({
      minLength: true,
      lowercase: true,
      uppercase: true,
      number: true,
      special: true,
    });
  });

  it('rejects short or weak passwords', () => {
    expect(PASSWORD_REGEX.test('Short@1')).toBe(false);
    expect(PASSWORD_REGEX.test('alllowercase12!')).toBe(false);
    expect(PASSWORD_REGEX.test('NoSpecialChar123')).toBe(false);
  });
});

describe('safeRedirectPath', () => {
  it('allows relative internal paths and rejects external/protocol-relative URLs', () => {
    expect(safeRedirectPath('/checkout')).toBe('/checkout');
    expect(safeRedirectPath('/orders/42?placed=1')).toBe('/orders/42?placed=1');
    expect(safeRedirectPath('https://evil.example/phish')).toBe('/account');
    expect(safeRedirectPath('//evil.example')).toBe('/account');
    expect(safeRedirectPath('/\\evil.example')).toBe('/account');
    expect(safeRedirectPath(null)).toBe('/account');
  });
});

describe('role helpers', () => {
  it('detects roles from primary role and roles array', () => {
    expect(hasAnyRole(null, STAFF_ROLES)).toBe(false);
    expect(hasAnyRole({ id: 1, name: 'Ana', email: 'a@b.com', role: 'customer', roles: ['customer'] }, STAFF_ROLES)).toBe(false);
    expect(hasAnyRole({ id: 2, name: 'Ben', email: 'b@b.com', role: 'barista', roles: ['barista'] }, ['barista', 'admin'])).toBe(true);
    expect(hasAnyRole({ id: 3, name: 'Cal', email: 'c@b.com', role: 'customer', roles: ['kitchen-staff'] }, STAFF_ROLES)).toBe(true);
  });

  it('picks sensible default staff landing path per role', () => {
    expect(defaultStaffPath({ id: 1, name: 'B', email: 'b@b.com', role: 'barista', roles: ['barista'] })).toBe('/staff/barista');
    expect(defaultStaffPath({ id: 2, name: 'K', email: 'k@b.com', role: 'kitchen-staff', roles: ['kitchen-staff'] })).toBe('/staff/kitchen');
    expect(defaultStaffPath({ id: 3, name: 'W', email: 'w@b.com', role: 'workforce-manager', roles: ['workforce-manager'] })).toBe('/staff/me');
    expect(defaultManagePath({ id: 3, name: 'W', email: 'w@b.com', role: 'workforce-manager', roles: ['workforce-manager'] })).toBe('/manage/workforce');
    expect(defaultManagePath({ id: 4, name: 'A', email: 'a@b.com', role: 'admin', roles: ['admin'] })).toBe('/manage/admin');
    expect(hasAnyRole({ id: 4, name: 'A', email: 'a@b.com', role: 'admin', roles: ['admin'] }, ADMIN_ROLES)).toBe(true);
    expect(hasAnyRole({ id: 3, name: 'W', email: 'w@b.com', role: 'workforce-manager', roles: ['workforce-manager'] }, MANAGER_ROLES)).toBe(true);
  });

  it('checks permissions with super-admin bypass and undefined fallback', () => {
    expect(hasPermission(null, 'use pos')).toBe(false);
    expect(hasPermission({ id: 1, name: 'S', email: 's@b.com', role: 'super-admin', roles: ['super-admin'], permissions: [] }, 'use pos')).toBe(true);
    expect(hasPermission({ id: 2, name: 'B', email: 'b@b.com', role: 'barista', roles: ['barista'], permissions: ['use pos'] }, 'use pos')).toBe(true);
    expect(hasPermission({ id: 2, name: 'B', email: 'b@b.com', role: 'barista', roles: ['barista'], permissions: ['view orders'] }, 'use pos')).toBe(false);
    expect(hasPermission({ id: 2, name: 'B', email: 'b@b.com', role: 'barista', roles: ['barista'] }, 'use pos')).toBe(true);
  });
});
