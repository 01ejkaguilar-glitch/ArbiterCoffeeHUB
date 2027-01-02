import { useMemo, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import {
  AlertTriangle,
  CheckCircle2,
  ChevronDown,
  History,
  Package,
  Plus,
  Search,
  Sliders,
  Trash2,
  X,
  XCircle,
} from 'lucide-react';
import { Seo } from '@/components/Seo';
import { Button } from '@/components/ui/Button';
import { Field, Input, Select } from '@/components/ui/Field';
import { Modal } from '@/components/ui/Modal';
import { ScrollStrip } from '@/components/ui/ScrollStrip';
import { Badge, Skeleton } from '@/components/ui/primitives';
import { useInventoryItems, useInventoryLogs, useLowStockItems } from '@/lib/manageQueries';
import { deleteData, errorMessage, postData, validationErrors } from '@/lib/api';
import { cn, formatDate } from '@/lib/utils';
import type { InventoryItem, InventoryItemType } from '@/types/api';

const TYPES: InventoryItemType[] = ['bar', 'kitchen', 'baking', 'deli', 'packaging', 'cleaning', 'stationery'];

const ADJUST_MODES: Array<{ id: 'restock' | 'usage' | 'wastage' | 'adjustment'; label: string }> = [
  { id: 'restock', label: 'Restock (+)' },
  { id: 'usage', label: 'Usage (−)' },
  { id: 'wastage', label: 'Wastage (−)' },
  { id: 'adjustment', label: 'Set Exact' },
];

export default function InventoryPage() {
  const queryClient = useQueryClient();
  const { data: items = [], isLoading } = useInventoryItems();
  const { data: lowStock = [] } = useLowStockItems();
  const { data: logs = [] } = useInventoryLogs();

  const [tab, setTab] = useState<'items' | 'logs'>('items');
  const [search, setSearch] = useState('');
  const [typeFilter, setTypeFilter] = useState<string>('all');
  const [stockFilter, setStockFilter] = useState<'all' | 'low' | 'out'>('all');
  const [showLowPreview, setShowLowPreview] = useState(false);
  const [showAdd, setShowAdd] = useState(false);
  const [confirmDeleteId, setConfirmDeleteId] = useState<number | null>(null);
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

  const outOfStockCount = useMemo(
    () => items.filter((i) => Number(i.quantity) <= 0).length,
    [items],
  );
  const lowOnlyCount = useMemo(
    () => items.filter((i) => Number(i.quantity) > 0 && Number(i.quantity) <= Number(i.reorder_level)).length,
    [items],
  );
  const healthyCount = Math.max(0, items.length - outOfStockCount - lowOnlyCount);
  const belowReorderCount = lowStock.length - lowStock.filter((i) => Number(i.quantity) <= 0).length;
  const lowOutCount = lowStock.filter((i) => Number(i.quantity) <= 0).length;

  const typeCounts = useMemo(() => {
    const map: Record<string, number> = {};
    for (const item of items) {
      map[item.type] = (map[item.type] ?? 0) + 1;
    }
    return map;
  }, [items]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return items.filter((item) => {
      const qty = Number(item.quantity);
      const reorder = Number(item.reorder_level);
      if (stockFilter === 'out' && qty > 0) return false;
      if (stockFilter === 'low' && qty > reorder) return false;
      if (typeFilter !== 'all' && item.type !== typeFilter) return false;
      if (q && !item.name.toLowerCase().includes(q)) return false;
      return true;
    });
  }, [items, stockFilter, search, typeFilter]);

  const projectedQty = useMemo(() => {
    if (!adjustItem) return 0;
    const cur = Number(adjustItem.quantity);
    if (adjustType === 'restock') return cur + adjustQty;
    if (adjustType === 'usage' || adjustType === 'wastage') return Math.max(0, cur - adjustQty);
    return adjustQty;
  }, [adjustItem, adjustType, adjustQty]);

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
    setError(null);
    try {
      await deleteData(`/workforce/inventory/${id}`);
      setConfirmDeleteId(null);
      await queryClient.invalidateQueries({ queryKey: ['manage', 'inventory'] });
    } catch (err) {
      setError(errorMessage(err));
    }
  };

  return (
    <div className="min-w-0 space-y-3 sm:space-y-5">
      <Seo title="Inventory Management" path="/manage/workforce/inventory" />

      {/* KPI Strip (clickable quick filters) */}
      <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4 sm:gap-3">
        {[
          {
            label: 'Total SKUs',
            val: items.length,
            Icon: Package,
            active: stockFilter === 'all',
            tone: 'text-brand-black',
            onClick: () => { setTab('items'); setStockFilter('all'); },
          },
          {
            label: 'Healthy',
            val: healthyCount,
            Icon: CheckCircle2,
            active: false,
            tone: 'text-brand-green-dark',
            onClick: () => { setTab('items'); setStockFilter('all'); },
          },
          {
            label: 'Low / Reorder',
            val: lowOnlyCount + outOfStockCount,
            Icon: AlertTriangle,
            active: stockFilter === 'low',
            tone: 'text-amber-700',
            onClick: () => { setTab('items'); setStockFilter((f) => (f === 'low' ? 'all' : 'low')); },
          },
          {
            label: 'Out of Stock',
            val: outOfStockCount,
            Icon: XCircle,
            active: stockFilter === 'out',
            tone: 'text-red-600',
            onClick: () => { setTab('items'); setStockFilter((f) => (f === 'out' ? 'all' : 'out')); },
          },
        ].map(({ label, val, Icon, active, tone, onClick }) => (
          <button
            key={label}
            type="button"
            onClick={onClick}
            className={cn(
              'rounded-2xl border bg-white p-3.5 text-left shadow-soft transition-all hover:border-brand-green/35 sm:p-4',
              active ? 'border-brand-green-dark ring-2 ring-brand-green-dark/15' : 'border-ink-100',
            )}
          >
            <div className="flex items-center justify-between gap-2 text-ink-500">
              <span className="text-[11px] font-semibold uppercase tracking-wider">{label}</span>
              <Icon className={cn('size-4', tone)} aria-hidden />
            </div>
            <p className={cn('mt-1 font-display text-2xl font-bold tabular-nums', tone)}>{val}</p>
          </button>
        ))}
      </div>

      {/* Low Stock Banner */}
      {lowStock.length > 0 && (
        <section
          aria-label="Low stock alert"
          className="min-w-0 rounded-2xl border border-amber-200 bg-amber-50/90 p-3 text-amber-950 shadow-xs sm:px-4"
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
                    {lowOutCount > 0 && `${lowOutCount} out of stock`}
                    {lowOutCount > 0 && belowReorderCount > 0 && ' · '}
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
                  setStockFilter((v) => (v === 'low' ? 'all' : 'low'));
                }}
                className={cn(
                  'inline-flex h-8 items-center rounded-full px-3 text-xs font-semibold transition-colors',
                  stockFilter === 'low'
                    ? 'bg-amber-900 text-white hover:bg-amber-950'
                    : 'border border-amber-300 bg-white text-amber-900 hover:bg-amber-100',
                )}
              >
                {stockFilter === 'low' ? 'Showing Low Stock' : 'Filter Low Stock'}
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
                <li key={item.id} className="flex min-w-0 items-center justify-between gap-2 px-3 py-2 text-xs sm:px-3.5">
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

      {error && (
        <div role="alert" className="rounded-2xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
          {error}
        </div>
      )}

      {/* Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="inline-flex rounded-full border border-ink-200 bg-ink-50 p-1">
          <button
            type="button"
            onClick={() => setTab('items')}
            className={cn(
              'inline-flex h-9 items-center gap-1.5 rounded-full px-4 text-xs font-semibold transition-colors sm:text-sm',
              tab === 'items' ? 'bg-brand-green-dark text-white shadow-xs' : 'text-ink-600 hover:text-brand-black',
            )}
          >
            <Package className="size-3.5" aria-hidden /> Stock ({items.length})
          </button>
          <button
            type="button"
            onClick={() => setTab('logs')}
            className={cn(
              'inline-flex h-9 items-center gap-1.5 rounded-full px-4 text-xs font-semibold transition-colors sm:text-sm',
              tab === 'logs' ? 'bg-brand-green-dark text-white shadow-xs' : 'text-ink-600 hover:text-brand-black',
            )}
          >
            <History className="size-3.5" aria-hidden /> Logs ({logs.length})
          </button>
        </div>

        <Button size="sm" onClick={() => { setError(null); setShowAdd(true); }}>
          <Plus className="size-4" aria-hidden /> Add Item
        </Button>
      </div>

      {tab === 'items' && (
        <div className="space-y-3">
          <div className="relative sm:max-w-sm">
            <Search className="pointer-events-none absolute top-1/2 left-3.5 size-4 -translate-y-1/2 text-ink-400" aria-hidden />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search stock items..."
              className="h-10 w-full rounded-full border border-ink-200 bg-white pr-8 pl-9 text-sm focus:border-brand-green-dark focus:outline-none"
            />
            {search && (
              <button
                type="button"
                aria-label="Clear search"
                onClick={() => setSearch('')}
                className="absolute top-1/2 right-2.5 -translate-y-1/2 rounded-full p-0.5 text-ink-400 hover:text-brand-black"
              >
                <X className="size-3.5" />
              </button>
            )}
          </div>

          <ScrollStrip fadeFrom="ink-50" contentClassName="pb-1">
            <button
              type="button"
              onClick={() => setTypeFilter('all')}
              className={cn(
                'shrink-0 rounded-full border px-3 py-1 text-xs font-semibold transition-colors',
                typeFilter === 'all'
                  ? 'border-brand-black bg-brand-black text-white'
                  : 'border-ink-200 bg-white text-ink-600 hover:bg-ink-50',
              )}
            >
              All ({items.length})
            </button>
            {TYPES.map((t) => (
              <button
                key={t}
                type="button"
                onClick={() => setTypeFilter(t)}
                className={cn(
                  'shrink-0 rounded-full border px-3 py-1 text-xs font-semibold capitalize transition-colors',
                  typeFilter === t
                    ? 'border-brand-black bg-brand-black text-white'
                    : 'border-ink-200 bg-white text-ink-600 hover:bg-ink-50',
                )}
              >
                {t} ({typeCounts[t] ?? 0})
              </button>
            ))}
          </ScrollStrip>
        </div>
      )}

      {tab === 'items' ? (
        isLoading ? (
          <div className="grid gap-2.5 sm:grid-cols-2 xl:grid-cols-3">
            {Array.from({ length: 6 }).map((_, i) => <Skeleton key={i} className="h-20 rounded-2xl" />)}
          </div>
        ) : filtered.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-ink-200 bg-white p-5 text-center text-xs text-ink-500 sm:p-8 sm:text-sm">
            No inventory items match the current filters.
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 sm:gap-2.5 xl:grid-cols-3">
            {filtered.map((item) => {
              const qty = Number(item.quantity);
              const reorder = Number(item.reorder_level);
              const isOut = qty <= 0;
              const isLow = qty <= reorder;
              const confirming = confirmDeleteId === item.id;
              return (
                <article
                  key={item.id}
                  className={cn(
                    'min-w-0 rounded-2xl border bg-white px-3.5 py-3 shadow-soft transition-colors',
                    isOut ? 'border-red-200 bg-red-50/20' : isLow ? 'border-amber-200' : 'border-ink-100',
                  )}
                >
                  <div className="flex items-baseline justify-between gap-2">
                    <h2 className="truncate text-sm font-bold text-brand-black" title={item.name}>
                      {item.name}
                    </h2>
                    <p
                      className={cn(
                        'shrink-0 text-sm font-bold tabular-nums',
                        isOut ? 'text-red-600' : isLow ? 'text-amber-700' : 'text-brand-green-dark',
                      )}
                    >
                      {item.quantity} <span className="text-[11px] font-normal text-ink-500">{item.unit}</span>
                    </p>
                  </div>

                  {confirming ? (
                    <div className="mt-2 flex items-center justify-between gap-2 rounded-xl bg-red-50 px-2.5 py-1.5 text-xs">
                      <span className="font-semibold text-red-800">Delete item?</span>
                      <div className="flex gap-1.5">
                        <button type="button" onClick={() => setConfirmDeleteId(null)} className="rounded-md bg-white px-2 py-0.5 font-semibold text-ink-700">No</button>
                        <button type="button" onClick={() => void handleDelete(item.id)} className="rounded-md bg-red-600 px-2 py-0.5 font-semibold text-white">Delete</button>
                      </div>
                    </div>
                  ) : (
                    <div className="mt-2 flex items-center justify-between gap-2">
                      <div className="flex min-w-0 items-center gap-1.5">
                        <Badge tone={isOut ? 'dark' : isLow ? 'muted' : 'green'} className="shrink-0 px-2 py-0.5 text-[10px] capitalize">
                          {item.type}
                        </Badge>
                        <span className="truncate text-[11px] text-ink-500 tabular-nums">
                          Min {item.reorder_level} {item.unit}
                        </span>
                      </div>

                      <div className="flex shrink-0 items-center gap-1">
                        <button
                          type="button"
                          onClick={() => {
                            setAdjustType('restock');
                            setAdjustQty(5);
                            setAdjustItem(item);
                          }}
                          className="inline-flex h-7 items-center gap-1 rounded-full border border-brand-green/30 bg-leaf-50 px-2.5 text-[11px] font-semibold text-brand-green-dark transition-colors hover:bg-leaf-100"
                        >
                          <Sliders className="size-3" aria-hidden /> Adjust
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteId(item.id)}
                          aria-label={`Delete ${item.name}`}
                          className="rounded-full p-1.5 text-ink-400 transition-colors hover:bg-red-50 hover:text-red-600"
                        >
                          <Trash2 className="size-3.5" aria-hidden />
                        </button>
                      </div>
                    </div>
                  )}
                </article>
              );
            })}
          </div>
        )
      ) : logs.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-ink-200 bg-white p-5 text-center text-xs text-ink-500 sm:p-8 sm:text-sm">
          No inventory adjustments recorded yet.
        </div>
      ) : (
        <>
          {/* Mobile Card List */}
          <div className="space-y-2.5 md:hidden">
            {logs.map((log) => (
              <div key={log.id} className="rounded-2xl border border-ink-100 bg-white p-3.5 shadow-soft">
                <div className="flex items-start justify-between gap-2">
                  <p className="font-semibold text-brand-black">
                    {log.inventory_item?.name ?? `#${log.inventory_item_id}`}
                  </p>
                  <Badge tone="muted" className="shrink-0 capitalize">{log.type}</Badge>
                </div>
                <div className="mt-2 flex items-center justify-between text-xs text-ink-500">
                  <span className="font-mono font-bold text-brand-black tabular-nums">Qty: {log.quantity}</span>
                  <span>{formatDate(log.created_at)}</span>
                </div>
                {log.notes && <p className="mt-1.5 text-xs text-ink-600">{log.notes}</p>}
              </div>
            ))}
          </div>

          {/* Desktop & Tablet Compact Table */}
          <div className="hidden overflow-hidden rounded-3xl border border-ink-100 bg-white shadow-soft md:block">
            <table className="w-full table-fixed text-left text-xs">
              <thead className="border-b border-ink-100 bg-ink-50 text-[10px] font-bold tracking-wider uppercase text-ink-500">
                <tr>
                  <th className="w-[26%] px-3 py-2.5">Item</th>
                  <th className="w-[14%] px-3 py-2.5">Type</th>
                  <th className="w-[12%] px-3 py-2.5">Qty</th>
                  <th className="w-[30%] px-3 py-2.5">Notes</th>
                  <th className="w-[18%] px-3 py-2.5">Date</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-ink-100">
                {logs.map((log) => {
                  const itemName = log.inventory_item?.name ?? `#${log.inventory_item_id}`;
                  return (
                    <tr key={log.id}>
                      <td className="min-w-0 px-3 py-2.5">
                        <p className="truncate font-semibold text-brand-black" title={itemName}>{itemName}</p>
                      </td>
                      <td className="px-3 py-2.5"><Badge tone="muted" className="capitalize">{log.type}</Badge></td>
                      <td className="px-3 py-2.5 font-mono tabular-nums">{log.quantity}</td>
                      <td className="min-w-0 px-3 py-2.5 text-ink-500">
                        <p className="truncate" title={log.notes ?? ''}>{log.notes ?? '—'}</p>
                      </td>
                      <td className="px-3 py-2.5 text-[11px] text-ink-500 tabular-nums">{formatDate(log.created_at)}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </>
      )}

      {/* Add Inventory Item Modal */}
      <Modal
        open={showAdd}
        onClose={() => { setShowAdd(false); setError(null); }}
        title="New Inventory Item"
        busy={busy}
        asForm
        onSubmit={handleAdd}
        maxWidthClass="sm:max-w-lg"
        footer={
          <>
            <Button type="button" variant="ghost" size="sm" disabled={busy} onClick={() => setShowAdd(false)} className="h-8 px-3 text-xs">
              Cancel
            </Button>
            <Button type="submit" size="sm" loading={busy} className="h-9 px-4 text-xs sm:text-sm">
              <Plus className="size-4" aria-hidden /> Create Item
            </Button>
          </>
        }
      >
        {error && (
          <div role="alert" className="rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700 sm:text-sm">
            {error}
          </div>
        )}
        <div className="grid grid-cols-2 gap-2.5">
          <Field label="Item Name" required className="col-span-2 space-y-1">
            {(p) => <Input {...p} required value={newItem.name} onChange={(e) => setNewItem((n) => ({ ...n, name: e.target.value }))} className="h-9 px-3 py-1.5 text-sm sm:h-10" />}
          </Field>
          <Field label="Type" required className="space-y-1">
            {(p) => (
              <Select {...p} value={newItem.type} onChange={(e) => setNewItem((n) => ({ ...n, type: e.target.value as InventoryItemType }))} className="h-9 px-3 py-1.5 pr-8 text-sm sm:h-10">
                {TYPES.map((t) => <option key={t} value={t} className="capitalize">{t}</option>)}
              </Select>
            )}
          </Field>
          <Field label="Unit" required className="space-y-1">
            {(p) => <Input {...p} required value={newItem.unit} onChange={(e) => setNewItem((n) => ({ ...n, unit: e.target.value }))} placeholder="kg, L, pcs" className="h-9 px-3 py-1.5 text-sm sm:h-10" />}
          </Field>
          <Field label="Initial Quantity" required className="space-y-1">
            {(p) => <Input {...p} required type="number" min={0} step="0.1" value={newItem.quantity} onChange={(e) => setNewItem((n) => ({ ...n, quantity: Number(e.target.value) }))} className="h-9 px-3 py-1.5 text-sm sm:h-10" />}
          </Field>
          <Field label="Reorder Level" required className="space-y-1">
            {(p) => <Input {...p} required type="number" min={0} step="0.1" value={newItem.reorder_level} onChange={(e) => setNewItem((n) => ({ ...n, reorder_level: Number(e.target.value) }))} className="h-9 px-3 py-1.5 text-sm sm:h-10" />}
          </Field>
          <Field label="Source" className="col-span-2 space-y-1">
            {(p) => (
              <Select {...p} value={newItem.source} onChange={(e) => setNewItem((n) => ({ ...n, source: e.target.value }))} className="h-9 px-3 py-1.5 pr-8 text-sm sm:h-10">
                <option value="Wet Market">Wet Market</option>
                <option value="Online">Online</option>
              </Select>
            )}
          </Field>
        </div>
      </Modal>

      {/* Adjust Stock Modal */}
      <Modal
        open={adjustItem !== null}
        onClose={() => setAdjustItem(null)}
        title={adjustItem?.name ?? 'Adjust Stock'}
        subtitle="Stock Adjustment"
        busy={busy}
        asForm
        onSubmit={handleAdjust}
        maxWidthClass="sm:max-w-md"
        footer={
          <>
            <Button type="button" variant="ghost" size="sm" disabled={busy} onClick={() => setAdjustItem(null)} className="h-8 px-3 text-xs">
              Cancel
            </Button>
            <Button type="submit" size="sm" loading={busy} className="h-9 px-4 text-xs sm:text-sm">
              Save Adjustment
            </Button>
          </>
        }
      >
        {adjustItem && (
          <>
            <div className="flex items-center justify-between rounded-2xl bg-ink-50 px-4 py-3 text-sm">
              <div>
                <p className="text-[11px] text-ink-500">Current</p>
                <p className="font-bold tabular-nums">{adjustItem.quantity} {adjustItem.unit}</p>
              </div>
              <span className="text-ink-400">→</span>
              <div className="text-right">
                <p className="text-[11px] text-ink-500">Projected</p>
                <p className={cn('font-bold tabular-nums', projectedQty <= Number(adjustItem.reorder_level) ? 'text-amber-700' : 'text-brand-green-dark')}>
                  {Number(projectedQty.toFixed(2))} {adjustItem.unit}
                </p>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2">
              {ADJUST_MODES.map((m) => (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => setAdjustType(m.id)}
                  className={cn(
                    'h-9 rounded-xl border text-xs font-semibold transition-colors sm:h-10',
                    adjustType === m.id
                      ? 'border-brand-green-dark bg-brand-green-dark text-white'
                      : 'border-ink-200 bg-white text-ink-700 hover:bg-leaf-50',
                  )}
                >
                  {m.label}
                </button>
              ))}
            </div>

            <div className="space-y-2">
              <Field label={`Quantity (${adjustItem.unit})`} required className="space-y-1">
                {(p) => (
                  <Input
                    {...p}
                    type="number"
                    min={0}
                    step="0.1"
                    value={adjustQty}
                    onChange={(e) => setAdjustQty(Number(e.target.value))}
                    className="h-9 px-3 py-1.5 text-sm sm:h-10"
                  />
                )}
              </Field>
              <div className="flex flex-wrap gap-1.5">
                {[1, 5, 10, 20].map((preset) => (
                  <button
                    key={preset}
                    type="button"
                    onClick={() => setAdjustQty(preset)}
                    className="rounded-full border border-ink-200 bg-ink-50 px-3 py-1 text-xs font-semibold text-ink-700 hover:border-brand-green-dark hover:bg-leaf-50"
                  >
                    {preset}
                  </button>
                ))}
              </div>
            </div>

            <Field label="Notes" className="space-y-1">
              {(p) => (
                <Input
                  {...p}
                  value={adjustNotes}
                  onChange={(e) => setAdjustNotes(e.target.value)}
                  placeholder="Delivery note or count reason"
                  className="h-9 px-3 py-1.5 text-sm sm:h-10"
                />
              )}
            </Field>
          </>
        )}
      </Modal>
    </div>
  );
}
