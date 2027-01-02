import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { deleteData, getData, postData, putData, toList } from '@/lib/api';
import { useAuth } from '@/context/AuthContext';
import { ADMIN_ROLES, canAccessFeature } from '@/lib/auth';
import type {
  AdminDashboardOverview,
  AdminDashboardStats,
  AdminPalateInsightsData,
  AdminUser,
  Announcement,
  ArbiterPassAdminLedger,
  ArbiterPassAdminList,
  ArbiterPassCatalogPerk,
  ArbiterPassPaymentEntryType,
  ArbiterPassPaymentMethod,
  ArbiterPassPaymentRecord,
  ArbiterPassPerkKind,
  ArbiterPassRecord,
  Category,
  CoffeeBean,
  ContactRecord,
  DailyFeaturedOrigin,
  EmployeeRecord,
  EmployeeStats,
  InquiryRecord,
  InventoryItem,
  InventoryLog,
  LeaveRequestItem,
  Order,
  PerformanceReviewItem,
  Product,
  SalesAnalytics,
  SystemConfigEntry,
  WorkforceAttendanceEntry,
  WorkforceShiftEntry,
  WorkforceTaskEntry,
} from '@/types/api';

/* ---------- Workforce Manager ---------- */

export function useEmployees() {
  const { isAuthenticated } = useAuth();
  return useQuery({
    queryKey: ['manage', 'employees'],
    queryFn: async () => toList<EmployeeRecord>(await getData('/workforce/employees', { per_page: 100 })),
    enabled: isAuthenticated,
  });
}

export function useEmployeeStatistics() {
  const { isAuthenticated } = useAuth();
  return useQuery({
    queryKey: ['manage', 'employees', 'stats'],
    queryFn: () => getData<EmployeeStats>('/workforce/employees/statistics'),
    enabled: isAuthenticated,
  });
}

export function useWeeklySchedule(weekStart: string) {
  const { isAuthenticated } = useAuth();
  return useQuery({
    queryKey: ['manage', 'shifts', 'weekly', weekStart],
    queryFn: () => getData<Record<string, WorkforceShiftEntry[]>>('/workforce/shifts/weekly-schedule', { week_start: weekStart }),
    enabled: isAuthenticated && Boolean(weekStart),
  });
}

export function useWorkforceAttendance() {
  const { isAuthenticated } = useAuth();
  return useQuery({
    queryKey: ['manage', 'attendance'],
    queryFn: async () => toList<WorkforceAttendanceEntry>(await getData('/workforce/attendance', { per_page: 50 })),
    enabled: isAuthenticated,
  });
}

export function useAttendanceSummary() {
  const { isAuthenticated } = useAuth();
  return useQuery({
    queryKey: ['manage', 'attendance', 'summary'],
    queryFn: () => getData<Record<string, number>>('/workforce/attendance/summary'),
    enabled: isAuthenticated,
  });
}

export function useWorkforceLeaveRequests() {
  const { isAuthenticated } = useAuth();
  return useQuery({
    queryKey: ['manage', 'leave-requests'],
    queryFn: async () => toList<LeaveRequestItem>(await getData('/workforce/leave-requests', { per_page: 50 })),
    enabled: isAuthenticated,
  });
}

export function useWorkforceTasks() {
  const { isAuthenticated } = useAuth();
  return useQuery({
    queryKey: ['manage', 'tasks'],
    queryFn: async () => toList<WorkforceTaskEntry>(await getData('/workforce/tasks', { per_page: 50 })),
    enabled: isAuthenticated,
  });
}

export function usePerformanceReviews() {
  const { isAuthenticated } = useAuth();
  return useQuery({
    queryKey: ['manage', 'reviews'],
    queryFn: async () => toList<PerformanceReviewItem>(await getData('/workforce/performance/reviews', { per_page: 50 })),
    enabled: isAuthenticated,
  });
}

export function useInventoryItems() {
  const { isAuthenticated } = useAuth();
  return useQuery({
    queryKey: ['manage', 'inventory'],
    queryFn: async () => toList<InventoryItem>(await getData('/workforce/inventory', { per_page: 500 })),
    enabled: isAuthenticated,
  });
}

export function useLowStockItems() {
  const { isAuthenticated } = useAuth();
  return useQuery({
    queryKey: ['manage', 'inventory', 'low-stock'],
    queryFn: async () => toList<InventoryItem>(await getData('/workforce/inventory/low-stock/alert')),
    enabled: isAuthenticated,
  });
}

export function useInventoryLogs() {
  const { isAuthenticated } = useAuth();
  return useQuery({
    queryKey: ['manage', 'inventory', 'logs'],
    queryFn: async () => toList<InventoryLog>(await getData('/workforce/inventory/logs', { per_page: 50 })),
    enabled: isAuthenticated,
  });
}

/* ---------- Admin Console ---------- */

export function useAdminAnalyticsDashboard() {
  const { isAuthenticated, user } = useAuth();
  return useQuery({
    queryKey: ['manage', 'admin', 'analytics', 'dashboard'],
    queryFn: () => getData<AdminDashboardOverview>('/admin/analytics/dashboard'),
    enabled: isAuthenticated && canAccessFeature(user, ['view analytics'], ADMIN_ROLES),
  });
}

export function useAdminDashboardStats() {
  const { isAuthenticated, user } = useAuth();
  return useQuery({
    queryKey: ['manage', 'admin', 'stats'],
    queryFn: () => getData<AdminDashboardStats>('/admin/dashboard/stats'),
    enabled: isAuthenticated && canAccessFeature(user, ['view analytics'], ADMIN_ROLES),
  });
}

export function useSalesAnalytics(days = 14) {
  const { isAuthenticated, user } = useAuth();
  return useQuery({
    queryKey: ['manage', 'admin', 'sales', days],
    queryFn: () => getData<SalesAnalytics>('/admin/analytics/sales', { days }),
    enabled: isAuthenticated && canAccessFeature(user, ['view analytics'], ADMIN_ROLES),
  });
}

export function useCustomerSegments() {
  const { isAuthenticated, user } = useAuth();
  return useQuery({
    queryKey: ['manage', 'admin', 'segments'],
    queryFn: () => getData<Record<string, unknown>>('/admin/analytics/customer-segments'),
    enabled: isAuthenticated && canAccessFeature(user, ['view analytics'], ADMIN_ROLES),
  });
}

export function useAdminProducts() {
  const { isAuthenticated, user } = useAuth();
  return useQuery({
    queryKey: ['manage', 'admin', 'products'],
    queryFn: async () => toList<Product>(await getData('/admin/products', { per_page: 100 })),
    enabled: isAuthenticated && canAccessFeature(user, ['manage products'], ADMIN_ROLES),
  });
}

export function useAdminCategories() {
  const { isAuthenticated } = useAuth();
  return useQuery({
    queryKey: ['manage', 'admin', 'categories'],
    queryFn: async () =>
      toList<Category & { products_count?: number }>(
        await getData('/categories', { with_products_count: 1 }),
      ).sort((a, b) => (a.sort_order ?? 0) - (b.sort_order ?? 0)),
    enabled: isAuthenticated,
  });
}

export function useAdminBeans() {
  const { isAuthenticated } = useAuth();
  return useQuery({
    queryKey: ['manage', 'admin', 'beans'],
    queryFn: async () => toList<CoffeeBean & { stock_quantity?: number }>(await getData('/coffee-beans', { per_page: 100 })),
    enabled: isAuthenticated,
  });
}

export function useDailyFeaturedOrigins(startDate?: string) {
  const { isAuthenticated } = useAuth();
  return useQuery({
    queryKey: ['manage', 'featured-origins', startDate ?? 'all'],
    queryFn: async () =>
      toList<DailyFeaturedOrigin>(
        await getData('/barista/featured-origins', {
          ...(startDate ? { start_date: startDate } : {}),
          per_page: 50,
        }),
      ),
    enabled: isAuthenticated,
  });
}

export function useAdminAnnouncements() {
  const { isAuthenticated, user } = useAuth();
  return useQuery({
    queryKey: ['manage', 'admin', 'announcements'],
    queryFn: async () => toList<Announcement & { is_published?: boolean }>(await getData('/admin/announcements', { per_page: 50 })),
    enabled: isAuthenticated && canAccessFeature(user, ['manage announcements'], ADMIN_ROLES),
  });
}

export function useAdminPalateInsights() {
  const { isAuthenticated, user } = useAuth();
  return useQuery({
    queryKey: ['manage', 'admin', 'analytics', 'palate-insights'],
    queryFn: () => getData<AdminPalateInsightsData>('/admin/analytics/palate-insights'),
    enabled: isAuthenticated && canAccessFeature(user, ['view analytics'], ADMIN_ROLES),
    staleTime: 60_000,
  });
}

export function useAdminUsers(status: 'active' | 'inactive' = 'active') {
  const { isAuthenticated, user } = useAuth();
  return useQuery({
    queryKey: ['manage', 'admin', 'users', status],
    queryFn: async () => toList<AdminUser>(await getData('/admin/users', { per_page: 100, status })),
    enabled: isAuthenticated && canAccessFeature(user, ['view customers', 'manage customers'], ADMIN_ROLES),
  });
}

export function useAdminOrders() {
  const { isAuthenticated, user } = useAuth();
  return useQuery({
    queryKey: ['manage', 'admin', 'orders'],
    queryFn: async () => toList<Order>(await getData('/admin/orders', { per_page: 50 })),
    enabled: isAuthenticated && canAccessFeature(user, ['view orders', 'manage orders'], ADMIN_ROLES),
  });
}

export function useAdminContacts() {
  const { isAuthenticated, user } = useAuth();
  return useQuery({
    queryKey: ['manage', 'admin', 'contacts'],
    queryFn: async () => toList<ContactRecord>(await getData('/contacts', { per_page: 50 })),
    enabled: isAuthenticated && canAccessFeature(user, ['manage inbox'], ADMIN_ROLES),
  });
}

export function useAdminInquiries() {
  const { isAuthenticated, user } = useAuth();
  return useQuery({
    queryKey: ['manage', 'admin', 'inquiries'],
    queryFn: async () => toList<InquiryRecord>(await getData('/inquiries', { per_page: 50 })),
    enabled: isAuthenticated && canAccessFeature(user, ['manage inbox'], ADMIN_ROLES),
  });
}

export function useSystemConfigs() {
  const { isAuthenticated, user } = useAuth();
  return useQuery({
    queryKey: ['manage', 'admin', 'configs'],
    queryFn: async () => toList<SystemConfigEntry>(await getData('/admin/system/config')),
    enabled: isAuthenticated && canAccessFeature(user, ['manage settings'], ADMIN_ROLES),
  });
}

export function useAdminArbiterPasses(params: { status?: string; search?: string } = {}) {
  const { isAuthenticated, user } = useAuth();
  return useQuery({
    queryKey: ['manage', 'admin', 'arbiter-passes', params],
    queryFn: () =>
      getData<ArbiterPassAdminList>('/admin/arbiter-passes', {
        ...(params.status && params.status !== 'all' ? { status: params.status } : {}),
        ...(params.search?.trim() ? { search: params.search.trim() } : {}),
      }),
    enabled: isAuthenticated && canAccessFeature(user, ['manage customers'], ADMIN_ROLES),
  });
}

export interface ArbiterPassPaymentInput {
  fee_amount?: number;
  payment_method?: ArbiterPassPaymentMethod;
  payment_reference?: string;
  payment_notes?: string;
  waive_fee?: boolean;
}

export function useAdminArbiterPassLedger(
  params: {
    range?: 'all' | 'month' | '30d' | 'year';
    search?: string;
    payment_method?: string;
    entry_type?: string;
  } = {},
) {
  const { isAuthenticated, user } = useAuth();
  return useQuery({
    queryKey: ['manage', 'admin', 'arbiter-passes-ledger', params],
    queryFn: () =>
      getData<ArbiterPassAdminLedger>('/admin/arbiter-passes/ledger', {
        ...(params.range ? { range: params.range } : {}),
        ...(params.search?.trim() ? { search: params.search.trim() } : {}),
        ...(params.payment_method && params.payment_method !== 'all'
          ? { payment_method: params.payment_method }
          : {}),
        ...(params.entry_type && params.entry_type !== 'all'
          ? { entry_type: params.entry_type }
          : {}),
      }),
    enabled: isAuthenticated && canAccessFeature(user, ['manage customers'], ADMIN_ROLES),
  });
}

export interface ArbiterPassPerkPayload {
  title: string;
  reward_text: string;
  description?: string | null;
  perk_kind: ArbiterPassPerkKind;
  campaign_month?: string | null;
  campaign_label?: string | null;
  max_uses?: number | null;
  max_uses_per_day?: number | null;
  target_count?: number;
  estimated_value?: number;
  discount_amount?: number;
  is_free_item?: boolean;
  reward_product_id?: number | null;
  reward_quantity?: number;
  min_order_amount?: number;
  applicable_category_ids?: number[] | null;
  start_time?: string | null;
  end_time?: string | null;
  weekdays_only?: boolean;
  dine_in_takeout_only?: boolean;
  verification_mode?: 'none' | 'otp_or_id';
  require_proof_note?: boolean;
  is_active?: boolean;
  sort_order?: number;
}

export function useAdminArbiterPassPerks() {
  const { isAuthenticated, user } = useAuth();
  return useQuery({
    queryKey: ['manage', 'admin', 'arbiter-passes-perks'],
    queryFn: async () =>
      toList<ArbiterPassCatalogPerk>(await getData('/admin/arbiter-passes/perks')),
    enabled: isAuthenticated && canAccessFeature(user, ['manage customers'], ADMIN_ROLES),
  });
}

export function useArbiterPassAdminMutations() {
  const queryClient = useQueryClient();
  const invalidate = () => {
    void queryClient.invalidateQueries({ queryKey: ['manage', 'admin', 'arbiter-passes'] });
    void queryClient.invalidateQueries({ queryKey: ['manage', 'admin', 'arbiter-passes-ledger'] });
    void queryClient.invalidateQueries({ queryKey: ['manage', 'admin', 'arbiter-passes-perks'] });
    void queryClient.invalidateQueries({ queryKey: ['customer', 'arbiter-pass'] });
  };

  const approve = useMutation({
    mutationFn: ({
      id,
      notes,
      ...payment
    }: { id: number; notes?: string } & ArbiterPassPaymentInput) =>
      postData<ArbiterPassRecord>(`/admin/arbiter-passes/${id}/approve`, {
        ...(notes ? { notes } : {}),
        ...payment,
      }),
    onSuccess: invalidate,
  });

  const decline = useMutation({
    mutationFn: ({ id, notes }: { id: number; notes?: string }) =>
      postData<ArbiterPassRecord>(`/admin/arbiter-passes/${id}/decline`, notes ? { notes } : {}),
    onSuccess: invalidate,
  });

  const renew = useMutation({
    mutationFn: ({ id, ...payment }: { id: number } & ArbiterPassPaymentInput) =>
      postData<ArbiterPassRecord>(`/admin/arbiter-passes/${id}/renew`, payment),
    onSuccess: invalidate,
  });

  const revoke = useMutation({
    mutationFn: ({ id, notes }: { id: number; notes?: string }) =>
      postData<ArbiterPassRecord>(`/admin/arbiter-passes/${id}/revoke`, notes ? { notes } : {}),
    onSuccess: invalidate,
  });

  const reissue = useMutation({
    mutationFn: (id: number) => postData<ArbiterPassRecord>(`/admin/arbiter-passes/${id}/reissue`, {}),
    onSuccess: invalidate,
  });

  const grant = useMutation({
    mutationFn: (payload: { user_id: number; notes?: string } & ArbiterPassPaymentInput) =>
      postData<ArbiterPassRecord>('/admin/arbiter-passes/grant', payload),
    onSuccess: invalidate,
  });

  const recordPayment = useMutation({
    mutationFn: ({
      passId,
      ...payload
    }: {
      passId: number;
      entry_type: ArbiterPassPaymentEntryType;
      amount: number;
      payment_method: ArbiterPassPaymentMethod;
      reference_number?: string;
      paid_at?: string;
      notes?: string;
    }) => postData<ArbiterPassPaymentRecord>(`/admin/arbiter-passes/${passId}/payments`, payload),
    onSuccess: invalidate,
  });

  const voidPayment = useMutation({
    mutationFn: ({
      paymentId,
      reason,
      status,
    }: {
      paymentId: number;
      reason: string;
      status?: 'voided' | 'refunded';
    }) =>
      postData<ArbiterPassPaymentRecord>(`/admin/arbiter-passes/payments/${paymentId}/void`, {
        reason,
        ...(status ? { status } : {}),
      }),
    onSuccess: invalidate,
  });

  const createPerk = useMutation({
    mutationFn: (payload: ArbiterPassPerkPayload) =>
      postData<ArbiterPassCatalogPerk>('/admin/arbiter-passes/perks', payload),
    onSuccess: invalidate,
  });

  const updatePerk = useMutation({
    mutationFn: ({ id, ...payload }: { id: number } & Partial<ArbiterPassPerkPayload>) =>
      putData<ArbiterPassCatalogPerk>(`/admin/arbiter-passes/perks/${id}`, payload),
    onSuccess: invalidate,
  });

  const deletePerk = useMutation({
    mutationFn: (id: number) => deleteData(`/admin/arbiter-passes/perks/${id}`),
    onSuccess: invalidate,
  });

  const voidPerkRedemption = useMutation({
    mutationFn: ({ redemptionId, reason }: { redemptionId: number; reason: string }) =>
      postData(`/admin/arbiter-passes/perks/redemptions/${redemptionId}/void`, { reason }),
    onSuccess: invalidate,
  });

  return {
    approve,
    decline,
    renew,
    revoke,
    reissue,
    grant,
    recordPayment,
    voidPayment,
    createPerk,
    updatePerk,
    deletePerk,
    voidPerkRedemption,
  };
}
