import { useMemo, useState } from 'react';
import {
  Ban,
  Check,
  Crown,
  Download,
  Plus,
  Printer,
  RefreshCw,
  RotateCcw,
  Search,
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
  useAdminUsers,
  useArbiterPassAdminMutations,
} from '@/lib/manageQueries';
import { errorMessage } from '@/lib/api';
import { cn, formatDate, formatPrice } from '@/lib/utils';
import type { ArbiterPassRecord } from '@/types/api';

const STATUS_TABS = ['all', 'pending', 'active', 'expired', 'revoked'] as const;

export default function AdminArbiterPassPage() {
  const [statusFilter, setStatusFilter] = useState<(typeof STATUS_TABS)[number]>('all');
  const [search, setSearch] = useState('');
  const [selectedIds, setSelectedIds] = useState<number[]>([]);
  const [previewPass, setPreviewPass] = useState<ArbiterPassRecord | null>(null);
  const [grantOpen, setGrantOpen] = useState(false);
  const [grantUserId, setGrantUserId] = useState('');
  const [grantNotes, setGrantNotes] = useState('');
  const [feedback, setFeedback] = useState<{ tone: 'green' | 'red'; text: string } | null>(null);

  const { data, isLoading } = useAdminArbiterPasses({ status: statusFilter, search });
  const { data: users = [] } = useAdminUsers();
  const { approve, decline, renew, revoke, reissue, grant } = useArbiterPassAdminMutations();

  const items = data?.items ?? [];
  const summary = data?.summary;
  const config = data?.config;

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

  const handleGrant = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!grantUserId) return;
    await runAction(
      () => grant.mutateAsync({ user_id: Number(grantUserId), notes: grantNotes.trim() || undefined }),
      'Arbiter Pass granted and activated for 1 year.',
    );
    setGrantOpen(false);
    setGrantUserId('');
    setGrantNotes('');
  };

  return (
    <div className="space-y-4">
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

      {/* KPI Summary */}
      <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4 sm:gap-4">
        {[
          { label: 'Active VIPs', value: summary?.active ?? 0, tone: 'text-brand-green-dark' },
          { label: 'Pending Review', value: summary?.pending ?? 0, tone: 'text-amber-700' },
          { label: 'Expired', value: summary?.expired ?? 0, tone: 'text-ink-600' },
          { label: 'Rules', value: `${formatPrice(config?.spend_threshold ?? 5000)} · ${config?.discount_percent ?? 5}% · 1 yr`, tone: 'text-brand-black' },
        ].map((k) => (
          <div key={k.label} className="rounded-2xl border border-ink-100 bg-white p-3.5 shadow-soft">
            <p className="text-[10px] font-bold tracking-wider text-ink-500 uppercase">{k.label}</p>
            <p className={cn('mt-1 font-display text-lg font-bold tabular-nums sm:text-xl', k.tone)}>
              {k.value}
            </p>
          </div>
        ))}
      </div>

      {/* Toolbar */}
      <div className="flex flex-col gap-2.5 rounded-2xl border border-ink-100 bg-white p-3 shadow-soft sm:flex-row sm:items-center sm:justify-between sm:p-4">
        <div className="flex flex-wrap items-center gap-1.5">
          {STATUS_TABS.map((tab) => (
            <button
              key={tab}
              type="button"
              onClick={() => setStatusFilter(tab)}
              className={cn(
                'rounded-full px-3 py-1.5 text-xs font-semibold capitalize transition-colors',
                statusFilter === tab
                  ? 'bg-brand-green-dark text-white'
                  : 'bg-ink-100 text-ink-600 hover:bg-ink-200',
              )}
            >
              {tab}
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
              placeholder="Search by name, email, card no. or pass no..."
              className="h-9 w-full rounded-full border border-ink-200 bg-white pr-3 pl-8 text-xs focus:border-brand-green focus:outline-none"
            />
          </div>

          {selectedPasses.length > 0 && (
            <Button
              size="sm"
              variant="outline"
              onClick={() => void openArbiterPassPrintWindow(selectedPasses, 'sheet')}
            >
              <Printer className="size-3.5" aria-hidden /> Print Sheet ({selectedPasses.length})
            </Button>
          )}

          <Button size="sm" onClick={() => setGrantOpen(true)}>
            <Plus className="size-3.5" aria-hidden /> Grant Pass
          </Button>
        </div>
      </div>

      {/* Passes List */}
      {isLoading ? (
        <div className="space-y-2.5">
          <Skeleton className="h-24 rounded-2xl" />
          <Skeleton className="h-24 rounded-2xl" />
        </div>
      ) : items.length === 0 ? (
        <div className="rounded-2xl border border-ink-100 bg-white p-8 text-center text-sm text-ink-500">
          <Crown className="mx-auto size-7 text-ink-300" aria-hidden />
          <p className="mt-2 font-semibold text-brand-black">No Arbiter Passes found</p>
          <p className="mt-0.5 text-xs">Applications from qualified customers (₱5,000 spend) or manually granted VIPs will appear here.</p>
        </div>
      ) : (
        <div className="space-y-2.5">
          {items.map((p) => {
            const checked = selectedIds.includes(p.id);
            return (
              <article
                key={p.id}
                className="flex flex-col gap-3 rounded-2xl border border-ink-100 bg-white p-4 shadow-soft sm:flex-row sm:items-center sm:justify-between"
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
                      Spend: {formatPrice(p.qualifying_spend)} · Basis: {p.qualification_basis}
                      {p.expires_at ? ` · Valid until ${formatDate(p.expires_at)}` : ''}
                    </p>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-1.5">
                  {p.status === 'pending' && (
                    <>
                      <Button
                        size="sm"
                        onClick={() => void runAction(() => approve.mutateAsync({ id: p.id }), `Approved ${p.member_name}'s Arbiter Pass.`)}
                      >
                        <Check className="size-3.5" aria-hidden /> Approve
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
                    <Button
                      size="sm"
                      variant="ghost"
                      onClick={() => void runAction(() => renew.mutateAsync(p.id), 'Renewed for 12 months.')}
                    >
                      <RotateCcw className="size-3.5" aria-hidden /> Renew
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
    </div>
  );
}
