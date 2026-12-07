import { useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { Plus, Trash2 } from 'lucide-react';
import { Seo } from '@/components/Seo';
import { Button } from '@/components/ui/Button';
import { Field, Input, Select, Textarea } from '@/components/ui/Field';
import { Badge, Skeleton } from '@/components/ui/primitives';
import {
  useAdminAnnouncements,
  useAdminBeans,
  useAdminCategories,
  useAdminProducts,
} from '@/lib/manageQueries';
import { deleteData, errorMessage, postData, putData, validationErrors } from '@/lib/api';
import { cn, formatPrice } from '@/lib/utils';

type Tab = 'products' | 'categories' | 'beans' | 'announcements';

export default function AdminCatalogPage() {
  const queryClient = useQueryClient();
  const [tab, setTab] = useState<Tab>('products');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const { data: products = [], isLoading: loadingProducts } = useAdminProducts();
  const { data: categories = [] } = useAdminCategories();
  const { data: beans = [] } = useAdminBeans();
  const { data: announcements = [] } = useAdminAnnouncements();

  const [prodForm, setProdForm] = useState({ name: '', description: '', price: 150, category_id: '', stock_quantity: 50 });
  const [catForm, setCatForm] = useState({ name: '', description: '', sort_order: 0 });
  const [beanForm, setBeanForm] = useState({ name: '', origin_country: 'Philippines', region: '', tasting_notes: '', stock_quantity: 20, is_featured: false });
  const [annForm, setAnnForm] = useState({ title: '', content: '', category: 'promo' as 'promo' | 'event' | 'news' | 'update', is_published: true });

  const handleCreateProduct = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setBusy(true);
    try {
      await postData('/products', {
        ...prodForm,
        category_id: Number(prodForm.category_id),
        is_available: true,
      });
      setProdForm((f) => ({ ...f, name: '', description: '' }));
      await queryClient.invalidateQueries({ queryKey: ['manage', 'admin', 'products'] });
      await queryClient.invalidateQueries({ queryKey: ['products'] });
    } catch (err) {
      const fields = validationErrors(err);
      setError(Object.values(fields)[0] ?? errorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  const toggleProductAvailability = async (id: number, current: boolean | number) => {
    setError(null);
    try {
      await putData(`/products/${id}`, { is_available: !current });
      await queryClient.invalidateQueries({ queryKey: ['manage', 'admin', 'products'] });
    } catch (err) {
      setError(errorMessage(err));
    }
  };

  const handleDelete = async (endpoint: string, keys: string[][]) => {
    if (!window.confirm('Delete this record?')) return;
    setError(null);
    try {
      await deleteData(endpoint);
      for (const key of keys) {
        await queryClient.invalidateQueries({ queryKey: key });
      }
    } catch (err) {
      setError(errorMessage(err));
    }
  };

  const handleCreateCategory = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setBusy(true);
    try {
      await postData('/categories', { ...catForm, is_active: true });
      setCatForm({ name: '', description: '', sort_order: 0 });
      await queryClient.invalidateQueries({ queryKey: ['manage', 'admin', 'categories'] });
      await queryClient.invalidateQueries({ queryKey: ['categories'] });
    } catch (err) {
      setError(Object.values(validationErrors(err))[0] ?? errorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  const handleCreateBean = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setBusy(true);
    try {
      await postData('/admin/coffee-beans', beanForm);
      setBeanForm((b) => ({ ...b, name: '', region: '', tasting_notes: '' }));
      await queryClient.invalidateQueries({ queryKey: ['manage', 'admin', 'beans'] });
    } catch (err) {
      setError(Object.values(validationErrors(err))[0] ?? errorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  const handleCreateAnnouncement = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setBusy(true);
    try {
      await postData('/announcements', {
        ...annForm,
        published_at: new Date().toISOString(),
      });
      setAnnForm({ title: '', content: '', category: 'promo', is_published: true });
      await queryClient.invalidateQueries({ queryKey: ['manage', 'admin', 'announcements'] });
    } catch (err) {
      setError(Object.values(validationErrors(err))[0] ?? errorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-6">
      <Seo title="Admin Catalog CRUD" path="/manage/admin/catalog" />

      <div>
        <p className="eyebrow">Admin Console</p>
        <h1 className="font-display text-3xl font-bold">Menu, Beans & Announcements</h1>
      </div>

      <div className="no-scrollbar flex gap-2 overflow-x-auto pb-1">
        {(
          [
            ['products', `Products (${products.length})`],
            ['categories', `Categories (${categories.length})`],
            ['beans', `Coffee Beans (${beans.length})`],
            ['announcements', `Announcements (${announcements.length})`],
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

      {tab === 'products' && (
        <div className="space-y-6">
          <form onSubmit={handleCreateProduct} className="space-y-4 rounded-3xl border border-ink-100 bg-white p-6 shadow-soft">
            <h2 className="font-display text-xl font-bold">Add Product</h2>
            <div className="grid gap-4 sm:grid-cols-4">
              <Field label="Name" required>{(p) => <Input {...p} value={prodForm.name} onChange={(e) => setProdForm((f) => ({ ...f, name: e.target.value }))} />}</Field>
              <Field label="Category" required>
                {(p) => (
                  <Select {...p} value={prodForm.category_id} onChange={(e) => setProdForm((f) => ({ ...f, category_id: e.target.value }))}>
                    <option value="">Select category...</option>
                    {categories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
                  </Select>
                )}
              </Field>
              <Field label="Price (₱)" required>{(p) => <Input {...p} type="number" min={0} step="0.01" value={prodForm.price} onChange={(e) => setProdForm((f) => ({ ...f, price: Number(e.target.value) }))} />}</Field>
              <Field label="Stock">{(p) => <Input {...p} type="number" min={0} value={prodForm.stock_quantity} onChange={(e) => setProdForm((f) => ({ ...f, stock_quantity: Number(e.target.value) }))} />}</Field>
            </div>
            <Field label="Description" required>{(p) => <Input {...p} value={prodForm.description} onChange={(e) => setProdForm((f) => ({ ...f, description: e.target.value }))} />}</Field>
            <Button type="submit" size="sm" loading={busy}><Plus className="size-4" /> Create Product</Button>
          </form>

          {loadingProducts ? (
            <Skeleton className="h-48 rounded-3xl" />
          ) : (
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {products.map((p) => (
                <article key={p.id} className="flex flex-col justify-between rounded-3xl border border-ink-100 bg-white p-5 shadow-soft">
                  <div>
                    <div className="flex items-start justify-between gap-2">
                      <Badge tone="muted">{p.category?.name ?? 'Uncategorized'}</Badge>
                      <button type="button" onClick={() => void handleDelete(`/products/${p.id}`, [['manage', 'admin', 'products']])} aria-label="Delete product" className="rounded-full p-1 text-ink-400 hover:text-red-600">
                        <Trash2 className="size-4" />
                      </button>
                    </div>
                    <h3 className="mt-2 font-display text-lg font-bold">{p.name}</h3>
                    <p className="mt-1 font-bold text-brand-green-dark">{formatPrice(p.price)}</p>
                  </div>
                  <Button
                    variant={p.is_available ? 'outline' : 'secondary'}
                    size="sm"
                    className="mt-4"
                    onClick={() => void toggleProductAvailability(p.id, p.is_available)}
                  >
                    {p.is_available ? 'Available (Click to Pause)' : 'Sold Out (Click to Enable)'}
                  </Button>
                </article>
              ))}
            </div>
          )}
        </div>
      )}

      {tab === 'categories' && (
        <div className="space-y-6">
          <form onSubmit={handleCreateCategory} className="grid gap-4 rounded-3xl border border-ink-100 bg-white p-6 shadow-soft sm:grid-cols-4 sm:items-end">
            <Field label="Name" required>{(p) => <Input {...p} value={catForm.name} onChange={(e) => setCatForm((f) => ({ ...f, name: e.target.value }))} />}</Field>
            <Field label="Description">{(p) => <Input {...p} value={catForm.description} onChange={(e) => setCatForm((f) => ({ ...f, description: e.target.value }))} />}</Field>
            <Field label="Sort Order">{(p) => <Input {...p} type="number" value={catForm.sort_order} onChange={(e) => setCatForm((f) => ({ ...f, sort_order: Number(e.target.value) }))} />}</Field>
            <Button type="submit" loading={busy} className="h-12">Add Category</Button>
          </form>

          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {categories.map((c) => (
              <div key={c.id} className="flex items-center justify-between rounded-2xl border border-ink-100 bg-white p-4 shadow-soft">
                <div>
                  <p className="font-display text-lg font-bold">{c.name}</p>
                  <p className="text-xs text-ink-500">{c.description ?? 'Active category'}</p>
                </div>
                <button type="button" onClick={() => void handleDelete(`/categories/${c.id}`, [['manage', 'admin', 'categories']])} className="rounded-full p-2 text-ink-400 hover:text-red-600" aria-label="Delete category">
                  <Trash2 className="size-4" />
                </button>
              </div>
            ))}
          </div>
        </div>
      )}

      {tab === 'beans' && (
        <div className="space-y-6">
          <form onSubmit={handleCreateBean} className="space-y-4 rounded-3xl border border-ink-100 bg-white p-6 shadow-soft">
            <div className="grid gap-4 sm:grid-cols-4">
              <Field label="Bean Name" required>{(p) => <Input {...p} value={beanForm.name} onChange={(e) => setBeanForm((b) => ({ ...b, name: e.target.value }))} />}</Field>
              <Field label="Origin Country" required>{(p) => <Input {...p} value={beanForm.origin_country} onChange={(e) => setBeanForm((b) => ({ ...b, origin_country: e.target.value }))} />}</Field>
              <Field label="Region">{(p) => <Input {...p} value={beanForm.region} onChange={(e) => setBeanForm((b) => ({ ...b, region: e.target.value }))} />}</Field>
              <Field label="Stock">{(p) => <Input {...p} type="number" min={0} value={beanForm.stock_quantity} onChange={(e) => setBeanForm((b) => ({ ...b, stock_quantity: Number(e.target.value) }))} />}</Field>
            </div>
            <Field label="Tasting Notes">{(p) => <Input {...p} value={beanForm.tasting_notes} onChange={(e) => setBeanForm((b) => ({ ...b, tasting_notes: e.target.value }))} placeholder="Dark chocolate, caramel, citrus" />}</Field>
            <Button type="submit" size="sm" loading={busy}>Add Coffee Bean</Button>
          </form>

          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {beans.map((b) => (
              <div key={b.id} className="flex items-start justify-between rounded-2xl border border-ink-100 bg-white p-4 shadow-soft">
                <div>
                  <p className="font-display text-lg font-bold">{b.name}</p>
                  <p className="text-xs text-brand-green">{[b.region, b.origin_country].filter(Boolean).join(', ')}</p>
                  <p className="mt-1 text-xs text-ink-500">Stock: {b.stock_quantity ?? 0}</p>
                </div>
                <button type="button" onClick={() => void handleDelete(`/admin/coffee-beans/${b.id}`, [['manage', 'admin', 'beans']])} className="rounded-full p-2 text-ink-400 hover:text-red-600" aria-label="Delete bean">
                  <Trash2 className="size-4" />
                </button>
              </div>
            ))}
          </div>
        </div>
      )}

      {tab === 'announcements' && (
        <div className="space-y-6">
          <form onSubmit={handleCreateAnnouncement} className="space-y-4 rounded-3xl border border-ink-100 bg-white p-6 shadow-soft">
            <div className="grid gap-4 sm:grid-cols-3">
              <Field label="Title" required className="sm:col-span-2">{(p) => <Input {...p} value={annForm.title} onChange={(e) => setAnnForm((a) => ({ ...a, title: e.target.value }))} />}</Field>
              <Field label="Category">
                {(p) => (
                  <Select {...p} value={annForm.category} onChange={(e) => setAnnForm((a) => ({ ...a, category: e.target.value as typeof annForm.category }))}>
                    <option value="promo">Promo</option>
                    <option value="event">Event</option>
                    <option value="news">News</option>
                    <option value="update">Update</option>
                  </Select>
                )}
              </Field>
            </div>
            <Field label="Content" required>{(p) => <Textarea {...p} value={annForm.content} onChange={(e) => setAnnForm((a) => ({ ...a, content: e.target.value }))} className="min-h-24" />}</Field>
            <Button type="submit" size="sm" loading={busy}>Publish Announcement</Button>
          </form>

          <div className="space-y-3">
            {announcements.map((a) => (
              <div key={a.id} className="flex items-start justify-between gap-4 rounded-2xl border border-ink-100 bg-white p-5 shadow-soft">
                <div>
                  <Badge tone="green" className="capitalize">{a.category}</Badge>
                  <h3 className="mt-2 font-display text-lg font-bold">{a.title}</h3>
                  <p className="mt-1 text-sm text-ink-500">{a.content}</p>
                </div>
                <button type="button" onClick={() => void handleDelete(`/announcements/${a.id}`, [['manage', 'admin', 'announcements']])} className="rounded-full p-2 text-ink-400 hover:text-red-600" aria-label="Delete announcement">
                  <Trash2 className="size-4" />
                </button>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
