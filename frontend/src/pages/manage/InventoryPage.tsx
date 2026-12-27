import { useEffect, useMemo, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { AlertTriangle, ChevronDown, Plus, Search, Sliders, Trash2, X } from 'lucide-react';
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
  const [lowStockOnly, setLowStockOnly] = useState(false);
  const [showLowPreview, setShowLowPreview] = useState(false);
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

  const outOfStockCount = useMemo(
    () => lowStock.filter((i) => Number(i.quantity) <= 0).length,
    [lowStock],
  );
  const belowReorderCount = lowStock.length - outOfStockCount;

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return items.filter((item) => {
      if (lowStockOnly && Number(item.quantity) > Number(item.reorder_level)) return false;
      if (typeFilter !== 'all' && item.type !== typeFilter) return false;
      if (q && !item.name.toLowerCase().includes(q)) return false;
      return true;
    });
  }, [items, lowStockOnly, search, typeFilter]);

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
    <div className="min-w-0 space-y-4 sm:space-y-6">
      <Seo title="Inventory Management" path="/manage/workforce/inventory" />

      <div className="flex justify-end">
        <Button size="sm" onClick={() => setShowAdd((v) => !v)}>
          <Plus className="size-4" aria-hidden /> {showAdd ? 'Cancel' : 'Add Inventory Item'}
        </Button>
      </div>

      {lowStock.length > 0 && (
        <section
          aria-label="Low stock alert"
          className="min-w-0 rounded-2xl border border-amber-200 bg-amber-50/90 p-3.5 text-amber-950 shadow-xs sm:px-4"
        >
          <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex min-w-0 items-start gap-2.5 sm:items-center">
              <span className="flex size-8 shrink-0 items-center justify-center rounded-xl bg-amber-100 text-amber-700">
                <AlertTriangle className="size-4" aria-hidden />
              </span>
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-sm">
                  <strong className="font-semibold text-amber-950">
                    {lowStock.length} low-stock item{lowStock.length === 1 ? '' : 's'}
                  </strong>
                  <span className="inline-flex items-center rounded-full bg-amber-200/70 px-2 py-0.5 text-[11px] font-semibold text-amber-900">
                    {outOfStockCount > 0 && `${outOfStockCount} out of stock`}
                    {outOfStockCount > 0 && belowReorderCount > 0 && ' · '}
                    {belowReorderCount > 0 && `${belowReorderCount} below reorder`}
                  </span>
                </div>
                <p className="mt-0.5 truncate text-xs text-amber-800">
                  {lowStock.slice(0, 3).map((i) => i.name).join(', ')}
                  {lowStock.length > 3 ? ` +${lowStock.length - 3} more` : ''}
                </p>
              </div>
            </div>

            <div className="flex shrink-0 flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  setTab('items');
                  setLowStockOnly((v) => !v);
                }}
                className={cn(
                  'inline-flex h-8 items-center rounded-full px-3 text-xs font-semibold transition-colors',
                  lowStockOnly
                    ? 'bg-amber-900 text-white hover:bg-amber-950'
                    : 'border border-amber-300 bg-white text-amber-900 hover:bg-amber-100',
                )}
              >
                {lowStockOnly ? 'Showing Low Stock' : 'Filter Low Stock'}
              </button>
              <button
                type="button"
                onClick={() => setShowLowPreview((v) => !v)}
                aria-expanded={showLowPreview}
                className="inline-flex h-8 items-center gap-1 rounded-full border border-amber-300 bg-white px-3 text-xs font-semibold text-amber-900 transition-colors hover:bg-amber-100"
              >
                Quick List
                <ChevronDown
                  className={cn('size-3.5 transition-transform', showLowPreview && 'rotate-180')}
                  aria-hidden
                />
              </button>
            </div>
          </div>

          {showLowPreview && (
            <ul className="mt-3 max-h-56 divide-y divide-ink-100 overflow-y-auto rounded-xl border border-amber-200/80 bg-white/90">
              {lowStock.map((item) => (
                <li
                  key={item.id}
                  className="flex min-w-0 items-center justify-between gap-2 px-3 py-2 text-xs sm:px-3.5"
                >
                  <div className="min-w-0">
                    <p className="truncate font-semibold text-brand-black">{item.name}</p>
                    <p className="text-[11px] tabular-nums text-ink-500">
                      <span className={cn('font-semibold', Number(item.quantity) <= 0 ? 'text-red-600' : 'text-amber-700')}>
                        {item.quantity} {item.unit}
                      </span>{' '}
                      / {item.reorder_level} {item.unit} reorder
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setAdjustType('restock');
                      setAdjustItem(item);
                    }}
                    className="shrink-0 rounded-full border border-brand-green/30 bg-leaf-50 px-2.5 py-1 text-[11px] font-semibold text-brand-green-dark hover:bg-leaf-100"
                  >
                    Restock
                  </button>
                </li>
              ))}
            </ul>
          )}
        </section>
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
          <div className="flex w-full flex-wrap items-center gap-2 sm:w-auto">
            <div className="relative flex-1 sm:flex-none">
              <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-ink-400" />
              <input
                type="search"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search items..."
                className="h-10 w-full rounded-full border border-ink-200 bg-white pr-4 pl-9 text-sm sm:w-auto"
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
        ) : filtered.length === 0 ? (
          <p className="rounded-2xl border border-dashed border-ink-200 bg-white p-8 text-center text-sm text-ink-500">
            No inventory items match the current filters.
          </p>
        ) : (
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 sm:gap-2.5 xl:grid-cols-3">
            {filtered.map((item) => {
              const isLow = Number(item.quantity) <= Number(item.reorder_level);
              return (
                <article
                  key={item.id}
                  className={cn(
                    'min-w-0 rounded-2xl border bg-white px-3.5 py-2.5 shadow-soft transition-colors',
                    isLow ? 'border-red-100' : 'border-ink-100',
                  )}
                >
                  <div className="flex items-baseline justify-between gap-2">
                    <h2 className="truncate text-sm font-bold text-brand-black" title={item.name}>
                      {item.name}
                    </h2>
                    <p
                      className={cn(
                        'shrink-0 text-sm font-bold tabular-nums',
                        isLow ? 'text-red-600' : 'text-brand-green-dark',
                      )}
                    >
                      {item.quantity} <span className="text-[11px] font-normal text-ink-500">{item.unit}</span>
                    </p>
                  </div>

                  <div className="mt-1.5 flex items-center justify-between gap-2">
                    <div className="flex min-w-0 items-center gap-1.5">
                      <Badge tone={isLow ? 'dark' : 'green'} className="shrink-0 px-2 py-0.5 text-[10px] capitalize">
                        {item.type}
                      </Badge>
                      <span className="truncate text-[11px] text-ink-500">
                        Min {item.reorder_level} {item.unit}
                      </span>
                    </div>

                    <div className="flex shrink-0 items-center gap-1">
                      <button
                        type="button"
                        onClick={() => setAdjustItem(item)}
                        className="inline-flex h-7 items-center gap-1 rounded-full border border-brand-green/30 bg-leaf-50 px-2.5 text-[11px] font-semibold text-brand-green-dark transition-colors hover:bg-leaf-100"
                      >
                        <Sliders className="size-3" aria-hidden /> Adjust
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleDelete(item.id)}
                        aria-label={`Delete ${item.name}`}
                        className="rounded-full p-1.5 text-ink-400 transition-colors hover:bg-red-50 hover:text-red-600"
                      >
                        <Trash2 className="size-3.5" aria-hidden />
                      </button>
                    </div>
                  </div>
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
