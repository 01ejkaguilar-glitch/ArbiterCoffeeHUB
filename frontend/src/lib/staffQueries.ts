import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { getData, postData, putData, toList } from '@/lib/api';
import { useAuth } from '@/context/AuthContext';
import { DEFAULT_COMPANY_GUIDE } from '@/lib/companyGuide';
import { pollingIntervalMs, useRealtimeConnected } from '@/lib/realtimeState';
import type {
  AttendanceRecord,
  BaristaDashboardStats,
  CoffeeBean,
  CompanyGuideData,
  HeldOrder,
  KitchenDashboardStats,
  LeaveRequestItem,
  MyAttendanceData,
  Order,
  OrderQueueData,
  OrderStatus,
  PosCategory,
  PosDailySummary,
  PosTransaction,
  ShiftItem,
  StaffTask,
  StationDutyStatus,
} from '@/types/api';

/* ---------- Barista ---------- */

export function useBaristaDashboard() {
  const { isAuthenticated } = useAuth();
  const realtimeConnected = useRealtimeConnected();
  return useQuery({
    queryKey: ['staff', 'barista', 'dashboard'],
    queryFn: () => getData<BaristaDashboardStats>('/barista/dashboard'),
    enabled: isAuthenticated,
    refetchInterval: pollingIntervalMs(realtimeConnected, 15_000),
    refetchIntervalInBackground: false,
  });
}

export function useBaristaQueue() {
  const { isAuthenticated } = useAuth();
  const realtimeConnected = useRealtimeConnected();
  return useQuery({
    queryKey: ['staff', 'barista', 'queue'],
    queryFn: () => getData<OrderQueueData>('/barista/orders/queue'),
    enabled: isAuthenticated,
    refetchInterval: pollingIntervalMs(realtimeConnected, 10_000),
    refetchIntervalInBackground: false,
  });
}

export function useUpdateBaristaOrderStatus() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id, status }: { id: number; status: OrderStatus }) =>
      putData<Order>(`/barista/orders/${id}/status`, { status }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['staff', 'barista'] });
      void queryClient.invalidateQueries({ queryKey: ['manage', 'admin'] });
    },
  });
}

export function useBaristaBeans() {
  const { isAuthenticated } = useAuth();
  return useQuery({
    queryKey: ['staff', 'barista', 'beans'],
    queryFn: async () => toList<CoffeeBean & { stock_quantity?: number }>(await getData('/barista/beans')),
    enabled: isAuthenticated,
  });
}

export function useUpdateBeanStock() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id, stock_quantity }: { id: number; stock_quantity: number }) =>
      putData(`/barista/beans/${id}/stock`, { stock_quantity }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['staff', 'barista', 'beans'] });
    },
  });
}

/* ---------- POS ---------- */

export function usePosProducts() {
  const { isAuthenticated } = useAuth();
  return useQuery({
    queryKey: ['staff', 'pos', 'products'],
    queryFn: async () => toList<PosCategory>(await getData('/barista/pos/products')),
    enabled: isAuthenticated,
    staleTime: 60_000,
  });
}

export function usePosHeldOrders() {
  const { isAuthenticated } = useAuth();
  return useQuery({
    queryKey: ['staff', 'pos', 'held'],
    queryFn: async () => toList<HeldOrder>(await getData('/barista/pos/orders/held')),
    enabled: isAuthenticated,
  });
}

export function usePosDailySummary() {
  const { isAuthenticated } = useAuth();
  return useQuery({
    queryKey: ['staff', 'pos', 'summary'],
    queryFn: () => getData<PosDailySummary>('/barista/pos/summary'),
    enabled: isAuthenticated,
  });
}

export function usePosTransactions() {
  const { isAuthenticated } = useAuth();
  return useQuery({
    queryKey: ['staff', 'pos', 'transactions'],
    queryFn: async () => toList<PosTransaction>(await getData('/barista/pos/transactions')),
    enabled: isAuthenticated,
  });
}

/* ---------- Kitchen Display System ---------- */

export function useKitchenDashboard() {
  const { isAuthenticated } = useAuth();
  const realtimeConnected = useRealtimeConnected();
  return useQuery({
    queryKey: ['staff', 'kitchen', 'dashboard'],
    queryFn: () => getData<KitchenDashboardStats>('/kitchen/dashboard'),
    enabled: isAuthenticated,
    refetchInterval: pollingIntervalMs(realtimeConnected, 15_000),
    refetchIntervalInBackground: false,
  });
}

export function useKitchenQueue() {
  const { isAuthenticated } = useAuth();
  const realtimeConnected = useRealtimeConnected();
  return useQuery({
    queryKey: ['staff', 'kitchen', 'queue'],
    queryFn: () => getData<OrderQueueData>('/kitchen/orders/queue'),
    enabled: isAuthenticated,
    refetchInterval: pollingIntervalMs(realtimeConnected, 10_000),
    refetchIntervalInBackground: false,
  });
}

export function useUpdateKitchenOrderStatus() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id, status }: { id: number; status: OrderStatus }) =>
      putData<Order>(`/kitchen/orders/${id}/status`, { status }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['staff', 'kitchen'] });
      void queryClient.invalidateQueries({ queryKey: ['manage', 'admin'] });
    },
  });
}

/* ---------- Employee Self-Service ---------- */

export function useMyAttendance() {
  const { isAuthenticated } = useAuth();
  return useQuery({
    queryKey: ['staff', 'me', 'attendance'],
    queryFn: () => getData<MyAttendanceData>('/employee/attendance'),
    enabled: isAuthenticated,
    retry: false,
  });
}

export function useStationDutyStatus(station: 'pos' | 'barista' | 'kitchen') {
  const { isAuthenticated } = useAuth();
  return useQuery({
    queryKey: ['staff', 'me', 'duty-status', station],
    queryFn: () => getData<StationDutyStatus>('/employee/duty-status', { station }),
    enabled: isAuthenticated,
    refetchInterval: 60_000,
    refetchOnWindowFocus: true,
    retry: false,
  });
}

export function useClockIn() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (payload: { latitude: number; longitude: number; accuracy?: number }) =>
      postData<AttendanceRecord>('/employee/attendance/clock-in', payload),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['staff', 'me', 'attendance'] });
      void queryClient.invalidateQueries({ queryKey: ['staff', 'me', 'duty-status'] });
      void queryClient.invalidateQueries({ queryKey: ['staff', 'pos'] });
      void queryClient.invalidateQueries({ queryKey: ['staff', 'barista'] });
      void queryClient.invalidateQueries({ queryKey: ['staff', 'kitchen'] });
    },
  });
}

export function useClockOut() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: () => postData<AttendanceRecord>('/employee/attendance/clock-out', {}),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['staff', 'me', 'attendance'] });
      void queryClient.invalidateQueries({ queryKey: ['staff', 'me', 'duty-status'] });
      void queryClient.invalidateQueries({ queryKey: ['staff', 'pos'] });
      void queryClient.invalidateQueries({ queryKey: ['staff', 'barista'] });
      void queryClient.invalidateQueries({ queryKey: ['staff', 'kitchen'] });
    },
  });
}

export function useMyShifts() {
  const { isAuthenticated } = useAuth();
  return useQuery({
    queryKey: ['staff', 'me', 'shifts'],
    queryFn: async () => toList<ShiftItem>(await getData('/employee/shifts')),
    enabled: isAuthenticated,
    retry: false,
  });
}

export function useMyTasks() {
  const { isAuthenticated } = useAuth();
  return useQuery({
    queryKey: ['staff', 'me', 'tasks'],
    queryFn: async () => toList<StaffTask>(await getData('/employee/tasks')),
    enabled: isAuthenticated,
    retry: false,
  });
}

export function useUpdateMyTask() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id, status }: { id: number; status: StaffTask['status'] }) =>
      putData<StaffTask>(`/employee/tasks/${id}`, { status }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['staff', 'me', 'tasks'] });
    },
  });
}

export function useMyLeaveRequests() {
  const { isAuthenticated } = useAuth();
  return useQuery({
    queryKey: ['staff', 'me', 'leave-requests'],
    queryFn: async () => toList<LeaveRequestItem>(await getData('/workforce/leave-requests', { mine: 1 })),
    enabled: isAuthenticated,
  });
}

export function useCreateLeaveRequest() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (body: {
      type: LeaveRequestItem['type'];
      start_date: string;
      end_date: string;
      reason: string;
    }) => postData<LeaveRequestItem>('/workforce/leave-requests', body),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['staff', 'me', 'leave-requests'] });
    },
  });
}

/* ---------- Company Guide & Bar SOP ---------- */

export function useCompanyGuide() {
  const { isAuthenticated } = useAuth();
  return useQuery({
    queryKey: ['staff', 'company-guide'],
    queryFn: () => getData<CompanyGuideData>('/employee/company-guide'),
    enabled: isAuthenticated,
    placeholderData: DEFAULT_COMPANY_GUIDE,
    staleTime: 5 * 60_000,
  });
}

export function useUpdateCompanyGuide() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (payload: CompanyGuideData) =>
      putData<CompanyGuideData>('/admin/company-guide', payload),
    onSuccess: (updated) => {
      queryClient.setQueryData(['staff', 'company-guide'], updated);
      void queryClient.invalidateQueries({ queryKey: ['manage', 'admin', 'system-config'] });
    },
  });
}
