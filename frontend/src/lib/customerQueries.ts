import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { deleteData, getData, patchData, postData, putData, toList } from '@/lib/api';
import { useAuth } from '@/context/AuthContext';
import { pollingIntervalMs, useRealtimeConnected } from '@/lib/realtimeState';
import { MANAGER_ROLES, STAFF_ROLES, SUPER_ADMIN_ROLES, hasAnyRole } from '@/lib/auth';
import type {
  Address,
  AppNotification,
  ArbiterPassOverview,
  CustomerDashboardData,
  CustomerProfile,
  FavoriteEntry,
  LoyaltyCardData,
  LoyaltyCardSummary,
  Order,
  OrderAlertPreferences,
  OrderStatus,
} from '@/types/api';

const ACTIVE_ORDER_STATUSES: OrderStatus[] = ['pending', 'confirmed', 'preparing', 'ready'];

export function isActiveOrderStatus(status?: OrderStatus): boolean {
  return status ? ACTIVE_ORDER_STATUSES.includes(status) : false;
}

export function useCustomerDashboard() {
  const { isAuthenticated } = useAuth();
  return useQuery({
    queryKey: ['customer', 'dashboard'],
    queryFn: () => getData<CustomerDashboardData>('/customer/dashboard'),
    enabled: isAuthenticated,
  });
}

export function useCustomerProfile() {
  const { isAuthenticated } = useAuth();
  return useQuery({
    queryKey: ['customer', 'profile'],
    queryFn: () => getData<CustomerProfile>('/customer/profile'),
    enabled: isAuthenticated,
  });
}

export function useSaveTastePreferences() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (tasteProfile: Record<string, unknown>) =>
      putData<{ taste_preferences: Record<string, unknown>; updated_at?: string }>(
        '/customer/taste-preferences',
        { taste_profile: tasteProfile },
      ),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['customer', 'profile'] });
      void queryClient.invalidateQueries({ queryKey: ['recommendations'] });
    },
  });
}

export function useAddresses() {
  const { isAuthenticated } = useAuth();
  return useQuery({
    queryKey: ['customer', 'addresses'],
    queryFn: async () => toList<Address>(await getData('/customer/addresses')),
    enabled: isAuthenticated,
  });
}

export function useOrders(status?: string, perPage = 50) {
  const { isAuthenticated } = useAuth();
  return useQuery({
    queryKey: ['orders', status ?? 'all', perPage],
    queryFn: async () =>
      toList<Order>(
        await getData('/orders', {
          per_page: perPage,
          ...(status && status !== 'all' ? { status } : {}),
        }),
      ),
    enabled: isAuthenticated,
  });
}

export function useOrder(id?: string) {
  const { isAuthenticated } = useAuth();
  return useQuery({
    queryKey: ['orders', 'detail', id],
    queryFn: () => getData<Order>(`/orders/${id}`),
    enabled: isAuthenticated && Boolean(id),
    refetchInterval: (query) => {
      const order = query.state.data;
      return order && isActiveOrderStatus(order.status) ? 10_000 : false;
    },
  });
}

export function useFavorites() {
  const { isAuthenticated } = useAuth();
  return useQuery({
    queryKey: ['customer', 'favorites'],
    queryFn: async () => toList<FavoriteEntry>(await getData('/customer/favorites')),
    enabled: isAuthenticated,
  });
}

export function useToggleFavorite() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (productId: number) =>
      postData<{ product_id: number; is_favorited: boolean }>('/customer/favorites/toggle', {
        product_id: productId,
      }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['customer', 'favorites'] });
    },
  });
}

export function useRemoveFavorite() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (productId: number) => deleteData(`/customer/favorites/${productId}`),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['customer', 'favorites'] });
    },
  });
}

export function useRewards() {
  const { isAuthenticated } = useAuth();
  return useQuery({
    queryKey: ['customer', 'rewards'],
    queryFn: () => getData<LoyaltyCardData>('/customer/rewards'),
    enabled: isAuthenticated,
  });
}

export function useRedeemReward() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ rewardType, cardId }: { rewardType: 'starter' | 'coffee'; cardId?: number }) =>
      postData<{
        reward_type: 'starter' | 'coffee';
        title: string;
        claim_code: string;
        claimed_at: string;
        card: LoyaltyCardSummary;
      }>(`/customer/rewards/${rewardType}/redeem`, cardId ? { card_id: cardId } : {}),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['customer', 'rewards'] });
    },
  });
}

export function useNotifications() {
  const { isAuthenticated, user } = useAuth();
  const realtimeConnected = useRealtimeConnected();
  const isStaffOrAdmin =
    hasAnyRole(user, STAFF_ROLES) ||
    hasAnyRole(user, MANAGER_ROLES) ||
    hasAnyRole(user, SUPER_ADMIN_ROLES);

  return useQuery({
    queryKey: ['customer', 'notifications'],
    queryFn: async () => toList<AppNotification>(await getData('/notifications')),
    enabled: isAuthenticated,
    refetchInterval: pollingIntervalMs(realtimeConnected, isStaffOrAdmin ? 15_000 : 30_000),
    refetchIntervalInBackground: false,
  });
}

export function useOrderAlertPreferences() {
  const { isAuthenticated } = useAuth();
  return useQuery({
    queryKey: ['notifications', 'preferences'],
    queryFn: () => getData<OrderAlertPreferences>('/notifications/preferences'),
    enabled: isAuthenticated,
    staleTime: 60_000,
  });
}

export function useUpdateOrderAlertPreferences() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (body: Partial<Omit<OrderAlertPreferences, 'is_staff_or_admin' | 'show_station_filter'>>) =>
      putData<OrderAlertPreferences>('/notifications/preferences', body),
    onSuccess: (res) => {
      if (res?.data) {
        queryClient.setQueryData(['notifications', 'preferences'], res.data);
      }
    },
  });
}

export function useNotificationActions() {
  const queryClient = useQueryClient();
  const invalidate = () => void queryClient.invalidateQueries({ queryKey: ['customer', 'notifications'] });

  const markRead = useMutation({
    mutationFn: (id: string) => patchData(`/notifications/${id}/read`, {}),
    onSuccess: invalidate,
  });

  const markAllRead = useMutation({
    mutationFn: () => postData('/notifications/mark-all-read', {}),
    onSuccess: invalidate,
  });

  const remove = useMutation({
    mutationFn: (id: string) => deleteData(`/notifications/${id}`),
    onSuccess: invalidate,
  });

  const clearAll = useMutation({
    mutationFn: () => deleteData('/notifications'),
    onSuccess: invalidate,
  });

  return { markRead, markAllRead, remove, clearAll };
}

export function useAddressMutations() {
  const queryClient = useQueryClient();
  const invalidate = () => void queryClient.invalidateQueries({ queryKey: ['customer', 'addresses'] });

  const create = useMutation({
    mutationFn: (body: Omit<Address, 'id'>) => postData<Address>('/customer/addresses', body),
    onSuccess: invalidate,
  });

  const update = useMutation({
    mutationFn: ({ id, ...body }: Partial<Address> & { id: number }) =>
      putData<Address>(`/customer/addresses/${id}`, body),
    onSuccess: invalidate,
  });

  const remove = useMutation({
    mutationFn: (id: number) => deleteData(`/customer/addresses/${id}`),
    onSuccess: invalidate,
  });

  return { create, update, remove };
}

export function useMyArbiterPass() {
  const { isAuthenticated } = useAuth();
  return useQuery({
    queryKey: ['customer', 'arbiter-pass'],
    queryFn: () => getData<ArbiterPassOverview>('/customer/arbiter-pass'),
    enabled: isAuthenticated,
    staleTime: 60_000,
  });
}

export function useApplyArbiterPass() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (
      payload: {
        birthday?: string;
        payment_method?: 'counter' | 'gcash';
        payment_reference?: string;
      } = {},
    ) => postData<ArbiterPassOverview>('/customer/arbiter-pass/apply', payload),
    onSuccess: (res) => {
      queryClient.setQueryData(['customer', 'arbiter-pass'], res.data);
      void queryClient.invalidateQueries({ queryKey: ['customer', 'profile'] });
    },
  });
}

export function useRequestArbiterPassRenewal() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (payload: {
      payment_method?: 'counter' | 'gcash';
      payment_reference?: string;
    }) => postData<ArbiterPassOverview>('/customer/arbiter-pass/renew-request', payload),
    onSuccess: (res) => {
      queryClient.setQueryData(['customer', 'arbiter-pass'], res.data);
    },
  });
}

export function useGenerateArbiterPassOtp() {
  return useMutation({
    mutationFn: () =>
      postData<{ otp: string; expires_at: string; ttl_seconds: number }>(
        '/customer/arbiter-pass/counter-otp',
        {},
      ),
  });
}
