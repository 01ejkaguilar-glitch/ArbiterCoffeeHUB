import { useEffect, useMemo, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { AlertTriangle, Plus, Search, Sliders, Trash2, X } from 'lucide-react';
import { Seo } from '@/components/Seo';
import { Button } from '@/components/ui/Button';
import { Field, Input, Select } from '@/components/ui/Field';
import { Badge, Skeleton } from '@/components/ui/primitives';
import { useInventoryItems, useInventoryLogs, useLowStockItems } from '@/lib/manageQueries';
import { deleteData, errorMessage, postData, validationErrors } from '@/lib/api';
import { cn, formatDate } from '@/lib/utils';
import type { InventoryItem, InventoryItemType } from '@/types/api';

const TYPES: InventoryItemType[] = ['bar', 'kitchen', 'baking', 'deli', 'packaging', 'cleaning', 'stationery'];

export default function InventoryPage() {
  const queryClient = useQueryClient();
  const { data: items = [], isLoading } = useInventoryItems();
  const { data: lowStock = [] } = useLowStockItems();
  const { data: logs = [] } = useInventoryLogs();

  const [tab, setTab] = useState<'items' | 'logs'>('items');
  const [search, setSearch] = useState('');
  const [typeFilter, setTypeFilter] = useState<string>('all');
  const [showAdd, setShowAdd] = useState(false);
  const [newItem, setNewItem] = useState({
    name: '',
    type: 'bar' as InventoryItemType,
    quantity: 10,
    unit: 'pcs',
    reorder_level: 5,
    source: 'Wet Market',
  });

  const [adjustItem, setAdjustItem] = useState<InventoryItem | null>(null);
  const [adjustType, setAdjustType] = useState<'restock' | 'usage' | 'wastage' | 'adjustment'>('restock');
  const [adjustQty, setAdjustQty] = useState(5);
  const [adjustNotes, setAdjustNotes] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!adjustItem) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setAdjustItem(null);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [adjustItem]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return items.filter((item) => {
      if (typeFilter !== 'all' && item.type !== typeFilter) return false;
      if (q && !item.name.toLowerCase().includes(q)) return false;
      return true;
    });
  }, [items, search, typeFilter]);

  const handleAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setBusy(true);
    try {
      await postData('/workforce/inventory', newItem);
      setShowAdd(false);
      setNewItem((n) => ({ ...n, name: '' }));
      await queryClient.invalidateQueries({ queryKey: ['manage', 'inventory'] });
    } catch (err) {
      const fields = validationErrors(err);
      setError(Object.values(fields)[0] ?? errorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  const handleAdjust = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!adjustItem) return;
    setError(null);
    setBusy(true);
    try {
      await postData(`/workforce/inventory/${adjustItem.id}/adjust`, {
        type: adjustType,
        quantity: adjustQty,
        notes: adjustNotes || undefined,
      });
      setAdjustItem(null);
      setAdjustNotes('');
      await queryClient.invalidateQueries({ queryKey: ['manage', 'inventory'] });
    } catch (err) {
      const fields = validationErrors(err);
      setError(Object.values(fields)[0] ?? errorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  const handleDelete = async (id: number) => {
    if (!window.confirm('Delete this inventory item?')) return;
    try {
      await deleteData(`/workforce/inventory/${id}`);
      await queryClient.invalidateQueries({ queryKey: ['manage', 'inventory'] });
    } catch (err) {
      setError(errorMessage(err));
    }
  };

  return (
    <div className="space-y-6">
      <Seo title="Inventory Management" path="/manage/workforce/inventory" />

      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <p className="eyebrow">Workforce Manager</p>
          <h1 className="font-display text-3xl font-bold">Inventory & Stock Alerts</h1>
        </div>
        <Button size="sm" onClick={() => setShowAdd((v) => !v)}>
          <Plus className="size-4" aria-hidden /> {showAdd ? 'Cancel' : 'Add Inventory Item'}
        </Button>
      </div>

      {lowStock.length > 0 && (
        <div className="flex items-start gap-3 rounded-3xl border border-amber-300 bg-amber-50 p-4 text-amber-950">
          <AlertTriangle className="mt-0.5 size-5 shrink-0 text-amber-600" aria-hidden />
          <div className="text-sm">
            <strong>{lowStock.length} low-stock item(s):</strong>{' '}
            {lowStock.map((i) => `${i.name} (${i.quantity} ${i.unit})`).join(', ')}
          </div>
        </div>
      )}

      {error && <div role="alert" className="rounded-2xl bg-red-50 px-4 py-3 text-sm text-red-700">{error}</div>}

      {showAdd && (
        <form onSubmit={handleAdd} className="space-y-4 rounded-3xl border border-ink-100 bg-white p-6 shadow-soft">
          <h2 className="font-display text-xl font-bold">New Inventory Item</h2>
          <div className="grid gap-4 sm:grid-cols-3">
            <Field label="Item Name" required>{(p) => <Input {...p} value={newItem.name} onChange={(e) => setNewItem((n) => ({ ...n, name: e.target.value }))} />}</Field>
            <Field label="Type" required>
              {(p) => (
                <Select {...p} value={newItem.type} onChange={(e) => setNewItem((n) => ({ ...n, type: e.target.value as InventoryItemType }))}>
                  {TYPES.map((t) => <option key={t} value={t} className="capitalize">{t}</option>)}
                </Select>
              )}
            </Field>
            <Field label="Unit" required>{(p) => <Input {...p} value={newItem.unit} onChange={(e) => setNewItem((n) => ({ ...n, unit: e.target.value }))} placeholder="kg, L, pcs" />}</Field>
            <Field label="Initial Quantity" required>{(p) => <Input {...p} type="number" min={0} step="0.1" value={newItem.quantity} onChange={(e) => setNewItem((n) => ({ ...n, quantity: Number(e.target.value) }))} />}</Field>
            <Field label="Reorder Level" required>{(p) => <Input {...p} type="number" min={0} step="0.1" value={newItem.reorder_level} onChange={(e) => setNewItem((n) => ({ ...n, reorder_level: Number(e.target.value) }))} />}</Field>
            <Field label="Source">
              {(p) => (
                <Select {...p} value={newItem.source} onChange={(e) => setNewItem((n) => ({ ...n, source: e.target.value }))}>
                  <option value="Wet Market">Wet Market</option>
                  <option value="Online">Online</option>
                </Select>
              )}
            </Field>
          </div>
          <Button type="submit" loading={busy}>Create Item</Button>
        </form>
      )}

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex gap-2">
          <button
            type="button"
            onClick={() => setTab('items')}
            className={cn('h-10 rounded-full px-5 text-sm font-semibold', tab === 'items' ? 'bg-brand-green-dark text-white' : 'bg-white text-ink-700')}
          >
            Stock Items ({items.length})
          </button>
          <button
            type="button"
            onClick={() => setTab('logs')}
            className={cn('h-10 rounded-full px-5 text-sm font-semibold', tab === 'logs' ? 'bg-brand-green-dark text-white' : 'bg-white text-ink-700')}
          >
            Activity Logs ({logs.length})
          </button>
        </div>

        {tab === 'items' && (
          <div className="flex flex-wrap items-center gap-2">
            <div className="relative">
              <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-ink-400" />
              <input
                type="search"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search items..."
                className="h-10 rounded-full border border-ink-200 bg-white pr-4 pl-9 text-sm"
              />
            </div>
            <select
              value={typeFilter}
              onChange={(e) => setTypeFilter(e.target.value)}
              className="h-10 rounded-full border border-ink-200 bg-white px-4 text-sm capitalize"
            >
              <option value="all">All Types</option>
              {TYPES.map((t) => <option key={t} value={t}>{t}</option>)}
            </select>
          </div>
        )}
      </div>

      {tab === 'items' ? (
        isLoading ? (
          <Skeleton className="h-56 rounded-3xl" />
        ) : (
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {filtered.map((item) => {
              const isLow = Number(item.quantity) <= Number(item.reorder_level);
              return (
                <article key={item.id} className="flex flex-col justify-between rounded-3xl border border-ink-100 bg-white p-5 shadow-soft">
                  <div>
                    <div className="flex items-start justify-between gap-2">
                      <Badge tone={isLow ? 'dark' : 'green'} className="capitalize">{item.type}</Badge>
                      <button type="button" onClick={() => void handleDelete(item.id)} aria-label={`Delete ${item.name}`} className="rounded-full p-1 text-ink-400 hover:text-red-600">
                        <Trash2 className="size-4" />
                      </button>
                    </div>
                    <h2 className="mt-3 font-display text-xl font-bold">{item.name}</h2>
                    <p className={cn('mt-2 text-2xl font-bold', isLow ? 'text-red-600' : 'text-brand-green-dark')}>
                      {item.quantity} <span className="text-sm font-normal text-ink-500">{item.unit}</span>
                    </p>
                    <p className="text-xs text-ink-500">Reorder at {item.reorder_level} {item.unit}</p>
                  </div>
                  <Button variant="outline" size="sm" className="mt-4" onClick={() => setAdjustItem(item)}>
                    <Sliders className="size-3.5" aria-hidden /> Adjust Stock
                  </Button>
                </article>
              );
            })}
          </div>
        )
      ) : (
        <div className="overflow-x-auto rounded-3xl border border-ink-100 bg-white shadow-soft">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-ink-100 bg-ink-50 text-xs uppercase text-ink-500">
              <tr>
                <th className="p-4">Item</th>
                <th className="p-4">Type</th>
                <th className="p-4">Qty</th>
                <th className="p-4">Notes</th>
                <th className="p-4">Date</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-ink-100">
              {logs.map((log) => (
                <tr key={log.id}>
                  <td className="p-4 font-semibold">{log.inventory_item?.name ?? `#${log.inventory_item_id}`}</td>
                  <td className="p-4"><Badge tone="muted" className="capitalize">{log.type}</Badge></td>
                  <td className="p-4 font-mono">{log.quantity}</td>
                  <td className="p-4 text-ink-500">{log.notes ?? '—'}</td>
                  <td className="p-4 text-xs text-ink-500">{formatDate(log.created_at)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {adjustItem && (
        <div role="dialog" aria-modal="true" aria-labelledby="adjust-stock-title" className="fixed inset-0 z-50 flex items-center justify-center bg-brand-black/60 p-4" onClick={() => setAdjustItem(null)}>
          <form onSubmit={handleAdjust} onClick={(e) => e.stopPropagation()} className="w-full max-w-md space-y-4 rounded-3xl bg-white p-6 shadow-2xl">
            <div className="flex items-center justify-between">
              <h2 id="adjust-stock-title" className="font-display text-xl font-bold">Adjust: {adjustItem.name}</h2>
              <button type="button" onClick={() => setAdjustItem(null)} aria-label="Close adjust dialog" className="rounded-full p-1 text-ink-500 hover:bg-ink-100"><X className="size-5" /></button>
            </div>
            <Field label="Adjustment Type">
              {(p) => (
                <Select {...p} value={adjustType} onChange={(e) => setAdjustType(e.target.value as typeof adjustType)}>
                  <option value="restock">Restock (+)</option>
                  <option value="usage">Usage (-)</option>
                  <option value="wastage">Wastage (-)</option>
                  <option value="adjustment">Set Exact Quantity</option>
                </Select>
              )}
            </Field>
            <Field label="Quantity" required>
              {(p) => <Input {...p} type="number" min={0} step="0.1" value={adjustQty} onChange={(e) => setAdjustQty(Number(e.target.value))} />}
            </Field>
            <Field label="Notes">
              {(p) => <Input {...p} value={adjustNotes} onChange={(e) => setAdjustNotes(e.target.value)} placeholder="Delivery note or count reason" />}
            </Field>
            <Button type="submit" loading={busy} className="w-full">Save Adjustment</Button>
          </form>
        </div>
      )}
    </div>
  );
}
