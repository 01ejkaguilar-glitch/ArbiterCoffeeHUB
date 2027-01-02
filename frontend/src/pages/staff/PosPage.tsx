import { useEffect, useMemo, useState } from 'react';
import { AxiosError } from 'axios';
import { useQueryClient } from '@tanstack/react-query';
import {
  ArrowRight,
  Banknote,
  Cake,
  Camera,
  CheckCircle2,
  ChevronDown,
  CreditCard,
  Crown,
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
  Sparkles,
  Store,
  X,
  XCircle,
} from 'lucide-react';
import { Seo } from '@/components/Seo';
import { Button } from '@/components/ui/Button';
import { Modal } from '@/components/ui/Modal';
import { ScrollStrip } from '@/components/ui/ScrollStrip';
import { Badge, Skeleton } from '@/components/ui/primitives';
import { BirthMonthBadge, VipBadge } from '@/components/ui/VipBadge';
import { POS_QUEUE_EVENT } from '@/components/layout/StaffLayout';
import { QrScannerModal } from '@/components/staff/QrScannerModal';
import { StationDutyGate } from '@/components/staff/StationDutyGate';
import { usePosDailySummary, usePosHeldOrders, usePosProducts, usePosTransactions } from '@/lib/staffQueries';
import { useContactInfo } from '@/lib/queries';
import { DEFAULT_CONTACT } from '@/config/brand';
import {
  DEFAULT_COMBO_SET_CONFIG,
  buildComboCustomization,
  extractComboDetails,
  formatComboBadgeText,
  isComboEligibleProduct,
  isStandaloneComboDummy,
} from '@/lib/comboSet';
import {
  buildItemLineKey,
  formatModifierChips,
  hasProductOptions,
  parseProductOptions,
  pickDefaultSizeOption,
  stripComboKeys,
  type ProductAddOnOption,
} from '@/lib/productCustomizations';
import { enqueuePosOrder, flushPosQueue, readPosQueue } from '@/lib/posOfflineQueue';
import { extractLoyaltyScanValue } from '@/lib/qrScanner';
import { assetUrl, errorMessage, getData, postData } from '@/lib/api';
import { cn, formatPrice } from '@/lib/utils';
import type {
  ArbiterPassCatalogPerk,
  LoyaltyLookupResult,
  PosArbiterPassLookup,
  PosDiscountType,
  PosOrderPayload,
  PosOrderReceipt,
  PosProduct,
  ResumedHeldOrder,
} from '@/types/api';

interface TicketItem {
  line_key: string;
  product_id: number;
  name: string;
  price: number;
  base_price: number;
  quantity: number;
  category_id?: number | null;
  category_name?: string | null;
  special_instructions?: string;
  customizations?: Record<string, unknown> | null;
}

const DISCOUNTS: Record<PosDiscountType, { label: string; percent: number }> = {
  senior: { label: 'Senior Citizen (20%)', percent: 20 },
  pwd: { label: 'PWD (20%)', percent: 20 },
  arbiter_pass: { label: 'Arbiter Pass VIP (5%)', percent: 5 },
};

function PosConsoleInner() {
  const queryClient = useQueryClient();
  const { data: contact = DEFAULT_CONTACT } = useContactInfo();
  const comboCfg = contact.combo_set ?? DEFAULT_COMBO_SET_CONFIG;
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
  const [attachedPass, setAttachedPass] = useState<PosArbiterPassLookup | null>(null);
  const [loyaltyLoading, setLoyaltyLoading] = useState(false);
  const [loyaltyMsg, setLoyaltyMsg] = useState<string | null>(null);
  const [mobilePane, setMobilePane] = useState<'menu' | 'ticket'>('menu');
  const [showLoyaltyBox, setShowLoyaltyBox] = useState(false);
  const [showPassPerks, setShowPassPerks] = useState(false);
  const [verifyPerkTarget, setVerifyPerkTarget] = useState<ArbiterPassCatalogPerk | null>(null);
  const [perkVerifyMethod, setPerkVerifyMethod] = useState<'otp' | 'valid_id'>('otp');
  const [perkOtpInput, setPerkOtpInput] = useState('');
  const [perkProofNotes, setPerkProofNotes] = useState('');
  const [appliedPerks, setAppliedPerks] = useState<
    Array<{
      perk: ArbiterPassCatalogPerk;
      verification_method: 'none' | 'otp' | 'valid_id';
      counter_otp?: string;
      notes?: string;
    }>
  >([]);
  const [appliedFreeItems, setAppliedFreeItems] = useState<
    Array<{
      perk: ArbiterPassCatalogPerk;
      product: PosProduct;
      quantity: number;
      verification_method: 'none' | 'otp' | 'valid_id';
      counter_otp?: string;
      notes?: string;
    }>
  >([]);
  const [appliedBirthdayDrink, setAppliedBirthdayDrink] = useState<{ product: PosProduct } | null>(null);
  const [freeItemPicker, setFreeItemPicker] = useState<{
    mode: 'birthday' | 'perk';
    perk?: ArbiterPassCatalogPerk;
    verification?: {
      verification_method: 'none' | 'otp' | 'valid_id';
      counter_otp?: string;
      notes?: string;
    };
  } | null>(null);
  const [freePickerSearch, setFreePickerSearch] = useState('');
  const [scannerOpen, setScannerOpen] = useState(false);
  const [comboPickerLineKey, setComboPickerLineKey] = useState<string | null>(null);
  const [customizingProduct, setCustomizingProduct] = useState<PosProduct | null>(null);
  const [posSizeLabel, setPosSizeLabel] = useState<string | null>(null);
  const [posTemp, setPosTemp] = useState<string | null>(null);
  const [posStyle, setPosStyle] = useState<string | null>(null);
  const [posAddOns, setPosAddOns] = useState<string[]>([]);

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

  const productCategoryMap = useMemo(() => {
    const map = new Map<number, { id: number; name: string }>();
    for (const c of categories) {
      for (const p of c.products) {
        map.set(p.id, { id: c.id, name: c.name });
      }
    }
    return map;
  }, [categories]);

  const allPosProducts = useMemo(() => {
    const map = new Map<number, PosProduct>();
    for (const c of categories) {
      for (const p of c.products) {
        map.set(p.id, p);
      }
    }
    return map;
  }, [categories]);

  const pickerProducts = useMemo(() => {
    if (!freeItemPicker) return [];
    const allowedCatIds =
      freeItemPicker.mode === 'perk' ? (freeItemPicker.perk?.applicable_category_ids ?? []) : [];
    const list: Array<PosProduct & { category_name?: string }> = [];
    for (const c of categories) {
      if (allowedCatIds.length > 0 && !allowedCatIds.includes(c.id)) continue;
      for (const p of c.products) {
        if (comboCfg.enabled && isStandaloneComboDummy(p)) continue;
        list.push({ ...p, category_name: c.name });
      }
    }
    const q = freePickerSearch.trim().toLowerCase();
    const filtered = q ? list.filter((p) => p.name.toLowerCase().includes(q) || (p.category_name ?? '').toLowerCase().includes(q)) : list;
    if (freeItemPicker.mode === 'birthday' && !q) {
      return [...filtered].sort((a, b) => {
        const aDrink = /coffee|beverage|drink|latte|tea|matcha/i.test(a.category_name ?? '') ? 1 : 0;
        const bDrink = /coffee|beverage|drink|latte|tea|matcha/i.test(b.category_name ?? '') ? 1 : 0;
        return bDrink - aDrink;
      });
    }
    return filtered;
  }, [categories, freeItemPicker, freePickerSearch, comboCfg.enabled]);

  const visibleProducts = useMemo(() => {
    const base =
      selectedCat === 'all'
        ? categories.flatMap((c) => c.products)
        : categories.find((c) => c.id === selectedCat)?.products ?? [];
    const withoutDummy = comboCfg.enabled ? base.filter((p) => !isStandaloneComboDummy(p)) : base;
    const q = search.trim().toLowerCase();
    return q ? withoutDummy.filter((p) => p.name.toLowerCase().includes(q)) : withoutDummy;
  }, [categories, selectedCat, search, comboCfg.enabled]);

  const subtotal = useMemo(() => ticket.reduce((s, i) => s + i.price * i.quantity, 0), [ticket]);
  const ticketCount = useMemo(
    () =>
      ticket.reduce((s, i) => s + i.quantity, 0) +
      appliedFreeItems.reduce((s, f) => s + f.quantity, 0) +
      (appliedBirthdayDrink ? 1 : 0),
    [ticket, appliedFreeItems, appliedBirthdayDrink],
  );
  const hasAnyTicketLine =
    ticket.length > 0 || appliedFreeItems.length > 0 || appliedBirthdayDrink !== null;
  const qtyByProductId = useMemo(() => {
    const map = new Map<number, number>();
    for (const i of ticket) {
      map.set(i.product_id, (map.get(i.product_id) ?? 0) + i.quantity);
    }
    return map;
  }, [ticket]);
  const ticketCategoryIds = useMemo(() => {
    const set = new Set<number>();
    for (const i of ticket) {
      const catId = i.category_id ?? productCategoryMap.get(i.product_id)?.id;
      if (catId) set.add(catId);
    }
    return set;
  }, [ticket, productCategoryMap]);
  const discountPercent =
    discountType === 'none'
      ? 0
      : discountType === 'arbiter_pass' && attachedPass?.pass.is_active
        ? attachedPass.discount_percent
        : DISCOUNTS[discountType].percent;
  const vipDiscountAmount = Math.round(subtotal * (discountPercent / 100) * 100) / 100;
  const rawPerkDiscount = useMemo(
    () => appliedPerks.reduce((sum, ap) => sum + (ap.perk.discount_amount ?? 0), 0),
    [appliedPerks],
  );
  const perkDiscountAmount = Math.min(
    Math.max(0, Math.round((subtotal - vipDiscountAmount) * 100) / 100),
    Math.round(rawPerkDiscount * 100) / 100,
  );
  const discountAmount = Math.round((vipDiscountAmount + perkDiscountAmount) * 100) / 100;
  const total = Math.max(0, Math.round((subtotal - discountAmount) * 100) / 100);
  const tenderedNum = Number.parseFloat(amountTendered) || 0;
  const changeDue = paymentMethod === 'cash' && tenderedNum > total ? tenderedNum - total : 0;

  useEffect(() => {
    if (appliedPerks.length === 0) return;
    const removedTitles: string[] = [];
    const next = appliedPerks.filter((ap) => {
      if (ticket.length === 0) {
        removedTitles.push(ap.perk.title);
        return false;
      }
      const reqCats = ap.perk.applicable_category_ids ?? [];
      if (reqCats.length > 0 && !reqCats.some((id) => ticketCategoryIds.has(id))) {
        removedTitles.push(ap.perk.title);
        return false;
      }
      return true;
    });
    if (next.length !== appliedPerks.length) {
      setAppliedPerks(next);
      setLoyaltyMsg(`Removed perk (${removedTitles.join(', ')}) — qualifying item no longer on ticket.`);
    }
  }, [ticket.length, ticketCategoryIds, appliedPerks]);

  useEffect(() => {
    if (appliedFreeItems.length === 0) return;
    const removedTitles: string[] = [];
    const next = appliedFreeItems.filter((fi) => {
      if (fi.perk.min_order_amount > 0 && subtotal < fi.perk.min_order_amount) {
        removedTitles.push(fi.perk.title);
        return false;
      }
      return true;
    });
    if (next.length !== appliedFreeItems.length) {
      setAppliedFreeItems(next);
      setLoyaltyMsg(`Removed free item (${removedTitles.join(', ')}) — paid subtotal fell below minimum.`);
    }
  }, [subtotal, appliedFreeItems]);

  const addCustomizedToTicket = (
    p: PosProduct,
    customizations: Record<string, unknown> | null,
    unitPriceOverride?: number,
  ) => {
    setError(null);
    const key = buildItemLineKey(p.id, customizations);
    const finalPrice = unitPriceOverride ?? p.price;
    const cat = productCategoryMap.get(p.id);
    setTicket((prev) => {
      const idx = prev.findIndex((i) => i.line_key === key);
      if (idx >= 0) {
        return prev.map((item, i) => (i === idx ? { ...item, quantity: item.quantity + 1 } : item));
      }
      return [
        ...prev,
        {
          line_key: key,
          product_id: p.id,
          name: p.name,
          price: finalPrice,
          base_price: p.price,
          quantity: 1,
          category_id: cat?.id ?? null,
          category_name: cat?.name ?? null,
          customizations,
        },
      ];
    });
  };

  const addToTicket = (p: PosProduct) => {
    if (hasProductOptions(p)) {
      const parsed = parseProductOptions(p.customization_options);
      const defSize = pickDefaultSizeOption(parsed.size, p.price);
      setCustomizingProduct(p);
      setPosSizeLabel(defSize?.label ?? null);
      setPosTemp(parsed.temperature[0] ?? null);
      setPosStyle(parsed.style[0] ?? null);
      setPosAddOns([]);
      return;
    }
    addCustomizedToTicket(p, null, p.price);
  };

  const updateQty = (lineKey: string, delta: number) => {
    setTicket((prev) =>
      prev
        .map((i) => (i.line_key === lineKey ? { ...i, quantity: i.quantity + delta } : i))
        .filter((i) => i.quantity > 0),
    );
  };

  const applyComboToLine = (lineKey: string, customizations: Record<string, unknown> | null) => {
    setTicket((prev) => {
      const target = prev.find((i) => i.line_key === lineKey);
      if (!target) return prev;
      const combo = extractComboDetails(customizations);
      const sizePrice =
        customizations && typeof customizations.size_price === 'number'
          ? customizations.size_price
          : target.base_price;
      const addOnSum =
        customizations && Array.isArray(customizations.add_ons)
          ? (customizations.add_ons as ProductAddOnOption[]).reduce((s, a) => s + (Number(a.price_delta) || 0), 0)
          : 0;
      const nextKey = buildItemLineKey(target.product_id, customizations);
      const nextPrice = Math.round((sizePrice + addOnSum + (combo ? combo.price : 0)) * 100) / 100;

      // Merge if another line with the same variant+combo already exists
      if (nextKey !== lineKey) {
        const existingTarget = prev.find((i) => i.line_key === nextKey);
        if (existingTarget) {
          return prev
            .filter((i) => i.line_key !== lineKey)
            .map((i) => (i.line_key === nextKey ? { ...i, quantity: i.quantity + target.quantity } : i));
        }
      }

      return prev.map((i) =>
        i.line_key === lineKey
          ? { ...i, line_key: nextKey, price: nextPrice, customizations }
          : i,
      );
    });
    setComboPickerLineKey(null);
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
    setAttachedPass(null);
    setAppliedPerks([]);
    setAppliedFreeItems([]);
    setAppliedBirthdayDrink(null);
    setFreeItemPicker(null);
    setFreePickerSearch('');
    setLoyaltyMsg(null);
    setShowLoyaltyBox(false);
    setMobilePane('menu');
  };

  const handleLoyaltyLookup = async (overrideQuery?: string) => {
    const q = (overrideQuery ?? loyaltyQuery).trim();
    if (!q) return;
    setError(null);
    setLoyaltyMsg(null);
    setLoyaltyLoading(true);
    try {
      if (q.toUpperCase().startsWith('ARB-PASS-')) {
        const result = await getData<PosArbiterPassLookup>('/barista/pos/arbiter-pass/lookup', { code: q });
        setAttachedPass(result);
        if (!customerName.trim()) {
          setCustomerName(result.pass.member_name);
        }
        setLoyaltyQuery(result.pass.pass_number);
        if (result.pass.is_active && discountType === 'none') {
          setDiscountType('arbiter_pass');
          setLoyaltyMsg(`VIP Pass verified · ${result.discount_percent}% discount applied.`);
        } else if (!result.pass.is_active) {
          setLoyaltyMsg(`Pass is ${result.pass.status} — discount unavailable.`);
        }
        return;
      }

      const result = await getData<LoyaltyLookupResult>('/barista/pos/loyalty/lookup', { q });
      setAttachedLoyalty(result);
      if (!customerName.trim()) {
        setCustomerName(result.customer.name);
      }
      setLoyaltyQuery(result.card.card_number);

      // One-scan convenience: auto-attach & apply active Arbiter Pass VIP if linked to this customer
      if (result.arbiter_pass?.pass?.is_active) {
        setAttachedPass(result.arbiter_pass);
        if (discountType === 'none') {
          setDiscountType('arbiter_pass');
          setLoyaltyMsg(`Loyalty card + Active VIP (${result.arbiter_pass.discount_percent}% off) auto-applied!`);
        } else {
          setLoyaltyMsg(`Loyalty card + Active Arbiter Pass (${result.arbiter_pass.pass.pass_number}) linked.`);
        }
      }
    } catch (err) {
      if (q.toUpperCase().startsWith('ARB-PASS-')) {
        setAttachedPass(null);
        setError(errorMessage(err, 'Arbiter Pass not found.'));
      } else {
        setAttachedLoyalty(null);
        setError(errorMessage(err, 'Loyalty card not found.'));
      }
    } finally {
      setLoyaltyLoading(false);
    }
  };

  const handleRedeemCatalogPerk = async (
    passId: number,
    perkId: number,
    options?: {
      verification_method?: 'none' | 'otp' | 'valid_id';
      counter_otp?: string;
      notes?: string;
    },
  ) => {
    setError(null);
    setLoyaltyMsg(null);
    setLoyaltyLoading(true);
    try {
      const res = await postData<{ claim_code: string; perk: { title: string } }>(
        '/barista/pos/arbiter-pass/redeem-perk',
        {
          pass_id: passId,
          perk_id: perkId,
          ticket_subtotal: subtotal,
          ticket_category_ids: Array.from(ticketCategoryIds),
          ...(options?.verification_method ? { verification_method: options.verification_method } : {}),
          ...(options?.counter_otp ? { counter_otp: options.counter_otp } : {}),
          ...(options?.notes?.trim() ? { notes: options.notes.trim() } : {}),
        },
      );
      setLoyaltyMsg(`${res.data.perk.title} redeemed! Code: ${res.data.claim_code}`);
      setVerifyPerkTarget(null);
      setPerkOtpInput('');
      setPerkProofNotes('');
      if (attachedPass) {
        const refreshed = await getData<PosArbiterPassLookup>('/barista/pos/arbiter-pass/lookup', {
          code: attachedPass.pass.pass_number,
        });
        setAttachedPass(refreshed);
      }
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setLoyaltyLoading(false);
    }
  };

  const attachCashPerkToTicket = (
    pk: ArbiterPassCatalogPerk,
    options?: {
      verification_method?: 'none' | 'otp' | 'valid_id';
      counter_otp?: string;
      notes?: string;
    },
  ) => {
    setError(null);
    if (discountType === 'senior' || discountType === 'pwd') {
      setError('Arbiter Pass perks cannot be combined with Senior/PWD discounts.');
      return;
    }
    if (ticket.length === 0) {
      setError('Add a qualifying item to the ticket before applying this perk discount.');
      return;
    }
    const reqCats = pk.applicable_category_ids ?? [];
    if (reqCats.length > 0 && !reqCats.some((id) => ticketCategoryIds.has(id))) {
      setError(`Requires an item from: ${pk.applicable_category_names?.join(', ') || 'qualifying category'}.`);
      return;
    }
    setAppliedPerks((prev) => {
      const filtered = prev.filter((ap) => ap.perk.id !== pk.id);
      return [
        ...filtered,
        {
          perk: pk,
          verification_method: options?.verification_method ?? 'none',
          counter_otp: options?.counter_otp,
          notes: options?.notes,
        },
      ];
    });
    setLoyaltyMsg(`Applied ${pk.title} (-${formatPrice(pk.discount_amount)}) to ticket — stacks with VIP!`);
    setVerifyPerkTarget(null);
    setPerkOtpInput('');
    setPerkProofNotes('');
  };

  const attachFreeItemToTicket = (
    pk: ArbiterPassCatalogPerk,
    product: PosProduct,
    options?: {
      verification_method?: 'none' | 'otp' | 'valid_id';
      counter_otp?: string;
      notes?: string;
    },
  ) => {
    setError(null);
    if (discountType === 'senior' || discountType === 'pwd') {
      setError('Arbiter Pass free items cannot be combined with Senior/PWD discounts.');
      return;
    }
    if (pk.min_order_amount > 0 && subtotal < pk.min_order_amount) {
      setError(`Requires paid subtotal of at least ${formatPrice(pk.min_order_amount)}.`);
      return;
    }
    const qty = Math.max(1, pk.reward_quantity || 1);
    setAppliedFreeItems((prev) => {
      const filtered = prev.filter((f) => f.perk.id !== pk.id);
      return [
        ...filtered,
        {
          perk: pk,
          product,
          quantity: qty,
          verification_method: options?.verification_method ?? 'none',
          counter_otp: options?.counter_otp,
          notes: options?.notes,
        },
      ];
    });
    setLoyaltyMsg(`Added FREE ${qty}× ${product.name} (₱0.00) to ticket — deducted from stock on checkout!`);
    setVerifyPerkTarget(null);
    setFreeItemPicker(null);
    setFreePickerSearch('');
    setPerkOtpInput('');
    setPerkProofNotes('');
  };

  const handlePerkRedeemClick = (passId: number, pk: ArbiterPassCatalogPerk) => {
    const isCashDiscount = !pk.is_free_item && (pk.discount_amount ?? 0) > 0;
    const isFreeItem = Boolean(pk.is_free_item);
    if (isCashDiscount && appliedPerks.some((ap) => ap.perk.id === pk.id)) {
      setAppliedPerks((prev) => prev.filter((ap) => ap.perk.id !== pk.id));
      setLoyaltyMsg(`Removed ${pk.title} from ticket.`);
      return;
    }
    if (isFreeItem && appliedFreeItems.some((fi) => fi.perk.id === pk.id)) {
      setAppliedFreeItems((prev) => prev.filter((fi) => fi.perk.id !== pk.id));
      setLoyaltyMsg(`Removed free item for ${pk.title}.`);
      return;
    }
    const needsModal =
      pk.verification_mode === 'otp_or_id' || pk.require_proof_note || pk.min_order_amount > 0;
    if (needsModal) {
      setVerifyPerkTarget(pk);
      setPerkVerifyMethod('otp');
      setPerkOtpInput('');
      setPerkProofNotes('');
      return;
    }
    if (isFreeItem) {
      const linked = pk.reward_product_id ? allPosProducts.get(pk.reward_product_id) : undefined;
      if (linked) {
        attachFreeItemToTicket(pk, linked);
      } else {
        setFreePickerSearch('');
        setFreeItemPicker({ mode: 'perk', perk: pk });
      }
      return;
    }
    if (isCashDiscount) {
      attachCashPerkToTicket(pk);
      return;
    }
    void handleRedeemCatalogPerk(passId, pk.id);
  };

  const handleProgressCatalogPerk = async (passId: number, perkId: number) => {
    setError(null);
    setLoyaltyMsg(null);
    setLoyaltyLoading(true);
    try {
      const res = await postData<{ message: string }>(
        '/barista/pos/arbiter-pass/progress-perk',
        { pass_id: passId, perk_id: perkId, delta: 1 },
      );
      setLoyaltyMsg(res.data.message);
      if (attachedPass) {
        const refreshed = await getData<PosArbiterPassLookup>('/barista/pos/arbiter-pass/lookup', {
          code: attachedPass.pass.pass_number,
        });
        setAttachedPass(refreshed);
      }
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setLoyaltyLoading(false);
    }
  };

  const handleQrScan = (rawValue: string) => {
    const parsed = extractLoyaltyScanValue(rawValue);
    setScannerOpen(false);
    if (!parsed) {
      setError('QR code was empty or unreadable.');
      return;
    }
    setShowLoyaltyBox(true);
    setLoyaltyQuery(parsed);
    void handleLoyaltyLookup(parsed);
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
      ...(i.customizations ? { customizations: i.customizations } : {}),
    })),
    order_type: orderType,
    payment_method: paymentMethod,
    ...(paymentMethod === 'cash' && tenderedNum > 0 ? { amount_tendered: tenderedNum } : {}),
    ...(paymentMethod !== 'cash' && referenceNumber.trim() ? { reference_number: referenceNumber.trim() } : {}),
    ...(customerName.trim() ? { customer_name: customerName.trim() } : {}),
    ...(attachedLoyalty ? { loyalty_card_number: attachedLoyalty.card.card_number } : {}),
    ...(attachedPass?.pass.is_active ? { arbiter_pass_number: attachedPass.pass.pass_number } : {}),
    ...(appliedPerks.length > 0
      ? {
          arbiter_pass_perks: appliedPerks.map((ap) => ({
            perk_id: ap.perk.id,
            verification_method: ap.verification_method,
            ...(ap.counter_otp ? { counter_otp: ap.counter_otp } : {}),
            ...(ap.notes ? { notes: ap.notes } : {}),
          })),
        }
      : {}),
    ...(appliedFreeItems.length > 0
      ? {
          arbiter_pass_free_items: appliedFreeItems.map((fi) => ({
            perk_id: fi.perk.id,
            product_id: fi.product.id,
            verification_method: fi.verification_method,
            ...(fi.counter_otp ? { counter_otp: fi.counter_otp } : {}),
            ...(fi.notes ? { notes: fi.notes } : {}),
          })),
        }
      : {}),
    ...(appliedBirthdayDrink ? { birthday_drink: { product_id: appliedBirthdayDrink.product.id } } : {}),
    ...(discountType !== 'none'
      ? { discount_type: discountType, discount_percent: discountPercent }
      : {}),
    ...(notes.trim() ? { notes: notes.trim() } : {}),
  });

  const handleCharge = async () => {
    if (!hasAnyTicketLine) return;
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
      void queryClient.invalidateQueries({ queryKey: ['manage', 'admin'] });
    } catch (err) {
      // Network failure -> queue offline rather than losing the sale
      const isNetworkError = (err instanceof AxiosError && !err.response) || err instanceof TypeError;
      if (isNetworkError) {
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
        items: ticket.map((i) => ({
          product_id: i.product_id,
          quantity: i.quantity,
          ...(i.customizations ? { customizations: i.customizations } : {}),
        })),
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
        d.items.map((i) => {
          const combo = extractComboDetails(i.customizations);
          const basePrice = combo ? Math.max(0, i.price - combo.price) : i.price;
          return {
            line_key: buildItemLineKey(i.product_id, i.customizations),
            product_id: i.product_id,
            name: i.product_name,
            price: i.price,
            base_price: basePrice,
            quantity: i.quantity,
            special_instructions: i.special_instructions ?? undefined,
            customizations: i.customizations ?? null,
          };
        }),
      );
      setModal('none');
      setMobilePane('ticket');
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
      void queryClient.invalidateQueries({ queryKey: ['manage', 'admin'] });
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
        void queryClient.invalidateQueries({ queryKey: ['manage', 'admin'] });
      }
      if (result.errors.length > 0) {
        setError(result.errors[0]);
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="container-page min-w-0 py-3 pb-24 lg:py-6 lg:pb-6">
      <Seo title="Point of Sale (POS)" path="/staff/pos" />

      {offlineBanner && (
        <div role="status" className="mb-3 flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-amber-400/30 bg-amber-500/15 px-3.5 py-2.5 text-xs text-amber-200 sm:mb-4 sm:px-4 sm:py-3 sm:text-sm">
          <span>{offlineBanner}</span>
          {queuedCount > 0 && navigator.onLine && (
            <Button size="sm" onClick={() => void handleManualSync()} loading={submitting}>
              Sync Now ({queuedCount})
            </Button>
          )}
        </div>
      )}

      {error && (
        <div role="alert" className="mb-3 rounded-2xl bg-red-500/20 px-3.5 py-2.5 text-xs text-red-200 sm:mb-4 sm:px-4 sm:py-3 sm:text-sm">{error}</div>
      )}

      {/* Mobile Pane Switcher */}
      <div className="mb-3 grid grid-cols-2 gap-1 rounded-full border border-white/15 bg-white/5 p-1 lg:hidden">
        <button
          type="button"
          onClick={() => setMobilePane('menu')}
          className={cn(
            'inline-flex h-9 items-center justify-center gap-1.5 rounded-full text-xs font-semibold transition-colors',
            mobilePane === 'menu' ? 'bg-brand-green-dark text-white shadow-xs' : 'text-white/70 hover:text-white',
          )}
        >
          <span>Menu</span>
          <span className={cn('rounded-full px-1.5 py-0.5 text-[10px] tabular-nums', mobilePane === 'menu' ? 'bg-white/20 text-white' : 'bg-white/10 text-white/60')}>
            {visibleProducts.length}
          </span>
        </button>
        <button
          type="button"
          onClick={() => setMobilePane('ticket')}
          className={cn(
            'inline-flex h-9 items-center justify-center gap-1.5 rounded-full text-xs font-semibold transition-colors',
            mobilePane === 'ticket' ? 'bg-brand-green-dark text-white shadow-xs' : 'text-white/70 hover:text-white',
          )}
        >
          <span>Ticket</span>
          {ticketCount > 0 && (
            <span className={cn('rounded-full px-1.5 py-0.5 text-[10px] tabular-nums', mobilePane === 'ticket' ? 'bg-white/20 text-white' : 'bg-brand-green text-white')}>
              {ticketCount} · {formatPrice(total)}
            </span>
          )}
        </button>
      </div>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-12 lg:gap-5">
        {/* Product Grid */}
        <div
          className={cn(
            'min-w-0 space-y-3 lg:col-span-7 xl:col-span-8',
            mobilePane === 'ticket' ? 'hidden lg:block' : 'block',
          )}
        >
          <div className="flex min-w-0 items-center gap-1.5 sm:gap-2">
            <div className="relative min-w-0 flex-1">
              <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-white/50" aria-hidden />
              <input
                type="search"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search POS menu..."
                className="h-9 w-full min-w-0 rounded-full border border-white/15 bg-white/5 pr-3 pl-9 text-xs text-white placeholder:text-white/45 focus:border-brand-green focus:outline-none sm:h-10 sm:text-sm"
              />
            </div>
            <button
              type="button"
              onClick={() => setModal('held')}
              aria-label={`Held orders (${heldOrders.length})`}
              className="inline-flex h-9 shrink-0 items-center gap-1.5 rounded-full border border-white/15 bg-white/5 px-2.5 text-xs font-semibold hover:bg-white/10 sm:h-10 sm:px-3.5"
            >
              <PauseCircle className="size-4 text-amber-300" aria-hidden />
              <span className="tabular-nums sm:hidden">{heldOrders.length}</span>
              <span className="hidden sm:inline">Held ({heldOrders.length})</span>
            </button>
            <button
              type="button"
              onClick={() => setModal('history')}
              aria-label="Shift summary"
              className="inline-flex h-9 shrink-0 items-center gap-1.5 rounded-full border border-white/15 bg-white/5 px-2.5 text-xs font-semibold hover:bg-white/10 sm:h-10 sm:px-3.5"
            >
              <History className="size-4 text-brand-green" aria-hidden />
              <span className="hidden sm:inline">Summary</span>
            </button>
          </div>

          {/* Categories */}
          <ScrollStrip fadeFrom="dark" contentClassName="pb-0.5">
            <button
              type="button"
              onClick={() => setSelectedCat('all')}
              className={cn(
                'h-8 shrink-0 rounded-full px-3 text-xs font-semibold transition-colors sm:h-9 sm:px-4',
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
                  'h-8 shrink-0 rounded-full px-3 text-xs font-semibold transition-colors sm:h-9 sm:px-4',
                  selectedCat === cat.id ? 'bg-brand-green-dark text-white' : 'bg-white/10 text-white/75 hover:bg-white/15',
                )}
              >
                {cat.name}
              </button>
            ))}
          </ScrollStrip>

          {isLoading ? (
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 sm:gap-2.5 xl:grid-cols-4">
              {Array.from({ length: 8 }).map((_, i) => <Skeleton key={i} className="h-19.5 rounded-2xl bg-white/10 sm:h-24" />)}
            </div>
          ) : (
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 sm:gap-2.5 xl:grid-cols-4">
              {visibleProducts.map((product) => {
                const qty = qtyByProductId.get(product.id) ?? 0;
                return (
                  <button
                    key={product.id}
                    type="button"
                    onClick={() => addToTicket(product)}
                    className={cn(
                      'relative flex min-h-19.5 min-w-0 flex-col justify-between rounded-2xl border p-2.5 text-left transition-all active:scale-[0.98] sm:min-h-24 sm:p-3.5',
                      qty > 0
                        ? 'border-brand-green/60 bg-brand-green-dark/15 hover:bg-brand-green-dark/25'
                        : 'border-white/10 bg-white/5 hover:border-brand-green hover:bg-white/10',
                    )}
                  >
                    {qty > 0 && (
                      <span className="absolute top-2 right-2 rounded-full bg-brand-green px-1.5 py-0.5 text-[10px] font-bold leading-none text-white tabular-nums">
                        ×{qty}
                      </span>
                    )}
                    <p className="line-clamp-2 pr-6 font-display text-sm font-bold leading-snug text-white sm:text-base">
                      {product.name}
                    </p>
                    <div className="mt-2 flex items-center justify-between gap-1">
                      <span className="text-xs font-bold tabular-nums text-brand-green sm:text-sm">
                        {formatPrice(product.price)}
                      </span>
                      {hasProductOptions(product) && (
                        <span className="rounded-full bg-white/10 px-1.5 py-0.5 text-[9px] font-semibold uppercase tracking-wider text-white/75">
                          Options
                        </span>
                      )}
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </div>

        {/* Active Ticket Panel */}
        <aside
          className={cn(
            'flex min-w-0 flex-col rounded-2xl border border-white/10 bg-white/4 p-3.5 sm:rounded-3xl sm:p-5 lg:col-span-5 xl:col-span-4',
            mobilePane === 'menu' ? 'hidden lg:flex' : 'flex',
          )}
        >
          <div className="flex items-center justify-between gap-2">
            <h1 className="font-display text-lg font-bold sm:text-xl">Current Ticket</h1>
            {ticket.length > 0 && (
              <button type="button" onClick={resetTicket} className="text-xs font-semibold text-white/60 hover:text-red-400">
                Clear
              </button>
            )}
          </div>

          {/* Dine-in / Take-out */}
          <div className="mt-3 grid grid-cols-2 gap-1.5 sm:gap-2">
            {[
              { id: 'dine-in', label: 'Dine-in', Icon: Store },
              { id: 'take-out', label: 'Take-out', Icon: ShoppingBag },
            ].map(({ id, label, Icon }) => (
              <button
                key={id}
                type="button"
                onClick={() => setOrderType(id as 'dine-in' | 'take-out')}
                className={cn(
                  'flex h-9 items-center justify-center gap-1.5 rounded-xl text-xs font-semibold transition-colors sm:h-10 sm:gap-2 sm:text-sm',
                  orderType === id ? 'bg-brand-green-dark text-white' : 'bg-white/10 text-white/70',
                )}
              >
                <Icon className="size-3.5 sm:size-4" aria-hidden /> {label}
              </button>
            ))}
          </div>

          <input
            type="text"
            value={customerName}
            onChange={(e) => setCustomerName(e.target.value)}
            placeholder="Customer name (optional)"
            className="mt-2.5 h-9 w-full min-w-0 rounded-xl border border-white/15 bg-white/5 px-3 text-xs text-white placeholder:text-white/40 focus:border-brand-green focus:outline-none sm:h-10 sm:text-sm"
          />

          {/* Collapsible Loyalty Card Lookup */}
          <div className="mt-2.5 rounded-2xl border border-white/10 bg-white/3 px-3 py-2">
            <div className="flex h-7 w-full items-center justify-between gap-2">
              <button
                type="button"
                onClick={() => setShowLoyaltyBox((v) => !v)}
                aria-expanded={showLoyaltyBox || Boolean(attachedLoyalty)}
                className="flex min-w-0 flex-1 items-center justify-between gap-2 text-left text-xs font-semibold text-white/80"
              >
                <span className="flex min-w-0 items-center gap-1.5">
                  <QrCode className="size-3.5 shrink-0 text-brand-green" aria-hidden />
                  <span className="truncate">
                    {attachedLoyalty
                      ? `${attachedLoyalty.customer.name} (${attachedLoyalty.card.stamps_count}/${attachedLoyalty.card.max_stamps})`
                      : 'Loyalty Card (₱600 = 1 stamp)'}
                  </span>
                </span>
                <span className="inline-flex shrink-0 items-center gap-1 text-[11px] font-semibold text-brand-green">
                  {showLoyaltyBox || attachedLoyalty ? 'Hide' : 'Attach'}
                  <ChevronDown
                    className={cn(
                      'size-3.5 transition-transform',
                      (showLoyaltyBox || attachedLoyalty) && 'rotate-180',
                    )}
                    aria-hidden
                  />
                </span>
              </button>

              {!attachedLoyalty && (
                <button
                  type="button"
                  onClick={() => setScannerOpen(true)}
                  aria-label="Scan loyalty QR with camera"
                  className="inline-flex h-7 shrink-0 items-center gap-1 rounded-full border border-brand-green/40 bg-brand-green/15 px-2.5 text-[11px] font-semibold text-emerald-200 transition-colors hover:bg-brand-green/25"
                >
                  <Camera className="size-3" aria-hidden />
                  <span>Scan</span>
                </button>
              )}
            </div>

            {(showLoyaltyBox || attachedLoyalty) && (
              <div className="mt-2 border-t border-white/10 pt-2">
                <div className="flex gap-1.5 sm:gap-2">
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
                    placeholder="Card no., pass no. or email"
                    className="h-9 min-w-0 flex-1 rounded-lg border border-white/15 bg-white/5 px-2.5 text-xs text-white placeholder:text-white/40 focus:border-brand-green focus:outline-none"
                  />
                  <button
                    type="button"
                    onClick={() => setScannerOpen(true)}
                    aria-label="Scan loyalty QR with camera"
                    title="Scan QR with camera"
                    className="flex size-9 shrink-0 items-center justify-center rounded-lg border border-brand-green/40 bg-brand-green/15 text-emerald-200 transition-colors hover:bg-brand-green/25"
                  >
                    <Camera className="size-4" aria-hidden />
                  </button>
                  {attachedLoyalty || attachedPass ? (
                    <button
                      type="button"
                      onClick={() => {
                        setAttachedLoyalty(null);
                        setAttachedPass(null);
                        setAppliedPerks([]);
                        setAppliedFreeItems([]);
                        setAppliedBirthdayDrink(null);
                        if (discountType === 'arbiter_pass') setDiscountType('none');
                        setLoyaltyQuery('');
                        setLoyaltyMsg(null);
                      }}
                      className="h-9 shrink-0 rounded-lg border border-white/15 px-3 text-xs font-semibold text-white/75 hover:bg-white/10"
                    >
                      Clear
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => void handleLoyaltyLookup()}
                      disabled={loyaltyLoading || !loyaltyQuery.trim()}
                      className="h-9 shrink-0 rounded-lg bg-brand-green px-3 text-xs font-semibold text-white disabled:opacity-50"
                    >
                      {loyaltyLoading ? '...' : 'Find'}
                    </button>
                  )}
                </div>

                {attachedPass && (
                  <div className="mt-2 space-y-2 rounded-xl border border-[#d9b15e]/40 bg-[#1a1812] p-2.5 text-xs">
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex min-w-0 items-center gap-2">
                        <div className="flex size-8 shrink-0 items-center justify-center overflow-hidden rounded-full bg-[#d9b15e]/20 text-[11px] font-bold text-[#f3d88e] ring-1 ring-[#d9b15e]/50">
                          {assetUrl(attachedPass.pass.member_avatar) ? (
                            <img
                              src={assetUrl(attachedPass.pass.member_avatar)!}
                              alt={attachedPass.pass.member_name}
                              referrerPolicy="no-referrer"
                              className="h-full w-full object-cover"
                            />
                          ) : (
                            (attachedPass.pass.member_name?.[0] ?? 'V').toUpperCase()
                          )}
                        </div>
                        <div className="min-w-0">
                          <p className="flex items-center gap-1 truncate font-semibold text-[#f3d88e]">
                            <Crown className="size-3.5 shrink-0" aria-hidden />
                            {attachedPass.pass.member_name}
                          </p>
                          <p className="truncate font-mono text-[11px] text-white/65">
                            {attachedPass.pass.card_number
                              ? `${attachedPass.pass.card_number} · ${attachedPass.pass.pass_number}`
                              : attachedPass.pass.pass_number}
                          </p>
                        </div>
                      </div>
                      <Badge tone={attachedPass.pass.is_active ? 'green' : 'dark'} className="capitalize">
                        {attachedPass.pass.is_active ? `VIP ${attachedPass.discount_percent}%` : attachedPass.pass.status}
                      </Badge>
                    </div>
                    {attachedPass.birthday_drink?.eligible_now && (
                      <div className="space-y-1.5">
                        <BirthMonthBadge />
                        <button
                          type="button"
                          disabled={loyaltyLoading || discountType === 'senior' || discountType === 'pwd'}
                          onClick={() => {
                            if (appliedBirthdayDrink) {
                              setAppliedBirthdayDrink(null);
                              setLoyaltyMsg('Removed Birth-Month Free Drink from ticket.');
                              return;
                            }
                            setFreePickerSearch('');
                            setFreeItemPicker({ mode: 'birthday' });
                          }}
                          className={cn(
                            'inline-flex w-full items-center justify-center gap-1.5 rounded-full px-3 py-1.5 text-[11px] font-bold transition-colors disabled:opacity-45',
                            appliedBirthdayDrink
                              ? 'bg-emerald-500 text-brand-black hover:bg-emerald-400'
                              : 'bg-[#d9b15e] text-brand-black hover:bg-[#e6c884]',
                          )}
                        >
                          <Cake className="size-3.5" aria-hidden />
                          {appliedBirthdayDrink
                            ? `Added: ${appliedBirthdayDrink.product.name} (₱0.00) ×`
                            : 'Add Birth-Month Free Drink (₱0.00)'}
                        </button>
                      </div>
                    )}
                    {attachedPass.taste_profile?.has_profile && (
                      <div className="rounded-lg border border-emerald-400/25 bg-emerald-500/10 px-2.5 py-1.5 text-[11px] text-emerald-100">
                        <p className="flex items-center gap-1 font-semibold text-emerald-300">
                          <Sparkles className="size-3 shrink-0" aria-hidden />
                          Palate: {attachedPass.taste_profile.headline}
                        </p>
                        {attachedPass.taste_profile.notes.length > 0 && (
                          <p className="mt-0.5 truncate text-white/65">
                            Notes: {attachedPass.taste_profile.notes.join(', ')}
                          </p>
                        )}
                      </div>
                    )}
                    {attachedPass.pass.is_active && (attachedPass.monthly_perks?.length ?? 0) > 0 && (
                      <div className="rounded-lg border border-white/10 bg-white/4">
                        <button
                          type="button"
                          onClick={() => setShowPassPerks((v) => !v)}
                          className="flex w-full items-center justify-between gap-2 px-2.5 py-1.5 text-[11px] font-semibold text-[#f3d88e] hover:bg-white/6"
                        >
                          <span>Monthly Perks ({attachedPass.monthly_perks!.length})</span>
                          <span className="text-[10px] text-white/60">
                            {showPassPerks ? 'Hide' : 'Show'}
                          </span>
                        </button>
                        {showPassPerks && (
                          <div className="max-h-56 divide-y divide-white/10 overflow-y-auto border-t border-white/10 px-2 py-1">
                            {[...attachedPass.monthly_perks!]
                              .sort((a, b) => Number(b.can_redeem_now) - Number(a.can_redeem_now))
                              .map((pk) => {
                                const isChallenge = pk.perk_kind === 'challenge';
                                const isFreeItem = Boolean(pk.is_free_item);
                                const isCashDiscount = !isFreeItem && (pk.discount_amount ?? 0) > 0;
                                const isApplied =
                                  (isCashDiscount && appliedPerks.some((ap) => ap.perk.id === pk.id)) ||
                                  (isFreeItem && appliedFreeItems.some((fi) => fi.perk.id === pk.id));
                                const reqCats = pk.applicable_category_ids ?? [];
                                const categoryMatched =
                                  reqCats.length === 0 || reqCats.some((id) => ticketCategoryIds.has(id));
                                const blockedByDiscount =
                                  (isCashDiscount || isFreeItem) && (discountType === 'senior' || discountType === 'pwd');
                                const blockedByMin =
                                  isFreeItem && !isApplied && pk.min_order_amount > 0 && subtotal < pk.min_order_amount;
                                const blockedByTicket =
                                  (isCashDiscount && !isApplied && (ticket.length === 0 || !categoryMatched || blockedByDiscount)) ||
                                  (isFreeItem && !isApplied && (blockedByDiscount || blockedByMin));
                                return (
                                  <div key={pk.id} className="flex items-center justify-between gap-2 py-1.5 text-[11px]">
                                    <div className="min-w-0">
                                      <p className="truncate font-semibold text-white">{pk.title}</p>
                                      <p className="truncate text-[10px] text-white/60">{pk.reward_text}</p>
                                      {isFreeItem && (
                                        <p className="truncate text-[10px] text-emerald-300/85">
                                          FREE {pk.reward_quantity || 1}× {pk.reward_product_name || 'Choice'} · ₱0.00 item
                                        </p>
                                      )}
                                      {isCashDiscount && (pk.applicable_category_names?.length ?? 0) > 0 && (
                                        <p className="truncate text-[10px] text-emerald-300/80">
                                          {pk.applicable_category_names.join(', ')}
                                        </p>
                                      )}
                                      {!pk.is_window_active && pk.window_reason && (
                                        <p className="text-[10px] text-amber-300">{pk.window_reason}</p>
                                      )}
                                      {pk.is_window_active && blockedByDiscount && (
                                        <p className="text-[10px] text-amber-300">Not w/ Senior/PWD</p>
                                      )}
                                      {pk.is_window_active && blockedByMin && !blockedByDiscount && (
                                        <p className="text-[10px] text-amber-300">
                                          Min {formatPrice(pk.min_order_amount)} paid subtotal
                                        </p>
                                      )}
                                      {pk.is_window_active && !blockedByDiscount && isCashDiscount && !isApplied && ticket.length === 0 && (
                                        <p className="text-[10px] text-white/45">Add item to ticket first</p>
                                      )}
                                      {pk.is_window_active && !blockedByDiscount && isCashDiscount && !isApplied && ticket.length > 0 && !categoryMatched && (
                                        <p className="truncate text-[10px] text-amber-300">
                                          Needs: {pk.applicable_category_names.join(', ')}
                                        </p>
                                      )}
                                    </div>
                                    <div className="flex shrink-0 items-center gap-1">
                                      {pk.is_claimed ? (
                                        <span className="rounded-full bg-white/10 px-2 py-0.5 text-[10px] font-semibold text-white/60">
                                          Claimed
                                        </span>
                                      ) : pk.daily_limit_reached ? (
                                        <span className="rounded-full bg-amber-400/15 px-2 py-0.5 text-[10px] font-semibold text-amber-200">
                                          Daily Cap
                                        </span>
                                      ) : isChallenge && pk.current_count < pk.target_count ? (
                                        <button
                                          type="button"
                                          disabled={loyaltyLoading || !pk.can_increment}
                                          onClick={() => void handleProgressCatalogPerk(attachedPass.pass.id, pk.id)}
                                          className="rounded-full bg-white/15 px-2.5 py-1 text-[10px] font-bold text-white hover:bg-white/25 disabled:opacity-40"
                                        >
                                          +1 ({pk.current_count}/{pk.target_count})
                                        </button>
                                      ) : isApplied ? (
                                        <button
                                          type="button"
                                          onClick={() => handlePerkRedeemClick(attachedPass.pass.id, pk)}
                                          className="rounded-full bg-emerald-500 px-2.5 py-1 text-[10px] font-bold text-brand-black hover:bg-emerald-400"
                                        >
                                          {isFreeItem ? 'Added ✓' : 'Applied ✓'}
                                        </button>
                                      ) : (
                                        <button
                                          type="button"
                                          disabled={loyaltyLoading || !pk.can_redeem_now || blockedByTicket}
                                          onClick={() => handlePerkRedeemClick(attachedPass.pass.id, pk)}
                                          className="rounded-full bg-[#d9b15e] px-2.5 py-1 text-[10px] font-bold text-brand-black hover:bg-[#e6c884] disabled:bg-white/10 disabled:text-white/40"
                                        >
                                          {isFreeItem
                                            ? pk.verification_mode === 'otp_or_id'
                                              ? 'Verify & Add'
                                              : `Add Free ×${pk.reward_quantity || 1}`
                                            : isCashDiscount
                                              ? pk.verification_mode === 'otp_or_id'
                                                ? `Verify -₱${pk.discount_amount}`
                                                : `Apply -₱${pk.discount_amount}`
                                              : pk.verification_mode === 'otp_or_id'
                                                ? 'Verify'
                                                : 'Redeem'}
                                        </button>
                                      )}
                                    </div>
                                  </div>
                                );
                              })}
                          </div>
                        )}
                      </div>
                    )}
                    {loyaltyMsg && <p className="font-medium text-emerald-300">{loyaltyMsg}</p>}
                  </div>
                )}

                {attachedLoyalty && (
                  <div className="mt-2 space-y-2 rounded-xl bg-brand-green-dark/25 p-2.5 text-xs">
                    <div className="flex items-center justify-between gap-2">
                      <div className="min-w-0">
                        <p className="truncate font-semibold text-white">{attachedLoyalty.customer.name}</p>
                        <p className="truncate font-mono text-[11px] text-white/65">{attachedLoyalty.card.card_number}</p>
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

                    {!attachedPass && attachedLoyalty.taste_profile?.has_profile && (
                      <div className="rounded-lg border border-emerald-400/25 bg-emerald-500/10 px-2.5 py-1.5 text-[11px] text-emerald-100">
                        <p className="flex items-center gap-1 font-semibold text-emerald-300">
                          <Sparkles className="size-3 shrink-0" aria-hidden />
                          Palate: {attachedLoyalty.taste_profile.headline}
                        </p>
                        {attachedLoyalty.taste_profile.notes.length > 0 && (
                          <p className="mt-0.5 truncate text-white/65">
                            Notes: {attachedLoyalty.taste_profile.notes.join(', ')}
                          </p>
                        )}
                      </div>
                    )}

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
            )}
          </div>

          {/* Items */}
          <div className="my-3 max-h-52 flex-1 space-y-1.5 overflow-y-auto pr-1">
            {!hasAnyTicketLine ? (
              <p className="rounded-2xl border border-dashed border-white/10 px-3 py-6 text-center text-xs text-white/45 sm:text-sm">
                Tap products from the menu to build an order
              </p>
            ) : (
              <>
              {ticket.map((item) => {
                const combo = extractComboDetails(item.customizations);
                const canCombo = isComboEligibleProduct(
                  { category_id: item.category_id, category_name: item.category_name },
                  comboCfg,
                );
                return (
                <div key={item.line_key} className="rounded-xl bg-white/5 p-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-xs font-semibold text-white sm:text-sm">{item.name}</p>
                      {(() => {
                        const modChips = formatModifierChips(item.customizations);
                        return modChips.length > 0 ? (
                          <p className="truncate text-[10px] font-medium text-sky-300">
                            {modChips.join(' · ')}
                          </p>
                        ) : null;
                      })()}
                      <p className="text-[11px] tabular-nums text-brand-green sm:text-xs">{formatPrice(item.price * item.quantity)}</p>
                    </div>
                    <div className="flex shrink-0 items-center gap-1">
                      <button
                        type="button"
                        onClick={() => updateQty(item.line_key, -1)}
                        className="flex size-7 items-center justify-center rounded-lg bg-white/10 hover:bg-white/20"
                        aria-label={`Decrease ${item.name}`}
                      >
                        <Minus className="size-3" />
                      </button>
                      <span className="min-w-6 text-center text-xs font-bold tabular-nums sm:text-sm">{item.quantity}</span>
                      <button
                        type="button"
                        onClick={() => updateQty(item.line_key, 1)}
                        className="flex size-7 items-center justify-center rounded-lg bg-white/10 hover:bg-white/20"
                        aria-label={`Increase ${item.name}`}
                      >
                        <Plus className="size-3" />
                      </button>
                    </div>
                  </div>
                  {(combo || canCombo) && (
                    <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
                      {combo ? (
                        <button
                          type="button"
                          onClick={() => setComboPickerLineKey(item.line_key)}
                          className="inline-flex items-center gap-1 rounded-full bg-brand-green-dark/60 px-2 py-0.5 text-[10px] font-semibold text-emerald-200 ring-1 ring-emerald-400/30 hover:bg-brand-green-dark"
                        >
                          <Sparkles className="size-2.5" aria-hidden />
                          Combo: {formatComboBadgeText(combo)}
                        </button>
                      ) : (
                        <button
                          type="button"
                          onClick={() => setComboPickerLineKey(item.line_key)}
                          className="inline-flex items-center gap-1 rounded-full border border-emerald-400/30 bg-emerald-500/10 px-2 py-0.5 text-[10px] font-semibold text-emerald-300 hover:bg-emerald-500/20"
                        >
                          <Sparkles className="size-2.5" aria-hidden />
                          + Combo (+{formatPrice(comboCfg.addon_price)})
                        </button>
                      )}
                    </div>
                  )}
                </div>
                );
              })}
              {appliedFreeItems.map((fi) => (
                <div
                  key={`free-${fi.perk.id}`}
                  className="flex items-center justify-between gap-2 rounded-xl border border-emerald-400/35 bg-emerald-500/10 p-2.5"
                >
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-xs font-semibold text-white sm:text-sm">
                      {fi.quantity}× {fi.product.name}
                    </p>
                    <p className="truncate text-[10px] font-semibold text-[#f3d88e]">
                      FREE PERK · {fi.perk.title} (Comp {formatPrice(fi.product.price * fi.quantity)})
                    </p>
                  </div>
                  <div className="flex shrink-0 items-center gap-2">
                    <span className="rounded-full bg-emerald-500/25 px-2 py-0.5 text-[10px] font-bold text-emerald-200">
                      ₱0.00
                    </span>
                    <button
                      type="button"
                      onClick={() => setAppliedFreeItems((prev) => prev.filter((x) => x.perk.id !== fi.perk.id))}
                      className="rounded-lg bg-white/10 p-1 text-white/75 hover:bg-white/20"
                      aria-label={`Remove ${fi.product.name}`}
                    >
                      <X className="size-3" />
                    </button>
                  </div>
                </div>
              ))}
              {appliedBirthdayDrink && (
                <div className="flex items-center justify-between gap-2 rounded-xl border border-[#d9b15e]/50 bg-[#d9b15e]/15 p-2.5">
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-xs font-semibold text-white sm:text-sm">
                      1× {appliedBirthdayDrink.product.name}
                    </p>
                    <p className="truncate text-[10px] font-semibold text-[#f3d88e]">
                      BIRTHDAY FREE DRINK (Comp {formatPrice(appliedBirthdayDrink.product.price)})
                    </p>
                  </div>
                  <div className="flex shrink-0 items-center gap-2">
                    <span className="rounded-full bg-[#d9b15e]/30 px-2 py-0.5 text-[10px] font-bold text-[#f3d88e]">
                      ₱0.00
                    </span>
                    <button
                      type="button"
                      onClick={() => setAppliedBirthdayDrink(null)}
                      className="rounded-lg bg-white/10 p-1 text-white/75 hover:bg-white/20"
                      aria-label="Remove birthday free drink"
                    >
                      <X className="size-3" />
                    </button>
                  </div>
                </div>
              )}
              </>
            )}
          </div>

          {/* Discount */}
          <div>
            <select
              value={discountType}
              onChange={(e) => {
                const next = e.target.value as PosDiscountType | 'none';
                setDiscountType(next);
                if (
                  (next === 'senior' || next === 'pwd') &&
                  (appliedPerks.length > 0 || appliedFreeItems.length > 0 || appliedBirthdayDrink)
                ) {
                  setAppliedPerks([]);
                  setAppliedFreeItems([]);
                  setAppliedBirthdayDrink(null);
                  setLoyaltyMsg('Arbiter Pass perks cleared — cannot combine with Senior/PWD.');
                }
              }}
              aria-label="Apply discount"
              className="h-9 w-full min-w-0 rounded-xl border border-white/15 bg-brand-black px-3 text-xs text-white focus:border-brand-green focus:outline-none sm:text-sm"
            >
              <option value="none">No Discount</option>
              {Object.entries(DISCOUNTS)
                .filter(([k]) => k !== 'arbiter_pass' || Boolean(attachedPass?.pass.is_active))
                .map(([k, v]) => (
                  <option key={k} value={k}>
                    {k === 'arbiter_pass' && attachedPass?.pass.is_active
                      ? `Arbiter Pass VIP (${attachedPass.discount_percent}%)`
                      : v.label}
                  </option>
                ))}
            </select>
            <p className="mt-1 px-1 text-[10px] text-white/45">
              Senior/PWD non-stackable. Fixed-peso VIP perks stack on top of Arbiter Pass %.
            </p>
            {appliedPerks.length > 0 && (
              <div className="mt-1.5 flex flex-wrap gap-1">
                {appliedPerks.map((ap) => (
                  <button
                    key={ap.perk.id}
                    type="button"
                    onClick={() => setAppliedPerks((prev) => prev.filter((x) => x.perk.id !== ap.perk.id))}
                    className="inline-flex items-center gap-1 rounded-full bg-[#d9b15e]/20 px-2 py-0.5 text-[10px] font-semibold text-[#f3d88e] ring-1 ring-[#d9b15e]/40 hover:bg-[#d9b15e]/30"
                  >
                    {ap.perk.title} (-{formatPrice(ap.perk.discount_amount)})
                    <X className="size-2.5" aria-hidden />
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* Payment */}
          <div className="mt-2.5 grid grid-cols-3 gap-1.5 sm:gap-2">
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
                  'flex h-9 items-center justify-center gap-1 rounded-xl text-xs font-semibold',
                  paymentMethod === id ? 'bg-brand-green text-white' : 'bg-white/10 text-white/70',
                )}
              >
                <Icon className="size-3.5" aria-hidden /> {label}
              </button>
            ))}
          </div>

          {paymentMethod === 'cash' ? (
            <div className="mt-2.5 space-y-1.5">
              <div className="flex flex-wrap gap-1.5">
                {[total, 100, 200, 500, 1000].map((amt, i) => (
                  <button
                    key={i}
                    type="button"
                    onClick={() => setAmountTendered(String(amt))}
                    className="h-7 rounded-full bg-white/10 px-2.5 text-[11px] font-semibold hover:bg-white/20"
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
                className="h-9 w-full min-w-0 rounded-xl border border-white/15 bg-white/5 px-3 text-xs text-white placeholder:text-white/40 focus:border-brand-green focus:outline-none sm:text-sm"
              />
            </div>
          ) : (
            <input
              type="text"
              value={referenceNumber}
              onChange={(e) => setReferenceNumber(e.target.value)}
              placeholder={`${paymentMethod.toUpperCase()} reference number`}
              className="mt-2.5 h-9 w-full min-w-0 rounded-xl border border-white/15 bg-white/5 px-3 text-xs text-white placeholder:text-white/40 focus:border-brand-green focus:outline-none sm:text-sm"
            />
          )}

          {/* Totals */}
          <dl className="mt-3 space-y-1 border-t border-white/10 pt-2.5 text-xs sm:text-sm">
            <div className="flex justify-between text-white/65">
              <dt>Subtotal</dt>
              <dd className="tabular-nums">{formatPrice(subtotal)}</dd>
            </div>
            {vipDiscountAmount > 0 && (
              <div className="flex justify-between text-brand-green">
                <dt>
                  {discountType === 'arbiter_pass'
                    ? `VIP Discount (${discountPercent}%)`
                    : `Discount (${discountPercent}%)`}
                </dt>
                <dd className="tabular-nums">-{formatPrice(vipDiscountAmount)}</dd>
              </div>
            )}
            {perkDiscountAmount > 0 && (
              <div className="flex justify-between text-[#f3d88e]">
                <dt>Arbiter Pass Perks</dt>
                <dd className="tabular-nums">-{formatPrice(perkDiscountAmount)}</dd>
              </div>
            )}
            <div className="flex justify-between text-base font-bold text-white sm:text-lg">
              <dt>Total</dt>
              <dd className="tabular-nums text-brand-green">{formatPrice(total)}</dd>
            </div>
            {changeDue > 0 && (
              <div className="flex justify-between text-xs font-semibold text-amber-300 sm:text-sm">
                <dt>Change Due</dt>
                <dd className="tabular-nums">{formatPrice(changeDue)}</dd>
              </div>
            )}
          </dl>

          <div className="mt-3 grid grid-cols-3 gap-2">
            <Button
              type="button"
              variant="secondary"
              disabled={ticket.length === 0 || submitting}
              onClick={() => void handleHold()}
              className="h-10 border border-white/15 bg-white/10 text-xs text-white hover:bg-white/20 sm:h-11 sm:text-sm"
            >
              Hold
            </Button>
            <Button
              type="button"
              disabled={!hasAnyTicketLine}
              loading={submitting}
              onClick={() => void handleCharge()}
              className="col-span-2 h-10 text-xs sm:h-11 sm:text-sm"
            >
              {total === 0 && hasAnyTicketLine ? 'Complete Free Order (₱0.00)' : `Charge ${formatPrice(total)}`}
            </Button>
          </div>
        </aside>
      </div>

      {/* Mobile Sticky Bottom Ticket Bar */}
      {mobilePane === 'menu' && (
        <div className="fixed inset-x-3 bottom-3 z-30 flex items-center justify-between gap-3 rounded-2xl border border-brand-green/40 bg-brand-green-dark px-4 py-2.5 text-white shadow-2xl lg:hidden">
          <div className="min-w-0">
            {ticketCount > 0 ? (
              <p className="truncate text-sm font-bold tabular-nums">
                {ticketCount} item{ticketCount === 1 ? '' : 's'} · {formatPrice(total)}
              </p>
            ) : (
              <p className="truncate text-xs font-medium text-white/85">
                Tap items to start a ticket
              </p>
            )}
          </div>
          <button
            type="button"
            onClick={() => setMobilePane('ticket')}
            className="inline-flex h-8 shrink-0 items-center gap-1 rounded-full bg-white px-3 text-xs font-bold text-brand-green-dark transition-colors hover:bg-leaf-50"
          >
            View Ticket <ArrowRight className="size-3.5" aria-hidden />
          </button>
        </div>
      )}

      {/* Order Slip Modal */}
      {receipt && (
        <div role="dialog" aria-modal="true" aria-labelledby="pos-receipt-title" className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4">
          <div className="w-full max-w-md rounded-2xl bg-white p-4 text-brand-black shadow-2xl sm:rounded-3xl sm:p-6">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2 text-brand-green-dark">
                <CheckCircle2 className="size-5 sm:size-6" />
                <div>
                  <h2 id="pos-receipt-title" className="font-display text-lg font-bold leading-tight sm:text-2xl">Order Slip — Sale Completed</h2>
                  <p className="text-[11px] font-semibold uppercase tracking-wider text-ink-500">Not an Official Invoice</p>
                </div>
              </div>
              <button type="button" onClick={() => setReceipt(null)} aria-label="Close order slip" className="rounded-full p-1 text-ink-500 hover:bg-ink-100">
                <X className="size-5" />
              </button>
            </div>
            <p className="mt-2 font-mono text-sm text-ink-500">{receipt.order.order_number}</p>
            <ul className="mt-4 divide-y divide-ink-100 text-sm">
              {receipt.order.items.map((i, idx) => (
                <li key={idx} className="flex items-start justify-between gap-2 py-2">
                  <div className="min-w-0">
                    <span className="font-medium">
                      {i.quantity}× {i.product_name}
                    </span>
                    {i.is_complimentary && (
                      <p className="mt-0.5 text-[10px] font-bold text-brand-green-dark">
                        FREE · {i.comp_label || 'VIP Perk'}
                        {i.comp_claim_code ? ` (${i.comp_claim_code})` : ''}
                        {i.comp_original_price ? ` · Reg. ${formatPrice(i.comp_original_price * i.quantity)}` : ''}
                      </p>
                    )}
                  </div>
                  <span className={cn('shrink-0 font-semibold', i.is_complimentary && 'text-brand-green-dark')}>
                    {i.is_complimentary ? 'FREE' : formatPrice(i.total)}
                  </span>
                </li>
              ))}
            </ul>
            <div className="mt-4 space-y-1 border-t border-ink-100 pt-3 text-sm">
              {receipt.order.discount_amount > 0 && (() => {
                const perkDisc = Number(receipt.arbiter_pass?.perk_discount_amount ?? receipt.order.perk_discount_amount ?? 0);
                const vipOrPctDisc = Math.max(0, Math.round((receipt.order.discount_amount - perkDisc) * 100) / 100);
                return (
                  <>
                    <div className="flex justify-between text-ink-600">
                      <span>Subtotal</span>
                      <span className="tabular-nums">{formatPrice(receipt.order.subtotal)}</span>
                    </div>
                    {vipOrPctDisc > 0 && (
                      <div
                        className={cn(
                          'flex justify-between font-semibold',
                          receipt.order.discount_type === 'arbiter_pass' ? 'text-amber-800' : 'text-brand-green-dark',
                        )}
                      >
                        <span>
                          {receipt.order.discount_type === 'arbiter_pass'
                            ? `Arbiter Pass VIP Discount (${receipt.arbiter_pass?.discount_percent ?? 5}%)`
                            : receipt.order.discount_type === 'senior'
                              ? 'Senior Citizen Discount'
                              : receipt.order.discount_type === 'pwd'
                                ? 'PWD Discount'
                                : 'Discount'}
                        </span>
                        <span className="tabular-nums">-{formatPrice(vipOrPctDisc)}</span>
                      </div>
                    )}
                    {perkDisc > 0 && (
                      <div className="space-y-0.5 text-brand-green-dark">
                        {(receipt.arbiter_pass?.applied_perks?.length ?? 0) > 0 ? (
                          receipt.arbiter_pass!.applied_perks!.map((ap) => (
                            <div key={ap.claim_code} className="flex justify-between text-xs font-semibold">
                              <span>
                                {ap.title} <span className="font-mono text-[10px] opacity-75">({ap.claim_code})</span>
                              </span>
                              <span className="tabular-nums">-{formatPrice(ap.discount_amount)}</span>
                            </div>
                          ))
                        ) : (
                          <div className="flex justify-between font-semibold">
                            <span>Arbiter Pass Perk Discount</span>
                            <span className="tabular-nums">-{formatPrice(perkDisc)}</span>
                          </div>
                        )}
                      </div>
                    )}
                  </>
                );
              })()}
              <div className="flex justify-between text-base font-bold">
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
            {(receipt.arbiter_pass || receipt.order.is_vip_order) && (
              <div className="mt-3 rounded-2xl border border-[#d9b15e]/50 bg-[#141914] p-3.5 text-sm text-white">
                <div className="flex items-center justify-between gap-2">
                  <p className="flex items-center gap-1.5 font-bold text-[#f3d88e]">
                    <Crown className="size-4 shrink-0" aria-hidden />
                    Arbiter Pass VIP
                  </p>
                  {receipt.arbiter_pass?.discount_applied && (
                    <span className="rounded-full bg-[#d9b15e]/20 px-2 py-0.5 text-[10px] font-bold text-[#f3d88e]">
                      {receipt.arbiter_pass.discount_percent}% OFF
                    </span>
                  )}
                </div>
                <p className="mt-1 font-mono text-[11px] text-white/80">
                  {receipt.arbiter_pass?.member_name ?? receipt.order.customer_name ?? 'VIP Member'} ·{' '}
                  {receipt.arbiter_pass?.pass_number ?? receipt.order.arbiter_pass_number}
                </p>
                {receipt.arbiter_pass?.birth_month_eligible && (
                  <div className="mt-2">
                    <BirthMonthBadge />
                  </div>
                )}
              </div>
            )}
            <p className="mt-3 rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-[11px] leading-snug text-amber-900">
              <strong>Policy reminder:</strong> Order slips are not to be issued as official receipts. If the customer requests an Official Invoice, ask management for a copy.
            </p>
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
          <div className="max-h-[80dvh] w-full max-w-lg overflow-y-auto rounded-2xl bg-brand-black p-4 text-white ring-1 ring-white/15 sm:rounded-3xl sm:p-6" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-center justify-between">
              <h2 id="pos-held-title" className="font-display text-lg font-bold sm:text-2xl">Held Orders</h2>
              <button type="button" onClick={() => setModal('none')} aria-label="Close held orders" className="rounded-full p-1 text-white/60 hover:bg-white/10">
                <X className="size-5" />
              </button>
            </div>
            <div className="mt-3 space-y-2.5 sm:mt-4 sm:space-y-3">
              {heldOrders.length === 0 ? (
                <p className="py-5 text-center text-xs text-white/50 sm:py-8 sm:text-sm">No held orders today.</p>
              ) : (
                heldOrders.map((h) => (
                  <div key={h.id} className="flex items-center justify-between gap-3 rounded-2xl border border-white/10 bg-white/5 p-3 sm:p-4">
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
          <div className="max-h-[85dvh] w-full max-w-2xl overflow-y-auto rounded-2xl bg-brand-black p-4 text-white ring-1 ring-white/15 sm:rounded-3xl sm:p-6" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-center justify-between">
              <h2 id="pos-history-title" className="font-display text-lg font-bold sm:text-2xl">Today's POS Summary</h2>
              <button type="button" onClick={() => setModal('none')} aria-label="Close POS summary" className="rounded-full p-1 text-white/60 hover:bg-white/10">
                <X className="size-5" />
              </button>
            </div>
            {summary && (
              <div className="mt-4 space-y-3">
                <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                  {[
                    ['POS Orders', summary.total_orders],
                    ['Total Sales', formatPrice(summary.total_sales)],
                    ['Avg Ticket', formatPrice(summary.average_order)],
                    ['Voided', summary.voided_orders],
                  ].map(([label, val]) => (
                    <div key={String(label)} className="rounded-2xl bg-white/5 p-3">
                      <p className="text-xs text-white/55">{label}</p>
                      <p className="mt-1 font-bold text-brand-green tabular-nums">{val}</p>
                    </div>
                  ))}
                </div>

                <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3">
                  <div className="rounded-2xl border border-white/10 bg-white/5 p-3">
                    <p className="text-[11px] uppercase tracking-wider text-white/50">My Shift</p>
                    <p className="mt-0.5 text-sm font-bold text-white tabular-nums">
                      {formatPrice(summary.my_sales)}
                    </p>
                    <p className="text-[11px] text-white/55 tabular-nums">{summary.my_orders} order{summary.my_orders === 1 ? '' : 's'}</p>
                  </div>
                  <div className="rounded-2xl border border-white/10 bg-white/5 p-3">
                    <p className="text-[11px] uppercase tracking-wider text-white/50">Held Orders</p>
                    <p className="mt-0.5 text-sm font-bold text-amber-300 tabular-nums">{summary.held_orders}</p>
                    <p className="text-[11px] text-white/55">parked today</p>
                  </div>
                  <div className="col-span-2 rounded-2xl border border-white/10 bg-white/5 p-3 sm:col-span-1">
                    <p className="text-[11px] uppercase tracking-wider text-white/50">Drawer Split</p>
                    {summary.payment_breakdown.length === 0 ? (
                      <p className="mt-1 text-xs text-white/45">No payments yet</p>
                    ) : (
                      <ul className="mt-1 space-y-0.5 text-xs">
                        {summary.payment_breakdown.map((row) => (
                          <li key={row.method} className="flex items-center justify-between gap-2">
                            <span className="uppercase text-white/75">{row.method} ({row.count})</span>
                            <span className="font-semibold text-brand-green tabular-nums">{formatPrice(row.total)}</span>
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>
                </div>
              </div>
            )}
            <h3 className="mt-6 font-display text-lg font-bold">Recent Transactions</h3>
            <div className="mt-3 space-y-2">
              {transactions.map((t) => (
                <div key={t.id} className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-white/10 bg-white/5 p-3 text-sm">
                  <div>
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="font-mono font-semibold">{t.order_number}</span>
                      <Badge tone={t.status === 'cancelled' ? 'muted' : 'light'} className="capitalize">
                        {t.status}
                      </Badge>
                      {(t.is_vip_order || t.discount_type === 'arbiter_pass') && (
                        <VipBadge size="xs" passNumber={t.arbiter_pass_number} />
                      )}
                    </div>
                    <p className="text-xs text-white/55">
                      {t.item_count} items · {t.payment_method.toUpperCase()}
                      {t.discount_type === 'arbiter_pass' && Number(t.discount_amount ?? 0) > 0 && (
                        <span className="ml-1.5 font-semibold text-[#f3d88e]">
                          · VIP -{formatPrice(Number(t.discount_amount))}
                        </span>
                      )}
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

      {/* POS Perk Security Verification Modal */}
      <Modal
        open={Boolean(verifyPerkTarget && attachedPass)}
        onClose={() => setVerifyPerkTarget(null)}
        title={verifyPerkTarget ? `Verify Perk · ${verifyPerkTarget.title}` : 'Verify Perk'}
        maxWidthClass="sm:max-w-md"
        asForm
        onSubmit={(e) => {
          e.preventDefault();
          if (!verifyPerkTarget || !attachedPass) return;
          const opts = {
            verification_method:
              verifyPerkTarget.verification_mode === 'otp_or_id' ? perkVerifyMethod : ('none' as const),
            counter_otp:
              verifyPerkTarget.verification_mode === 'otp_or_id' && perkVerifyMethod === 'otp'
                ? perkOtpInput.trim()
                : undefined,
            notes: perkProofNotes.trim() || undefined,
          };
          if (verifyPerkTarget.is_free_item) {
            const linked = verifyPerkTarget.reward_product_id
              ? allPosProducts.get(verifyPerkTarget.reward_product_id)
              : undefined;
            if (linked) {
              attachFreeItemToTicket(verifyPerkTarget, linked, opts);
            } else {
              setVerifyPerkTarget(null);
              setFreePickerSearch('');
              setFreeItemPicker({ mode: 'perk', perk: verifyPerkTarget, verification: opts });
            }
            return;
          }
          if ((verifyPerkTarget.discount_amount ?? 0) > 0) {
            attachCashPerkToTicket(verifyPerkTarget, opts);
            return;
          }
          void handleRedeemCatalogPerk(attachedPass.pass.id, verifyPerkTarget.id, opts);
        }}
        busy={loyaltyLoading}
        footer={
          <>
            <Button type="button" variant="ghost" size="sm" onClick={() => setVerifyPerkTarget(null)}>
              Cancel
            </Button>
            <Button
              type="submit"
              size="sm"
              loading={loyaltyLoading}
              disabled={
                !verifyPerkTarget ||
                (verifyPerkTarget.min_order_amount > 0 && subtotal < verifyPerkTarget.min_order_amount) ||
                (verifyPerkTarget.verification_mode === 'otp_or_id' &&
                  perkVerifyMethod === 'otp' &&
                  perkOtpInput.trim().length < 4) ||
                (verifyPerkTarget.require_proof_note && perkProofNotes.trim().length < 3)
              }
            >
              Confirm &amp;{' '}
              {verifyPerkTarget?.is_free_item
                ? 'Add Free Item'
                : (verifyPerkTarget?.discount_amount ?? 0) > 0
                  ? 'Apply to Ticket'
                  : 'Redeem'}
            </Button>
          </>
        }
      >
        {verifyPerkTarget && attachedPass && (
          <div className="space-y-3 text-xs">
            <div className="flex items-center gap-2.5 rounded-xl border border-ink-200 bg-ink-50 p-2.5">
              <div className="flex size-10 shrink-0 items-center justify-center overflow-hidden rounded-full bg-brand-green-dark text-sm font-bold text-white">
                {assetUrl(attachedPass.pass.member_avatar) ? (
                  <img
                    src={assetUrl(attachedPass.pass.member_avatar)!}
                    alt={attachedPass.pass.member_name}
                    referrerPolicy="no-referrer"
                    className="h-full w-full object-cover"
                  />
                ) : (
                  (attachedPass.pass.member_name?.[0] ?? 'V').toUpperCase()
                )}
              </div>
              <div className="min-w-0">
                <p className="truncate font-semibold text-brand-black">{attachedPass.pass.member_name}</p>
                <p className="truncate text-[11px] text-ink-600">{verifyPerkTarget.reward_text}</p>
              </div>
            </div>

            {verifyPerkTarget.min_order_amount > 0 && (
              <div
                className={cn(
                  'rounded-xl border px-3 py-2 font-medium',
                  subtotal >= verifyPerkTarget.min_order_amount
                    ? 'border-brand-green/30 bg-leaf-50 text-brand-green-dark'
                    : 'border-red-200 bg-red-50 text-red-700',
                )}
              >
                Current ticket subtotal: <strong>{formatPrice(subtotal)}</strong> / Required:{' '}
                <strong>{formatPrice(verifyPerkTarget.min_order_amount)}</strong>
                {subtotal < verifyPerkTarget.min_order_amount && ' — Add more items to unlock this perk.'}
              </div>
            )}

            {verifyPerkTarget.verification_mode === 'otp_or_id' && (
              <div className="space-y-2">
                <p className="text-[11px] font-semibold text-brand-black">Member Verification</p>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => setPerkVerifyMethod('otp')}
                    className={cn(
                      'rounded-xl border px-3 py-2 text-xs font-semibold',
                      perkVerifyMethod === 'otp'
                        ? 'border-brand-green-dark bg-leaf-50 text-brand-green-dark'
                        : 'border-ink-200 bg-white text-ink-600',
                    )}
                  >
                    4-Digit PIN (App)
                  </button>
                  <button
                    type="button"
                    onClick={() => setPerkVerifyMethod('valid_id')}
                    className={cn(
                      'rounded-xl border px-3 py-2 text-xs font-semibold',
                      perkVerifyMethod === 'valid_id'
                        ? 'border-brand-green-dark bg-leaf-50 text-brand-green-dark'
                        : 'border-ink-200 bg-white text-ink-600',
                    )}
                  >
                    Verified Valid ID
                  </button>
                </div>

                {perkVerifyMethod === 'otp' ? (
                  <input
                    type="text"
                    inputMode="numeric"
                    maxLength={6}
                    required
                    value={perkOtpInput}
                    onChange={(e) => setPerkOtpInput(e.target.value.replace(/\D/g, '').slice(0, 4))}
                    placeholder="Enter member's 4-digit Counter Code"
                    className="h-10 w-full rounded-xl border border-ink-200 px-3 text-center font-mono text-lg font-bold tracking-[0.25em] focus:border-brand-green focus:outline-none"
                  />
                ) : (
                  <p className="rounded-xl bg-amber-50 px-3 py-2 text-[11px] text-amber-900">
                    Confirm the customer&apos;s valid ID matches <strong>{attachedPass.pass.member_name}</strong> before tapping Confirm.
                  </p>
                )}
              </div>
            )}

            <div className="space-y-1">
              <label className="text-[11px] font-semibold text-brand-black">
                Proof Note {verifyPerkTarget.require_proof_note ? <span className="text-red-600">*</span> : '(optional)'}
              </label>
              <input
                type="text"
                required={verifyPerkTarget.require_proof_note}
                minLength={verifyPerkTarget.require_proof_note ? 3 : undefined}
                value={perkProofNotes}
                onChange={(e) => setPerkProofNotes(e.target.value)}
                placeholder={
                  verifyPerkTarget.require_proof_note
                    ? 'e.g., Reviewer name / FB handle / ID check'
                    : 'Optional note for audit trail'
                }
                className="h-9 w-full rounded-xl border border-ink-200 px-3 text-xs focus:border-brand-green focus:outline-none"
              />
            </div>
          </div>
        )}
      </Modal>

      <QrScannerModal
        open={scannerOpen}
        onClose={() => setScannerOpen(false)}
        onScan={handleQrScan}
      />

      {/* Free Item / Birth-Month Drink Picker Modal */}
      <Modal
        open={Boolean(freeItemPicker)}
        onClose={() => setFreeItemPicker(null)}
        title={
          freeItemPicker?.mode === 'birthday'
            ? 'Select Birth-Month Free Drink'
            : `Select Free Reward · ${freeItemPicker?.perk?.title ?? ''}`
        }
        maxWidthClass="sm:max-w-md"
        footer={
          <Button type="button" variant="ghost" size="sm" onClick={() => setFreeItemPicker(null)}>
            Cancel
          </Button>
        }
      >
        {freeItemPicker && (
          <div className="space-y-3 text-xs">
            <input
              type="text"
              value={freePickerSearch}
              onChange={(e) => setFreePickerSearch(e.target.value)}
              placeholder="Search menu product..."
              className="h-9 w-full rounded-xl border border-ink-200 px-3 text-xs focus:border-brand-green focus:outline-none"
            />
            <div className="max-h-64 divide-y divide-ink-100 overflow-y-auto rounded-xl border border-ink-100">
              {pickerProducts.length === 0 ? (
                <p className="p-4 text-center text-ink-500">No matching products found.</p>
              ) : (
                pickerProducts.map((prod) => (
                  <button
                    key={prod.id}
                    type="button"
                    onClick={() => {
                      if (freeItemPicker.mode === 'birthday') {
                        setAppliedBirthdayDrink({ product: prod });
                        setLoyaltyMsg(`Added Birth-Month Free Drink: ${prod.name} (₱0.00) to ticket.`);
                        setFreeItemPicker(null);
                        setFreePickerSearch('');
                      } else if (freeItemPicker.perk) {
                        attachFreeItemToTicket(freeItemPicker.perk, prod, freeItemPicker.verification);
                      }
                    }}
                    className="flex w-full items-center justify-between gap-2 px-3 py-2 text-left hover:bg-leaf-50"
                  >
                    <div className="min-w-0">
                      <p className="truncate font-semibold text-brand-black">{prod.name}</p>
                      {prod.category_name && (
                        <p className="truncate text-[10px] text-ink-500">{prod.category_name}</p>
                      )}
                    </div>
                    <div className="shrink-0 text-right">
                      <span className="block font-bold text-brand-green-dark">FREE</span>
                      <span className="block text-[10px] text-ink-400 line-through">
                        {formatPrice(prod.price)}
                      </span>
                    </div>
                  </button>
                ))
              )}
            </div>
          </div>
        )}
      </Modal>

      {comboPickerLineKey && (() => {
        const line = ticket.find((i) => i.line_key === comboPickerLineKey);
        if (!line) return null;
        const currentCombo = extractComboDetails(line.customizations);
        return (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-xs">
            <div className="w-full max-w-md rounded-3xl border border-white/15 bg-[#121614] p-5 text-white shadow-2xl">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <p className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-emerald-300">
                    <Sparkles className="size-3.5" aria-hidden />
                    Combo Set (+{formatPrice(comboCfg.addon_price)})
                  </p>
                  <h3 className="mt-1 font-display text-lg font-bold">{line.name}</h3>
                  <p className="text-xs text-white/65">
                    Includes {comboCfg.included_soup} + {comboCfg.drink_size_label} selected drink:
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setComboPickerLineKey(null)}
                  className="rounded-full p-1.5 text-white/60 hover:bg-white/10 hover:text-white"
                  aria-label="Close combo picker"
                >
                  <X className="size-4" />
                </button>
              </div>

              <div className="mt-4 grid grid-cols-2 gap-2">
                {comboCfg.drink_options.map((drink) => {
                  const selected = currentCombo?.drinkId === drink.id;
                  return (
                    <button
                      key={drink.id}
                      type="button"
                      onClick={() =>
                        applyComboToLine(line.line_key, {
                          ...stripComboKeys(line.customizations),
                          ...buildComboCustomization(comboCfg, drink, line.special_instructions),
                        })
                      }
                      className={cn(
                        'rounded-2xl border px-3 py-2.5 text-left text-xs font-semibold transition-colors',
                        selected
                          ? 'border-brand-green bg-brand-green-dark text-white'
                          : 'border-white/15 bg-white/5 text-white/85 hover:border-brand-green hover:bg-white/10',
                      )}
                    >
                      <span className="block truncate">{drink.name}</span>
                      {drink.category_name && (
                        <span className="mt-0.5 block truncate text-[10px] font-normal text-white/50">
                          {drink.category_name}
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>

              <div className="mt-4 flex flex-wrap justify-end gap-2">
                {currentCombo && (
                  <button
                    type="button"
                    onClick={() => {
                      const baseCust = stripComboKeys(line.customizations);
                      const nextCust =
                        Object.keys(baseCust).length > 0
                          ? baseCust
                          : line.special_instructions
                            ? { special_instructions: line.special_instructions }
                            : null;
                      applyComboToLine(line.line_key, nextCust);
                    }}
                    className="rounded-full border border-red-400/35 bg-red-500/15 px-3.5 py-1.5 text-xs font-semibold text-red-200 hover:bg-red-500/25"
                  >
                    Switch to Ala Carte
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setComboPickerLineKey(null)}
                  className="rounded-full border border-white/20 px-3.5 py-1.5 text-xs font-semibold text-white/75 hover:bg-white/10"
                >
                  Cancel
                </button>
              </div>
            </div>
          </div>
        );
      })()}

      {customizingProduct && (() => {
        const parsed = parseProductOptions(customizingProduct.customization_options);
        const activeSize =
          parsed.size.find((s) => s.label === posSizeLabel) ??
          pickDefaultSizeOption(parsed.size, customizingProduct.price);
        const selectedAddOnObjs = parsed.add_ons.filter((a) => posAddOns.includes(a.label));
        const unitPrice = Math.round(
          ((activeSize ? activeSize.price : customizingProduct.price) +
            selectedAddOnObjs.reduce((s, a) => s + a.price_delta, 0)) * 100,
        ) / 100;

        return (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-xs">
            <div className="w-full max-w-md rounded-3xl border border-white/15 bg-[#121614] p-5 text-white shadow-2xl">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <p className="text-[11px] font-bold uppercase tracking-wider text-brand-green">
                    Customize Item
                  </p>
                  <h3 className="mt-0.5 font-display text-lg font-bold">{customizingProduct.name}</h3>
                </div>
                <button
                  type="button"
                  onClick={() => setCustomizingProduct(null)}
                  className="rounded-full p-1.5 text-white/60 hover:bg-white/10 hover:text-white"
                  aria-label="Close customize modal"
                >
                  <X className="size-4" />
                </button>
              </div>

              <div className="mt-4 space-y-4">
                {parsed.size.length > 0 && (
                  <div>
                    <p className="mb-1.5 text-[11px] font-semibold uppercase tracking-wider text-white/55">
                      Size / Volume
                    </p>
                    <div className="grid grid-cols-2 gap-2">
                      {parsed.size.map((opt) => {
                        const selected = activeSize?.label === opt.label;
                        return (
                          <button
                            key={opt.label}
                            type="button"
                            onClick={() => setPosSizeLabel(opt.label)}
                            className={cn(
                              'flex items-center justify-between rounded-2xl border px-3 py-2.5 text-xs font-semibold transition-colors',
                              selected
                                ? 'border-brand-green bg-brand-green-dark text-white'
                                : 'border-white/15 bg-white/5 text-white/85 hover:border-brand-green',
                            )}
                          >
                            <span>{opt.label}</span>
                            <span className="tabular-nums text-emerald-200">{formatPrice(opt.price)}</span>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}

                {parsed.temperature.length > 0 && (
                  <div>
                    <p className="mb-1.5 text-[11px] font-semibold uppercase tracking-wider text-white/55">
                      Temperature
                    </p>
                    <div className="flex flex-wrap gap-2">
                      {parsed.temperature.map((opt) => (
                        <button
                          key={opt}
                          type="button"
                          onClick={() => setPosTemp(opt)}
                          className={cn(
                            'rounded-full border px-3.5 py-1.5 text-xs font-semibold transition-colors',
                            posTemp === opt
                              ? 'border-brand-green bg-brand-green-dark text-white'
                              : 'border-white/15 bg-white/5 text-white/85 hover:border-brand-green',
                          )}
                        >
                          {opt}
                        </button>
                      ))}
                    </div>
                  </div>
                )}

                {parsed.style.length > 0 && (
                  <div>
                    <p className="mb-1.5 text-[11px] font-semibold uppercase tracking-wider text-white/55">
                      Style
                    </p>
                    <div className="flex flex-wrap gap-2">
                      {parsed.style.map((opt) => (
                        <button
                          key={opt}
                          type="button"
                          onClick={() => setPosStyle(opt)}
                          className={cn(
                            'rounded-full border px-3.5 py-1.5 text-xs font-semibold transition-colors',
                            posStyle === opt
                              ? 'border-brand-green bg-brand-green-dark text-white'
                              : 'border-white/15 bg-white/5 text-white/85 hover:border-brand-green',
                          )}
                        >
                          {opt}
                        </button>
                      ))}
                    </div>
                  </div>
                )}

                {parsed.add_ons.length > 0 && (
                  <div>
                    <p className="mb-1.5 text-[11px] font-semibold uppercase tracking-wider text-white/55">
                      Optional Add-Ons
                    </p>
                    <div className="space-y-1.5">
                      {parsed.add_ons.map((addon) => {
                        const selected = posAddOns.includes(addon.label);
                        return (
                          <button
                            key={addon.label}
                            type="button"
                            onClick={() =>
                              setPosAddOns((prev) =>
                                prev.includes(addon.label)
                                  ? prev.filter((x) => x !== addon.label)
                                  : [...prev, addon.label],
                              )
                            }
                            className={cn(
                              'flex w-full items-center justify-between rounded-2xl border px-3 py-2 text-xs font-semibold transition-colors',
                              selected
                                ? 'border-brand-green bg-brand-green-dark/45 text-white'
                                : 'border-white/15 bg-white/5 text-white/85 hover:border-brand-green',
                            )}
                          >
                            <span>{selected ? '✓ ' : '+ '}{addon.label}</span>
                            <span className="tabular-nums text-emerald-300">+{formatPrice(addon.price_delta)}</span>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}
              </div>

              <div className="mt-5 flex items-center justify-between gap-2">
                <button
                  type="button"
                  onClick={() => setCustomizingProduct(null)}
                  className="rounded-full border border-white/20 px-4 py-2 text-xs font-semibold text-white/75 hover:bg-white/10"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={() => {
                    const cust: Record<string, unknown> = {};
                    if (activeSize) {
                      cust.size = activeSize.label;
                      cust.size_price = activeSize.price;
                    }
                    if (posTemp) cust.temperature = posTemp;
                    if (posStyle) cust.style = posStyle;
                    if (selectedAddOnObjs.length > 0) cust.add_ons = selectedAddOnObjs;
                    addCustomizedToTicket(
                      customizingProduct,
                      Object.keys(cust).length > 0 ? cust : null,
                      unitPrice,
                    );
                    setCustomizingProduct(null);
                  }}
                  className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-full bg-brand-green px-4 py-2 text-xs font-bold text-white hover:bg-brand-green-dark sm:text-sm"
                >
                  Add to Ticket · {formatPrice(unitPrice)}
                </button>
              </div>
            </div>
          </div>
        );
      })()}
    </div>
  );
}

export default function PosPage() {
  return (
    <StationDutyGate station="pos" title="Point of Sale">
      <PosConsoleInner />
    </StationDutyGate>
  );
}
