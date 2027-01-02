import { useMemo, useState } from 'react';
import {
  Ban,
  Banknote,
  Cake,
  Check,
  Crown,
  Download,
  FileSpreadsheet,
  Pencil,
  Percent,
  Plus,
  Printer,
  Receipt,
  RefreshCw,
  RotateCcw,
  Search,
  Trash2,
  Undo2,
  X,
} from 'lucide-react';
import { Seo } from '@/components/Seo';
import { ArbiterPassCard } from '@/components/arbiter-pass/ArbiterPassCard';
import { Button } from '@/components/ui/Button';
import { Field, Input, Select } from '@/components/ui/Field';
import { Modal } from '@/components/ui/Modal';
import { Badge, Skeleton } from '@/components/ui/primitives';
import { downloadArbiterPassPng, openArbiterPassPrintWindow } from '@/lib/arbiterPassPrint';
import {
  useAdminArbiterPasses,
  useAdminArbiterPassLedger,
  useAdminArbiterPassPerks,
  useAdminCategories,
  useAdminProducts,
  useAdminUsers,
  useArbiterPassAdminMutations,
} from '@/lib/manageQueries';
import { errorMessage } from '@/lib/api';
import { cn, formatDate, formatPrice } from '@/lib/utils';
import type {
  ArbiterPassCatalogPerk,
  ArbiterPassPaymentEntryType,
  ArbiterPassPaymentMethod,
  ArbiterPassPaymentRecord,
  ArbiterPassPerkKind,
  ArbiterPassPerkRecord,
  ArbiterPassRecord,
} from '@/types/api';

const STATUS_TABS = ['all', 'pending', 'active', 'expired', 'revoked'] as const;
const WORKSPACE_TABS = [
  { id: 'members', label: 'Members' },
  { id: 'perks', label: 'Perks Catalog' },
  { id: 'ledger', label: 'Fee Ledger' },
  { id: 'discounts', label: 'Discounts & Perks' },
] as const;

const PERK_KIND_LABELS: Record<ArbiterPassPerkKind, string> = {
  voucher: '1× Voucher',
  time_window: 'Time Window',
  order_perk: 'Counter Perk',
  challenge: 'Challenge',
};
const RANGE_OPTIONS = [
  { id: 'all', label: 'All Time' },
  { id: 'month', label: 'This Month' },
  { id: '30d', label: 'Last 30d' },
  { id: 'year', label: 'This Year' },
] as const;

const PAYMENT_METHOD_LABELS: Record<ArbiterPassPaymentMethod, string> = {
  cash: 'Cash',
  gcash: 'GCash',
  bank_transfer: 'Bank Transfer',
  waived: 'Waived',
};

const ENTRY_TYPE_LABELS: Record<ArbiterPassPaymentEntryType, string> = {
  initial: 'Initial Fee',
  renewal: 'Renewal Fee',
  reissue: 'Card Reissue',
  adjustment: 'Adjustment',
};

function csvEscape(value: string | number | null | undefined): string {
  const s = value === null || value === undefined ? '' : String(value);
  if (/[",\n\r]/.test(s)) {
    return `"${s.replace(/"/g, '""')}"`;
  }
  return s;
}

function downloadCsv(filename: string, headers: string[], rows: Array<Array<string | number | null | undefined>>) {
  const lines = [headers.map(csvEscape).join(','), ...rows.map((r) => r.map(csvEscape).join(','))];
  const blob = new Blob([lines.join('\r\n')], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

function feeStatusBadge(pass: ArbiterPassRecord) {
  switch (pass.fee_status) {
    case 'paid':
      return <Badge tone="green">Paid {formatPrice(pass.total_fees_paid ?? 0)}</Badge>;
    case 'legacy':
      return <Badge tone="muted">Legacy / Waived (₱0)</Badge>;
    case 'waived':
      return <Badge tone="muted">Waived (₱0)</Badge>;
    case 'submitted':
      return (
        <Badge tone="muted" className="bg-sky-50 text-sky-800 ring-sky-200">
          GCash Ref: {pass.application_payment_reference}
        </Badge>
      );
    case 'counter_pending':
      return (
        <Badge tone="muted" className="bg-amber-50 text-amber-800 ring-amber-200">
          Pay at Counter · {formatPrice(pass.application_fee_amount ?? 300)}
        </Badge>
      );
    default:
      return <Badge tone="muted">Unpaid</Badge>;
  }
}

export default function AdminArbiterPassPage() {
  const [workspaceTab, setWorkspaceTab] = useState<(typeof WORKSPACE_TABS)[number]['id']>('members');
  const [range, setRange] = useState<(typeof RANGE_OPTIONS)[number]['id']>('all');
  const [statusFilter, setStatusFilter] = useState<(typeof STATUS_TABS)[number]>('all');
  const [search, setSearch] = useState('');
  const [ledgerMethod, setLedgerMethod] = useState<string>('all');
  const [ledgerType, setLedgerType] = useState<string>('all');
  const [selectedIds, setSelectedIds] = useState<number[]>([]);
  const [previewPass, setPreviewPass] = useState<ArbiterPassRecord | null>(null);

  // Grant modal state
  const [grantOpen, setGrantOpen] = useState(false);
  const [grantUserId, setGrantUserId] = useState('');
  const [grantNotes, setGrantNotes] = useState('');
  const [grantCollectFee, setGrantCollectFee] = useState(false);
  const [grantMethod, setGrantMethod] = useState<ArbiterPassPaymentMethod>('cash');
  const [grantAmount, setGrantAmount] = useState('300');
  const [grantRef, setGrantRef] = useState('');

  // Approve / Renew Fee Confirmation modal state
  const [feeAction, setFeeAction] = useState<{ mode: 'approve' | 'renew'; pass: ArbiterPassRecord } | null>(null);
  const [actionMethod, setActionMethod] = useState<ArbiterPassPaymentMethod>('cash');
  const [actionAmount, setActionAmount] = useState('300');
  const [actionRef, setActionRef] = useState('');
  const [actionNotes, setActionNotes] = useState('');

  // Standalone Record Payment modal state
  const [recordOpen, setRecordOpen] = useState(false);
  const [recordPassId, setRecordPassId] = useState('');
  const [recordType, setRecordType] = useState<ArbiterPassPaymentEntryType>('initial');
  const [recordMethod, setRecordMethod] = useState<ArbiterPassPaymentMethod>('cash');
  const [recordAmount, setRecordAmount] = useState('300');
  const [recordRef, setRecordRef] = useState('');
  const [recordNotes, setRecordNotes] = useState('');

  // Void / Refund modal state
  const [voidTarget, setVoidTarget] = useState<ArbiterPassPaymentRecord | null>(null);
  const [voidStatus, setVoidStatus] = useState<'voided' | 'refunded'>('voided');
  const [voidReason, setVoidReason] = useState('');

  // Perk Catalog Add/Edit modal state
  const [perkModalOpen, setPerkModalOpen] = useState(false);
  const [editingPerk, setEditingPerk] = useState<ArbiterPassCatalogPerk | null>(null);
  const [perkTitle, setPerkTitle] = useState('');
  const [perkReward, setPerkReward] = useState('');
  const [perkDesc, setPerkDesc] = useState('');
  const [perkKind, setPerkKind] = useState<ArbiterPassPerkKind>('order_perk');
  const [perkMonth, setPerkMonth] = useState('');
  const [perkMaxUses, setPerkMaxUses] = useState('');
  const [perkTargetCount, setPerkTargetCount] = useState('10');
  const [perkValue, setPerkValue] = useState('0');
  const [perkDiscountAmount, setPerkDiscountAmount] = useState('0');
  const [perkIsFreeItem, setPerkIsFreeItem] = useState(false);
  const [perkRewardProductId, setPerkRewardProductId] = useState('');
  const [perkRewardQty, setPerkRewardQty] = useState('1');
  const [perkCategoryIds, setPerkCategoryIds] = useState<number[]>([]);
  const [perkStartTime, setPerkStartTime] = useState('09:00');
  const [perkEndTime, setPerkEndTime] = useState('11:00');
  const [perkWeekdaysOnly, setPerkWeekdaysOnly] = useState(false);
  const [perkMaxPerDay, setPerkMaxPerDay] = useState('');
  const [perkMinOrder, setPerkMinOrder] = useState('0');
  const [perkVerifyMode, setPerkVerifyMode] = useState<'none' | 'otp_or_id'>('none');
  const [perkRequireProof, setPerkRequireProof] = useState(false);
  const [perkActive, setPerkActive] = useState(true);
  const [perkSortOrder, setPerkSortOrder] = useState('1');

  // Void Perk Redemption modal state
  const [voidPerkTarget, setVoidPerkTarget] = useState<ArbiterPassPerkRecord | null>(null);
  const [voidPerkReason, setVoidPerkReason] = useState('');

  const [feedback, setFeedback] = useState<{ tone: 'green' | 'red'; text: string } | null>(null);

  const { data, isLoading } = useAdminArbiterPasses({ status: statusFilter, search });
  const { data: ledger, isLoading: ledgerLoading } = useAdminArbiterPassLedger({
    range,
    search,
    payment_method: ledgerMethod,
    entry_type: ledgerType,
  });
  const { data: catalogPerks = [], isLoading: perksLoading } = useAdminArbiterPassPerks();
  const { data: shopCategories = [] } = useAdminCategories();
  const { data: shopProducts = [] } = useAdminProducts();
  const { data: users = [] } = useAdminUsers();
  const {
    approve,
    decline,
    renew,
    revoke,
    reissue,
    grant,
    recordPayment,
    voidPayment,
    createPerk,
    updatePerk,
    deletePerk,
    voidPerkRedemption,
  } = useArbiterPassAdminMutations();

  const items = data?.items ?? [];
  const summary = data?.summary;
  const config = data?.config;
  const defaultMembershipFee = Number(config?.membership_fee ?? 300);
  const defaultRenewalFee = Number(config?.renewal_fee ?? 300);
  const defaultReissueFee = Number(config?.reissue_fee ?? 0);

  const kpis = ledger?.kpis;
  const payments = ledger?.payments ?? [];
  const discounts = ledger?.discounts ?? [];
  const perks = ledger?.perks ?? [];

  const selectedPasses = useMemo(
    () => items.filter((p) => selectedIds.includes(p.id)),
    [items, selectedIds],
  );

  const toggleSelect = (id: number) => {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id],
    );
  };

  const runAction = async (fn: () => Promise<unknown>, successText: string) => {
    setFeedback(null);
    try {
      await fn();
      setFeedback({ tone: 'green', text: successText });
    } catch (err) {
      setFeedback({ tone: 'red', text: errorMessage(err) });
    }
  };

  const openApproveModal = (pass: ArbiterPassRecord) => {
    setFeeAction({ mode: 'approve', pass });
    setActionMethod(pass.application_payment_method === 'gcash' ? 'gcash' : 'cash');
    setActionAmount(String(pass.application_fee_amount ?? defaultMembershipFee));
    setActionRef(pass.application_payment_reference ?? '');
    setActionNotes('');
  };

  const openRenewModal = (pass: ArbiterPassRecord) => {
    setFeeAction({ mode: 'renew', pass });
    setActionMethod('cash');
    setActionAmount(String(defaultRenewalFee));
    setActionRef('');
    setActionNotes('');
  };

  const openRecordModal = (pass?: ArbiterPassRecord) => {
    setRecordPassId(pass ? String(pass.id) : items[0] ? String(items[0].id) : '');
    setRecordType('reissue');
    setRecordMethod('cash');
    setRecordAmount(String(defaultReissueFee > 0 ? defaultReissueFee : defaultMembershipFee));
    setRecordRef('');
    setRecordNotes('');
    setRecordOpen(true);
  };

  const openGrantModal = () => {
    setGrantUserId('');
    setGrantNotes('');
    setGrantCollectFee(false);
    setGrantMethod('cash');
    setGrantAmount(String(defaultMembershipFee));
    setGrantRef('');
    setGrantOpen(true);
  };

  const openCreatePerkModal = () => {
    setEditingPerk(null);
    setPerkTitle('');
    setPerkReward('');
    setPerkDesc('');
    setPerkKind('order_perk');
    setPerkMonth('');
    setPerkMaxUses('');
    setPerkTargetCount('10');
    setPerkValue('0');
    setPerkDiscountAmount('0');
    setPerkIsFreeItem(false);
    setPerkRewardProductId('');
    setPerkRewardQty('1');
    setPerkCategoryIds([]);
    setPerkStartTime('09:00');
    setPerkEndTime('11:00');
    setPerkWeekdaysOnly(false);
    setPerkMaxPerDay('1');
    setPerkMinOrder('0');
    setPerkVerifyMode('none');
    setPerkRequireProof(false);
    setPerkActive(true);
    setPerkSortOrder(String(catalogPerks.length + 1));
    setPerkModalOpen(true);
  };

  const openEditPerkModal = (perk: ArbiterPassCatalogPerk) => {
    setEditingPerk(perk);
    setPerkTitle(perk.title);
    setPerkReward(perk.reward_text);
    setPerkDesc(perk.description ?? '');
    setPerkKind(perk.perk_kind);
    setPerkMonth(perk.campaign_month ?? '');
    setPerkMaxUses(perk.max_uses ? String(perk.max_uses) : '');
    setPerkTargetCount(String(perk.target_count || 10));
    setPerkValue(String(perk.estimated_value ?? 0));
    setPerkDiscountAmount(String(perk.discount_amount ?? 0));
    setPerkIsFreeItem(Boolean(perk.is_free_item));
    setPerkRewardProductId(perk.reward_product_id ? String(perk.reward_product_id) : '');
    setPerkRewardQty(String(perk.reward_quantity || 1));
    setPerkCategoryIds(Array.isArray(perk.applicable_category_ids) ? perk.applicable_category_ids : []);
    setPerkStartTime(perk.start_time ?? '09:00');
    setPerkEndTime(perk.end_time ?? '11:00');
    setPerkWeekdaysOnly(Boolean(perk.weekdays_only));
    setPerkMaxPerDay(perk.max_uses_per_day ? String(perk.max_uses_per_day) : '');
    setPerkMinOrder(String(perk.min_order_amount ?? 0));
    setPerkVerifyMode(perk.verification_mode ?? 'none');
    setPerkRequireProof(Boolean(perk.require_proof_note));
    setPerkActive(Boolean(perk.is_active));
    setPerkSortOrder(String(perk.sort_order ?? 1));
    setPerkModalOpen(true);
  };

  const handleSavePerk = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!perkTitle.trim() || !perkReward.trim()) return;
    const payload = {
      title: perkTitle.trim(),
      reward_text: perkReward.trim(),
      description: perkDesc.trim() || null,
      perk_kind: perkKind,
      campaign_month: perkMonth.trim() || null,
      max_uses: perkMaxUses.trim() ? Math.max(1, Number(perkMaxUses)) : null,
      max_uses_per_day: perkMaxPerDay.trim() ? Math.max(1, Number(perkMaxPerDay)) : null,
      target_count: perkKind === 'challenge' ? Math.max(1, Number(perkTargetCount) || 10) : 1,
      estimated_value: Math.max(0, Number(perkValue) || 0),
      discount_amount: perkIsFreeItem ? 0 : Math.max(0, Number(perkDiscountAmount) || 0),
      is_free_item: perkIsFreeItem,
      reward_product_id: perkIsFreeItem && perkRewardProductId ? Number(perkRewardProductId) : null,
      reward_quantity: perkIsFreeItem ? Math.max(1, Number(perkRewardQty) || 1) : 1,
      min_order_amount: Math.max(0, Number(perkMinOrder) || 0),
      applicable_category_ids: perkCategoryIds.length > 0 ? perkCategoryIds : null,
      start_time: perkKind === 'time_window' ? perkStartTime : null,
      end_time: perkKind === 'time_window' ? perkEndTime : null,
      weekdays_only: perkKind === 'time_window' ? perkWeekdaysOnly : false,
      dine_in_takeout_only: true,
      verification_mode: perkVerifyMode,
      require_proof_note: perkRequireProof,
      is_active: perkActive,
      sort_order: Math.max(0, Number(perkSortOrder) || 0),
    };

    if (editingPerk) {
      await runAction(
        () => updatePerk.mutateAsync({ id: editingPerk.id, ...payload }),
        `Updated perk "${payload.title}".`,
      );
    } else {
      await runAction(
        () => createPerk.mutateAsync(payload),
        `Added perk "${payload.title}" to catalog.`,
      );
    }
    setPerkModalOpen(false);
  };

  const handleFeeActionSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!feeAction) return;
    const isWaived = actionMethod === 'waived';
    const payload = {
      id: feeAction.pass.id,
      waive_fee: isWaived,
      fee_amount: isWaived ? 0 : Math.max(0, Number(actionAmount) || 0),
      payment_method: actionMethod,
      payment_reference: !isWaived && actionRef.trim() ? actionRef.trim() : undefined,
      payment_notes: actionNotes.trim() || undefined,
    };

    if (feeAction.mode === 'approve') {
      await runAction(
        () => approve.mutateAsync({ ...payload, notes: actionNotes.trim() || undefined }),
        isWaived
          ? `Approved ${feeAction.pass.member_name}'s Arbiter Pass (fee waived).`
          : `Approved ${feeAction.pass.member_name}'s Arbiter Pass and recorded ${formatPrice(payload.fee_amount)} (${PAYMENT_METHOD_LABELS[actionMethod]}).`,
      );
    } else {
      await runAction(
        () => renew.mutateAsync(payload),
        isWaived
          ? `Renewed ${feeAction.pass.member_name}'s Arbiter Pass (fee waived).`
          : `Renewed ${feeAction.pass.member_name}'s Arbiter Pass and recorded ${formatPrice(payload.fee_amount)} (${PAYMENT_METHOD_LABELS[actionMethod]}).`,
      );
    }
    setFeeAction(null);
  };

  const handleGrant = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!grantUserId) return;
    const waived = !grantCollectFee || grantMethod === 'waived';
    await runAction(
      () =>
        grant.mutateAsync({
          user_id: Number(grantUserId),
          notes: grantNotes.trim() || undefined,
          waive_fee: waived,
          payment_method: waived ? 'waived' : grantMethod,
          fee_amount: waived ? 0 : Math.max(0, Number(grantAmount) || 0),
          payment_reference: !waived && grantRef.trim() ? grantRef.trim() : undefined,
        }),
      waived
        ? 'Arbiter Pass granted (fee waived) and activated for 1 year.'
        : `Arbiter Pass granted with ${formatPrice(Number(grantAmount) || 0)} fee recorded.`,
    );
    setGrantOpen(false);
  };

  const handleRecordPayment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!recordPassId) return;
    const isWaived = recordMethod === 'waived';
    const amt = isWaived ? 0 : Math.max(0, Number(recordAmount) || 0);
    await runAction(
      () =>
        recordPayment.mutateAsync({
          passId: Number(recordPassId),
          entry_type: recordType,
          amount: amt,
          payment_method: recordMethod,
          reference_number: !isWaived && recordRef.trim() ? recordRef.trim() : undefined,
          notes: recordNotes.trim() || undefined,
        }),
      `Recorded ${ENTRY_TYPE_LABELS[recordType]} (${isWaived ? 'Waived' : formatPrice(amt)}).`,
    );
    setRecordOpen(false);
  };

  const handleVoidPayment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!voidTarget || voidReason.trim().length < 3) return;
    await runAction(
      () =>
        voidPayment.mutateAsync({
          paymentId: voidTarget.id,
          reason: voidReason.trim(),
          status: voidStatus,
        }),
      `Fee entry #${voidTarget.id} marked as ${voidStatus}.`,
    );
    setVoidTarget(null);
    setVoidReason('');
  };

  const exportPaymentsCsv = () => {
    downloadCsv(
      `arbiter-pass-fee-ledger-${range}.csv`,
      ['ID', 'Date', 'Member', 'Email', 'Pass No', 'Card No', 'Type', 'Method', 'Reference', 'Amount', 'Status', 'Legacy', 'Received By', 'Notes', 'Void Reason'],
      payments.map((p) => [
        p.id,
        p.paid_at ?? '',
        p.member_name,
        p.member_email,
        p.pass_number ?? '',
        p.card_number ?? '',
        p.entry_type,
        p.payment_method,
        p.reference_number ?? '',
        p.amount.toFixed(2),
        p.status,
        p.is_legacy ? 'yes' : 'no',
        p.received_by_name ?? '',
        p.notes ?? '',
        p.void_reason ?? '',
      ]),
    );
  };

  const exportDiscountsCsv = () => {
    downloadCsv(
      `arbiter-pass-discounts-${range}.csv`,
      ['Order No', 'Date', 'Channel', 'Order Type', 'Member', 'Email', 'Pass No', 'Card No', 'Subtotal', 'VIP Discount', 'Net Total', 'Payment Method'],
      discounts.map((d) => [
        d.order_number,
        d.date ?? '',
        d.channel,
        d.order_type,
        d.member_name ?? '',
        d.member_email ?? '',
        d.pass_number ?? '',
        d.card_number ?? '',
        d.subtotal.toFixed(2),
        d.discount_amount.toFixed(2),
        d.total_amount.toFixed(2),
        d.payment_method,
      ]),
    );
  };

  return (
    <div className="space-y-3">
      <Seo title="Arbiter Pass VIP" path="/manage/admin/arbiter-pass" />

      {feedback && (
        <div
          role={feedback.tone === 'red' ? 'alert' : 'status'}
          className={cn(
            'rounded-2xl border px-4 py-2.5 text-xs font-semibold sm:text-sm',
            feedback.tone === 'green'
              ? 'border-brand-green/30 bg-leaf-50 text-brand-green-dark'
              : 'border-red-200 bg-red-50 text-red-700',
          )}
        >
          {feedback.text}
        </div>
      )}

      {/* Date Range Controls */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-1.5">
          {RANGE_OPTIONS.map((opt) => (
            <button
              key={opt.id}
              type="button"
              onClick={() => setRange(opt.id)}
              className={cn(
                'rounded-full px-3 py-1 text-xs font-semibold transition-colors',
                range === opt.id
                  ? 'bg-brand-black text-white'
                  : 'border border-ink-200 bg-white text-ink-600 hover:bg-ink-50',
              )}
            >
              {opt.label}
            </button>
          ))}
        </div>
        <p className="text-[11px] font-medium text-ink-500">
          Qualify: <strong className="text-brand-black">{formatPrice(config?.spend_threshold ?? 5000)}</strong> · Fee:{' '}
          <strong className="text-brand-black">{formatPrice(defaultMembershipFee)}</strong> · Renewal:{' '}
          <strong className="text-brand-black">{formatPrice(defaultRenewalFee)}</strong> · Discount:{' '}
          <strong className="text-brand-black">{config?.discount_percent ?? 5}%</strong>
        </p>
      </div>

      {/* Financial & Program KPI Strip */}
      <div className="grid grid-cols-2 gap-2.5 lg:grid-cols-4 sm:gap-3">
        <div className="min-w-0 rounded-2xl border border-ink-100 bg-white p-3 shadow-soft">
          <div className="flex items-center justify-between gap-2">
            <p className="truncate text-[10px] font-bold tracking-wider text-ink-500 uppercase">Fees Collected</p>
            <Banknote className="size-4 shrink-0 text-brand-green-dark" aria-hidden />
          </div>
          <p className="mt-1 font-display text-base font-bold text-brand-green-dark tabular-nums sm:text-xl">
            {formatPrice(kpis?.fees_collected ?? 0)}
          </p>
          <p className="mt-1 text-[11px] text-ink-500 tabular-nums">
            Cash {formatPrice(kpis?.fees_by_method.cash ?? 0)} · GCash {formatPrice(kpis?.fees_by_method.gcash ?? 0)}
          </p>
          <p className="text-[10px] text-ink-400 tabular-nums">
            {kpis?.fees_paid_count ?? 0} paid · {kpis?.legacy_count ?? 0} legacy · {kpis?.waived_count ?? 0} waived
          </p>
        </div>

        <div className="min-w-0 rounded-2xl border border-ink-100 bg-white p-3 shadow-soft">
          <div className="flex items-center justify-between gap-2">
            <p className="truncate text-[10px] font-bold tracking-wider text-ink-500 uppercase">VIP Discounts</p>
            <Percent className="size-4 shrink-0 text-amber-700" aria-hidden />
          </div>
          <p className="mt-1 font-display text-base font-bold text-amber-700 tabular-nums sm:text-xl">
            {formatPrice(kpis?.discounts_granted ?? 0)}
          </p>
          <p className="mt-1 text-[11px] text-ink-500 tabular-nums">
            Across {kpis?.discounted_orders_count ?? 0} completed order{kpis?.discounted_orders_count === 1 ? '' : 's'}
          </p>
          <p className="text-[10px] text-ink-400">Settled orders only (excl. cancelled)</p>
        </div>

        <div className="min-w-0 rounded-2xl border border-ink-100 bg-white p-3 shadow-soft">
          <div className="flex items-center justify-between gap-2">
            <p className="truncate text-[10px] font-bold tracking-wider text-ink-500 uppercase">Net Balance</p>
            <Receipt className="size-4 shrink-0 text-brand-black" aria-hidden />
          </div>
          <p
            className={cn(
              'mt-1 font-display text-base font-bold tabular-nums sm:text-xl',
              (kpis?.net_program_balance ?? 0) >= 0 ? 'text-brand-black' : 'text-red-700',
            )}
          >
            {formatPrice(kpis?.net_program_balance ?? 0)}
          </p>
          <p className="mt-1 text-[11px] text-ink-500 tabular-nums">
            VIP Sales: {formatPrice(kpis?.vip_order_revenue ?? 0)}
          </p>
          <p className="text-[10px] text-ink-400">Fees collected − discounts granted</p>
        </div>

        <div className="min-w-0 rounded-2xl border border-ink-100 bg-white p-3 shadow-soft">
          <div className="flex items-center justify-between gap-2">
            <p className="truncate text-[10px] font-bold tracking-wider text-ink-500 uppercase">Members &amp; Perks</p>
            <Crown className="size-4 shrink-0 text-[#b88b2e]" aria-hidden />
          </div>
          <p className="mt-1 font-display text-base font-bold text-brand-black tabular-nums sm:text-xl">
            {summary?.active ?? 0} <span className="text-xs font-medium text-ink-500">active</span>
          </p>
          <p className="mt-1 text-[11px] text-ink-500 tabular-nums">
            {summary?.pending ?? 0} pending · {summary?.expired ?? 0} expired
          </p>
          <p className="text-[10px] text-ink-400 tabular-nums">
            {kpis?.perks_redeemed_count ?? 0} perk{kpis?.perks_redeemed_count === 1 ? '' : 's'} redeemed
          </p>
        </div>
      </div>

      {/* Workspace Tabs + Search */}
      <div className="flex flex-col gap-2 rounded-2xl border border-ink-100 bg-white p-2.5 shadow-soft sm:flex-row sm:items-center sm:justify-between sm:p-3">
        <div className="flex flex-wrap items-center gap-1.5" role="tablist" aria-label="Arbiter Pass management view">
          {WORKSPACE_TABS.map((t) => (
            <button
              key={t.id}
              type="button"
              role="tab"
              aria-selected={workspaceTab === t.id}
              onClick={() => setWorkspaceTab(t.id)}
              className={cn(
                'rounded-full px-3.5 py-1.5 text-xs font-semibold transition-colors',
                workspaceTab === t.id
                  ? 'bg-brand-green-dark text-white'
                  : 'bg-ink-100 text-ink-600 hover:bg-ink-200',
              )}
            >
              {t.label}
              {t.id === 'members' && (summary?.pending ?? 0) > 0 && (
                <span className="ml-1.5 inline-flex items-center justify-center rounded-full bg-amber-300 px-1.5 text-[10px] font-bold text-brand-black">
                  {summary?.pending}
                </span>
              )}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="relative min-w-44 flex-1 sm:flex-none">
            <Search className="pointer-events-none absolute top-1/2 left-3 size-3.5 -translate-y-1/2 text-ink-400" aria-hidden />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search name, email, pass, order, ref..."
              className="h-9 w-full rounded-full border border-ink-200 bg-white pr-3 pl-8 text-xs focus:border-brand-green focus:outline-none"
            />
          </div>

          {workspaceTab === 'members' && selectedPasses.length > 0 && (
            <Button
              size="sm"
              variant="outline"
              onClick={() => void openArbiterPassPrintWindow(selectedPasses, 'sheet')}
            >
              <Printer className="size-3.5" aria-hidden /> Print Sheet ({selectedPasses.length})
            </Button>
          )}

          {workspaceTab === 'ledger' && (
            <>
              <Button size="sm" variant="outline" onClick={exportPaymentsCsv} disabled={payments.length === 0}>
                <FileSpreadsheet className="size-3.5" aria-hidden /> Export CSV
              </Button>
              <Button size="sm" onClick={() => openRecordModal()} disabled={items.length === 0}>
                <Plus className="size-3.5" aria-hidden /> Record Fee Entry
              </Button>
            </>
          )}

          {workspaceTab === 'discounts' && (
            <Button size="sm" variant="outline" onClick={exportDiscountsCsv} disabled={discounts.length === 0}>
              <FileSpreadsheet className="size-3.5" aria-hidden /> Export CSV
            </Button>
          )}

          {workspaceTab === 'members' && (
            <Button size="sm" onClick={openGrantModal}>
              <Plus className="size-3.5" aria-hidden /> Grant Pass
            </Button>
          )}

          {workspaceTab === 'perks' && (
            <Button size="sm" onClick={openCreatePerkModal}>
              <Plus className="size-3.5" aria-hidden /> Add Perk
            </Button>
          )}
        </div>
      </div>

      {/* TAB 1.5: PERKS CATALOG */}
      {workspaceTab === 'perks' && (
        <div className="space-y-2.5">
          {perksLoading ? (
            <div className="space-y-2">
              <Skeleton className="h-20 rounded-2xl" />
              <Skeleton className="h-20 rounded-2xl" />
            </div>
          ) : catalogPerks.length === 0 ? (
            <div className="rounded-2xl border border-ink-100 bg-white p-8 text-center text-sm text-ink-500">
              <p className="font-semibold text-brand-black">No monthly perks configured</p>
              <p className="mt-1 text-xs">Click Add Perk to create vouchers, time-window deals, or challenges.</p>
            </div>
          ) : (
            <div className="grid gap-2.5 md:grid-cols-2">
              {catalogPerks.map((pk) => (
                <article
                  key={pk.id}
                  className={cn(
                    'flex flex-col justify-between gap-2.5 rounded-2xl border bg-white p-3.5 shadow-soft',
                    pk.is_active ? 'border-ink-100' : 'border-ink-200 bg-ink-50/50 opacity-75',
                  )}
                >
                  <div className="space-y-1.5">
                    <div className="flex flex-wrap items-center justify-between gap-1.5">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="font-mono text-[10px] font-bold text-ink-400">#{pk.sort_order}</span>
                        <Badge tone="muted">{PERK_KIND_LABELS[pk.perk_kind]}</Badge>
                        <Badge tone={pk.is_active ? 'green' : 'dark'}>
                          {pk.is_active ? 'Active' : 'Paused'}
                        </Badge>
                      </div>
                      <span className="text-[10px] font-semibold text-ink-500 tabular-nums">
                        {pk.total_redemptions_count ?? 0} claimed
                      </span>
                    </div>

                    <h3 className="font-display text-sm font-bold text-brand-black">{pk.title}</h3>
                    <p className="text-xs font-semibold text-brand-green-dark">→ {pk.reward_text}</p>
                    <p className="text-[11px] text-ink-500">
                      {pk.perk_kind === 'challenge'
                        ? `Target: ${pk.target_count} stamps`
                        : pk.max_uses
                          ? `Limit: ${pk.max_uses}× per member`
                          : 'Repeatable counter perk'}
                      {pk.max_uses_per_day ? ` · ${pk.max_uses_per_day}/day` : ''}
                      {pk.min_order_amount > 0 ? ` · Min ${formatPrice(pk.min_order_amount)}` : ''}
                      {pk.start_time && pk.end_time
                        ? ` · ${pk.weekdays_only ? 'Mon–Fri ' : ''}${pk.start_time}–${pk.end_time}`
                        : ''}
                      {pk.campaign_month ? ` · Month: ${pk.campaign_month}` : ' · Always Active'}
                      {pk.estimated_value > 0 ? ` · Est. ${formatPrice(pk.estimated_value)}` : ''}
                    </p>
                    {(pk.is_free_item || pk.discount_amount > 0 || pk.applicable_category_names?.length > 0 || pk.verification_mode === 'otp_or_id' || pk.require_proof_note) && (
                      <div className="flex flex-wrap items-center gap-1">
                        {pk.is_free_item && (
                          <Badge tone="green">
                            FREE {pk.reward_quantity || 1}× {pk.reward_product_name || 'Choice'}
                          </Badge>
                        )}
                        {!pk.is_free_item && pk.discount_amount > 0 && (
                          <Badge tone="green">
                            POS -{formatPrice(pk.discount_amount)}/tx
                          </Badge>
                        )}
                        {pk.applicable_category_names?.length > 0 ? (
                          <Badge tone="muted">
                            {pk.applicable_category_names.join(', ')}
                          </Badge>
                        ) : pk.discount_amount > 0 ? (
                          <Badge tone="muted">All categories</Badge>
                        ) : null}
                        {pk.verification_mode === 'otp_or_id' && (
                          <Badge tone="muted" className="bg-sky-50 text-sky-800 ring-sky-200">
                            PIN or Valid ID
                          </Badge>
                        )}
                        {pk.require_proof_note && (
                          <Badge tone="muted" className="bg-amber-50 text-amber-800 ring-amber-200">
                            Proof note required
                          </Badge>
                        )}
                      </div>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center justify-end gap-1.5 border-t border-ink-100 pt-2">
                    <Button
                      size="sm"
                      variant="ghost"
                      onClick={() =>
                        void runAction(
                          () => updatePerk.mutateAsync({ id: pk.id, is_active: !pk.is_active }),
                          pk.is_active ? `Paused "${pk.title}".` : `Activated "${pk.title}".`,
                        )
                      }
                    >
                      {pk.is_active ? 'Pause' : 'Activate'}
                    </Button>
                    <Button size="sm" variant="outline" onClick={() => openEditPerkModal(pk)}>
                      <Pencil className="size-3.5" aria-hidden /> Edit
                    </Button>
                    <Button
                      size="sm"
                      variant="ghost"
                      className="text-red-600 hover:bg-red-50 hover:text-red-700"
                      onClick={() => {
                        if (!window.confirm(`Delete perk "${pk.title}"? Past redemption history will be preserved.`)) return;
                        void runAction(() => deletePerk.mutateAsync(pk.id), `Deleted "${pk.title}".`);
                      }}
                    >
                      <Trash2 className="size-3.5" aria-hidden />
                    </Button>
                  </div>
                </article>
              ))}
            </div>
          )}
        </div>
      )}

      {/* TAB 1: MEMBERS */}
      {workspaceTab === 'members' && (
        <div className="space-y-3">
          <div className="flex flex-wrap items-center gap-1.5">
            {STATUS_TABS.map((tab) => (
              <button
                key={tab}
                type="button"
                onClick={() => setStatusFilter(tab)}
                className={cn(
                  'rounded-full px-3 py-1 text-xs font-semibold capitalize transition-colors',
                  statusFilter === tab
                    ? 'bg-brand-black text-white'
                    : 'bg-white text-ink-600 ring-1 ring-ink-200 hover:bg-ink-50',
                )}
              >
                {tab}
              </button>
            ))}
          </div>

          {isLoading ? (
            <div className="space-y-2.5">
              <Skeleton className="h-24 rounded-2xl" />
              <Skeleton className="h-24 rounded-2xl" />
            </div>
          ) : items.length === 0 ? (
            <div className="rounded-2xl border border-ink-100 bg-white p-8 text-center text-sm text-ink-500">
              <Crown className="mx-auto size-7 text-ink-300" aria-hidden />
              <p className="mt-2 font-semibold text-brand-black">No Arbiter Passes found</p>
              <p className="mt-0.5 text-xs">
                Applications from qualified customers ({formatPrice(config?.spend_threshold ?? 5000)} spend) or manually granted VIPs will appear here.
              </p>
            </div>
          ) : (
            <div className="space-y-2">
              {items.map((p) => {
                const checked = selectedIds.includes(p.id);
                return (
                  <article
                    key={p.id}
                    className="flex flex-col gap-2.5 rounded-2xl border border-ink-100 bg-white p-3 shadow-soft sm:flex-row sm:items-center sm:justify-between sm:p-3.5"
                  >
                    <div className="flex min-w-0 items-start gap-3">
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={() => toggleSelect(p.id)}
                        aria-label={`Select ${p.member_name} for batch printing`}
                        className="mt-1 size-4 rounded accent-brand-green-dark"
                      />
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <p className="truncate font-display text-base font-bold text-brand-black">
                            {p.member_name}
                          </p>
                          <Badge
                            tone={
                              p.is_active
                                ? 'green'
                                : p.status === 'pending'
                                  ? 'muted'
                                  : 'dark'
                            }
                            className="capitalize"
                          >
                            {p.status}
                          </Badge>
                          {feeStatusBadge(p)}
                        </div>
                        <p className="mt-0.5 truncate text-xs text-ink-500">
                          {p.member_email}
                          {p.card_number && (
                            <>
                              {' '}· <span className="font-mono font-semibold text-brand-green-dark">{p.card_number}</span>
                            </>
                          )}
                          {' '}· <span className="font-mono font-semibold text-brand-black">{p.pass_number}</span>
                        </p>
                        <p className="mt-1 text-[11px] text-ink-500 tabular-nums">
                          Spend: {formatPrice(p.qualifying_spend)} · Fees Paid: {formatPrice(p.total_fees_paid ?? 0)} ·
                          Discounts Used: {formatPrice(p.total_discounts_granted ?? 0)} ({p.discounted_orders_count ?? 0}) ·
                          Perks: {p.perks_redeemed_count ?? 0}
                          {p.expires_at ? ` · Valid until ${formatDate(p.expires_at)}` : ''}
                        </p>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-1.5">
                      {p.status === 'pending' && (
                        <>
                          <Button size="sm" onClick={() => openApproveModal(p)}>
                            <Check className="size-3.5" aria-hidden /> Approve &amp; Collect Fee
                          </Button>
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={() => void runAction(() => decline.mutateAsync({ id: p.id }), 'Application declined.')}
                          >
                            <X className="size-3.5" aria-hidden /> Decline
                          </Button>
                        </>
                      )}

                      <Button size="sm" variant="outline" onClick={() => setPreviewPass(p)}>
                        <Printer className="size-3.5" aria-hidden /> Card / QR
                      </Button>

                      {(p.is_active || p.status === 'expired') && (
                        <Button size="sm" variant="ghost" onClick={() => openRenewModal(p)}>
                          <RotateCcw className="size-3.5" aria-hidden /> Renew
                        </Button>
                      )}

                      {p.status !== 'pending' && (
                        <Button size="sm" variant="ghost" onClick={() => openRecordModal(p)}>
                          <Banknote className="size-3.5" aria-hidden /> Record Fee
                        </Button>
                      )}

                      {p.is_active && (
                        <>
                          <Button
                            size="sm"
                            variant="ghost"
                            title="Reissue new QR if card was lost"
                            onClick={() => void runAction(() => reissue.mutateAsync(p.id), 'New QR code issued. Previous card invalidated.')}
                          >
                            <RefreshCw className="size-3.5" aria-hidden /> Reissue QR
                          </Button>
                          <Button
                            size="sm"
                            variant="ghost"
                            className="text-red-600 hover:bg-red-50 hover:text-red-700"
                            onClick={() => void runAction(() => revoke.mutateAsync({ id: p.id }), 'Arbiter Pass revoked.')}
                          >
                            <Ban className="size-3.5" aria-hidden /> Revoke
                          </Button>
                        </>
                      )}
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* TAB 2: FEE LEDGER */}
      {workspaceTab === 'ledger' && (
        <div className="space-y-3">
          <div className="flex flex-wrap items-center gap-2">
            <Select
              aria-label="Filter by payment method"
              value={ledgerMethod}
              onChange={(e) => setLedgerMethod(e.target.value)}
              className="h-9 min-w-36 flex-1 rounded-full text-xs sm:flex-none"
            >
              <option value="all">All Methods</option>
              <option value="cash">Cash</option>
              <option value="gcash">GCash</option>
              <option value="bank_transfer">Bank Transfer</option>
              <option value="waived">Waived / Legacy</option>
            </Select>
            <Select
              aria-label="Filter by entry type"
              value={ledgerType}
              onChange={(e) => setLedgerType(e.target.value)}
              className="h-9 min-w-36 flex-1 rounded-full text-xs sm:flex-none"
            >
              <option value="all">All Entry Types</option>
              <option value="initial">Initial Fee</option>
              <option value="renewal">Renewal Fee</option>
              <option value="reissue">Card Reissue</option>
              <option value="adjustment">Adjustment</option>
            </Select>
          </div>

          {ledgerLoading ? (
            <Skeleton className="h-48 rounded-2xl" />
          ) : payments.length === 0 ? (
            <div className="rounded-2xl border border-ink-100 bg-white p-8 text-center text-sm text-ink-500">
              <Banknote className="mx-auto size-7 text-ink-300" aria-hidden />
              <p className="mt-2 font-semibold text-brand-black">No membership fee entries yet</p>
              <p className="mt-0.5 text-xs">Approved passes, renewals, waived legacy grants, and manual fees will appear here.</p>
            </div>
          ) : (
            <div className="overflow-hidden rounded-2xl border border-ink-100 bg-white shadow-soft">
              {/* Mobile Card List */}
              <div className="divide-y divide-ink-100 md:hidden">
                {payments.map((entry) => (
                  <article
                    key={entry.id}
                    className={cn('space-y-2 p-3 text-xs', entry.status !== 'paid' && 'bg-ink-50/50 opacity-80')}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <p className="truncate font-semibold text-brand-black">{entry.member_name}</p>
                        <p className="mt-0.5 truncate font-mono text-[10px] text-ink-500">
                          {entry.pass_number} · {entry.paid_at ? formatDate(entry.paid_at) : '—'}
                        </p>
                      </div>
                      <div className="flex shrink-0 flex-col items-end gap-1">
                        <p
                          className={cn(
                            'font-display text-sm font-bold text-brand-black tabular-nums whitespace-nowrap',
                            entry.status !== 'paid' && 'line-through',
                          )}
                        >
                          {formatPrice(entry.amount)}
                        </p>
                        {entry.status === 'paid' ? (
                          <Badge tone={entry.is_legacy || entry.payment_method === 'waived' ? 'muted' : 'green'}>
                            {entry.is_legacy ? 'Legacy' : entry.payment_method === 'waived' ? 'Waived' : 'Paid'}
                          </Badge>
                        ) : (
                          <Badge tone="dark" className="capitalize">{entry.status}</Badge>
                        )}
                      </div>
                    </div>

                    <div className="grid grid-cols-2 gap-x-2.5 gap-y-1 rounded-xl bg-ink-50/70 px-2.5 py-1.5 text-[11px]">
                      <div className="min-w-0">
                        <span className="block text-[9px] font-bold tracking-wider text-ink-400 uppercase">Type</span>
                        <span className="block truncate font-medium text-brand-black">
                          {ENTRY_TYPE_LABELS[entry.entry_type] ?? entry.entry_type}
                        </span>
                      </div>
                      <div className="min-w-0">
                        <span className="block text-[9px] font-bold tracking-wider text-ink-400 uppercase">Method</span>
                        <span className="block truncate font-medium text-brand-black">
                          {entry.is_legacy
                            ? 'Legacy / Waived'
                            : PAYMENT_METHOD_LABELS[entry.payment_method] ?? entry.payment_method}
                        </span>
                      </div>
                      <div className="col-span-2 min-w-0">
                        <span className="text-[9px] font-bold tracking-wider text-ink-400 uppercase">By: </span>
                        <span className="text-ink-700">{entry.received_by_name ?? 'System'}</span>
                      </div>
                    </div>

                    {(entry.reference_number || entry.notes || entry.void_reason) && (
                      <div className="space-y-0.5 text-[11px]">
                        {entry.reference_number && (
                          <p className="font-mono text-ink-600">Ref: {entry.reference_number}</p>
                        )}
                        {entry.notes && (
                          <p className="wrap-break-word text-ink-500">{entry.notes}</p>
                        )}
                        {entry.void_reason && (
                          <p className="wrap-break-word font-medium text-red-700">Reason: {entry.void_reason}</p>
                        )}
                      </div>
                    )}

                    <div className="flex items-center justify-end border-t border-ink-100 pt-1.5">
                      {entry.status === 'paid' ? (
                        <Button
                          size="sm"
                          variant="ghost"
                          className="h-7 px-2 text-[11px] text-red-600 hover:bg-red-50 hover:text-red-700"
                          onClick={() => {
                            setVoidTarget(entry);
                            setVoidStatus('voided');
                            setVoidReason('');
                          }}
                        >
                          <Undo2 className="size-3" aria-hidden /> Void
                        </Button>
                      ) : (
                        <span className="text-[11px] font-medium text-ink-400">Locked</span>
                      )}
                    </div>
                  </article>
                ))}
              </div>

              {/* Desktop & Tablet Compact Table (no horizontal scroll) */}
              <div className="hidden md:block">
                <table className="w-full table-fixed text-left text-xs">
                  <thead className="border-b border-ink-100 bg-ink-50/70 text-[10px] font-bold tracking-wider text-ink-500 uppercase">
                    <tr>
                      <th className="w-[29%] px-2.5 py-2">Member / Date</th>
                      <th className="w-[28%] px-2.5 py-2">Type &amp; Method</th>
                      <th className="w-[15%] px-2.5 py-2">Recorded By</th>
                      <th className="w-[17%] px-2.5 py-2 text-right">Amount &amp; Status</th>
                      <th className="w-[11%] px-2.5 py-2 text-right">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-ink-100">
                    {payments.map((entry) => {
                      const methodLabel = entry.is_legacy
                        ? 'Legacy / Waived'
                        : PAYMENT_METHOD_LABELS[entry.payment_method] ?? entry.payment_method;
                      const typeLabel = ENTRY_TYPE_LABELS[entry.entry_type] ?? entry.entry_type;
                      const typeMethodLine = `${typeLabel} · ${methodLabel}`;
                      const metaLine = [
                        entry.reference_number ? `Ref: ${entry.reference_number}` : null,
                        entry.notes || null,
                      ]
                        .filter(Boolean)
                        .join(' · ');

                      return (
                        <tr key={entry.id} className={cn(entry.status !== 'paid' && 'bg-ink-50/40 opacity-75')}>
                          <td className="min-w-0 px-2.5 py-2 align-middle">
                            <p className="truncate font-semibold text-brand-black" title={entry.member_name}>
                              {entry.member_name}
                            </p>
                            <p
                              className="truncate font-mono text-[10px] text-ink-500 tabular-nums"
                              title={`${entry.pass_number ?? ''} · ${entry.paid_at ? formatDate(entry.paid_at) : '—'}`}
                            >
                              {entry.pass_number} · {entry.paid_at ? formatDate(entry.paid_at) : '—'}
                            </p>
                          </td>
                          <td className="min-w-0 px-2.5 py-2 align-middle">
                            <p className="truncate font-medium text-brand-black" title={typeMethodLine}>
                              {typeMethodLine}
                            </p>
                            {metaLine && (
                              <p className="truncate text-[10px] text-ink-500" title={metaLine}>
                                {metaLine}
                              </p>
                            )}
                          </td>
                          <td className="min-w-0 px-2.5 py-2 align-middle">
                            <p
                              className="truncate text-ink-600"
                              title={entry.received_by_name ?? 'System'}
                            >
                              {entry.received_by_name ?? 'System'}
                            </p>
                          </td>
                          <td className="min-w-0 px-2.5 py-2 text-right align-middle">
                            <div className="flex flex-col items-end gap-0.5">
                              <span
                                className={cn(
                                  'font-bold text-brand-black tabular-nums whitespace-nowrap',
                                  entry.status !== 'paid' && 'line-through',
                                )}
                              >
                                {formatPrice(entry.amount)}
                              </span>
                              {entry.status === 'paid' ? (
                                <Badge
                                  tone={entry.is_legacy || entry.payment_method === 'waived' ? 'muted' : 'green'}
                                  className="px-1.5 py-0 text-[10px]"
                                >
                                  {entry.is_legacy ? 'Legacy' : entry.payment_method === 'waived' ? 'Waived' : 'Paid'}
                                </Badge>
                              ) : (
                                <div className="flex max-w-full flex-col items-end">
                                  <Badge tone="dark" className="px-1.5 py-0 text-[10px] capitalize">
                                    {entry.status}
                                  </Badge>
                                  {entry.void_reason && (
                                    <p
                                      className="max-w-full truncate text-[10px] text-red-700"
                                      title={entry.void_reason}
                                    >
                                      {entry.void_reason}
                                    </p>
                                  )}
                                </div>
                              )}
                            </div>
                          </td>
                          <td className="min-w-0 px-2.5 py-2 text-right align-middle">
                            {entry.status === 'paid' ? (
                              <Button
                                size="sm"
                                variant="ghost"
                                className="h-7 px-2 text-[11px] text-red-600 hover:bg-red-50 hover:text-red-700"
                                onClick={() => {
                                  setVoidTarget(entry);
                                  setVoidStatus('voided');
                                  setVoidReason('');
                                }}
                              >
                                <Undo2 className="size-3" aria-hidden /> Void
                              </Button>
                            ) : (
                              <span className="text-[10px] text-ink-400">Locked</span>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>
      )}

      {/* TAB 3: DISCOUNTS & PERKS */}
      {workspaceTab === 'discounts' && (
        <div className="space-y-4">
          <section className="overflow-hidden rounded-2xl border border-ink-100 bg-white shadow-soft">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-ink-100 px-4 py-3">
              <div>
                <h3 className="font-display text-base font-bold text-brand-black">Completed VIP Discounted Orders</h3>
                <p className="text-[11px] text-ink-500">Tracks every completed/paid POS &amp; Online order where Arbiter Pass discount applied.</p>
              </div>
              <Badge tone="muted">{discounts.length} order{discounts.length === 1 ? '' : 's'}</Badge>
            </div>
            {ledgerLoading ? (
              <div className="p-4"><Skeleton className="h-32 rounded-xl" /></div>
            ) : discounts.length === 0 ? (
              <p className="p-6 text-center text-xs text-ink-500">No completed VIP discounted orders in this period yet.</p>
            ) : (
              <>
                {/* Mobile & Tablet Card List */}
                <div className="divide-y divide-ink-100 lg:hidden">
                  {discounts.map((d) => (
                    <article key={d.order_id} className="space-y-2 p-4 text-xs">
                      <div className="flex items-start justify-between gap-3">
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className="font-mono font-bold text-brand-black whitespace-nowrap">
                              {d.order_number}
                            </span>
                            <Badge tone={d.channel === 'pos' ? 'dark' : 'green'} className="uppercase">
                              {d.channel}
                            </Badge>
                          </div>
                          <p className="mt-1 truncate font-semibold text-brand-black">{d.member_name}</p>
                          <p className="font-mono text-[10px] whitespace-nowrap text-ink-500">
                            {d.card_number || d.pass_number}
                          </p>
                        </div>
                        <div className="shrink-0 text-right">
                          <p className="font-display text-sm font-bold text-amber-700 tabular-nums whitespace-nowrap">
                            -{formatPrice(d.discount_amount)}
                          </p>
                          {(d.perk_discount_amount ?? 0) > 0 && (
                            <p className="text-[10px] font-medium text-brand-green-dark tabular-nums whitespace-nowrap">
                              incl. -{formatPrice(d.perk_discount_amount ?? 0)} perk
                            </p>
                          )}
                          <p className="mt-0.5 text-[11px] text-ink-500 tabular-nums whitespace-nowrap">
                            {d.date ? formatDate(d.date) : '—'}
                          </p>
                        </div>
                      </div>
                      <div className="flex items-center justify-between rounded-xl bg-ink-50/70 px-3 py-2 text-[11px] tabular-nums">
                        <span className="text-ink-500">Subtotal {formatPrice(d.subtotal)}</span>
                        <span className="font-bold text-brand-black">Net Paid {formatPrice(d.total_amount)}</span>
                      </div>
                    </article>
                  ))}
                </div>

                {/* Desktop Table */}
                <div className="hidden overflow-x-auto lg:block">
                  <table className="w-full text-left text-xs">
                    <thead className="border-b border-ink-100 bg-ink-50/70 text-[10px] font-bold tracking-wider text-ink-500 uppercase">
                      <tr>
                        <th className="px-3 py-3">Date</th>
                        <th className="px-3 py-3">Order</th>
                        <th className="px-3 py-3">Channel</th>
                        <th className="px-3 py-3">Member / Pass</th>
                        <th className="px-3 py-3 text-right">Subtotal</th>
                        <th className="px-3 py-3 text-right">VIP Discount</th>
                        <th className="px-3 py-3 text-right">Net Total</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-ink-100">
                      {discounts.map((d) => (
                        <tr key={d.order_id}>
                          <td className="px-3 py-3 whitespace-nowrap text-ink-600 tabular-nums">
                            {d.date ? formatDate(d.date) : '—'}
                          </td>
                          <td className="px-3 py-3 font-mono font-semibold text-brand-black whitespace-nowrap">
                            {d.order_number}
                          </td>
                          <td className="px-3 py-3 whitespace-nowrap">
                            <Badge tone={d.channel === 'pos' ? 'dark' : 'green'} className="uppercase">
                              {d.channel}
                            </Badge>
                          </td>
                          <td className="px-3 py-3">
                            <p className="font-semibold text-brand-black">{d.member_name}</p>
                            <p className="font-mono text-[10px] whitespace-nowrap text-ink-500">{d.card_number || d.pass_number}</p>
                          </td>
                          <td className="px-3 py-3 text-right text-ink-600 whitespace-nowrap tabular-nums">
                            {formatPrice(d.subtotal)}
                          </td>
                          <td className="px-3 py-3 text-right font-bold text-amber-700 whitespace-nowrap tabular-nums">
                            <p>-{formatPrice(d.discount_amount)}</p>
                            {(d.perk_discount_amount ?? 0) > 0 && (
                              <p className="text-[10px] font-medium text-brand-green-dark">
                                incl. -{formatPrice(d.perk_discount_amount ?? 0)} perk
                              </p>
                            )}
                          </td>
                          <td className="px-3 py-3 text-right font-bold text-brand-black whitespace-nowrap tabular-nums">
                            {formatPrice(d.total_amount)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </>
            )}
          </section>

          <section className="overflow-hidden rounded-2xl border border-ink-100 bg-white shadow-soft">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-ink-100 px-4 py-3">
              <div className="flex items-center gap-2">
                <Cake className="size-4 text-amber-700" aria-hidden />
                <div>
                  <h3 className="font-display text-base font-bold text-brand-black">Redeemed Perks History</h3>
                  <p className="text-[11px] text-ink-500">Permanent multi-year log of complimentary birthday drinks and VIP perks.</p>
                </div>
              </div>
              <Badge tone="muted">{perks.length} redeemed</Badge>
            </div>
            {perks.length === 0 ? (
              <p className="p-6 text-center text-xs text-ink-500">No VIP perks redeemed in this period yet.</p>
            ) : (
              <div className="divide-y divide-ink-100">
                {perks.map((pk) => {
                  const isVoided = pk.status === 'voided';
                  return (
                    <div
                      key={pk.id}
                      className={cn(
                        'flex flex-wrap items-center justify-between gap-3 px-4 py-3 text-xs',
                        isVoided && 'bg-ink-50/50 opacity-75',
                      )}
                    >
                      <div className="min-w-0 space-y-0.5">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <p className={cn('font-semibold text-brand-black', isVoided && 'line-through')}>
                            {pk.title} — {pk.member_name}
                          </p>
                          {isVoided && <Badge tone="dark">Voided</Badge>}
                          {pk.verification_method === 'otp' && (
                            <Badge tone="muted" className="bg-sky-50 text-sky-800 ring-sky-200">
                              PIN Verified
                            </Badge>
                          )}
                          {pk.verification_method === 'valid_id' && (
                            <Badge tone="muted" className="bg-amber-50 text-amber-800 ring-amber-200">
                              Valid ID
                            </Badge>
                          )}
                        </div>
                        <p className="text-[11px] text-ink-500">
                          {pk.claim_code ? <span className="font-mono font-semibold text-brand-green-dark">{pk.claim_code}</span> : 'Redeemed'}
                          {pk.order_number ? ` · Order ${pk.order_number}` : ''}
                          {pk.estimated_value > 0 ? ` · Comp: ${formatPrice(pk.estimated_value)}` : ''}
                          {pk.pass_number ? ` · ${pk.pass_number}` : ''}
                          {pk.redeemed_by_name ? ` · Staff: ${pk.redeemed_by_name}` : ''}
                          {` · ${formatDate(pk.redeemed_at)}`}
                        </p>
                        {pk.notes && <p className="text-[11px] text-ink-600">Note: {pk.notes}</p>}
                        {pk.void_reason && (
                          <p className="text-[11px] font-medium text-red-700">Voided: {pk.void_reason}</p>
                        )}
                      </div>
                      <div className="flex shrink-0 items-center gap-2">
                        {!isVoided ? (
                          <Button
                            size="sm"
                            variant="ghost"
                            className="text-red-600 hover:bg-red-50 hover:text-red-700"
                            onClick={() => {
                              setVoidPerkTarget(pk);
                              setVoidPerkReason('');
                            }}
                          >
                            <Undo2 className="size-3.5" aria-hidden /> Void
                          </Button>
                        ) : (
                          <span className="text-[10px] text-ink-400">Reversed</span>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </section>
        </div>
      )}

      {/* Approve / Renew Fee Confirmation Modal */}
      <Modal
        open={Boolean(feeAction)}
        onClose={() => setFeeAction(null)}
        title={
          feeAction?.mode === 'approve'
            ? `Approve & Collect Fee · ${feeAction.pass.member_name}`
            : `Renew & Collect Fee · ${feeAction?.pass.member_name ?? ''}`
        }
        asForm
        onSubmit={handleFeeActionSubmit}
        busy={approve.isPending || renew.isPending}
        footer={
          <>
            <Button type="button" variant="ghost" size="sm" onClick={() => setFeeAction(null)}>
              Cancel
            </Button>
            <Button type="submit" size="sm" loading={approve.isPending || renew.isPending}>
              {feeAction?.mode === 'approve' ? 'Activate Pass' : 'Renew Pass'}
            </Button>
          </>
        }
      >
        {feeAction && (
          <div className="space-y-3">
            {feeAction.mode === 'approve' && feeAction.pass.application_payment_method && (
              <div className="rounded-xl border border-sky-200 bg-sky-50 px-3 py-2 text-xs text-sky-900">
                Customer selected{' '}
                <strong>
                  {feeAction.pass.application_payment_method === 'gcash' ? 'GCash' : 'Pay at Counter'}
                </strong>
                {feeAction.pass.application_payment_reference
                  ? ` · Ref: ${feeAction.pass.application_payment_reference}`
                  : ''}
              </div>
            )}

            <Field label="Payment Method" required>
              {(p) => (
                <Select
                  {...p}
                  value={actionMethod}
                  onChange={(e) => {
                    const next = e.target.value as ArbiterPassPaymentMethod;
                    setActionMethod(next);
                    if (next === 'waived') setActionAmount('0');
                    else if (Number(actionAmount) === 0) {
                      setActionAmount(
                        String(
                          feeAction.mode === 'approve'
                            ? feeAction.pass.application_fee_amount ?? defaultMembershipFee
                            : defaultRenewalFee,
                        ),
                      );
                    }
                  }}
                >
                  <option value="cash">Cash</option>
                  <option value="gcash">GCash</option>
                  <option value="bank_transfer">Bank Transfer</option>
                  <option value="waived">Waived / Complimentary (₱0)</option>
                </Select>
              )}
            </Field>

            {actionMethod !== 'waived' && (
              <>
                <Field label="Amount Received (PHP)" required>
                  {(p) => (
                    <Input
                      {...p}
                      type="number"
                      min={0}
                      step="1"
                      required
                      value={actionAmount}
                      onChange={(e) => setActionAmount(e.target.value)}
                    />
                  )}
                </Field>
                <Field label="Reference / Receipt # (optional)">
                  {(p) => (
                    <Input
                      {...p}
                      value={actionRef}
                      onChange={(e) => setActionRef(e.target.value)}
                      placeholder="e.g., GCash reference or OR number"
                    />
                  )}
                </Field>
              </>
            )}

            <Field label={actionMethod === 'waived' ? 'Reason / Notes (recommended)' : 'Notes (optional)'}>
              {(p) => (
                <Input
                  {...p}
                  value={actionNotes}
                  onChange={(e) => setActionNotes(e.target.value)}
                  placeholder={actionMethod === 'waived' ? 'e.g., Founding regular VIP waiver' : 'e.g., Paid at Bongabong counter'}
                />
              )}
            </Field>
          </div>
        )}
      </Modal>

      {/* Standalone Record Fee Modal */}
      <Modal
        open={recordOpen}
        onClose={() => setRecordOpen(false)}
        title="Record Membership Fee Entry"
        asForm
        onSubmit={handleRecordPayment}
        busy={recordPayment.isPending}
        footer={
          <>
            <Button type="button" variant="ghost" size="sm" onClick={() => setRecordOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" size="sm" loading={recordPayment.isPending} disabled={!recordPassId}>
              Save Entry
            </Button>
          </>
        }
      >
        <Field label="Arbiter Pass Member" required>
          {(p) => (
            <Select {...p} required value={recordPassId} onChange={(e) => setRecordPassId(e.target.value)}>
              <option value="">Choose a pass...</option>
              {items.map((pass) => (
                <option key={pass.id} value={pass.id}>
                  {pass.member_name} ({pass.pass_number})
                </option>
              ))}
            </Select>
          )}
        </Field>
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="Entry Type" required>
            {(p) => (
              <Select
                {...p}
                value={recordType}
                onChange={(e) => {
                  const next = e.target.value as ArbiterPassPaymentEntryType;
                  setRecordType(next);
                  if (recordMethod !== 'waived') {
                    if (next === 'initial') setRecordAmount(String(defaultMembershipFee));
                    if (next === 'renewal') setRecordAmount(String(defaultRenewalFee));
                    if (next === 'reissue') setRecordAmount(String(defaultReissueFee));
                  }
                }}
              >
                <option value="initial">Initial Membership Fee</option>
                <option value="renewal">Annual Renewal Fee</option>
                <option value="reissue">Card Reissue Fee</option>
                <option value="adjustment">Adjustment</option>
              </Select>
            )}
          </Field>
          <Field label="Payment Method" required>
            {(p) => (
              <Select
                {...p}
                value={recordMethod}
                onChange={(e) => {
                  const next = e.target.value as ArbiterPassPaymentMethod;
                  setRecordMethod(next);
                  if (next === 'waived') setRecordAmount('0');
                }}
              >
                <option value="cash">Cash</option>
                <option value="gcash">GCash</option>
                <option value="bank_transfer">Bank Transfer</option>
                <option value="waived">Waived (₱0)</option>
              </Select>
            )}
          </Field>
        </div>
        {recordMethod !== 'waived' && (
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Amount (PHP)" required>
              {(p) => (
                <Input
                  {...p}
                  type="number"
                  min={0}
                  step="1"
                  required
                  value={recordAmount}
                  onChange={(e) => setRecordAmount(e.target.value)}
                />
              )}
            </Field>
            <Field label="Reference # (optional)">
              {(p) => (
                <Input
                  {...p}
                  value={recordRef}
                  onChange={(e) => setRecordRef(e.target.value)}
                  placeholder="GCash / OR #"
                />
              )}
            </Field>
          </div>
        )}
        <Field label="Notes (optional)">
          {(p) => (
            <Input
              {...p}
              value={recordNotes}
              onChange={(e) => setRecordNotes(e.target.value)}
              placeholder="e.g., Lost card replacement"
            />
          )}
        </Field>
      </Modal>

      {/* Void / Refund Entry Modal */}
      <Modal
        open={Boolean(voidTarget)}
        onClose={() => setVoidTarget(null)}
        title={voidTarget ? `Void / Refund Entry #${voidTarget.id}` : 'Void Entry'}
        asForm
        onSubmit={handleVoidPayment}
        busy={voidPayment.isPending}
        footer={
          <>
            <Button type="button" variant="ghost" size="sm" onClick={() => setVoidTarget(null)}>
              Cancel
            </Button>
            <Button
              type="submit"
              size="sm"
              className="bg-red-600 text-white hover:bg-red-700"
              loading={voidPayment.isPending}
              disabled={voidReason.trim().length < 3}
            >
              Confirm {voidStatus === 'refunded' ? 'Refund' : 'Void'}
            </Button>
          </>
        }
      >
        {voidTarget && (
          <div className="space-y-3">
            <div className="rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-950">
              <strong>{voidTarget.member_name}</strong> · {ENTRY_TYPE_LABELS[voidTarget.entry_type]} ·{' '}
              <strong>{formatPrice(voidTarget.amount)}</strong> ({PAYMENT_METHOD_LABELS[voidTarget.payment_method]}).
              Entries are never deleted — this action is permanently audited.
            </div>
            <Field label="Action" required>
              {(p) => (
                <Select {...p} value={voidStatus} onChange={(e) => setVoidStatus(e.target.value as 'voided' | 'refunded')}>
                  <option value="voided">Voided (entered in error / duplicate)</option>
                  <option value="refunded">Refunded to member</option>
                </Select>
              )}
            </Field>
            <Field label="Mandatory Reason" required>
              {(p) => (
                <Input
                  {...p}
                  required
                  minLength={3}
                  value={voidReason}
                  onChange={(e) => setVoidReason(e.target.value)}
                  placeholder="Explain why this entry is being voided or refunded"
                />
              )}
            </Field>
          </div>
        )}
      </Modal>

      {/* Print / Export Single Card Modal */}
      <Modal
        open={Boolean(previewPass)}
        onClose={() => setPreviewPass(null)}
        title={previewPass ? `Printable Card · ${previewPass.member_name}` : 'Printable Card'}
        maxWidthClass="sm:max-w-2xl"
        footer={
          previewPass ? (
            <div className="flex flex-wrap items-center gap-2">
              <Button
                size="sm"
                variant="outline"
                onClick={() => void downloadArbiterPassPng(previewPass, 'front')}
              >
                <Download className="size-3.5" aria-hidden /> Front PNG
              </Button>
              <Button
                size="sm"
                variant="outline"
                onClick={() => void downloadArbiterPassPng(previewPass, 'back')}
              >
                <Download className="size-3.5" aria-hidden /> Back PNG
              </Button>
              <Button
                size="sm"
                onClick={() => void openArbiterPassPrintWindow([previewPass], 'single')}
              >
                <Printer className="size-3.5" aria-hidden /> Print CR80 Card
              </Button>
            </div>
          ) : undefined
        }
      >
        {previewPass && (
          <div className="space-y-4">
            <div className="mx-auto grid max-w-md grid-cols-1 gap-4 sm:grid-cols-2">
              <ArbiterPassCard
                passNumber={previewPass.pass_number}
                cardNumber={previewPass.card_number}
                memberName={previewPass.member_name}
                expiresAt={previewPass.expires_at}
                side="front"
                className="mx-auto max-w-44 sm:max-w-48"
              />
              <ArbiterPassCard
                passNumber={previewPass.pass_number}
                cardNumber={previewPass.card_number}
                memberName={previewPass.member_name}
                expiresAt={previewPass.expires_at}
                side="back"
                className="mx-auto max-w-44 sm:max-w-48"
              />
            </div>
            <p className="text-center text-xs text-ink-500">
              Vertical CR80 card size (<strong>53.98mm × 85.6mm</strong> · <strong>713×1091 px @ 300 DPI</strong> with print bleed). Use <strong>Print CR80 Card</strong> for cut-mark sheets or download high-res PNGs for PVC card printers.
            </p>
          </div>
        )}
      </Modal>

      {/* Grant Pass Modal */}
      <Modal
        open={grantOpen}
        onClose={() => setGrantOpen(false)}
        title="Grant Arbiter Pass VIP"
        asForm
        onSubmit={handleGrant}
        busy={grant.isPending}
        footer={
          <>
            <Button type="button" variant="ghost" size="sm" onClick={() => setGrantOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" size="sm" loading={grant.isPending} disabled={!grantUserId}>
              Activate Pass (1 yr)
            </Button>
          </>
        }
      >
        <Field label="Select Customer" required>
          {(p) => (
            <Select {...p} required value={grantUserId} onChange={(e) => setGrantUserId(e.target.value)}>
              <option value="">Choose a registered user...</option>
              {users.map((u) => (
                <option key={u.id} value={u.id}>
                  {u.name} ({u.email})
                </option>
              ))}
            </Select>
          )}
        </Field>
        <label className="flex cursor-pointer items-center gap-2 rounded-xl border border-ink-200 bg-ink-50/70 px-3 py-2 text-xs font-medium text-brand-black">
          <input
            type="checkbox"
            checked={grantCollectFee}
            onChange={(e) => setGrantCollectFee(e.target.checked)}
            className="size-4 rounded accent-brand-green-dark"
          />
          Collect membership fee immediately (otherwise recorded as Waived ₱0)
        </label>
        {grantCollectFee && (
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Method">
              {(p) => (
                <Select {...p} value={grantMethod} onChange={(e) => setGrantMethod(e.target.value as ArbiterPassPaymentMethod)}>
                  <option value="cash">Cash</option>
                  <option value="gcash">GCash</option>
                  <option value="bank_transfer">Bank Transfer</option>
                </Select>
              )}
            </Field>
            <Field label="Fee Amount (PHP)">
              {(p) => (
                <Input
                  {...p}
                  type="number"
                  min={0}
                  step="1"
                  value={grantAmount}
                  onChange={(e) => setGrantAmount(e.target.value)}
                />
              )}
            </Field>
            <Field label="Reference # (optional)" className="sm:col-span-2">
              {(p) => (
                <Input
                  {...p}
                  value={grantRef}
                  onChange={(e) => setGrantRef(e.target.value)}
                  placeholder="GCash / OR #"
                />
              )}
            </Field>
          </div>
        )}
        <Field label="Notes (optional)">
          {(p) => (
            <Input
              {...p}
              value={grantNotes}
              onChange={(e) => setGrantNotes(e.target.value)}
              placeholder="e.g., Founding regular VIP member"
            />
          )}
        </Field>
      </Modal>

      {/* Add / Edit Catalog Perk Modal */}
      <Modal
        open={perkModalOpen}
        onClose={() => setPerkModalOpen(false)}
        title={editingPerk ? `Edit Perk · ${editingPerk.title}` : 'Add Monthly VIP Perk'}
        asForm
        onSubmit={handleSavePerk}
        busy={createPerk.isPending || updatePerk.isPending}
        footer={
          <>
            <Button type="button" variant="ghost" size="sm" onClick={() => setPerkModalOpen(false)}>
              Cancel
            </Button>
            <Button
              type="submit"
              size="sm"
              loading={createPerk.isPending || updatePerk.isPending}
              disabled={!perkTitle.trim() || !perkReward.trim()}
            >
              {editingPerk ? 'Save Changes' : 'Add Perk'}
            </Button>
          </>
        }
      >
        <Field label="Perk Title" required>
          {(p) => (
            <Input
              {...p}
              required
              value={perkTitle}
              onChange={(e) => setPerkTitle(e.target.value)}
              placeholder="e.g., Morning Rush (9AM - 11AM)"
            />
          )}
        </Field>
        <Field label="Reward Text" required>
          {(p) => (
            <Input
              {...p}
              required
              value={perkReward}
              onChange={(e) => setPerkReward(e.target.value)}
              placeholder="e.g., ₱10 OFF on all Specialty Beverages"
            />
          )}
        </Field>
        <Field label="Short Description (optional)">
          {(p) => (
            <Input
              {...p}
              value={perkDesc}
              onChange={(e) => setPerkDesc(e.target.value)}
              placeholder="Shown to staff & members"
            />
          )}
        </Field>
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="Perk Type" required>
            {(p) => (
              <Select
                {...p}
                value={perkKind}
                onChange={(e) => setPerkKind(e.target.value as ArbiterPassPerkKind)}
              >
                <option value="order_perk">Counter / Order Perk</option>
                <option value="voucher">One-Time Voucher</option>
                <option value="time_window">Time-Window Deal</option>
                <option value="challenge">Progress Challenge</option>
              </Select>
            )}
          </Field>
          <Field label="Campaign Month (optional)" hint="YYYY-MM or blank for always-on">
            {(p) => (
              <Input
                {...p}
                value={perkMonth}
                onChange={(e) => setPerkMonth(e.target.value)}
                placeholder="2027-01"
                pattern="^\d{4}-\d{2}$"
              />
            )}
          </Field>
          <Field label="Max Uses per Member" hint="Blank = repeatable">
            {(p) => (
              <Input
                {...p}
                type="number"
                min={1}
                value={perkMaxUses}
                onChange={(e) => setPerkMaxUses(e.target.value)}
                placeholder={perkKind === 'voucher' ? '1' : 'Unlimited'}
              />
            )}
          </Field>
          <Field label="Est. Value (PHP)">
            {(p) => (
              <Input
                {...p}
                type="number"
                min={0}
                step="1"
                value={perkValue}
                onChange={(e) => setPerkValue(e.target.value)}
              />
            )}
          </Field>
          <Field
            label="POS Cash Discount (PHP / tx)"
            hint="0 = non-cash perk · >0 deducts from POS total & stacks on 5% VIP"
            className="sm:col-span-2"
          >
            {(p) => (
              <Input
                {...p}
                type="number"
                min={0}
                step="1"
                disabled={perkIsFreeItem}
                value={perkIsFreeItem ? '0' : perkDiscountAmount}
                onChange={(e) => {
                  setPerkDiscountAmount(e.target.value);
                  const num = Number(e.target.value);
                  if (Number.isFinite(num) && num > 0 && (Number(perkValue) || 0) === 0) {
                    setPerkValue(String(num));
                  }
                }}
              />
            )}
          </Field>
        </div>

        <div className="space-y-2.5 rounded-xl border border-emerald-200/80 bg-leaf-50/50 p-3">
          <label className="flex cursor-pointer items-center gap-2 text-xs font-semibold text-brand-black">
            <input
              type="checkbox"
              checked={perkIsFreeItem}
              onChange={(e) => {
                const checked = e.target.checked;
                setPerkIsFreeItem(checked);
                if (checked) setPerkDiscountAmount('0');
              }}
              className="size-4 rounded accent-brand-green-dark"
            />
            Grants Free POS Product (₱0.00 Order Item · deducts stock &amp; routes to KDS)
          </label>
          {perkIsFreeItem && (
            <div className="grid gap-3 sm:grid-cols-3">
              <Field label="Reward Product" className="sm:col-span-2">
                {(p) => (
                  <Select
                    {...p}
                    value={perkRewardProductId}
                    onChange={(e) => setPerkRewardProductId(e.target.value)}
                  >
                    <option value="">Any qualifying product (cashier picks on POS)</option>
                    {shopProducts.map((prod) => (
                      <option key={prod.id} value={prod.id}>
                        {prod.name} ({formatPrice(prod.price)})
                      </option>
                    ))}
                  </Select>
                )}
              </Field>
              <Field label="Free Qty">
                {(p) => (
                  <Input
                    {...p}
                    type="number"
                    min={1}
                    max={20}
                    value={perkRewardQty}
                    onChange={(e) => setPerkRewardQty(e.target.value)}
                  />
                )}
              </Field>
            </div>
          )}
        </div>

        <div className="space-y-1.5 rounded-xl border border-ink-200 bg-ink-50/60 p-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <p className="text-xs font-semibold text-brand-black">Applies to Categories</p>
              <p className="text-[10px] text-ink-500">
                Leave unchecked to apply to any category. POS requires an item in a selected category.
              </p>
            </div>
            {perkCategoryIds.length > 0 && (
              <button
                type="button"
                onClick={() => setPerkCategoryIds([])}
                className="text-[10px] font-semibold text-brand-green-dark hover:underline"
              >
                Clear (All)
              </button>
            )}
          </div>
          {shopCategories.length === 0 ? (
            <p className="text-[11px] text-ink-400">No categories loaded.</p>
          ) : (
            <div className="flex flex-wrap gap-1.5 pt-1">
              {shopCategories.map((cat) => {
                const selected = perkCategoryIds.includes(cat.id);
                return (
                  <button
                    key={cat.id}
                    type="button"
                    onClick={() =>
                      setPerkCategoryIds((prev) =>
                        prev.includes(cat.id)
                          ? prev.filter((id) => id !== cat.id)
                          : [...prev, cat.id],
                      )
                    }
                    className={cn(
                      'inline-flex items-center gap-1 rounded-full border px-2.5 py-1 text-[11px] font-semibold transition-colors',
                      selected
                        ? 'border-brand-green-dark bg-brand-green-dark text-white'
                        : 'border-ink-200 bg-white text-ink-700 hover:border-brand-green',
                    )}
                  >
                    {selected && <Check className="size-3" aria-hidden />}
                    {cat.name}
                  </button>
                );
              })}
            </div>
          )}
        </div>

        {perkKind === 'challenge' && (
          <Field label="Challenge Target Count" hint="Purchases needed before unlocking reward.">
            {(p) => (
              <Input
                {...p}
                type="number"
                min={1}
                max={100}
                value={perkTargetCount}
                onChange={(e) => setPerkTargetCount(e.target.value)}
              />
            )}
          </Field>
        )}

        {perkKind === 'time_window' && (
          <div className="space-y-3 rounded-xl border border-ink-200 bg-ink-50/70 p-3">
            <div className="grid grid-cols-2 gap-3">
              <Field label="Start Time (24h)">
                {(p) => (
                  <Input
                    {...p}
                    type="time"
                    value={perkStartTime}
                    onChange={(e) => setPerkStartTime(e.target.value)}
                  />
                )}
              </Field>
              <Field label="End Time (24h)">
                {(p) => (
                  <Input
                    {...p}
                    type="time"
                    value={perkEndTime}
                    onChange={(e) => setPerkEndTime(e.target.value)}
                  />
                )}
              </Field>
            </div>
            <label className="flex cursor-pointer items-center gap-2 text-xs font-medium text-brand-black">
              <input
                type="checkbox"
                checked={perkWeekdaysOnly}
                onChange={(e) => setPerkWeekdaysOnly(e.target.checked)}
                className="size-4 rounded accent-brand-green-dark"
              />
              Weekdays only (Monday – Friday)
            </label>
          </div>
        )}

        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="Max Uses / Day" hint="Blank = unlimited per day">
            {(p) => (
              <Input
                {...p}
                type="number"
                min={1}
                max={99}
                value={perkMaxPerDay}
                onChange={(e) => setPerkMaxPerDay(e.target.value)}
                placeholder="e.g., 1"
              />
            )}
          </Field>
          <Field label="Min Order Amount (PHP)" hint="0 = no minimum ticket">
            {(p) => (
              <Input
                {...p}
                type="number"
                min={0}
                step="50"
                value={perkMinOrder}
                onChange={(e) => setPerkMinOrder(e.target.value)}
              />
            )}
          </Field>
          <Field label="Counter Verification Mode" className="sm:col-span-2">
            {(p) => (
              <Select
                {...p}
                value={perkVerifyMode}
                onChange={(e) => setPerkVerifyMode(e.target.value as 'none' | 'otp_or_id')}
              >
                <option value="none">1-Tap Standard (no extra prompt)</option>
                <option value="otp_or_id">Verified (Member 2-min PIN or Valid ID)</option>
              </Select>
            )}
          </Field>
        </div>

        <label className="flex cursor-pointer items-center gap-2 text-xs font-medium text-brand-black">
          <input
            type="checkbox"
            checked={perkRequireProof}
            onChange={(e) => setPerkRequireProof(e.target.checked)}
            className="size-4 rounded accent-brand-green-dark"
          />
          Require short proof note on POS (e.g., review username / FB handle)
        </label>

        <div className="flex flex-wrap items-center justify-between gap-3">
          <label className="flex cursor-pointer items-center gap-2 text-xs font-medium text-brand-black">
            <input
              type="checkbox"
              checked={perkActive}
              onChange={(e) => setPerkActive(e.target.checked)}
              className="size-4 rounded accent-brand-green-dark"
            />
            Active (visible to VIPs &amp; POS)
          </label>
          <div className="flex items-center gap-2">
            <span className="text-xs text-ink-500">Order:</span>
            <Input
              type="number"
              min={0}
              className="h-8 w-16 text-xs"
              value={perkSortOrder}
              onChange={(e) => setPerkSortOrder(e.target.value)}
            />
          </div>
        </div>
      </Modal>

      {/* Admin Void Perk Redemption Modal */}
      <Modal
        open={Boolean(voidPerkTarget)}
        onClose={() => setVoidPerkTarget(null)}
        title={voidPerkTarget ? `Void Perk Redemption · ${voidPerkTarget.claim_code ?? ''}` : 'Void Perk'}
        asForm
        onSubmit={async (e) => {
          e.preventDefault();
          if (!voidPerkTarget || voidPerkReason.trim().length < 3) return;
          await runAction(
            () =>
              voidPerkRedemption.mutateAsync({
                redemptionId: voidPerkTarget.id,
                reason: voidPerkReason.trim(),
              }),
            `Voided perk redemption ${voidPerkTarget.claim_code ?? ''}.`,
          );
          setVoidPerkTarget(null);
          setVoidPerkReason('');
        }}
        busy={voidPerkRedemption.isPending}
        footer={
          <>
            <Button type="button" variant="ghost" size="sm" onClick={() => setVoidPerkTarget(null)}>
              Cancel
            </Button>
            <Button
              type="submit"
              size="sm"
              className="bg-red-600 text-white hover:bg-red-700"
              loading={voidPerkRedemption.isPending}
              disabled={voidPerkReason.trim().length < 3}
            >
              Confirm Void
            </Button>
          </>
        }
      >
        {voidPerkTarget && (
          <div className="space-y-3">
            <div className="rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-950">
              Voiding <strong>{voidPerkTarget.title}</strong> for <strong>{voidPerkTarget.member_name}</strong>{' '}
              re-opens 1× vouchers / birthday drinks / completed challenge cycles and logs an audit event.
            </div>
            <Field label="Mandatory Reason" required>
              {(p) => (
                <Input
                  {...p}
                  required
                  minLength={3}
                  value={voidPerkReason}
                  onChange={(e) => setVoidPerkReason(e.target.value)}
                  placeholder="e.g., Staff tapped wrong perk by mistake"
                />
              )}
            </Field>
          </div>
        )}
      </Modal>
    </div>
  );
}
