import { Check } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { Field, Input, Select } from '@/components/ui/Field';
import { Modal } from '@/components/ui/Modal';
import { cn, formatPrice } from '@/lib/utils';
import type { ArbiterPassCatalogPerk, ArbiterPassPerkKind, Category, Product } from '@/types/api';

interface AdminPerkModalProps {
  open: boolean;
  onClose: () => void;
  editingPerk: ArbiterPassCatalogPerk | null;
  busy: boolean;
  onSubmit: (e: React.FormEvent) => void;
  shopCategories: Category[];
  shopProducts: Product[];
  perkTitle: string;
  setPerkTitle: (v: string) => void;
  perkReward: string;
  setPerkReward: (v: string) => void;
  perkDesc: string;
  setPerkDesc: (v: string) => void;
  perkKind: ArbiterPassPerkKind;
  setPerkKind: (v: ArbiterPassPerkKind) => void;
  perkMonth: string;
  setPerkMonth: (v: string) => void;
  perkMaxUses: string;
  setPerkMaxUses: (v: string) => void;
  perkTargetCount: string;
  setPerkTargetCount: (v: string) => void;
  perkValue: string;
  setPerkValue: (v: string) => void;
  perkDiscountAmount: string;
  setPerkDiscountAmount: (v: string) => void;
  perkIsFreeItem: boolean;
  setPerkIsFreeItem: (v: boolean) => void;
  perkRewardProductId: string;
  setPerkRewardProductId: (v: string) => void;
  perkRewardQty: string;
  setPerkRewardQty: (v: string) => void;
  perkCategoryIds: number[];
  setPerkCategoryIds: React.Dispatch<React.SetStateAction<number[]>>;
  perkStartTime: string;
  setPerkStartTime: (v: string) => void;
  perkEndTime: string;
  setPerkEndTime: (v: string) => void;
  perkWeekdaysOnly: boolean;
  setPerkWeekdaysOnly: (v: boolean) => void;
  perkMaxPerDay: string;
  setPerkMaxPerDay: (v: string) => void;
  perkMinOrder: string;
  setPerkMinOrder: (v: string) => void;
  perkVerifyMode: 'none' | 'otp_or_id';
  setPerkVerifyMode: (v: 'none' | 'otp_or_id') => void;
  perkRequireProof: boolean;
  setPerkRequireProof: (v: boolean) => void;
  perkActive: boolean;
  setPerkActive: (v: boolean) => void;
  perkSortOrder: string;
  setPerkSortOrder: (v: string) => void;
}

export function AdminPerkModal(props: AdminPerkModalProps) {
  const {
    open,
    onClose,
    editingPerk,
    busy,
    onSubmit,
    shopCategories,
    shopProducts,
    perkTitle,
    setPerkTitle,
    perkReward,
    setPerkReward,
    perkDesc,
    setPerkDesc,
    perkKind,
    setPerkKind,
    perkMonth,
    setPerkMonth,
    perkMaxUses,
    setPerkMaxUses,
    perkTargetCount,
    setPerkTargetCount,
    perkValue,
    setPerkValue,
    perkDiscountAmount,
    setPerkDiscountAmount,
    perkIsFreeItem,
    setPerkIsFreeItem,
    perkRewardProductId,
    setPerkRewardProductId,
    perkRewardQty,
    setPerkRewardQty,
    perkCategoryIds,
    setPerkCategoryIds,
    perkStartTime,
    setPerkStartTime,
    perkEndTime,
    setPerkEndTime,
    perkWeekdaysOnly,
    setPerkWeekdaysOnly,
    perkMaxPerDay,
    setPerkMaxPerDay,
    perkMinOrder,
    setPerkMinOrder,
    perkVerifyMode,
    setPerkVerifyMode,
    perkRequireProof,
    setPerkRequireProof,
    perkActive,
    setPerkActive,
    perkSortOrder,
    setPerkSortOrder,
  } = props;

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={editingPerk ? `Edit Perk · ${editingPerk.title}` : 'Add Monthly VIP Perk'}
      asForm
      onSubmit={onSubmit}
      busy={busy}
      footer={
        <>
          <Button type="button" variant="ghost" size="sm" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" size="sm" loading={busy} disabled={!perkTitle.trim() || !perkReward.trim()}>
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
  );
}
