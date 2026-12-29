import { describe, expect, it } from 'vitest';
import {
  ADMIN_ROLES,
  MANAGER_ROLES,
  PASSWORD_REGEX,
  STAFF_ROLES,
  canAccessFeature,
  canAccessManagement,
  checkPasswordStrength,
  defaultManagePath,
  defaultStaffPath,
  hasAnyRole,
  hasPermission,
  safeRedirectPath,
} from './auth';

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

  it('supports cross-role 1-to-1 sidebar permissions while blocking customers', () => {
    const wfWithPos = {
      id: 10,
      name: 'Manager',
      email: 'wm@b.com',
      role: 'workforce-manager' as const,
      roles: ['workforce-manager'],
      permissions: ['view employees', 'manage employees', 'manage inventory', 'use pos'],
    };
    expect(canAccessFeature(wfWithPos, ['use pos'], ['barista', 'admin', 'super-admin'])).toBe(true);
    expect(canAccessFeature(wfWithPos, ['use barista queue'], ['barista', 'admin', 'super-admin'])).toBe(false);
    expect(defaultStaffPath(wfWithPos)).toBe('/staff/pos');
    expect(canAccessManagement(wfWithPos)).toBe(true);

    const baristaWithAnnouncements = {
      id: 11,
      name: 'Barista',
      email: 'bar@b.com',
      role: 'barista' as const,
      roles: ['barista'],
      permissions: ['use pos', 'use barista queue', 'manage announcements'],
    };
    expect(canAccessManagement(baristaWithAnnouncements)).toBe(true);
    expect(defaultManagePath(baristaWithAnnouncements)).toBe('/manage/admin/announcements');
    expect(canAccessFeature(baristaWithAnnouncements, ['manage inbox'], ADMIN_ROLES)).toBe(false);

    const baristaPlain = {
      id: 12,
      name: 'Barista Plain',
      email: 'bp@b.com',
      role: 'barista' as const,
      roles: ['barista'],
      permissions: ['use pos', 'use barista queue', 'view products'],
    };
    expect(canAccessManagement(baristaPlain)).toBe(false);

    const adminNoInbox = {
      id: 13,
      name: 'Admin',
      email: 'adm@b.com',
      role: 'admin' as const,
      roles: ['admin'],
      permissions: ['view analytics', 'manage settings', 'manage announcements'],
    };
    expect(canAccessFeature(adminNoInbox, ['manage inbox'], ADMIN_ROLES)).toBe(false);
    expect(canAccessFeature(adminNoInbox, ['manage announcements'], ADMIN_ROLES)).toBe(true);
    expect(defaultManagePath(adminNoInbox)).toBe('/manage/admin');

    const customerMisconfigured = {
      id: 14,
      name: 'Customer',
      email: 'c@b.com',
      role: 'customer' as const,
      roles: ['customer'],
      permissions: ['use pos', 'manage announcements', 'manage inventory'],
    };
    expect(canAccessFeature(customerMisconfigured, ['use pos'], ['barista', 'admin', 'super-admin'])).toBe(false);
    expect(canAccessManagement(customerMisconfigured)).toBe(false);

    const superAdminEmpty = {
      id: 15,
      name: 'Super',
      email: 'sa@b.com',
      role: 'super-admin' as const,
      roles: ['super-admin'],
      permissions: [],
    };
    expect(canAccessFeature(superAdminEmpty, ['manage inbox'], ADMIN_ROLES)).toBe(true);
    expect(canAccessManagement(superAdminEmpty)).toBe(true);
  });
});
