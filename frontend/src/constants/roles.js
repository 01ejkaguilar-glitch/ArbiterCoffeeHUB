export const ROLES = {
  SUPER_ADMIN: 'super-admin',
  ADMIN: 'admin',
  WORKFORCE_MANAGER: 'workforce-manager',
  BARISTA: 'barista',
  KITCHEN_STAFF: 'kitchen-staff',
  CUSTOMER: 'customer',
};

export const ROLE_DASHBOARD = {
  [ROLES.SUPER_ADMIN]: '/admin',
  [ROLES.ADMIN]: '/admin',
  [ROLES.WORKFORCE_MANAGER]: '/admin',
  [ROLES.BARISTA]: '/barista',
  [ROLES.KITCHEN_STAFF]: '/kitchen',
  [ROLES.CUSTOMER]: '/customer/dashboard',
};
