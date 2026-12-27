import { useMemo, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { CheckCircle2, Search, UserCheck, UserX, Users } from 'lucide-react';
import { Seo } from '@/components/Seo';
import { Button } from '@/components/ui/Button';
import { Badge, Skeleton } from '@/components/ui/primitives';
import { useAuth } from '@/context/AuthContext';
import { hasAnyRole } from '@/lib/auth';
import { useAdminUsers } from '@/lib/manageQueries';
import { deleteData, errorMessage, patchData, postData, validationErrors } from '@/lib/api';
import { cn } from '@/lib/utils';
import type { AdminUser } from '@/types/api';

const ROLE_OPTIONS = [
  { value: 'customer', label: 'Customer' },
  { value: 'barista', label: 'Barista' },
  { value: 'kitchen-staff', label: 'Kitchen Staff' },
  { value: 'workforce-manager', label: 'Workforce Manager' },
  { value: 'admin', label: 'Admin' },
  { value: 'super-admin', label: 'Super Admin' },
] as const;

const ROLE_LABELS: Record<string, string> = Object.fromEntries(
  ROLE_OPTIONS.map((r) => [r.value, r.label]),
);

export default function AdminUsersPage() {
  const queryClient = useQueryClient();
  const { user: currentUser } = useAuth();
  const isSuperAdmin = hasAnyRole(currentUser, ['super-admin']);
  const assignableRoles = isSuperAdmin ? ROLE_OPTIONS : ROLE_OPTIONS.filter((r) => r.value !== 'super-admin');

  const [userStatus, setUserStatus] = useState<'active' | 'inactive'>('active');
  const [search, setSearch] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [updatingRoleId, setUpdatingRoleId] = useState<number | null>(null);

  const { data: users = [], isLoading } = useAdminUsers(userStatus);

  const filteredUsers = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return users;
    return users.filter((u) => {
      const roleName = u.roles?.[0]?.name ?? 'customer';
      const roleLabel = (ROLE_LABELS[roleName] ?? roleName.replace(/-/g, ' ')).toLowerCase();
      return (
        u.name.toLowerCase().includes(q) ||
        u.email.toLowerCase().includes(q) ||
        roleLabel.includes(q)
      );
    });
  }, [users, search]);

  const handleUserRoleChange = async (targetUser: AdminUser, nextRole: string) => {
    const currentRole = targetUser.roles?.[0]?.name ?? 'customer';
    if (nextRole === currentRole) return;
    setError(null);
    setNotice(null);
    setUpdatingRoleId(targetUser.id);
    try {
      await patchData(`/admin/users/${targetUser.id}`, { role: nextRole });
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['manage', 'admin', 'users'] }),
        queryClient.invalidateQueries({ queryKey: ['manage', 'admin', 'stats'] }),
        queryClient.invalidateQueries({ queryKey: ['manage', 'employees'] }),
      ]);
      setNotice(`Updated ${targetUser.name}'s role to ${ROLE_LABELS[nextRole] ?? nextRole}. Active sessions were signed out.`);
    } catch (err) {
      setError(Object.values(validationErrors(err))[0] ?? errorMessage(err));
    } finally {
      setUpdatingRoleId(null);
    }
  };

  const handleToggleUser = async (id: number, isDeactivated: boolean) => {
    setError(null);
    setNotice(null);
    try {
      if (isDeactivated) await postData(`/admin/users/${id}/reactivate`, {});
      else await deleteData(`/admin/users/${id}`);
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['manage', 'admin', 'users'] }),
        queryClient.invalidateQueries({ queryKey: ['manage', 'employees'] }),
      ]);
    } catch (err) {
      setError(errorMessage(err));
    }
  };

  return (
    <div className="min-w-0 space-y-4 sm:space-y-6">
      <Seo title="Users" path="/manage/admin/users" />

      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex flex-wrap items-center gap-2">
          {(['active', 'inactive'] as const).map((s) => (
            <button
              key={s}
              type="button"
              onClick={() => setUserStatus(s)}
              className={cn(
                'h-10 rounded-full px-4 text-xs font-semibold transition-colors',
                userStatus === s
                  ? 'bg-brand-black text-white'
                  : 'border border-ink-200 bg-white text-ink-600 hover:bg-ink-50',
              )}
            >
              {s === 'active' ? 'Active Users' : 'Deactivated'}
            </button>
          ))}
          <span className="ml-1 text-xs text-ink-500 tabular-nums">{filteredUsers.length} showing</span>
        </div>

        <div className="relative w-full sm:w-64">
          <Search className="pointer-events-none absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-ink-400" aria-hidden />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search name, email, or role"
            aria-label="Search users"
            className="h-10 w-full rounded-full border border-ink-200 bg-white pl-10 pr-4 text-xs text-ink-800 placeholder:text-ink-400 focus:border-brand-green focus:outline-none focus:ring-2 focus:ring-brand-green/20"
          />
        </div>
      </div>

      {notice && (
        <div role="status" className="flex items-center gap-2 rounded-2xl bg-leaf-50 px-4 py-3 text-sm font-medium text-brand-green-dark">
          <CheckCircle2 className="size-4 shrink-0" aria-hidden /> {notice}
        </div>
      )}
      {error && <div role="alert" className="rounded-2xl bg-red-50 px-4 py-3 text-sm text-red-700">{error}</div>}

      {isLoading ? (
        <div className="space-y-3">
          <Skeleton className="h-20 rounded-2xl" />
          <Skeleton className="h-20 rounded-2xl" />
          <Skeleton className="h-20 rounded-2xl" />
        </div>
      ) : filteredUsers.length === 0 ? (
        <div className="flex flex-col items-center justify-center rounded-3xl border border-dashed border-ink-200 bg-white p-10 text-center">
          <Users className="size-8 text-ink-300" aria-hidden />
          <p className="mt-3 font-display text-base font-bold text-brand-black">
            No {userStatus === 'inactive' ? 'deactivated' : 'active'} users found
          </p>
          <p className="mt-1 text-xs text-ink-500">
            {search.trim() ? 'Try adjusting your search query.' : 'Accounts will appear here once available.'}
          </p>
        </div>
      ) : (
        <div className="space-y-2.5">
          {filteredUsers.map((u) => {
            const inactive = Boolean(u.deleted_at) || userStatus === 'inactive';
            const roleName = u.roles?.[0]?.name ?? 'customer';
            const isSelf = currentUser?.id === u.id;
            const isProtectedSuperAdmin = roleName === 'super-admin' && !isSuperAdmin;
            const canEditRole = !inactive && !isSelf && !isProtectedSuperAdmin;
            const roleLabel = ROLE_LABELS[roleName] ?? roleName.replace(/-/g, ' ');
            const roleOptions = isProtectedSuperAdmin
              ? [{ value: 'super-admin', label: 'Super Admin' }]
              : assignableRoles;
            return (
              <div
                key={u.id}
                className="flex min-w-0 flex-col gap-3 rounded-2xl border border-ink-100 bg-white p-4 shadow-soft sm:flex-row sm:items-center sm:justify-between"
              >
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-semibold text-brand-black">{u.name}</span>
                    <Badge tone="green" className="capitalize">{roleLabel}</Badge>
                    {isSelf && <Badge tone="muted">You</Badge>}
                    {inactive && <Badge tone="dark">Deactivated</Badge>}
                  </div>
                  <p className="mt-0.5 truncate text-xs text-ink-500">{u.email}</p>
                </div>

                <div className="flex flex-wrap items-center gap-2 sm:shrink-0">
                  <select
                    value={roleName}
                    disabled={!canEditRole || updatingRoleId === u.id}
                    aria-label={`Update role for ${u.name}`}
                    title={
                      isSelf
                        ? 'You cannot change your own role'
                        : inactive
                          ? 'Reactivate user to change role'
                          : isProtectedSuperAdmin
                            ? 'Only a super-admin can change this role'
                            : 'Change user role'
                    }
                    onChange={(e) => void handleUserRoleChange(u, e.target.value)}
                    className="h-9 rounded-full border border-ink-200 bg-white px-3.5 text-xs font-semibold text-ink-800 disabled:cursor-not-allowed disabled:bg-ink-50 disabled:text-ink-400"
                  >
                    {roleOptions.map((r) => (
                      <option key={r.value} value={r.value}>{r.label}</option>
                    ))}
                  </select>
                  <Button
                    size="sm"
                    variant="outline"
                    disabled={isSelf || isProtectedSuperAdmin}
                    onClick={() => void handleToggleUser(u.id, inactive)}
                  >
                    {inactive ? (
                      <>
                        <UserCheck className="size-3.5" aria-hidden /> Reactivate
                      </>
                    ) : (
                      <>
                        <UserX className="size-3.5" aria-hidden /> Deactivate
                      </>
                    )}
                  </Button>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
