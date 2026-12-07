import { useState } from 'react';
import { MapPin, Plus, Star, Trash2 } from 'lucide-react';
import { Seo } from '@/components/Seo';
import { Button } from '@/components/ui/Button';
import { Field, Input, Select } from '@/components/ui/Field';
import { Badge, EmptyState, Skeleton } from '@/components/ui/primitives';
import { useAddressMutations, useAddresses } from '@/lib/customerQueries';
import { errorMessage, validationErrors } from '@/lib/api';

export default function AddressesPage() {
  const { data: addresses = [], isLoading } = useAddresses();
  const { create, update, remove } = useAddressMutations();

  const [showForm, setShowForm] = useState(false);
  const [form, setForm] = useState({
    type: 'home' as 'home' | 'work' | 'other',
    street: '',
    city: 'Bongabong',
    province: 'Oriental Mindoro',
    postal_code: '5211',
    is_default: false,
  });
  const [error, setError] = useState<string | null>(null);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!form.street.trim()) {
      setError('Street / Barangay is required.');
      return;
    }
    try {
      await create.mutateAsync(form);
      setShowForm(false);
      setForm((f) => ({ ...f, street: '', is_default: false }));
    } catch (err) {
      const fields = validationErrors(err);
      setError(Object.values(fields)[0] ?? errorMessage(err));
    }
  };

  return (
    <div className="space-y-6">
      <Seo title="Saved Addresses" path="/account/addresses" />

      <div className="rounded-3xl border border-ink-100 bg-white p-6 shadow-soft">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="font-display text-2xl font-bold">Delivery Addresses</h2>
            <p className="mt-1 text-sm text-ink-500">Manage your Bongabong delivery locations.</p>
          </div>
          <Button size="sm" onClick={() => setShowForm((v) => !v)}>
            <Plus className="size-4" aria-hidden /> {showForm ? 'Cancel' : 'Add Address'}
          </Button>
        </div>

        {showForm && (
          <form onSubmit={handleCreate} className="mt-6 space-y-4 rounded-2xl border border-ink-100 bg-ink-50 p-5">
            {error && <div role="alert" className="rounded-xl bg-red-50 px-3.5 py-2.5 text-sm text-red-700">{error}</div>}
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="Address Type">
                {(p) => (
                  <Select {...p} value={form.type} onChange={(e) => setForm((f) => ({ ...f, type: e.target.value as 'home' | 'work' | 'other' }))}>
                    <option value="home">Home</option>
                    <option value="work">Work</option>
                    <option value="other">Other</option>
                  </Select>
                )}
              </Field>
              <Field label="Street / Barangay" required>
                {(p) => <Input {...p} value={form.street} onChange={(e) => setForm((f) => ({ ...f, street: e.target.value }))} placeholder="146 Bagong Bayan 2" />}
              </Field>
            </div>
            <div className="grid gap-4 sm:grid-cols-3">
              <Field label="Municipality / City" required>
                {(p) => <Input {...p} value={form.city} onChange={(e) => setForm((f) => ({ ...f, city: e.target.value }))} />}
              </Field>
              <Field label="Province" required>
                {(p) => <Input {...p} value={form.province} onChange={(e) => setForm((f) => ({ ...f, province: e.target.value }))} />}
              </Field>
              <Field label="Postal Code" required>
                {(p) => <Input {...p} value={form.postal_code} onChange={(e) => setForm((f) => ({ ...f, postal_code: e.target.value }))} />}
              </Field>
            </div>
            <label className="inline-flex items-center gap-2 text-sm font-medium text-ink-700">
              <input
                type="checkbox"
                checked={form.is_default}
                onChange={(e) => setForm((f) => ({ ...f, is_default: e.target.checked }))}
                className="size-4 accent-brand-green-dark"
              />
              Set as default address
            </label>
            <div>
              <Button type="submit" loading={create.isPending}>Save Address</Button>
            </div>
          </form>
        )}

        <div className="mt-6">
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
            />
          ) : (
            <div className="space-y-3">
              {addresses.map((addr) => (
                <div key={addr.id} className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-ink-100 p-4">
                  <div className="flex items-start gap-3">
                    <MapPin className="mt-0.5 size-5 shrink-0 text-brand-green-dark" aria-hidden />
                    <div>
                      <div className="flex items-center gap-2">
                        <Badge tone="muted" className="capitalize">{addr.type}</Badge>
                        {addr.is_default && <Badge tone="green">Default</Badge>}
                      </div>
                      <p className="mt-1.5 font-medium text-brand-black">
                        {addr.street}, {addr.city}, {addr.postal_code} {addr.province}
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center gap-2">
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
                    <button
                      type="button"
                      aria-label="Delete address"
                      disabled={remove.isPending}
                      onClick={() => remove.mutate(addr.id)}
                      className="flex size-9 items-center justify-center rounded-full border border-ink-200 text-ink-500 hover:border-red-300 hover:bg-red-50 hover:text-red-600"
                    >
                      <Trash2 className="size-4" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
