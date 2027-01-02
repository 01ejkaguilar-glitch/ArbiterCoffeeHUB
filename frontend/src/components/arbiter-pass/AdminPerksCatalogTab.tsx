import { Pencil, Trash2 } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { Badge, Skeleton } from '@/components/ui/primitives';
import { cn, formatPrice } from '@/lib/utils';
import type { ArbiterPassCatalogPerk, ArbiterPassPerkKind } from '@/types/api';

const PERK_KIND_LABELS: Record<ArbiterPassPerkKind, string> = {
  voucher: '1× Voucher',
  time_window: 'Time Window',
  order_perk: 'Counter Perk',
  challenge: 'Challenge',
};

interface AdminPerksCatalogTabProps {
  perks: ArbiterPassCatalogPerk[];
  isLoading: boolean;
  onToggleActive: (perk: ArbiterPassCatalogPerk) => void;
  onEdit: (perk: ArbiterPassCatalogPerk) => void;
  onDelete: (perk: ArbiterPassCatalogPerk) => void;
}

export function AdminPerksCatalogTab({
  perks,
  isLoading,
  onToggleActive,
  onEdit,
  onDelete,
}: AdminPerksCatalogTabProps) {
  if (isLoading) {
    return (
      <div className="space-y-2">
        <Skeleton className="h-20 rounded-2xl" />
        <Skeleton className="h-20 rounded-2xl" />
      </div>
    );
  }

  if (perks.length === 0) {
    return (
      <div className="rounded-2xl border border-ink-100 bg-white p-8 text-center text-sm text-ink-500">
        <p className="font-semibold text-brand-black">No monthly perks configured</p>
        <p className="mt-1 text-xs">Click Add Perk to create vouchers, time-window deals, or challenges.</p>
      </div>
    );
  }

  return (
    <div className="grid gap-2.5 md:grid-cols-2">
      {perks.map((pk) => (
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
            {(pk.is_free_item ||
              pk.discount_amount > 0 ||
              pk.applicable_category_names?.length > 0 ||
              pk.verification_mode === 'otp_or_id' ||
              pk.require_proof_note) && (
              <div className="flex flex-wrap items-center gap-1">
                {pk.is_free_item && (
                  <Badge tone="green">
                    FREE {pk.reward_quantity || 1}× {pk.reward_product_name || 'Choice'}
                  </Badge>
                )}
                {!pk.is_free_item && pk.discount_amount > 0 && (
                  <Badge tone="green">POS -{formatPrice(pk.discount_amount)}/tx</Badge>
                )}
                {pk.applicable_category_names?.length > 0 ? (
                  <Badge tone="muted">{pk.applicable_category_names.join(', ')}</Badge>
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
            <Button size="sm" variant="ghost" onClick={() => onToggleActive(pk)}>
              {pk.is_active ? 'Pause' : 'Activate'}
            </Button>
            <Button size="sm" variant="outline" onClick={() => onEdit(pk)}>
              <Pencil className="size-3.5" aria-hidden /> Edit
            </Button>
            <Button
              size="sm"
              variant="ghost"
              className="text-red-600 hover:bg-red-50 hover:text-red-700"
              onClick={() => onDelete(pk)}
            >
              <Trash2 className="size-3.5" aria-hidden />
            </Button>
          </div>
        </article>
      ))}
    </div>
  );
}
