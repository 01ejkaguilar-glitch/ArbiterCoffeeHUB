import { useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { CheckCircle2, Plus, Trash2, UserCheck, UserX } from 'lucide-react';
import { Seo } from '@/components/Seo';
import { OrderStatusBadge } from '@/components/orders/OrderStatus';
import { Button } from '@/components/ui/Button';
import { Field, Input, Select } from '@/components/ui/Field';
import { Badge, Skeleton } from '@/components/ui/primitives';
import { useAuth } from '@/context/AuthContext';
import { hasAnyRole } from '@/lib/auth';
import { useAdminContacts, useAdminInquiries, useAdminOrders, useAdminUsers } from '@/lib/manageQueries';
import { deleteData, errorMessage, patchData, postData, validationErrors } from '@/lib/api';
import { cn, formatDate, formatPrice } from '@/lib/utils';
import type { AdminUser, OrderStatus } from '@/types/api';

type Tab = 'users' | 'orders' | 'inbox';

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

export default function AdminOperationsPage() {
  const queryClient = useQueryClient();
  const { user: currentUser } = useAuth();
  const isSuperAdmin = hasAnyRole(currentUser, ['super-admin']);
  const assignableRoles = isSuperAdmin ? ROLE_OPTIONS : ROLE_OPTIONS.filter((r) => r.value !== 'super-admin');

  const [tab, setTab] = useState<Tab>('orders');
  const [userStatus, setUserStatus] = useState<'active' | 'inactive'>('active');
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [updatingRoleId, setUpdatingRoleId] = useState<number | null>(null);

  const { data: users = [], isLoading: loadingUsers } = useAdminUsers(userStatus);
  const { data: orders = [], isLoading: loadingOrders } = useAdminOrders();
  const { data: contacts = [] } = useAdminContacts();
  const { data: inquiries = [] } = useAdminInquiries();

  const [userForm, setUserForm] = useState({ name: '', email: '', password: '', role: 'customer' });

  const handleCreateUser = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setNotice(null);
    setBusy(true);
    try {
      await postData('/admin/users', userForm);
      setUserForm({ name: '', email: '', password: '', role: 'customer' });
      await queryClient.invalidateQueries({ queryKey: ['manage', 'admin', 'users'] });
    } catch (err) {
      setError(Object.values(validationErrors(err))[0] ?? errorMessage(err));
    } finally {
      setBusy(false);
    }
  };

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
      await queryClient.invalidateQueries({ queryKey: ['manage', 'admin', 'users'] });
    } catch (err) {
      setError(errorMessage(err));
    }
  };

  const handleOrderStatus = async (orderId: number, status: OrderStatus) => {
    setError(null);
    try {
      await patchData(`/admin/orders/${orderId}/status`, { status });
      await queryClient.invalidateQueries({ queryKey: ['manage', 'admin', 'orders'] });
    } catch (err) {
      setError(errorMessage(err));
    }
  };

  const handleDeleteInbox = async (endpoint: string, key: string) => {
    try {
      await deleteData(endpoint);
      await queryClient.invalidateQueries({ queryKey: ['manage', 'admin', key] });
    } catch (err) {
      setError(errorMessage(err));
    }
  };

  return (
    <div className="space-y-4 sm:space-y-6">
      <Seo title="Users, Orders & Inbox" path="/manage/admin/operations" />

      <h1 className="font-display text-xl font-bold sm:text-2xl lg:text-3xl">Users, Orders & Customer Inbox</h1>

      <div className="no-scrollbar flex gap-2 overflow-x-auto pb-1">
        {(
          [
            ['orders', `Orders (${orders.length})`],
            ['users', `Users (${users.length})`],
            ['inbox', `Inbox (${contacts.length + inquiries.length})`],
          ] as const
        ).map(([k, label]) => (
          <button
            key={k}
            type="button"
            onClick={() => setTab(k)}
            className={cn(
              'h-11 shrink-0 rounded-full px-5 text-sm font-semibold',
              tab === k ? 'bg-brand-green-dark text-white' : 'border border-ink-200 bg-white text-ink-700',
            )}
          >
            {label}
          </button>
        ))}
      </div>

      {notice && (
        <div role="status" className="flex items-center gap-2 rounded-2xl bg-leaf-50 px-4 py-3 text-sm font-medium text-brand-green-dark">
          <CheckCircle2 className="size-4 shrink-0" aria-hidden /> {notice}
        </div>
      )}
      {error && <div role="alert" className="rounded-2xl bg-red-50 px-4 py-3 text-sm text-red-700">{error}</div>}

      {tab === 'orders' && (
        loadingOrders ? (
          <Skeleton className="h-56 rounded-3xl" />
        ) : (
          <div className="space-y-3">
            {orders.map((o) => (
              <div key={o.id} className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-ink-100 bg-white p-5 shadow-soft">
                <div>
                  <div className="flex items-center gap-2">
                    <span className="font-display text-lg font-bold">{o.order_number}</span>
                    <OrderStatusBadge status={o.status} />
                    <Badge tone="muted" className="capitalize">{o.order_type}</Badge>
                  </div>
                  <p className="mt-1 text-xs text-ink-500">
                    {formatDate(o.created_at)} · <strong className="text-brand-green-dark">{formatPrice(o.total_amount)}</strong>
                  </p>
                </div>

                <select
                  value={o.status}
                  onChange={(e) => void handleOrderStatus(o.id, e.target.value as OrderStatus)}
                  aria-label={`Update status for ${o.order_number}`}
                  className="h-10 rounded-full border border-ink-200 bg-white px-4 text-xs font-semibold capitalize"
                >
                  {['pending', 'confirmed', 'preparing', 'ready', 'completed', 'cancelled'].map((s) => (
                    <option key={s} value={s}>{s}</option>
                  ))}
                </select>
              </div>
            ))}
          </div>
        )
      )}

      {tab === 'users' && (
        <div className="space-y-6">
          <form onSubmit={handleCreateUser} className="grid gap-4 rounded-3xl border border-ink-100 bg-white p-6 shadow-soft sm:grid-cols-5 sm:items-end">
            <Field label="Name" required>{(p) => <Input {...p} value={userForm.name} onChange={(e) => setUserForm((u) => ({ ...u, name: e.target.value }))} />}</Field>
            <Field label="Email" required>{(p) => <Input {...p} type="email" value={userForm.email} onChange={(e) => setUserForm((u) => ({ ...u, email: e.target.value }))} />}</Field>
            <Field label="Password (8+)" required>{(p) => <Input {...p} type="password" value={userForm.password} onChange={(e) => setUserForm((u) => ({ ...u, password: e.target.value }))} />}</Field>
            <Field label="Role" required>
              {(p) => (
                <Select {...p} value={userForm.role} onChange={(e) => setUserForm((u) => ({ ...u, role: e.target.value }))}>
                  {assignableRoles.map((r) => (
                    <option key={r.value} value={r.value}>{r.label}</option>
                  ))}
                </Select>
              )}
            </Field>
            <Button type="submit" loading={busy} className="h-12"><Plus className="size-4" /> Create</Button>
          </form>

          {loadingUsers ? (
            <Skeleton className="h-48 rounded-3xl" />
          ) : (
            <div className="space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2 pb-1">
                <div className="flex gap-2">
                  {(['active', 'inactive'] as const).map((s) => (
                    <button
                      key={s}
                      type="button"
                      onClick={() => setUserStatus(s)}
                      className={cn(
                        'rounded-full px-3.5 py-1.5 text-xs font-semibold transition-colors',
                        userStatus === s
                          ? 'bg-brand-black text-white'
                          : 'border border-ink-200 bg-white text-ink-600 hover:bg-ink-50',
                      )}
                    >
                      {s === 'active' ? 'Active Users' : 'Deactivated'}
                    </button>
                  ))}
                </div>
                <span className="text-xs text-ink-500">{users.length} showing</span>
              </div>
              {users.length === 0 ? (
                <p className="rounded-2xl border border-ink-100 bg-white p-6 text-center text-sm text-ink-500">
                  No {userStatus === 'inactive' ? 'deactivated' : 'active'} users found.
                </p>
              ) : (
                users.map((u) => {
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
                    <div key={u.id} className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-ink-100 bg-white p-4 shadow-soft">
                      <div>
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-semibold">{u.name}</span>
                          <Badge tone="green" className="capitalize">{roleLabel}</Badge>
                          {isSelf && <Badge tone="muted">You</Badge>}
                          {inactive && <Badge tone="dark">Deactivated</Badge>}
                        </div>
                        <p className="text-xs text-ink-500">{u.email}</p>
                      </div>
                      <div className="flex flex-wrap items-center gap-2">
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
                          {inactive ? <><UserCheck className="size-3.5" /> Reactivate</> : <><UserX className="size-3.5" /> Deactivate</>}
                        </Button>
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          )}
        </div>
      )}

      {tab === 'inbox' && (
        <div className="grid gap-6 lg:grid-cols-2">
          <section className="space-y-3 rounded-3xl border border-ink-100 bg-white p-6 shadow-soft">
            <h2 className="font-display text-xl font-bold">Contact Messages ({contacts.length})</h2>
            {contacts.map((c) => (
              <div key={c.id} className="rounded-2xl bg-ink-50 p-4 text-sm">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <p className="font-semibold">{c.name} <span className="text-xs font-normal text-ink-500">({c.email})</span></p>
                    <Badge tone="muted" className="mt-1 capitalize">{c.inquiry_type}</Badge>
                  </div>
                  <button type="button" onClick={() => void handleDeleteInbox(`/contacts/${c.id}`, 'contacts')} className="rounded p-1 text-ink-400 hover:text-red-600" aria-label="Delete message">
                    <Trash2 className="size-4" />
                  </button>
                </div>
                <p className="mt-2 text-ink-700">{c.message}</p>
              </div>
            ))}
          </section>

          <section className="space-y-3 rounded-3xl border border-ink-100 bg-white p-6 shadow-soft">
            <h2 className="font-display text-xl font-bold">Training & Express Inquiries ({inquiries.length})</h2>
            {inquiries.map((inq) => (
              <div key={inq.id} className="rounded-2xl bg-ink-50 p-4 text-sm">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <p className="font-semibold">{inq.full_name} <span className="text-xs font-normal text-ink-500">({inq.email})</span></p>
                    <Badge tone="green" className="mt-1 capitalize">{inq.type.replace('_', ' ')}</Badge>
                  </div>
                  <button type="button" onClick={() => void handleDeleteInbox(`/inquiries/${inq.id}`, 'inquiries')} className="rounded p-1 text-ink-400 hover:text-red-600" aria-label="Delete inquiry">
                    <Trash2 className="size-4" />
                  </button>
                </div>
                <p className="mt-2 text-xs text-ink-500">Phone: {inq.phone ?? '—'} · Submitted {formatDate(inq.created_at)}</p>
              </div>
            ))}
          </section>
        </div>
      )}
    </div>
  );
}
