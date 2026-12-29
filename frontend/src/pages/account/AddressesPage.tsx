import { useState } from 'react';
import { Briefcase, Home, MapPin, Pencil, Plus, Star, Trash2 } from 'lucide-react';
import { Seo } from '@/components/Seo';
import { Button } from '@/components/ui/Button';
import { Field, Input } from '@/components/ui/Field';
import { Modal } from '@/components/ui/Modal';
import { Badge, EmptyState, Skeleton } from '@/components/ui/primitives';
import { useAddressMutations, useAddresses } from '@/lib/customerQueries';
import { errorMessage, validationErrors } from '@/lib/api';
import { cn } from '@/lib/utils';
import type { Address } from '@/types/api';

const ADDRESS_TYPES: Array<{ id: 'home' | 'work' | 'other'; label: string; Icon: typeof Home }> = [
  { id: 'home', label: 'Home', Icon: Home },
  { id: 'work', label: 'Work', Icon: Briefcase },
  { id: 'other', label: 'Other', Icon: MapPin },
];

const EMPTY_FORM = {
  type: 'home' as 'home' | 'work' | 'other',
  street: '',
  city: 'Bongabong',
  province: 'Oriental Mindoro',
  postal_code: '5211',
  is_default: false,
};

export default function AddressesPage() {
  const { data: addresses = [], isLoading } = useAddresses();
  const { create, update, remove } = useAddressMutations();

  const [showForm, setShowForm] = useState(false);
  const [editingId, setEditingId] = useState<number | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<number | null>(null);
  const [form, setForm] = useState(EMPTY_FORM);
  const [error, setError] = useState<string | null>(null);

  const openCreate = () => {
    setEditingId(null);
    setForm(EMPTY_FORM);
    setError(null);
    setShowForm(true);
  };

  const openEdit = (addr: Address) => {
    setEditingId(addr.id);
    setForm({
      type: addr.type,
      street: addr.street,
      city: addr.city,
      province: addr.province,
      postal_code: addr.postal_code,
      is_default: Boolean(addr.is_default),
    });
    setError(null);
    setShowForm(true);
  };

  const closeForm = () => {
    setShowForm(false);
    setEditingId(null);
    setError(null);
    setForm(EMPTY_FORM);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!form.street.trim()) {
      setError('Street / Barangay is required.');
      return;
    }
    try {
      if (editingId !== null) {
        await update.mutateAsync({ id: editingId, ...form, street: form.street.trim() });
      } else {
        await create.mutateAsync({ ...form, street: form.street.trim() });
      }
      closeForm();
    } catch (err) {
      const fields = validationErrors(err);
      setError(Object.values(fields)[0] ?? errorMessage(err));
    }
  };

  const isSaving = create.isPending || update.isPending;

  return (
    <div className="space-y-3.5 sm:space-y-6">
      <Seo title="Saved Addresses" path="/account/addresses" />

      <div className="rounded-2xl border border-ink-100 bg-white p-3.5 shadow-soft sm:rounded-3xl sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-2.5 sm:gap-3">
          <div>
            <div className="flex items-center gap-2">
              <h2 className="font-display text-lg font-bold sm:text-2xl">Delivery Addresses</h2>
              {addresses.length > 0 && (
                <Badge tone="muted" className="tabular-nums">
                  {addresses.length}
                </Badge>
              )}
            </div>
            <p className="mt-0.5 text-xs text-ink-500 sm:mt-1 sm:text-sm">Manage your Bongabong delivery locations for faster checkout.</p>
          </div>
          <Button size="sm" onClick={openCreate}>
            <Plus className="size-4" aria-hidden /> Add Address
          </Button>
        </div>

        <div className="mt-4 sm:mt-6">
          {isLoading ? (
            <div className="space-y-3">
              <Skeleton className="h-24 rounded-2xl" />
              <Skeleton className="h-24 rounded-2xl" />
            </div>
          ) : addresses.length === 0 ? (
            <EmptyState
              icon={<MapPin className="size-6" />}
              title="No saved addresses"
              description="Add your home or office address for faster delivery checkout."
              action={
                !showForm ? (
                  <Button size="sm" onClick={openCreate}>
                    <Plus className="size-4" aria-hidden /> Add First Address
                  </Button>
                ) : undefined
              }
            />
          ) : (
            <div className="grid gap-3 md:grid-cols-2">
              {addresses.map((addr) => {
                const meta = ADDRESS_TYPES.find((t) => t.id === addr.type) ?? ADDRESS_TYPES[2];
                const Icon = meta.Icon;
                const confirming = confirmDeleteId === addr.id;

                return (
                  <article
                    key={addr.id}
                    className={cn(
                      'flex flex-col justify-between gap-4 rounded-2xl border p-4 transition-colors',
                      addr.is_default ? 'border-brand-green/35 bg-leaf-50/45' : 'border-ink-100 bg-white',
                    )}
                  >
                    <div className="flex items-start gap-3">
                      <span
                        className={cn(
                          'flex size-10 shrink-0 items-center justify-center rounded-xl',
                          addr.is_default ? 'bg-brand-green-dark text-white' : 'bg-ink-100 text-ink-600',
                        )}
                      >
                        <Icon className="size-4" aria-hidden />
                      </span>
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <Badge tone="muted" className="capitalize">
                            {addr.type}
                          </Badge>
                          {addr.is_default && (
                            <Badge tone="green">
                              <Star className="size-3 fill-current" aria-hidden /> Default
                            </Badge>
                          )}
                        </div>
                        <p className="mt-2 text-sm font-semibold leading-snug text-brand-black">
                          {addr.street}
                        </p>
                        <p className="mt-0.5 text-xs text-ink-500">
                          {addr.city}, {addr.province} {addr.postal_code}
                        </p>
                      </div>
                    </div>

                    {confirming ? (
                      <div className="flex items-center justify-between gap-2 rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-xs">
                        <span className="font-medium text-red-800">Delete address?</span>
                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteId(null)}
                            className="rounded-lg bg-white px-2.5 py-1 font-semibold text-ink-700 hover:bg-ink-100"
                          >
                            Cancel
                          </button>
                          <button
                            type="button"
                            disabled={remove.isPending}
                            onClick={() => {
                              remove.mutate(addr.id);
                              setConfirmDeleteId(null);
                            }}
                            className="rounded-lg bg-red-600 px-2.5 py-1 font-semibold text-white hover:bg-red-700"
                          >
                            Delete
                          </button>
                        </div>
                      </div>
                    ) : (
                      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-ink-100 pt-3">
                        <div>
                          {!addr.is_default && (
                            <Button
                              variant="outline"
                              size="sm"
                              loading={update.isPending}
                              onClick={() => update.mutate({ id: addr.id, is_default: true })}
                            >
                              <Star className="size-3.5" aria-hidden /> Set Default
                            </Button>
                          )}
                        </div>
                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            aria-label="Edit address"
                            onClick={() => openEdit(addr)}
                            className="flex size-9 items-center justify-center rounded-full border border-ink-200 text-ink-500 transition-colors hover:border-brand-green-dark hover:bg-leaf-50 hover:text-brand-green-dark"
                          >
                            <Pencil className="size-3.5" />
                          </button>
                          <button
                            type="button"
                            aria-label="Delete address"
                            disabled={remove.isPending}
                            onClick={() => setConfirmDeleteId(addr.id)}
                            className="flex size-9 items-center justify-center rounded-full border border-ink-200 text-ink-500 transition-colors hover:border-red-300 hover:bg-red-50 hover:text-red-600"
                          >
                            <Trash2 className="size-3.5" />
                          </button>
                        </div>
                      </div>
                    )}
                  </article>
                );
              })}
            </div>
          )}
        </div>
      </div>

      <Modal
        open={showForm}
        onClose={closeForm}
        title={editingId !== null ? 'Edit Address' : 'New Delivery Address'}
        busy={isSaving}
        asForm
        onSubmit={handleSubmit}
        maxWidthClass="sm:max-w-lg"
        footer={
          <>
            <Button type="button" variant="ghost" size="sm" onClick={closeForm} disabled={isSaving}>
              Cancel
            </Button>
            <Button type="submit" size="sm" loading={isSaving}>
              {editingId !== null ? 'Update Address' : 'Save Address'}
            </Button>
          </>
        }
      >
        {error && (
          <div role="alert" className="rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700 sm:text-sm">
            {error}
          </div>
        )}

        <div>
          <p className="mb-1.5 text-[11px] font-semibold uppercase tracking-wider text-ink-500">Address Label</p>
          <div className="grid grid-cols-3 gap-2">
            {ADDRESS_TYPES.map(({ id, label, Icon }) => (
              <button
                key={id}
                type="button"
                onClick={() => setForm((f) => ({ ...f, type: id }))}
                className={cn(
                  'inline-flex h-9 items-center justify-center gap-1.5 rounded-xl border text-xs font-semibold transition-colors sm:h-10 sm:text-sm',
                  form.type === id
                    ? 'border-brand-green-dark bg-brand-green-dark text-white'
                    : 'border-ink-200 bg-white text-ink-700 hover:bg-leaf-50',
                )}
              >
                <Icon className="size-3.5 sm:size-4" aria-hidden />
                {label}
              </button>
            ))}
          </div>
        </div>

        <Field label="Street / Barangay" required>
          {(p) => (
            <Input
              {...p}
              required
              value={form.street}
              onChange={(e) => setForm((f) => ({ ...f, street: e.target.value }))}
              placeholder="146 Bagong Bayan 2"
            />
          )}
        </Field>

        <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3">
          <Field label="Municipality / City" required className="col-span-2 sm:col-span-1">
            {(p) => <Input {...p} required value={form.city} onChange={(e) => setForm((f) => ({ ...f, city: e.target.value }))} />}
          </Field>
          <Field label="Province" required>
            {(p) => <Input {...p} required value={form.province} onChange={(e) => setForm((f) => ({ ...f, province: e.target.value }))} />}
          </Field>
          <Field label="Postal Code" required>
            {(p) => <Input {...p} required value={form.postal_code} onChange={(e) => setForm((f) => ({ ...f, postal_code: e.target.value }))} />}
          </Field>
        </div>

        <label className="inline-flex cursor-pointer items-center gap-2 text-xs font-medium text-ink-700 sm:text-sm">
          <input
            type="checkbox"
            checked={form.is_default}
            onChange={(e) => setForm((f) => ({ ...f, is_default: e.target.checked }))}
            className="size-4 rounded accent-brand-green-dark"
          />
          Set as default delivery address
        </label>
      </Modal>
    </div>
  );
}
