import { useEffect, useMemo, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import {
  Banknote,
  CheckCircle2,
  CreditCard,
  Gift,
  History,
  Minus,
  PauseCircle,
  Play,
  Plus,
  QrCode,
  Search,
  ShoppingBag,
  Smartphone,
  Store,
  X,
  XCircle,
} from 'lucide-react';
import { Seo } from '@/components/Seo';
import { Button } from '@/components/ui/Button';
import { Badge, Skeleton } from '@/components/ui/primitives';
import { POS_QUEUE_EVENT } from '@/components/layout/StaffLayout';
import { usePosDailySummary, usePosHeldOrders, usePosProducts, usePosTransactions } from '@/lib/staffQueries';
import { enqueuePosOrder, flushPosQueue, readPosQueue } from '@/lib/posOfflineQueue';
import { errorMessage, getData, postData } from '@/lib/api';
import { cn, formatPrice } from '@/lib/utils';
import type {
  LoyaltyLookupResult,
  PosDiscountType,
  PosOrderPayload,
  PosOrderReceipt,
  PosProduct,
  ResumedHeldOrder,
} from '@/types/api';

interface TicketItem {
  product_id: number;
  name: string;
  price: number;
  quantity: number;
  special_instructions?: string;
}

const DISCOUNTS: Record<PosDiscountType, { label: string; percent: number }> = {
  senior: { label: 'Senior (20%)', percent: 20 },
  pwd: { label: 'PWD (20%)', percent: 20 },
  employee: { label: 'Staff (15%)', percent: 15 },
  promo: { label: 'Promo (10%)', percent: 10 },
};

export default function PosPage() {
  const queryClient = useQueryClient();
  const { data: categories = [], isLoading } = usePosProducts();
  const { data: heldOrders = [] } = usePosHeldOrders();
  const { data: summary } = usePosDailySummary();
  const { data: transactions = [] } = usePosTransactions();

  const [selectedCat, setSelectedCat] = useState<number | 'all'>('all');
  const [search, setSearch] = useState('');
  const [ticket, setTicket] = useState<TicketItem[]>([]);
  const [orderType, setOrderType] = useState<'dine-in' | 'take-out'>('dine-in');
  const [customerName, setCustomerName] = useState('');
  const [discountType, setDiscountType] = useState<PosDiscountType | 'none'>('none');
  const [paymentMethod, setPaymentMethod] = useState<'cash' | 'gcash' | 'card'>('cash');
  const [amountTendered, setAmountTendered] = useState('');
  const [referenceNumber, setReferenceNumber] = useState('');
  const [notes, setNotes] = useState('');
  const [loyaltyQuery, setLoyaltyQuery] = useState('');
  const [attachedLoyalty, setAttachedLoyalty] = useState<LoyaltyLookupResult | null>(null);
  const [loyaltyLoading, setLoyaltyLoading] = useState(false);
  const [loyaltyMsg, setLoyaltyMsg] = useState<string | null>(null);

  const [modal, setModal] = useState<'none' | 'held' | 'history'>('none');
  const [receipt, setReceipt] = useState<PosOrderReceipt | null>(null);
  const [offlineBanner, setOfflineBanner] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [queuedCount, setQueuedCount] = useState(() => readPosQueue().length);

  useEffect(() => {
    const syncListener = () => setQueuedCount(readPosQueue().length);
    window.addEventListener(POS_QUEUE_EVENT, syncListener);
    return () => window.removeEventListener(POS_QUEUE_EVENT, syncListener);
  }, []);

  useEffect(() => {
    if (!receipt && modal === 'none') return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (receipt) setReceipt(null);
        else setModal('none');
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [receipt, modal]);

  const visibleProducts = useMemo(() => {
    const base =
      selectedCat === 'all'
        ? categories.flatMap((c) => c.products)
        : categories.find((c) => c.id === selectedCat)?.products ?? [];
    const q = search.trim().toLowerCase();
    return q ? base.filter((p) => p.name.toLowerCase().includes(q)) : base;
  }, [categories, selectedCat, search]);

  const subtotal = useMemo(() => ticket.reduce((s, i) => s + i.price * i.quantity, 0), [ticket]);
  const discountPercent = discountType === 'none' ? 0 : DISCOUNTS[discountType].percent;
  const discountAmount = Math.round(subtotal * (discountPercent / 100) * 100) / 100;
  const total = Math.max(0, subtotal - discountAmount);
  const tenderedNum = Number.parseFloat(amountTendered) || 0;
  const changeDue = paymentMethod === 'cash' && tenderedNum > total ? tenderedNum - total : 0;

  const addToTicket = (p: PosProduct) => {
    setError(null);
    setTicket((prev) => {
      const idx = prev.findIndex((i) => i.product_id === p.id);
      if (idx >= 0) {
        return prev.map((item, i) => (i === idx ? { ...item, quantity: item.quantity + 1 } : item));
      }
      return [...prev, { product_id: p.id, name: p.name, price: p.price, quantity: 1 }];
    });
  };

  const updateQty = (productId: number, delta: number) => {
    setTicket((prev) =>
      prev
        .map((i) => (i.product_id === productId ? { ...i, quantity: i.quantity + delta } : i))
        .filter((i) => i.quantity > 0),
    );
  };

  const resetTicket = () => {
    setTicket([]);
    setCustomerName('');
    setDiscountType('none');
    setAmountTendered('');
    setReferenceNumber('');
    setNotes('');
    setLoyaltyQuery('');
    setAttachedLoyalty(null);
    setLoyaltyMsg(null);
  };

  const handleLoyaltyLookup = async () => {
    const q = loyaltyQuery.trim();
    if (!q) return;
    setError(null);
    setLoyaltyMsg(null);
    setLoyaltyLoading(true);
    try {
      const result = await getData<LoyaltyLookupResult>('/barista/pos/loyalty/lookup', { q });
      setAttachedLoyalty(result);
      if (!customerName.trim()) {
        setCustomerName(result.customer.name);
      }
      setLoyaltyQuery(result.card.card_number);
    } catch (err) {
      setAttachedLoyalty(null);
      setError(errorMessage(err, 'Loyalty card not found.'));
    } finally {
      setLoyaltyLoading(false);
    }
  };

  const handleLoyaltyClaim = async (cardId: number, rewardType: 'starter' | 'coffee') => {
    setError(null);
    setLoyaltyMsg(null);
    setLoyaltyLoading(true);
    try {
      const res = await postData<{ title: string; claim_code: string }>('/barista/pos/loyalty/claim', {
        card_id: cardId,
        reward_type: rewardType,
      });
      setLoyaltyMsg(`Claimed ${res.data.title} (${res.data.claim_code}).`);
      const refreshed = await getData<LoyaltyLookupResult>('/barista/pos/loyalty/lookup', {
        q: attachedLoyalty?.card.card_number ?? loyaltyQuery.trim(),
      });
      setAttachedLoyalty(refreshed);
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setLoyaltyLoading(false);
    }
  };

  const buildPayload = (): PosOrderPayload => ({
    items: ticket.map((i) => ({
      product_id: i.product_id,
      quantity: i.quantity,
      ...(i.special_instructions ? { special_instructions: i.special_instructions } : {}),
    })),
    order_type: orderType,
    payment_method: paymentMethod,
    ...(paymentMethod === 'cash' && tenderedNum > 0 ? { amount_tendered: tenderedNum } : {}),
    ...(paymentMethod !== 'cash' && referenceNumber.trim() ? { reference_number: referenceNumber.trim() } : {}),
    ...(customerName.trim() ? { customer_name: customerName.trim() } : {}),
    ...(attachedLoyalty ? { loyalty_card_number: attachedLoyalty.card.card_number } : {}),
    ...(discountType !== 'none'
      ? { discount_type: discountType, discount_percent: DISCOUNTS[discountType].percent }
      : {}),
    ...(notes.trim() ? { notes: notes.trim() } : {}),
  });

  const handleCharge = async () => {
    if (ticket.length === 0) return;
    setError(null);
    setOfflineBanner(null);

    const payload = buildPayload();

    if (!navigator.onLine) {
      enqueuePosOrder(payload, total);
      setQueuedCount(readPosQueue().length);
      window.dispatchEvent(new Event(POS_QUEUE_EVENT));
      setOfflineBanner(`Saved offline (${formatPrice(total)}). Will sync automatically once connected.`);
      resetTicket();
      return;
    }

    setSubmitting(true);
    try {
      const res = await postData<PosOrderReceipt>('/barista/pos/orders', payload);
      setReceipt(res.data);
      resetTicket();
      void queryClient.invalidateQueries({ queryKey: ['staff', 'pos'] });
      void queryClient.invalidateQueries({ queryKey: ['staff', 'barista'] });
    } catch (err) {
      // Network failure -> queue offline rather than losing the sale
      if (errorMessage(err).includes('offline')) {
        enqueuePosOrder(payload, total);
        setQueuedCount(readPosQueue().length);
        window.dispatchEvent(new Event(POS_QUEUE_EVENT));
        setOfflineBanner(`Connection lost — order saved to offline queue (${formatPrice(total)}).`);
        resetTicket();
      } else {
        setError(errorMessage(err));
      }
    } finally {
      setSubmitting(false);
    }
  };

  const handleHold = async () => {
    if (ticket.length === 0) return;
    setError(null);
    setSubmitting(true);
    try {
      await postData('/barista/pos/orders/hold', {
        items: ticket.map((i) => ({ product_id: i.product_id, quantity: i.quantity })),
        order_type: orderType,
        ...(customerName.trim() ? { customer_name: customerName.trim() } : {}),
        ...(notes.trim() ? { notes: notes.trim() } : {}),
      });
      resetTicket();
      void queryClient.invalidateQueries({ queryKey: ['staff', 'pos', 'held'] });
      void queryClient.invalidateQueries({ queryKey: ['staff', 'pos', 'summary'] });
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setSubmitting(false);
    }
  };

  const handleResumeHeld = async (heldId: number) => {
    setError(null);
    try {
      const res = await postData<ResumedHeldOrder>(`/barista/pos/orders/held/${heldId}/resume`, {});
      const d = res.data;
      setOrderType(d.order_type);
      setCustomerName(d.customer_name ?? '');
      setTicket(
        d.items.map((i) => ({
          product_id: i.product_id,
          name: i.product_name,
          price: i.price,
          quantity: i.quantity,
          special_instructions: i.special_instructions ?? undefined,
        })),
      );
      setModal('none');
      void queryClient.invalidateQueries({ queryKey: ['staff', 'pos', 'held'] });
    } catch (err) {
      setError(errorMessage(err));
    }
  };

  const handleVoid = async (orderId: number) => {
    const reason = window.prompt('Enter reason for voiding this order:');
    if (!reason?.trim()) return;
    try {
      await postData(`/barista/pos/orders/${orderId}/void`, { reason: reason.trim() });
      void queryClient.invalidateQueries({ queryKey: ['staff', 'pos'] });
    } catch (err) {
      setError(errorMessage(err));
    }
  };

  const handleManualSync = async () => {
    setSubmitting(true);
    try {
      const result = await flushPosQueue((payload) => postData('/barista/pos/orders', payload));
      setQueuedCount(readPosQueue().length);
      window.dispatchEvent(new Event(POS_QUEUE_EVENT));
      if (result.synced > 0) {
        setOfflineBanner(`Synced ${result.synced} offline POS order(s).`);
        void queryClient.invalidateQueries({ queryKey: ['staff', 'pos'] });
      }
      if (result.errors.length > 0) {
        setError(result.errors[0]);
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="container-page py-4 lg:py-6">
      <Seo title="Point of Sale (POS)" path="/staff/pos" />

      {offlineBanner && (
        <div role="status" className="mb-4 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-amber-400/30 bg-amber-500/15 px-4 py-3 text-sm text-amber-200">
          <span>{offlineBanner}</span>
          {queuedCount > 0 && navigator.onLine && (
            <Button size="sm" onClick={() => void handleManualSync()} loading={submitting}>
              Sync Now ({queuedCount})
            </Button>
          )}
        </div>
      )}

      {error && (
        <div role="alert" className="mb-4 rounded-2xl bg-red-500/20 px-4 py-3 text-sm text-red-200">{error}</div>
      )}

      <div className="grid gap-5 lg:grid-cols-12">
        {/* Product Grid */}
        <div className="space-y-4 lg:col-span-7 xl:col-span-8">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="relative min-w-56 flex-1">
              <Search className="pointer-events-none absolute top-1/2 left-3.5 size-4 -translate-y-1/2 text-white/50" aria-hidden />
              <input
                type="search"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search POS menu..."
                className="h-11 w-full rounded-full border border-white/15 bg-white/5 pr-4 pl-10 text-sm text-white placeholder:text-white/45 focus:border-brand-green focus:outline-none"
              />
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setModal('held')}
                className="inline-flex h-11 items-center gap-2 rounded-full border border-white/15 bg-white/5 px-4 text-xs font-semibold hover:bg-white/10"
              >
                <PauseCircle className="size-4 text-amber-300" /> Held ({heldOrders.length})
              </button>
              <button
                type="button"
                onClick={() => setModal('history')}
                className="inline-flex h-11 items-center gap-2 rounded-full border border-white/15 bg-white/5 px-4 text-xs font-semibold hover:bg-white/10"
              >
                <History className="size-4 text-brand-green" /> Shift Summary
              </button>
            </div>
          </div>

          {/* Categories */}
          <div className="no-scrollbar flex gap-2 overflow-x-auto pb-1">
            <button
              type="button"
              onClick={() => setSelectedCat('all')}
              className={cn(
                'h-11 shrink-0 rounded-full px-5 text-sm font-semibold transition-colors',
                selectedCat === 'all' ? 'bg-brand-green-dark text-white' : 'bg-white/10 text-white/75 hover:bg-white/15',
              )}
            >
              All
            </button>
            {categories.map((cat) => (
              <button
                key={cat.id}
                type="button"
                onClick={() => setSelectedCat(cat.id)}
                className={cn(
                  'h-11 shrink-0 rounded-full px-5 text-sm font-semibold transition-colors',
                  selectedCat === cat.id ? 'bg-brand-green-dark text-white' : 'bg-white/10 text-white/75 hover:bg-white/15',
                )}
              >
                {cat.name}
              </button>
            ))}
          </div>

          {isLoading ? (
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-4">
              {Array.from({ length: 8 }).map((_, i) => <Skeleton key={i} className="h-28 rounded-2xl bg-white/10" />)}
            </div>
          ) : (
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-4">
              {visibleProducts.map((product) => (
                <button
                  key={product.id}
                  type="button"
                  onClick={() => addToTicket(product)}
                  className="flex min-h-28 flex-col justify-between rounded-2xl border border-white/10 bg-white/5 p-4 text-left transition-all hover:border-brand-green hover:bg-white/10 active:scale-[0.98]"
                >
                  <p className="line-clamp-2 font-display text-base font-bold text-white">{product.name}</p>
                  <div className="mt-3 flex items-center justify-between">
                    <span className="font-bold text-brand-green">{formatPrice(product.price)}</span>
                    <span className="text-[11px] text-white/50">Stock {product.stock_quantity}</span>
                  </div>
                </button>
              ))}
            </div>
          )}
        </div>

        {/* Active Ticket Panel */}
        <aside className="flex flex-col rounded-3xl border border-white/10 bg-white/[0.04] p-5 lg:col-span-5 xl:col-span-4">
          <div className="flex items-center justify-between gap-2">
            <h1 className="font-display text-2xl font-bold">Current Ticket</h1>
            {ticket.length > 0 && (
              <button type="button" onClick={resetTicket} className="text-xs font-semibold text-white/60 hover:text-red-400">
                Clear
              </button>
            )}
          </div>

          {/* Dine-in / Take-out */}
          <div className="mt-4 grid grid-cols-2 gap-2">
            {[
              { id: 'dine-in', label: 'Dine-in', Icon: Store },
              { id: 'take-out', label: 'Take-out', Icon: ShoppingBag },
            ].map(({ id, label, Icon }) => (
              <button
                key={id}
                type="button"
                onClick={() => setOrderType(id as 'dine-in' | 'take-out')}
                className={cn(
                  'flex h-11 items-center justify-center gap-2 rounded-xl text-sm font-semibold transition-colors',
                  orderType === id ? 'bg-brand-green-dark text-white' : 'bg-white/10 text-white/70',
                )}
              >
                <Icon className="size-4" aria-hidden /> {label}
              </button>
            ))}
          </div>

          <input
            type="text"
            value={customerName}
            onChange={(e) => setCustomerName(e.target.value)}
            placeholder="Customer name (optional)"
            className="mt-3 h-10 rounded-xl border border-white/15 bg-white/5 px-3 text-sm text-white placeholder:text-white/40 focus:border-brand-green focus:outline-none"
          />

          {/* Loyalty Card Lookup */}
          <div className="mt-3 rounded-2xl border border-white/10 bg-white/[0.03] p-3">
            <div className="flex items-center gap-1.5 text-xs font-semibold text-white/75">
              <QrCode className="size-3.5 text-brand-green" aria-hidden />
              <span>Loyalty Card (min ₱600 = 1 stamp)</span>
            </div>
            <div className="mt-2 flex gap-2">
              <input
                type="text"
                value={loyaltyQuery}
                onChange={(e) => setLoyaltyQuery(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    void handleLoyaltyLookup();
                  }
                }}
                placeholder="Card No. or email"
                className="h-9 min-w-0 flex-1 rounded-lg border border-white/15 bg-white/5 px-2.5 text-xs text-white placeholder:text-white/40 focus:border-brand-green focus:outline-none"
              />
              {attachedLoyalty ? (
                <button
                  type="button"
                  onClick={() => {
                    setAttachedLoyalty(null);
                    setLoyaltyQuery('');
                    setLoyaltyMsg(null);
                  }}
                  className="h-9 rounded-lg border border-white/15 px-3 text-xs font-semibold text-white/75 hover:bg-white/10"
                >
                  Clear
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => void handleLoyaltyLookup()}
                  disabled={loyaltyLoading || !loyaltyQuery.trim()}
                  className="h-9 rounded-lg bg-brand-green px-3 text-xs font-semibold text-white disabled:opacity-50"
                >
                  {loyaltyLoading ? '...' : 'Find'}
                </button>
              )}
            </div>

            {attachedLoyalty && (
              <div className="mt-2.5 space-y-2 rounded-xl bg-brand-green-dark/25 p-2.5 text-xs">
                <div className="flex items-center justify-between gap-2">
                  <div className="min-w-0">
                    <p className="truncate font-semibold text-white">{attachedLoyalty.customer.name}</p>
                    <p className="font-mono text-[11px] text-white/65">{attachedLoyalty.card.card_number}</p>
                  </div>
                  <Badge tone="green">
                    {attachedLoyalty.card.stamps_count}/{attachedLoyalty.card.max_stamps}
                  </Badge>
                </div>

                <p className={total >= attachedLoyalty.rules.min_order_amount ? 'font-medium text-brand-green' : 'text-amber-300'}>
                  {total >= attachedLoyalty.rules.min_order_amount
                    ? 'Qualifies: +1 stamp on checkout'
                    : `Add ${formatPrice(Math.max(0, attachedLoyalty.rules.min_order_amount - total))} more for 1 stamp`}
                </p>

                {loyaltyMsg && <p className="font-medium text-brand-green">{loyaltyMsg}</p>}

                <div className="flex flex-wrap gap-1.5">
                  {attachedLoyalty.card.milestones
                    .filter((m) => m.unlocked && !m.claimed)
                    .map((m) => (
                      <button
                        key={m.type}
                        type="button"
                        disabled={loyaltyLoading}
                        onClick={() => void handleLoyaltyClaim(attachedLoyalty.card.id, m.type)}
                        className="inline-flex items-center gap-1 rounded-full bg-amber-300 px-2.5 py-1 text-[11px] font-bold text-brand-black hover:bg-amber-200"
                      >
                        <Gift className="size-3" aria-hidden />
                        Claim {m.type === 'starter' ? 'Starter' : 'Coffee'}
                      </button>
                    ))}
                  {attachedLoyalty.unclaimed_rewards.map((r) => (
                    <button
                      key={`${r.card_id}-${r.reward_type}`}
                      type="button"
                      disabled={loyaltyLoading}
                      onClick={() => void handleLoyaltyClaim(r.card_id, r.reward_type)}
                      className="inline-flex items-center gap-1 rounded-full bg-amber-300 px-2.5 py-1 text-[11px] font-bold text-brand-black hover:bg-amber-200"
                    >
                      <Gift className="size-3" aria-hidden />
                      Claim {r.reward_type === 'starter' ? 'Starter' : 'Coffee'} (Prev)
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>

          {/* Items */}
          <div className="my-4 max-h-60 flex-1 space-y-2 overflow-y-auto pr-1">
            {ticket.length === 0 ? (
              <p className="rounded-2xl border border-dashed border-white/10 py-10 text-center text-sm text-white/45">
                Tap products on the left to build an order
              </p>
            ) : (
              ticket.map((item) => (
                <div key={item.product_id} className="flex items-center justify-between gap-2 rounded-xl bg-white/5 p-3">
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-semibold text-white">{item.name}</p>
                    <p className="text-xs text-brand-green">{formatPrice(item.price * item.quantity)}</p>
                  </div>
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => updateQty(item.product_id, -1)}
                      className="flex size-9 items-center justify-center rounded-lg bg-white/10 hover:bg-white/20"
                      aria-label={`Decrease ${item.name}`}
                    >
                      <Minus className="size-3.5" />
                    </button>
                    <span className="min-w-7 text-center text-sm font-bold">{item.quantity}</span>
                    <button
                      type="button"
                      onClick={() => updateQty(item.product_id, 1)}
                      className="flex size-9 items-center justify-center rounded-lg bg-white/10 hover:bg-white/20"
                      aria-label={`Increase ${item.name}`}
                    >
                      <Plus className="size-3.5" />
                    </button>
                  </div>
                </div>
              ))
            )}
          </div>

          {/* Discount */}
          <select
            value={discountType}
            onChange={(e) => setDiscountType(e.target.value as PosDiscountType | 'none')}
            aria-label="Apply discount"
            className="h-10 rounded-xl border border-white/15 bg-brand-black px-3 text-sm text-white focus:border-brand-green focus:outline-none"
          >
            <option value="none">No Discount</option>
            {Object.entries(DISCOUNTS).map(([k, v]) => (
              <option key={k} value={k}>{v.label}</option>
            ))}
          </select>

          {/* Payment */}
          <div className="mt-3 grid grid-cols-3 gap-2">
            {[
              { id: 'cash', label: 'Cash', Icon: Banknote },
              { id: 'gcash', label: 'GCash', Icon: Smartphone },
              { id: 'card', label: 'Card', Icon: CreditCard },
            ].map(({ id, label, Icon }) => (
              <button
                key={id}
                type="button"
                onClick={() => setPaymentMethod(id as 'cash' | 'gcash' | 'card')}
                className={cn(
                  'flex h-10 items-center justify-center gap-1.5 rounded-xl text-xs font-semibold',
                  paymentMethod === id ? 'bg-brand-green text-white' : 'bg-white/10 text-white/70',
                )}
              >
                <Icon className="size-3.5" aria-hidden /> {label}
              </button>
            ))}
          </div>

          {paymentMethod === 'cash' ? (
            <div className="mt-3 space-y-2">
              <div className="flex flex-wrap gap-1.5">
                {[total, 100, 200, 500, 1000].map((amt, i) => (
                  <button
                    key={i}
                    type="button"
                    onClick={() => setAmountTendered(String(amt))}
                    className="h-8 rounded-full bg-white/10 px-3 text-xs font-semibold hover:bg-white/20"
                  >
                    {i === 0 ? 'Exact' : `₱${amt}`}
                  </button>
                ))}
              </div>
              <input
                type="number"
                min={0}
                step="0.01"
                value={amountTendered}
                onChange={(e) => setAmountTendered(e.target.value)}
                placeholder="Cash tendered (₱)"
                className="h-10 w-full rounded-xl border border-white/15 bg-white/5 px-3 text-sm text-white placeholder:text-white/40 focus:border-brand-green focus:outline-none"
              />
            </div>
          ) : (
            <input
              type="text"
              value={referenceNumber}
              onChange={(e) => setReferenceNumber(e.target.value)}
              placeholder={`${paymentMethod.toUpperCase()} reference number`}
              className="mt-3 h-10 w-full rounded-xl border border-white/15 bg-white/5 px-3 text-sm text-white placeholder:text-white/40 focus:border-brand-green focus:outline-none"
            />
          )}

          {/* Totals */}
          <dl className="mt-4 space-y-1.5 border-t border-white/10 pt-3 text-sm">
            <div className="flex justify-between text-white/65">
              <dt>Subtotal</dt>
              <dd>{formatPrice(subtotal)}</dd>
            </div>
            {discountAmount > 0 && (
              <div className="flex justify-between text-brand-green">
                <dt>Discount ({discountPercent}%)</dt>
                <dd>-{formatPrice(discountAmount)}</dd>
              </div>
            )}
            <div className="flex justify-between text-lg font-bold text-white">
              <dt>Total</dt>
              <dd className="text-brand-green">{formatPrice(total)}</dd>
            </div>
            {changeDue > 0 && (
              <div className="flex justify-between text-sm font-semibold text-amber-300">
                <dt>Change Due</dt>
                <dd>{formatPrice(changeDue)}</dd>
              </div>
            )}
          </dl>

          <div className="mt-4 grid grid-cols-3 gap-2">
            <Button
              type="button"
              variant="secondary"
              disabled={ticket.length === 0 || submitting}
              onClick={() => void handleHold()}
              className="border border-white/15 bg-white/10 text-white hover:bg-white/20"
            >
              Hold
            </Button>
            <Button
              type="button"
              size="lg"
              disabled={ticket.length === 0}
              loading={submitting}
              onClick={() => void handleCharge()}
              className="col-span-2"
            >
              Charge {formatPrice(total)}
            </Button>
          </div>
        </aside>
      </div>

      {/* Receipt Modal */}
      {receipt && (
        <div role="dialog" aria-modal="true" aria-labelledby="pos-receipt-title" className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4">
          <div className="w-full max-w-md rounded-3xl bg-white p-6 text-brand-black shadow-2xl">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2 text-brand-green-dark">
                <CheckCircle2 className="size-6" />
                <h2 id="pos-receipt-title" className="font-display text-2xl font-bold">Sale Completed</h2>
              </div>
              <button type="button" onClick={() => setReceipt(null)} aria-label="Close receipt" className="rounded-full p-1 text-ink-500 hover:bg-ink-100">
                <X className="size-5" />
              </button>
            </div>
            <p className="mt-2 font-mono text-sm text-ink-500">{receipt.order.order_number}</p>
            <ul className="mt-4 divide-y divide-ink-100 text-sm">
              {receipt.order.items.map((i, idx) => (
                <li key={idx} className="flex justify-between py-2">
                  <span>{i.quantity}× {i.product_name}</span>
                  <span className="font-semibold">{formatPrice(i.total)}</span>
                </li>
              ))}
            </ul>
            <div className="mt-4 space-y-1 border-t border-ink-100 pt-3 text-sm">
              <div className="flex justify-between font-bold text-base">
                <span>Total Paid ({receipt.payment.method.toUpperCase()})</span>
                <span className="text-brand-green-dark">{formatPrice(receipt.order.total_amount)}</span>
              </div>
              {receipt.payment.change > 0 && (
                <div className="flex justify-between font-semibold text-amber-700">
                  <span>Change Due</span>
                  <span>{formatPrice(receipt.payment.change)}</span>
                </div>
              )}
            </div>
            {receipt.loyalty && (
              <div
                className={cn(
                  'mt-4 rounded-2xl border p-3.5 text-sm',
                  receipt.loyalty.stamp_awarded
                    ? 'border-brand-green/35 bg-leaf-50 text-brand-green-dark'
                    : 'border-ink-200 bg-ink-50 text-ink-600',
                )}
              >
                <p className="font-bold">
                  {receipt.loyalty.stamp_awarded ? 'Loyalty Stamp Earned!' : 'Loyalty Card Attached'}
                </p>
                <p className="mt-0.5 text-xs">{receipt.loyalty.message}</p>
                <p className="mt-1 font-mono text-[11px] opacity-80">
                  {receipt.loyalty.card_number} · {receipt.loyalty.stamps_count}/{receipt.loyalty.max_stamps} stamps
                </p>
              </div>
            )}
            <Button className="mt-6 w-full" onClick={() => setReceipt(null)}>New Sale</Button>
          </div>
        </div>
      )}

      {/* Held Orders Modal */}
      {modal === 'held' && (
        <div role="dialog" aria-modal="true" aria-labelledby="pos-held-title" className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4" onClick={() => setModal('none')}>
          <div className="max-h-[80dvh] w-full max-w-lg overflow-y-auto rounded-3xl bg-brand-black p-6 text-white ring-1 ring-white/15" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-center justify-between">
              <h2 id="pos-held-title" className="font-display text-2xl font-bold">Held Orders</h2>
              <button type="button" onClick={() => setModal('none')} aria-label="Close held orders" className="rounded-full p-1 text-white/60 hover:bg-white/10">
                <X className="size-5" />
              </button>
            </div>
            <div className="mt-4 space-y-3">
              {heldOrders.length === 0 ? (
                <p className="py-8 text-center text-sm text-white/50">No held orders today.</p>
              ) : (
                heldOrders.map((h) => (
                  <div key={h.id} className="flex items-center justify-between gap-3 rounded-2xl border border-white/10 bg-white/5 p-4">
                    <div>
                      <p className="font-semibold">{h.customer_name || h.order_number}</p>
                      <p className="text-xs text-white/60">
                        {h.items.length} items · {formatPrice(h.total_amount)}
                      </p>
                    </div>
                    <Button size="sm" onClick={() => void handleResumeHeld(h.id)}>
                      <Play className="size-3.5" /> Resume
                    </Button>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}

      {/* Shift Summary & Transactions Modal */}
      {modal === 'history' && (
        <div role="dialog" aria-modal="true" aria-labelledby="pos-history-title" className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4" onClick={() => setModal('none')}>
          <div className="max-h-[85dvh] w-full max-w-2xl overflow-y-auto rounded-3xl bg-brand-black p-6 text-white ring-1 ring-white/15" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-center justify-between">
              <h2 id="pos-history-title" className="font-display text-2xl font-bold">Today's POS Summary</h2>
              <button type="button" onClick={() => setModal('none')} aria-label="Close POS summary" className="rounded-full p-1 text-white/60 hover:bg-white/10">
                <X className="size-5" />
              </button>
            </div>
            {summary && (
              <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-4">
                {[
                  ['POS Orders', summary.total_orders],
                  ['Total Sales', formatPrice(summary.total_sales)],
                  ['Avg Ticket', formatPrice(summary.average_order)],
                  ['Voided', summary.voided_orders],
                ].map(([label, val]) => (
                  <div key={String(label)} className="rounded-2xl bg-white/5 p-3">
                    <p className="text-xs text-white/55">{label}</p>
                    <p className="mt-1 font-bold text-brand-green">{val}</p>
                  </div>
                ))}
              </div>
            )}
            <h3 className="mt-6 font-display text-lg font-bold">Recent Transactions</h3>
            <div className="mt-3 space-y-2">
              {transactions.map((t) => (
                <div key={t.id} className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-white/10 bg-white/5 p-3 text-sm">
                  <div>
                    <span className="font-mono font-semibold">{t.order_number}</span>
                    <Badge tone={t.status === 'cancelled' ? 'muted' : 'light'} className="ml-2 capitalize">
                      {t.status}
                    </Badge>
                    <p className="text-xs text-white/55">
                      {t.item_count} items · {t.payment_method.toUpperCase()}
                    </p>
                  </div>
                  <div className="flex items-center gap-3">
                    <span className="font-bold">{formatPrice(t.total_amount)}</span>
                    {t.status !== 'cancelled' && (
                      <button
                        type="button"
                        onClick={() => void handleVoid(t.id)}
                        className="inline-flex h-8 items-center gap-1 rounded-full bg-red-500/20 px-3 text-xs font-semibold text-red-300 hover:bg-red-500/30"
                      >
                        <XCircle className="size-3.5" /> Void
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
