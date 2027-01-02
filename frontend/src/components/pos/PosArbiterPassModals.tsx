import { Button } from '@/components/ui/Button';
import { Modal } from '@/components/ui/Modal';
import { assetUrl } from '@/lib/api';
import { cn, formatPrice } from '@/lib/utils';
import type { ArbiterPassCatalogPerk, PosArbiterPassLookup, PosProduct } from '@/types/api';

interface PosVerifyPerkModalProps {
  target: ArbiterPassCatalogPerk | null;
  attachedPass: PosArbiterPassLookup | null;
  subtotal: number;
  busy: boolean;
  verifyMethod: 'otp' | 'valid_id';
  setVerifyMethod: (v: 'otp' | 'valid_id') => void;
  otpInput: string;
  setOtpInput: (v: string) => void;
  proofNotes: string;
  setProofNotes: (v: string) => void;
  onClose: () => void;
  onConfirm: (opts: {
    verification_method: 'none' | 'otp' | 'valid_id';
    counter_otp?: string;
    notes?: string;
  }) => void;
}

export function PosVerifyPerkModal({
  target,
  attachedPass,
  subtotal,
  busy,
  verifyMethod,
  setVerifyMethod,
  otpInput,
  setOtpInput,
  proofNotes,
  setProofNotes,
  onClose,
  onConfirm,
}: PosVerifyPerkModalProps) {
  return (
    <Modal
      open={Boolean(target && attachedPass)}
      onClose={onClose}
      title={target ? `Verify Perk · ${target.title}` : 'Verify Perk'}
      maxWidthClass="sm:max-w-md"
      asForm
      onSubmit={(e) => {
        e.preventDefault();
        if (!target || !attachedPass) return;
        onConfirm({
          verification_method: target.verification_mode === 'otp_or_id' ? verifyMethod : 'none',
          counter_otp:
            target.verification_mode === 'otp_or_id' && verifyMethod === 'otp'
              ? otpInput.trim()
              : undefined,
          notes: proofNotes.trim() || undefined,
        });
      }}
      busy={busy}
      footer={
        <>
          <Button type="button" variant="ghost" size="sm" onClick={onClose}>
            Cancel
          </Button>
          <Button
            type="submit"
            size="sm"
            loading={busy}
            disabled={
              !target ||
              (target.min_order_amount > 0 && subtotal < target.min_order_amount) ||
              (target.verification_mode === 'otp_or_id' &&
                verifyMethod === 'otp' &&
                otpInput.trim().length < 4) ||
              (target.require_proof_note && proofNotes.trim().length < 3)
            }
          >
            Confirm &amp;{' '}
            {target?.is_free_item
              ? 'Add Free Item'
              : (target?.discount_amount ?? 0) > 0
                ? 'Apply to Ticket'
                : 'Redeem'}
          </Button>
        </>
      }
    >
      {target && attachedPass && (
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
              <p className="truncate text-[11px] text-ink-600">{target.reward_text}</p>
            </div>
          </div>

          {target.min_order_amount > 0 && (
            <div
              className={cn(
                'rounded-xl border px-3 py-2 font-medium',
                subtotal >= target.min_order_amount
                  ? 'border-brand-green/30 bg-leaf-50 text-brand-green-dark'
                  : 'border-red-200 bg-red-50 text-red-700',
              )}
            >
              Current ticket subtotal: <strong>{formatPrice(subtotal)}</strong> / Required:{' '}
              <strong>{formatPrice(target.min_order_amount)}</strong>
              {subtotal < target.min_order_amount && ' — Add more items to unlock this perk.'}
            </div>
          )}

          {target.verification_mode === 'otp_or_id' && (
            <div className="space-y-2">
              <p className="text-[11px] font-semibold text-brand-black">Member Verification</p>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => setVerifyMethod('otp')}
                  className={cn(
                    'rounded-xl border px-3 py-2 text-xs font-semibold',
                    verifyMethod === 'otp'
                      ? 'border-brand-green-dark bg-leaf-50 text-brand-green-dark'
                      : 'border-ink-200 bg-white text-ink-600',
                  )}
                >
                  4-Digit PIN (App)
                </button>
                <button
                  type="button"
                  onClick={() => setVerifyMethod('valid_id')}
                  className={cn(
                    'rounded-xl border px-3 py-2 text-xs font-semibold',
                    verifyMethod === 'valid_id'
                      ? 'border-brand-green-dark bg-leaf-50 text-brand-green-dark'
                      : 'border-ink-200 bg-white text-ink-600',
                  )}
                >
                  Verified Valid ID
                </button>
              </div>

              {verifyMethod === 'otp' ? (
                <input
                  type="text"
                  inputMode="numeric"
                  maxLength={6}
                  required
                  value={otpInput}
                  onChange={(e) => setOtpInput(e.target.value.replace(/\D/g, '').slice(0, 4))}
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
              Proof Note {target.require_proof_note ? <span className="text-red-600">*</span> : '(optional)'}
            </label>
            <input
              type="text"
              required={target.require_proof_note}
              minLength={target.require_proof_note ? 3 : undefined}
              value={proofNotes}
              onChange={(e) => setProofNotes(e.target.value)}
              placeholder={
                target.require_proof_note
                  ? 'e.g., Reviewer name / FB handle / ID check'
                  : 'Optional note for audit trail'
              }
              className="h-9 w-full rounded-xl border border-ink-200 px-3 text-xs focus:border-brand-green focus:outline-none"
            />
          </div>
        </div>
      )}
    </Modal>
  );
}

interface PosFreeItemPickerModalProps {
  picker: {
    mode: 'birthday' | 'perk';
    perk?: ArbiterPassCatalogPerk;
  } | null;
  search: string;
  setSearch: (v: string) => void;
  products: Array<PosProduct & { category_name?: string }>;
  onClose: () => void;
  onSelect: (product: PosProduct) => void;
}

export function PosFreeItemPickerModal({
  picker,
  search,
  setSearch,
  products,
  onClose,
  onSelect,
}: PosFreeItemPickerModalProps) {
  return (
    <Modal
      open={Boolean(picker)}
      onClose={onClose}
      title={
        picker?.mode === 'birthday'
          ? 'Select Birth-Month Free Drink'
          : `Select Free Reward · ${picker?.perk?.title ?? ''}`
      }
      maxWidthClass="sm:max-w-md"
      footer={
        <Button type="button" variant="ghost" size="sm" onClick={onClose}>
          Cancel
        </Button>
      }
    >
      {picker && (
        <div className="space-y-3 text-xs">
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search menu product..."
            className="h-9 w-full rounded-xl border border-ink-200 px-3 text-xs focus:border-brand-green focus:outline-none"
          />
          <div className="max-h-64 divide-y divide-ink-100 overflow-y-auto rounded-xl border border-ink-100">
            {products.length === 0 ? (
              <p className="p-4 text-center text-ink-500">No matching products found.</p>
            ) : (
              products.map((prod) => (
                <button
                  key={prod.id}
                  type="button"
                  onClick={() => onSelect(prod)}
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
  );
}

interface PosVoidOrderModalProps {
  target: { id: number; orderNumber: string } | null;
  reason: string;
  setReason: (v: string) => void;
  busy: boolean;
  onClose: () => void;
  onConfirm: (e: React.FormEvent) => void;
}

export function PosVoidOrderModal({
  target,
  reason,
  setReason,
  busy,
  onClose,
  onConfirm,
}: PosVoidOrderModalProps) {
  return (
    <Modal
      open={Boolean(target)}
      onClose={onClose}
      title={target ? `Void Order · ${target.orderNumber}` : 'Void Order'}
      maxWidthClass="sm:max-w-md"
      asForm
      onSubmit={onConfirm}
      busy={busy}
      footer={
        <>
          <Button type="button" variant="ghost" size="sm" onClick={onClose} disabled={busy}>
            Cancel
          </Button>
          <Button
            type="submit"
            size="sm"
            loading={busy}
            disabled={reason.trim().length < 3}
            className="bg-red-600 text-white hover:bg-red-700"
          >
            Confirm Void
          </Button>
        </>
      }
    >
      <div className="space-y-3 text-xs">
        <p className="rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-amber-950">
          Voiding this POS order restores product stock, refunds the payment record, and reverses any linked Arbiter Pass perks automatically.
        </p>
        <div className="space-y-1">
          <label htmlFor="pos-void-reason" className="font-semibold text-brand-black">
            Reason for voiding <span className="text-red-600">*</span>
          </label>
          <input
            id="pos-void-reason"
            type="text"
            required
            minLength={3}
            maxLength={255}
            autoFocus
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            placeholder="e.g., Customer changed mind / wrong item rung"
            className="h-9 w-full rounded-xl border border-ink-200 px-3 text-xs focus:border-brand-green focus:outline-none"
          />
        </div>
      </div>
    </Modal>
  );
}
