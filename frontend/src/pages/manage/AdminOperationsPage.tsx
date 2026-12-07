import { useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { Plus, Trash2, UserCheck, UserX } from 'lucide-react';
import { Seo } from '@/components/Seo';
import { OrderStatusBadge } from '@/components/orders/OrderStatus';
import { Button } from '@/components/ui/Button';
import { Field, Input, Select } from '@/components/ui/Field';
import { Badge, Skeleton } from '@/components/ui/primitives';
import { useAdminContacts, useAdminInquiries, useAdminOrders, useAdminUsers } from '@/lib/manageQueries';
import { deleteData, errorMessage, patchData, postData, validationErrors } from '@/lib/api';
import { cn, formatDate, formatPrice } from '@/lib/utils';
import type { OrderStatus } from '@/types/api';

type Tab = 'users' | 'orders' | 'inbox';

export default function AdminOperationsPage() {
  const queryClient = useQueryClient();
  const [tab, setTab] = useState<Tab>('orders');
  const [userStatus, setUserStatus] = useState<'active' | 'inactive'>('active');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const { data: users = [], isLoading: loadingUsers } = useAdminUsers(userStatus);
  const { data: orders = [], isLoading: loadingOrders } = useAdminOrders();
  const { data: contacts = [] } = useAdminContacts();
  const { data: inquiries = [] } = useAdminInquiries();

  const [userForm, setUserForm] = useState({ name: '', email: '', password: '', role: 'customer' });

  const handleCreateUser = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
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

  const handleToggleUser = async (id: number, isDeactivated: boolean) => {
    setError(null);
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
    <div className="space-y-6">
      <Seo title="Users, Orders & Inbox" path="/manage/admin/operations" />

      <div>
        <p className="eyebrow">Admin Console</p>
        <h1 className="font-display text-3xl font-bold">Users, Orders & Customer Inbox</h1>
      </div>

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
                  <option value="customer">Customer</option>
                  <option value="barista">Barista</option>
                  <option value="kitchen-staff">Kitchen Staff</option>
                  <option value="workforce-manager">Workforce Manager</option>
                  <option value="admin">Admin</option>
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
                  return (
                    <div key={u.id} className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-ink-100 bg-white p-4 shadow-soft">
                      <div>
                        <div className="flex items-center gap-2">
                          <span className="font-semibold">{u.name}</span>
                          <Badge tone="green" className="capitalize">{roleName}</Badge>
                          {inactive && <Badge tone="dark">Deactivated</Badge>}
                        </div>
                        <p className="text-xs text-ink-500">{u.email}</p>
                      </div>
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => void handleToggleUser(u.id, inactive)}
                      >
                        {inactive ? <><UserCheck className="size-3.5" /> Reactivate</> : <><UserX className="size-3.5" /> Deactivate</>}
                      </Button>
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
