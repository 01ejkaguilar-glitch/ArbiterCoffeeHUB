import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { deleteData, getData, postData, putData } from '@/lib/api';
import { useAuth } from '@/context/AuthContext';
import { SUPER_ADMIN_ROLES, hasAnyRole } from '@/lib/auth';
import type {
  ActiveSessionEntry,
  AuditLogEntry,
  PaginatedResponse,
  PublicPlatformStatus,
  SystemFeatureFlag,
  SystemOverview,
} from '@/types/api';

const DEFAULT_PUBLIC_STATUS: PublicPlatformStatus = {
  maintenance_banner: {
    enabled: false,
    message: '',
    tone: 'amber',
  },
  switches: {
    online_ordering_enabled: true,
    delivery_enabled: true,
    google_oauth_enabled: true,
    loyalty_auto_stamp_enabled: true,
    public_registration_enabled: true,
  },
};

export function usePublicPlatformStatus() {
  return useQuery({
    queryKey: ['system', 'public-status'],
    queryFn: async () => {
      try {
        return await getData<PublicPlatformStatus>('/system/status');
      } catch {
        return DEFAULT_PUBLIC_STATUS;
      }
    },
    staleTime: 60_000,
    retry: false,
  });
}

export function useSystemOverview() {
  const { isAuthenticated, user } = useAuth();
  return useQuery({
    queryKey: ['system', 'overview'],
    queryFn: () => getData<SystemOverview>('/system/overview'),
    enabled: isAuthenticated && hasAnyRole(user, SUPER_ADMIN_ROLES),
    refetchInterval: 30_000,
  });
}

export interface AuditLogFilters {
  event_type?: string;
  severity?: string;
  search?: string;
  page?: number;
  per_page?: number;
}

export function useSystemAuditLogs(filters: AuditLogFilters) {
  const { isAuthenticated, user } = useAuth();
  return useQuery({
    queryKey: ['system', 'audit-logs', filters],
    queryFn: () =>
      getData<PaginatedResponse<AuditLogEntry>>('/system/audit-logs', {
        ...(filters.event_type ? { event_type: filters.event_type } : {}),
        ...(filters.severity ? { severity: filters.severity } : {}),
        ...(filters.search?.trim() ? { search: filters.search.trim() } : {}),
        page: filters.page ?? 1,
        per_page: filters.per_page ?? 25,
      }),
    enabled: isAuthenticated && hasAnyRole(user, SUPER_ADMIN_ROLES),
  });
}

export interface SessionFilters {
  search?: string;
  role?: string;
  page?: number;
  per_page?: number;
}

export function useSystemSessions(filters: SessionFilters) {
  const { isAuthenticated, user } = useAuth();
  return useQuery({
    queryKey: ['system', 'sessions', filters],
    queryFn: () =>
      getData<PaginatedResponse<ActiveSessionEntry>>('/system/sessions', {
        ...(filters.search?.trim() ? { search: filters.search.trim() } : {}),
        ...(filters.role ? { role: filters.role } : {}),
        page: filters.page ?? 1,
        per_page: filters.per_page ?? 25,
      }),
    enabled: isAuthenticated && hasAnyRole(user, SUPER_ADMIN_ROLES),
  });
}

export function useSystemFeatureFlags() {
  const { isAuthenticated, user } = useAuth();
  return useQuery({
    queryKey: ['system', 'feature-flags'],
    queryFn: () => getData<SystemFeatureFlag[]>('/system/feature-flags'),
    enabled: isAuthenticated && hasAnyRole(user, SUPER_ADMIN_ROLES),
  });
}

export function useSystemMutations() {
  const queryClient = useQueryClient();

  const invalidateSystem = () => {
    void queryClient.invalidateQueries({ queryKey: ['system'] });
  };

  const updateFlag = useMutation({
    mutationFn: ({
      name,
      enabled,
      conditions,
    }: {
      name: string;
      enabled: boolean;
      conditions?: Record<string, unknown>;
    }) =>
      putData<SystemFeatureFlag>(`/system/feature-flags/${encodeURIComponent(name)}`, {
        enabled,
        ...(conditions ? { conditions } : {}),
      }),
    onSuccess: invalidateSystem,
  });

  const revokeSession = useMutation({
    mutationFn: (sessionId: number) => deleteData(`/system/sessions/${sessionId}`),
    onSuccess: invalidateSystem,
  });

  const revokeUserSessions = useMutation({
    mutationFn: (userId: number) => postData<{ user_id: number; revoked_count: number }>(`/system/sessions/revoke-user/${userId}`),
    onSuccess: invalidateSystem,
  });

  const revokeAllStaffSessions = useMutation({
    mutationFn: () => postData<{ revoked_count: number; affected_users_count: number }>('/system/sessions/revoke-staff'),
    onSuccess: invalidateSystem,
  });

  const clearCache = useMutation({
    mutationFn: () => postData<{ cleared: string[]; timestamp: string }>('/system/cache/clear'),
    onSuccess: invalidateSystem,
  });

  return {
    updateFlag,
    revokeSession,
    revokeUserSessions,
    revokeAllStaffSessions,
    clearCache,
  };
}
