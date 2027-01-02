import { Suspense, lazy, type ReactNode } from 'react';
import { Navigate, createBrowserRouter, useSearchParams } from 'react-router-dom';
import { RequireAuth, RequireRole, useAuth, type AuthModalMode } from '@/context/AuthContext';
import {
  ADMIN_ROLES,
  MANAGEMENT_PERMISSIONS,
  MANAGER_ROLES,
  STAFF_ROLES,
  SUPER_ADMIN_ROLES,
  defaultManagePath,
  defaultStaffPath,
} from '@/lib/auth';
import { PublicLayout } from '@/components/layout/PublicLayout';
import { RouteErrorFallback } from '@/components/ErrorBoundary';
import { Skeleton } from '@/components/ui/primitives';
import HomePage from '@/pages/HomePage';

// Protected layouts are code-split so public visitors never download staff/admin/system shells or motion.
const AccountLayout = lazy(() => import('@/components/layout/AccountLayout').then((m) => ({ default: m.AccountLayout })));
const StaffLayout = lazy(() => import('@/components/layout/StaffLayout').then((m) => ({ default: m.StaffLayout })));
const ManagementLayout = lazy(() => import('@/components/layout/ManagementLayout').then((m) => ({ default: m.ManagementLayout })));
const SystemLayout = lazy(() => import('@/components/layout/SystemLayout').then((m) => ({ default: m.SystemLayout })));

function LazyShell({ children }: { children: ReactNode }) {
  return (
    <Suspense
      fallback={
        <div className="container-page space-y-4 pt-24 pb-16" aria-busy="true" aria-label="Loading workspace">
          <Skeleton className="h-10 w-56" />
          <Skeleton className="h-64 rounded-3xl" />
        </div>
      }
    >
      {children}
    </Suspense>
  );
}

// Home is eager for the fastest first paint; all other routes are code-split.
const MenuPage = lazy(() => import('@/pages/MenuPage'));
const ProductPage = lazy(() => import('@/pages/ProductPage'));
const BeansPage = lazy(() => import('@/pages/BeansPage'));
const AboutPage = lazy(() => import('@/pages/AboutPage'));
const NewsPage = lazy(() => import('@/pages/NewsPage'));
const VisitPage = lazy(() => import('@/pages/VisitPage'));
const ContactPage = lazy(() => import('@/pages/ContactPage'));
const InquiriesPage = lazy(() => import('@/pages/InquiriesPage'));
const LegalPage = lazy(() => import('@/pages/LegalPage'));
const DownloadAppPage = lazy(() => import('@/pages/DownloadAppPage'));
const NotFoundPage = lazy(() => import('@/pages/NotFoundPage'));

// Auth routes (all auth flows open inside AuthModal; OAuth redirects land on callback pages)
const GoogleCallbackPage = lazy(() => import('@/pages/GoogleCallbackPage'));
const FacebookCallbackPage = lazy(() => import('@/pages/FacebookCallbackPage'));

// Commerce & Orders
const CheckoutPage = lazy(() => import('@/pages/CheckoutPage'));
const OrdersPage = lazy(() => import('@/pages/OrdersPage'));
const OrderDetailPage = lazy(() => import('@/pages/OrderDetailPage'));

// Customer Account
const AccountDashboardPage = lazy(() => import('@/pages/account/AccountDashboardPage'));
const RewardsPage = lazy(() => import('@/pages/account/RewardsPage'));
const ArbiterPassPage = lazy(() => import('@/pages/account/ArbiterPassPage'));
const FavoritesPage = lazy(() => import('@/pages/account/FavoritesPage'));
const AddressesPage = lazy(() => import('@/pages/account/AddressesPage'));
const ProfilePage = lazy(() => import('@/pages/account/ProfilePage'));
const NotificationsPage = lazy(() => import('@/pages/account/NotificationsPage'));

// Staff Ops
const BaristaConsolePage = lazy(() => import('@/pages/staff/BaristaConsolePage'));
const PosPage = lazy(() => import('@/pages/staff/PosPage'));
const KitchenDisplayPage = lazy(() => import('@/pages/staff/KitchenDisplayPage'));
const EmployeeSelfServicePage = lazy(() => import('@/pages/staff/EmployeeSelfServicePage'));
const CompanyGuidePage = lazy(() => import('@/pages/staff/CompanyGuidePage'));

// Workforce Manager
const WorkforceOverviewPage = lazy(() => import('@/pages/manage/WorkforceOverviewPage'));
const ShiftSchedulerPage = lazy(() => import('@/pages/manage/ShiftSchedulerPage'));
const WorkforceTeamPage = lazy(() => import('@/pages/manage/WorkforceTeamPage'));
const InventoryPage = lazy(() => import('@/pages/manage/InventoryPage'));

// Admin Console
const AdminDashboardPage = lazy(() => import('@/pages/manage/AdminDashboardPage'));
const AdminCatalogPage = lazy(() => import('@/pages/manage/AdminCatalogPage'));
const AdminAnnouncementsPage = lazy(() => import('@/pages/manage/AdminAnnouncementsPage'));
const AdminOrdersPage = lazy(() => import('@/pages/manage/AdminOrdersPage'));
const AdminUsersPage = lazy(() => import('@/pages/manage/AdminUsersPage'));
const AdminArbiterPassPage = lazy(() => import('@/pages/manage/AdminArbiterPassPage'));
const AdminInboxPage = lazy(() => import('@/pages/manage/AdminInboxPage'));
const AdminReportsPage = lazy(() => import('@/pages/manage/AdminReportsPage'));
const AdminSettingsPage = lazy(() => import('@/pages/manage/AdminSettingsPage'));

// System Administrator Console (super-admin only)
const SystemOverviewPage = lazy(() => import('@/pages/system/SystemOverviewPage'));
const SystemAuditPage = lazy(() => import('@/pages/system/SystemAuditPage'));
const SystemSessionsPage = lazy(() => import('@/pages/system/SystemSessionsPage'));
const SystemControlsPage = lazy(() => import('@/pages/system/SystemControlsPage'));
const SystemRbacPage = lazy(() => import('@/pages/system/SystemRbacPage'));
const SystemIntegrationsPage = lazy(() => import('@/pages/system/SystemIntegrationsPage'));
const SystemDiagnosticsPage = lazy(() => import('@/pages/system/SystemDiagnosticsPage'));
const SystemSecurityPage = lazy(() => import('@/pages/system/SystemSecurityPage'));
const SystemPrivacyPage = lazy(() => import('@/pages/system/SystemPrivacyPage'));
const SystemBackupsPage = lazy(() => import('@/pages/system/SystemBackupsPage'));

function StaffIndexRedirect() {
  const { user } = useAuth();
  return <Navigate to={defaultStaffPath(user)} replace />;
}

function ManageIndexRedirect() {
  const { user } = useAuth();
  return <Navigate to={defaultManagePath(user)} replace />;
}

function AuthRouteRedirect({ mode }: { mode: AuthModalMode }) {
  const [searchParams] = useSearchParams();
  const next = searchParams.get('next');
  const query = new URLSearchParams({ auth: mode });
  if (next) query.set('next', next);
  if (mode === 'reset') {
    const token = searchParams.get('token');
    const email = searchParams.get('email');
    if (token) query.set('token', token);
    if (email) query.set('email', email);
  }
  return <Navigate to={`/?${query.toString()}`} replace />;
}

export const router = createBrowserRouter([
  {
    element: <PublicLayout />,
    errorElement: <RouteErrorFallback />,
    children: [
      { index: true, element: <HomePage /> },
      { path: 'menu', element: <MenuPage /> },
      { path: 'menu/:id', element: <ProductPage /> },
      { path: 'beans', element: <BeansPage /> },
      { path: 'about', element: <AboutPage /> },
      { path: 'news', element: <NewsPage /> },
      { path: 'visit', element: <VisitPage /> },
      { path: 'contact', element: <ContactPage /> },
      { path: 'inquiries', element: <InquiriesPage /> },
      { path: 'app', element: <DownloadAppPage /> },
      { path: 'download', element: <Navigate to="/app" replace /> },
      { path: 'legal', element: <LegalPage tab="privacy" /> },
      { path: 'loyalty-terms', element: <LegalPage tab="loyalty" /> },
      { path: 'privacy-policy', element: <LegalPage tab="privacy" /> },
      { path: 'terms-of-service', element: <LegalPage tab="terms" /> },

      { path: 'login', element: <AuthRouteRedirect mode="login" /> },
      { path: 'register', element: <AuthRouteRedirect mode="register" /> },
      { path: 'forgot-password', element: <AuthRouteRedirect mode="forgot" /> },
      { path: 'reset-password', element: <AuthRouteRedirect mode="reset" /> },
      { path: 'auth/google/callback', element: <GoogleCallbackPage /> },
      { path: 'auth/facebook/callback', element: <FacebookCallbackPage /> },

      { path: 'checkout', element: <RequireAuth><CheckoutPage /></RequireAuth> },
      { path: 'orders', element: <RequireAuth><OrdersPage /></RequireAuth> },
      { path: 'orders/:id', element: <RequireAuth><OrderDetailPage /></RequireAuth> },

      {
        path: 'account',
        element: <RequireAuth><LazyShell><AccountLayout /></LazyShell></RequireAuth>,
        children: [
          { index: true, element: <AccountDashboardPage /> },
          { path: 'rewards', element: <RewardsPage /> },
          { path: 'arbiter-pass', element: <ArbiterPassPage /> },
          { path: 'favorites', element: <FavoritesPage /> },
          { path: 'addresses', element: <AddressesPage /> },
          { path: 'profile', element: <ProfilePage /> },
          { path: 'notifications', element: <NotificationsPage /> },
        ],
      },

      { path: '*', element: <NotFoundPage /> },
    ],
  },
  {
    path: 'staff',
    errorElement: <RouteErrorFallback />,
    element: (
      <RequireRole roles={STAFF_ROLES}>
        <LazyShell><StaffLayout /></LazyShell>
      </RequireRole>
    ),
    children: [
      { index: true, element: <StaffIndexRedirect /> },
      {
        path: 'barista',
        element: (
          <RequireRole roles={['barista', 'admin', 'super-admin']} permissions={['use barista queue']}>
            <BaristaConsolePage />
          </RequireRole>
        ),
      },
      {
        path: 'pos',
        element: (
          <RequireRole roles={['barista', 'admin', 'super-admin']} permissions={['use pos']}>
            <PosPage />
          </RequireRole>
        ),
      },
      {
        path: 'kitchen',
        element: (
          <RequireRole roles={['kitchen-staff', 'admin', 'super-admin']} permissions={['use kitchen kds']}>
            <KitchenDisplayPage />
          </RequireRole>
        ),
      },
      {
        path: 'me',
        element: <EmployeeSelfServicePage />,
      },
      {
        path: 'guide',
        element: <CompanyGuidePage />,
      },
    ],
  },
  {
    path: 'manage',
    errorElement: <RouteErrorFallback />,
    element: (
      <RequireRole roles={MANAGER_ROLES} permissions={MANAGEMENT_PERMISSIONS}>
        <LazyShell><ManagementLayout /></LazyShell>
      </RequireRole>
    ),
    children: [
      { index: true, element: <ManageIndexRedirect /> },
      {
        path: 'workforce',
        element: (
          <RequireRole roles={MANAGER_ROLES} permissions={['view employees', 'manage employees']}>
            <WorkforceOverviewPage />
          </RequireRole>
        ),
      },
      {
        path: 'workforce/shifts',
        element: (
          <RequireRole roles={MANAGER_ROLES} permissions={['view employees', 'manage employees']}>
            <ShiftSchedulerPage />
          </RequireRole>
        ),
      },
      {
        path: 'workforce/team',
        element: (
          <RequireRole roles={MANAGER_ROLES} permissions={['view employees', 'manage employees']}>
            <WorkforceTeamPage />
          </RequireRole>
        ),
      },
      {
        path: 'workforce/inventory',
        element: (
          <RequireRole roles={MANAGER_ROLES} permissions={['manage inventory', 'view employees', 'manage employees']}>
            <InventoryPage />
          </RequireRole>
        ),
      },
      {
        path: 'admin',
        element: (
          <RequireRole roles={ADMIN_ROLES} permissions={['view analytics']}>
            <AdminDashboardPage />
          </RequireRole>
        ),
      },
      {
        path: 'admin/catalog',
        element: (
          <RequireRole roles={ADMIN_ROLES} permissions={['manage products']}>
            <AdminCatalogPage />
          </RequireRole>
        ),
      },
      {
        path: 'admin/announcements',
        element: (
          <RequireRole roles={ADMIN_ROLES} permissions={['manage announcements']}>
            <AdminAnnouncementsPage />
          </RequireRole>
        ),
      },
      {
        path: 'admin/orders',
        element: (
          <RequireRole roles={ADMIN_ROLES} permissions={['view orders', 'manage orders']}>
            <AdminOrdersPage />
          </RequireRole>
        ),
      },
      {
        path: 'admin/users',
        element: (
          <RequireRole roles={ADMIN_ROLES} permissions={['view customers', 'manage customers']}>
            <AdminUsersPage />
          </RequireRole>
        ),
      },
      {
        path: 'admin/arbiter-pass',
        element: (
          <RequireRole roles={ADMIN_ROLES} permissions={['manage customers']}>
            <AdminArbiterPassPage />
          </RequireRole>
        ),
      },
      {
        path: 'admin/inbox',
        element: (
          <RequireRole roles={ADMIN_ROLES} permissions={['manage inbox']}>
            <AdminInboxPage />
          </RequireRole>
        ),
      },
      {
        path: 'admin/operations',
        element: <Navigate to="/manage/admin/orders" replace />,
      },
      {
        path: 'admin/reports',
        element: (
          <RequireRole roles={ADMIN_ROLES} permissions={['view analytics']}>
            <AdminReportsPage />
          </RequireRole>
        ),
      },
      {
        path: 'admin/settings',
        element: (
          <RequireRole roles={ADMIN_ROLES} permissions={['manage settings']}>
            <AdminSettingsPage />
          </RequireRole>
        ),
      },
    ],
  },
  {
    path: 'system',
    errorElement: <RouteErrorFallback />,
    element: (
      <RequireRole roles={SUPER_ADMIN_ROLES}>
        <LazyShell><SystemLayout /></LazyShell>
      </RequireRole>
    ),
    children: [
      { index: true, element: <SystemOverviewPage /> },
      { path: 'audit', element: <SystemAuditPage /> },
      { path: 'sessions', element: <SystemSessionsPage /> },
      { path: 'controls', element: <SystemControlsPage /> },
      { path: 'rbac', element: <SystemRbacPage /> },
      { path: 'integrations', element: <SystemIntegrationsPage /> },
      { path: 'diagnostics', element: <SystemDiagnosticsPage /> },
      { path: 'security', element: <SystemSecurityPage /> },
      { path: 'privacy', element: <SystemPrivacyPage /> },
      { path: 'backups', element: <SystemBackupsPage /> },
    ],
  },
]);
