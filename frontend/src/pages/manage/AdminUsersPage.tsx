import { useMemo, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import { CheckCircle2, Crown, RefreshCw, Search, UserCheck, UserX, Users } from 'lucide-react';
import { Seo } from '@/components/Seo';
import { Button } from '@/components/ui/Button';
import { ScrollStrip } from '@/components/ui/ScrollStrip';
import { Badge, Skeleton } from '@/components/ui/primitives';
import { VipBadge } from '@/components/ui/VipBadge';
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

function initialsOf(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return '?';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
}

export default function AdminUsersPage() {
  const queryClient = useQueryClient();
  const { user: currentUser } = useAuth();
  const isSuperAdmin = hasAnyRole(currentUser, ['super-admin']);
  const assignableRoles = isSuperAdmin ? ROLE_OPTIONS : ROLE_OPTIONS.filter((r) => r.value !== 'super-admin');

  const [userStatus, setUserStatus] = useState<'active' | 'inactive'>('active');
  const [roleFilter, setRoleFilter] = useState<string>('all');
  const [search, setSearch] = useState('');
  const [confirmDeactivateId, setConfirmDeactivateId] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [updatingRoleId, setUpdatingRoleId] = useState<number | null>(null);

  const { data: users = [], isLoading, isFetching, refetch } = useAdminUsers(userStatus);

  const roleCounts = useMemo(() => {
    const counts: Record<string, number> = { all: users.length, vip: 0 };
    for (const r of ROLE_OPTIONS) counts[r.value] = 0;
    for (const u of users) {
      const rName = u.roles?.[0]?.name ?? 'customer';
      counts[rName] = (counts[rName] ?? 0) + 1;
      if (u.vip?.is_active) counts.vip += 1;
    }
    return counts;
  }, [users]);

  const filteredUsers = useMemo(() => {
    const q = search.trim().toLowerCase();
    return users.filter((u) => {
      const roleName = u.roles?.[0]?.name ?? 'customer';
      if (roleFilter === 'vip') {
        if (!u.vip?.is_active) return false;
      } else if (roleFilter !== 'all' && roleName !== roleFilter) {
        return false;
      }
      if (!q) return true;
      const roleLabel = (ROLE_LABELS[roleName] ?? roleName.replace(/-/g, ' ')).toLowerCase();
      const passNum = (u.vip?.pass_number ?? '').toLowerCase();
      return (
        u.name.toLowerCase().includes(q) ||
        u.email.toLowerCase().includes(q) ||
        roleLabel.includes(q) ||
        passNum.includes(q)
      );
    });
  }, [users, search, roleFilter]);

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
    setConfirmDeactivateId(null);
    try {
      if (isDeactivated) await postData(`/admin/users/${id}/reactivate`, {});
      else await deleteData(`/admin/users/${id}`);
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['manage', 'admin', 'users'] }),
        queryClient.invalidateQueries({ queryKey: ['manage', 'employees'] }),
      ]);
      setNotice(isDeactivated ? 'Account reactivated.' : 'Account deactivated and active sessions revoked.');
    } catch (err) {
      setError(errorMessage(err));
    }
  };

  return (
    <div className="min-w-0 space-y-3 sm:space-y-5">
      <Seo title="Users" path="/manage/admin/users" />

      {/* Toolbar */}
      <section className="space-y-2 rounded-2xl border border-ink-100 bg-white p-2.5 shadow-soft sm:space-y-3 sm:rounded-3xl sm:p-4">
        <div className="flex flex-wrap items-center gap-2 sm:flex-nowrap">
          <div className="order-1 flex items-center gap-1 rounded-full bg-ink-100 p-0.5 sm:p-1">
            {(['active', 'inactive'] as const).map((s) => (
              <button
                key={s}
                type="button"
                onClick={() => {
                  setUserStatus(s);
                  setRoleFilter('all');
                }}
                className={cn(
                  'h-7 rounded-full px-3 text-[11px] font-semibold transition-colors sm:h-8 sm:px-3.5 sm:text-xs',
                  userStatus === s ? 'bg-brand-black text-white shadow-sm' : 'text-ink-600 hover:text-brand-black',
                )}
              >
                {s === 'active' ? 'Active' : 'Deactivated'}
              </button>
            ))}
          </div>

          <Button
            type="button"
            variant="outline"
            size="sm"
            className="order-2 ml-auto h-8 shrink-0 px-2.5 text-xs sm:order-3 sm:ml-0 sm:h-10 sm:px-4"
            disabled={isFetching}
            onClick={() => void refetch()}
          >
            <RefreshCw className={cn('size-3.5 sm:size-4', isFetching && 'animate-spin')} aria-hidden /> Refresh
          </Button>

          <div className="relative order-3 w-full sm:order-2 sm:w-auto sm:flex-1">
            <Search className="pointer-events-none absolute left-3 top-1/2 size-3.5 -translate-y-1/2 text-ink-400 sm:left-3.5 sm:size-4" aria-hidden />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search name, email, or role..."
              aria-label="Search users"
              className="h-9 w-full rounded-full border border-ink-200 bg-ink-50/60 pl-9 pr-3 text-xs text-ink-800 placeholder:text-ink-400 focus:border-brand-green focus:bg-white focus:outline-none focus:ring-2 focus:ring-brand-green/20 sm:h-10 sm:pl-10 sm:pr-4 sm:text-sm"
            />
          </div>
        </div>

        <ScrollStrip fadeFrom="white" contentClassName="pb-0.5">
          <button
            type="button"
            onClick={() => setRoleFilter('all')}
            className={cn(
              'inline-flex h-7 shrink-0 items-center gap-1.5 rounded-full px-2.5 text-[11px] font-semibold transition-colors sm:h-8 sm:px-3 sm:text-xs',
              roleFilter === 'all' ? 'bg-brand-green-dark text-white' : 'bg-ink-100 text-ink-700 hover:bg-ink-200/70',
            )}
          >
            All <span className="tabular-nums opacity-80">{roleCounts.all ?? 0}</span>
          </button>
          <button
            type="button"
            onClick={() => setRoleFilter('vip')}
            className={cn(
              'inline-flex h-7 shrink-0 items-center gap-1.5 rounded-full border px-2.5 text-[11px] font-semibold transition-colors sm:h-8 sm:px-3 sm:text-xs',
              roleFilter === 'vip'
                ? 'border-[#d9b15e] bg-[#141914] text-[#f3d88e]'
                : 'border-amber-200 bg-amber-50 text-amber-800 hover:bg-amber-100',
            )}
          >
            <Crown className="size-3 shrink-0" aria-hidden />
            <span>VIP</span>
            <span className="tabular-nums opacity-85">{roleCounts.vip ?? 0}</span>
          </button>
          {ROLE_OPTIONS.map((r) => (
            <button
              key={r.value}
              type="button"
              onClick={() => setRoleFilter(r.value)}
              className={cn(
                'inline-flex h-7 shrink-0 items-center gap-1.5 rounded-full px-2.5 text-[11px] font-semibold transition-colors sm:h-8 sm:px-3 sm:text-xs',
                roleFilter === r.value ? 'bg-brand-green-dark text-white' : 'bg-ink-100 text-ink-700 hover:bg-ink-200/70',
              )}
            >
              {r.label} <span className="tabular-nums opacity-80">{roleCounts[r.value] ?? 0}</span>
            </button>
          ))}
        </ScrollStrip>
      </section>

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
            {search.trim() || roleFilter !== 'all' ? 'Try adjusting your search or role filter.' : 'Accounts will appear here once available.'}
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
            const confirming = confirmDeactivateId === u.id;

            return (
              <article
                key={u.id}
                className="rounded-2xl border border-ink-100 bg-white p-4 shadow-soft"
              >
                <div className="flex min-w-0 flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                  <div className="flex min-w-0 flex-1 items-center gap-3">
                    <span
                      className={cn(
                        'flex size-10 shrink-0 items-center justify-center rounded-2xl text-xs font-bold',
                        inactive ? 'bg-ink-200 text-ink-600' : 'bg-leaf-50 text-brand-green-dark',
                      )}
                    >
                      {initialsOf(u.name)}
                    </span>
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="truncate font-semibold text-brand-black">{u.name}</span>
                        <Badge tone={roleName === 'super-admin' ? 'dark' : 'green'} className="px-2 py-0.5 text-[10px] capitalize">
                          {roleLabel}
                        </Badge>
                        {u.vip?.is_active && (
                          <Link to="/manage/admin/arbiter-pass" className="inline-flex">
                            <VipBadge size="xs" passNumber={u.vip.pass_number} />
                          </Link>
                        )}
                        {isSelf && <Badge tone="muted" className="px-2 py-0.5 text-[10px]">You</Badge>}
                        {inactive && <Badge tone="dark" className="px-2 py-0.5 text-[10px]">Deactivated</Badge>}
                      </div>
                      <p className="mt-0.5 truncate text-xs text-ink-500">{u.email}</p>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 sm:shrink-0">
                    <select
                      value={roleName}
                      disabled={!canEditRole || updatingRoleId === u.id}
                      aria-label={`Update role for ${u.name}`}
                      onChange={(e) => void handleUserRoleChange(u, e.target.value)}
                      className="h-9 flex-1 rounded-full border border-ink-200 bg-white px-3.5 text-xs font-semibold text-ink-800 disabled:cursor-not-allowed disabled:bg-ink-50 disabled:text-ink-400 sm:flex-none"
                    >
                      {roleOptions.map((r) => (
                        <option key={r.value} value={r.value}>{r.label}</option>
                      ))}
                    </select>
                    {inactive ? (
                      <Button size="sm" variant="outline" disabled={isSelf || isProtectedSuperAdmin} onClick={() => void handleToggleUser(u.id, true)}>
                        <UserCheck className="size-3.5" aria-hidden /> Reactivate
                      </Button>
                    ) : confirming ? (
                      <>
                        <Button size="sm" className="bg-red-600 text-white hover:bg-red-700" onClick={() => void handleToggleUser(u.id, false)}>
                          Confirm
                        </Button>
                        <Button size="sm" variant="outline" onClick={() => setConfirmDeactivateId(null)}>
                          Cancel
                        </Button>
                      </>
                    ) : (
                      <Button
                        size="sm"
                        variant="outline"
                        disabled={isSelf || isProtectedSuperAdmin}
                        onClick={() => setConfirmDeactivateId(u.id)}
                      >
                        <UserX className="size-3.5" aria-hidden /> Deactivate
                      </Button>
                    )}
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}
