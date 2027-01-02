import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api, deleteData, getData, postData, putData } from '@/lib/api';
import { useAuth } from '@/context/AuthContext';
import { SUPER_ADMIN_ROLES, hasAnyRole } from '@/lib/auth';
import type {
  ActiveSessionEntry,
  AuditLogEntry,
  AuthUser,
  PaginatedResponse,
  PublicPlatformStatus,
  SystemBackupFile,
  SystemFailedJobsResponse,
  SystemFeatureFlag,
  SystemIntegrationsStatus,
  SystemLogsResponse,
  SystemOverview,
  SystemPrivacyUser,
  SystemRbacMatrix,
  SystemRbacPermission,
  SystemSecurityOverview,
  SystemStorageSummary,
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

/* ---------- Phase 2 — Control Plane Queries & Mutations ---------- */

export function useSystemRbac() {
  const { isAuthenticated, user } = useAuth();
  return useQuery({
    queryKey: ['system', 'rbac'],
    queryFn: () => getData<SystemRbacMatrix>('/system/rbac'),
    enabled: isAuthenticated && hasAnyRole(user, SUPER_ADMIN_ROLES),
  });
}

export function useSystemIntegrations() {
  const { isAuthenticated, user } = useAuth();
  return useQuery({
    queryKey: ['system', 'integrations'],
    queryFn: () => getData<SystemIntegrationsStatus>('/system/integrations'),
    enabled: isAuthenticated && hasAnyRole(user, SUPER_ADMIN_ROLES),
  });
}

export interface SystemLogFilters {
  file?: string;
  level?: string;
  search?: string;
  limit?: number;
}

export function useSystemLogs(filters: SystemLogFilters) {
  const { isAuthenticated, user } = useAuth();
  return useQuery({
    queryKey: ['system', 'logs', filters],
    queryFn: () =>
      getData<SystemLogsResponse>('/system/logs', {
        ...(filters.file ? { file: filters.file } : {}),
        ...(filters.level && filters.level !== 'all' ? { level: filters.level } : {}),
        ...(filters.search?.trim() ? { search: filters.search.trim() } : {}),
        limit: filters.limit ?? 80,
      }),
    enabled: isAuthenticated && hasAnyRole(user, SUPER_ADMIN_ROLES),
  });
}

export function useSystemFailedJobs(page = 1) {
  const { isAuthenticated, user } = useAuth();
  return useQuery({
    queryKey: ['system', 'failed-jobs', page],
    queryFn: () => getData<SystemFailedJobsResponse>('/system/failed-jobs', { page, per_page: 20 }),
    enabled: isAuthenticated && hasAnyRole(user, SUPER_ADMIN_ROLES),
  });
}

export function useSystemStorage() {
  const { isAuthenticated, user } = useAuth();
  return useQuery({
    queryKey: ['system', 'storage'],
    queryFn: () => getData<SystemStorageSummary>('/system/storage'),
    enabled: isAuthenticated && hasAnyRole(user, SUPER_ADMIN_ROLES),
  });
}

export function useSystemControlMutations() {
  const queryClient = useQueryClient();

  const invalidateSystem = () => {
    void queryClient.invalidateQueries({ queryKey: ['system'] });
  };

  const updateRolePermissions = useMutation({
    mutationFn: ({ roleId, permissions }: { roleId: number; permissions: string[] }) =>
      putData(`/system/rbac/roles/${roleId}/permissions`, { permissions }),
    onSuccess: invalidateSystem,
  });

  const createPermission = useMutation({
    mutationFn: (name: string) => postData<SystemRbacPermission>('/system/rbac/permissions', { name }),
    onSuccess: invalidateSystem,
  });

  const sendTestEmail = useMutation({
    mutationFn: (to: string) => postData<{ to: string; mailer: string }>('/system/integrations/test-email', { to }),
    onSuccess: invalidateSystem,
  });

  const sendTestPush = useMutation({
    mutationFn: (channel: 'all' | 'web' | 'native' = 'all') =>
      postData<{ sent?: number; failed?: number; expired?: number; removed?: number; channel?: string }>(
        '/system/integrations/test-push',
        { channel },
      ),
    onSuccess: invalidateSystem,
  });

  const retryFailedJob = useMutation({
    mutationFn: (uuid: string) => postData(`/system/failed-jobs/${encodeURIComponent(uuid)}/retry`),
    onSuccess: invalidateSystem,
  });

  const retryAllFailedJobs = useMutation({
    mutationFn: () => postData<{ retried_count: number }>('/system/failed-jobs/retry-all'),
    onSuccess: invalidateSystem,
  });

  const deleteFailedJob = useMutation({
    mutationFn: (uuid: string) => deleteData(`/system/failed-jobs/${encodeURIComponent(uuid)}`),
    onSuccess: invalidateSystem,
  });

  const cleanupOrphans = useMutation({
    mutationFn: (paths?: string[]) =>
      postData<{ deleted_count: number; freed_bytes: number }>(
        '/system/storage/cleanup-orphans',
        paths && paths.length > 0 ? { paths } : {},
      ),
    onSuccess: invalidateSystem,
  });

  return {
    updateRolePermissions,
    createPermission,
    sendTestEmail,
    sendTestPush,
    retryFailedJob,
    retryAllFailedJobs,
    deleteFailedJob,
    cleanupOrphans,
  };
}

/* ---------- Phase 3 — Advanced Queries & Mutations ---------- */

export function useSystemSecurity() {
  const { isAuthenticated, user } = useAuth();
  return useQuery({
    queryKey: ['system', 'security'],
    queryFn: () => getData<SystemSecurityOverview>('/system/security'),
    enabled: isAuthenticated && hasAnyRole(user, SUPER_ADMIN_ROLES),
    refetchInterval: 60_000,
  });
}

export function useSystemPrivacyUsers(filters: { search?: string; include_deleted?: boolean; page?: number }) {
  const { isAuthenticated, user } = useAuth();
  return useQuery({
    queryKey: ['system', 'privacy-users', filters],
    queryFn: () =>
      getData<PaginatedResponse<SystemPrivacyUser>>('/system/privacy/users', {
        ...(filters.search?.trim() ? { search: filters.search.trim() } : {}),
        ...(filters.include_deleted ? { include_deleted: 1 } : {}),
        page: filters.page ?? 1,
        per_page: 20,
      }),
    enabled: isAuthenticated && hasAnyRole(user, SUPER_ADMIN_ROLES),
  });
}

export function useSystemBackups() {
  const { isAuthenticated, user } = useAuth();
  return useQuery({
    queryKey: ['system', 'backups'],
    queryFn: () => getData<SystemBackupFile[]>('/system/backups'),
    enabled: isAuthenticated && hasAnyRole(user, SUPER_ADMIN_ROLES),
  });
}

export async function downloadSystemBackupBlob(filename: string): Promise<void> {
  const res = await api.get<Blob>(`/system/backups/${encodeURIComponent(filename)}/download`, {
    responseType: 'blob',
  });
  const url = URL.createObjectURL(res.data);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

export function useSystemAdvancedMutations() {
  const queryClient = useQueryClient();

  const invalidateSystem = () => {
    void queryClient.invalidateQueries({ queryKey: ['system'] });
  };

  const impersonate = useMutation({
    mutationFn: ({ userId, reason }: { userId: number; reason: string }) =>
      postData<{ token: string; expires_at: string; user: AuthUser }>(`/system/impersonate/${userId}`, { reason }),
  });

  const unlockAccount = useMutation({
    mutationFn: (userId: number) => postData(`/system/security/users/${userId}/unlock`),
    onSuccess: invalidateSystem,
  });

  const exportUserData = useMutation({
    mutationFn: (userId: number) => getData<Record<string, unknown>>(`/system/privacy/users/${userId}/export`),
    onSuccess: invalidateSystem,
  });

  const anonymizeUser = useMutation({
    mutationFn: ({ userId, confirmation, reason }: { userId: number; confirmation: string; reason: string }) =>
      postData(`/system/privacy/users/${userId}/anonymize`, { confirmation, reason }),
    onSuccess: invalidateSystem,
  });

  const createBackup = useMutation({
    mutationFn: () => postData<SystemBackupFile>('/system/backups'),
    onSuccess: invalidateSystem,
  });

  const deleteBackup = useMutation({
    mutationFn: (filename: string) => deleteData(`/system/backups/${encodeURIComponent(filename)}`),
    onSuccess: invalidateSystem,
  });

  return {
    impersonate,
    unlockAccount,
    exportUserData,
    anonymizeUser,
    createBackup,
    deleteBackup,
  };
}
