import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { AlertTriangle, Download, Eye, FileLock2, Search, UserX } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Field';
import { Modal } from '@/components/ui/Modal';
import { Badge, EmptyState, Skeleton } from '@/components/ui/primitives';
import { useAuth } from '@/context/AuthContext';
import { useSystemAdvancedMutations, useSystemPrivacyUsers } from '@/lib/systemQueries';
import { defaultManagePath, defaultStaffPath, hasAnyRole, MANAGER_ROLES, STAFF_ROLES } from '@/lib/auth';
import { errorMessage } from '@/lib/api';
import { cn } from '@/lib/utils';
import type { SystemPrivacyUser } from '@/types/api';

export default function SystemPrivacyPage() {
  const { startImpersonation, user: currentUser } = useAuth();
  const navigate = useNavigate();

  const [search, setSearch] = useState('');
  const [includeDeleted, setIncludeDeleted] = useState(false);
  const [page, setPage] = useState(1);
  const [feedback, setFeedback] = useState<{ tone: 'green' | 'red'; text: string } | null>(null);

  // Active inline action modal state
  const [impersonateTarget, setImpersonateTarget] = useState<SystemPrivacyUser | null>(null);
  const [impReason, setImpReason] = useState('');

  const [anonTarget, setAnonTarget] = useState<SystemPrivacyUser | null>(null);
  const [anonConfirm, setAnonConfirm] = useState('');
  const [anonReason, setAnonReason] = useState('');

  const { data, isLoading } = useSystemPrivacyUsers({ search, include_deleted: includeDeleted, page });
  const { impersonate, exportUserData, anonymizeUser } = useSystemAdvancedMutations();

  const users = data?.data ?? [];

  const handleExport = async (u: SystemPrivacyUser) => {
    setFeedback(null);
    try {
      const res = await exportUserData.mutateAsync(u.id);
      const blob = new Blob([JSON.stringify(res.data, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `arbiter-dpa-export-user-${u.id}.json`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
      setFeedback({ tone: 'green', text: `Downloaded RA 10173 data export for ${u.email}.` });
    } catch (err) {
      setFeedback({ tone: 'red', text: errorMessage(err) });
    }
  };

  const handleStartImpersonation = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!impersonateTarget || impReason.trim().length < 5) return;
    setFeedback(null);
    try {
      const res = await impersonate.mutateAsync({
        userId: impersonateTarget.id,
        reason: impReason.trim(),
      });
      const nextUser = res.data.user;
      startImpersonation(res.data.token, nextUser);
      if (hasAnyRole(nextUser, MANAGER_ROLES)) {
        navigate(defaultManagePath(nextUser), { replace: true });
      } else if (hasAnyRole(nextUser, STAFF_ROLES)) {
        navigate(defaultStaffPath(nextUser), { replace: true });
      } else {
        navigate('/account', { replace: true });
      }
    } catch (err) {
      setFeedback({ tone: 'red', text: errorMessage(err) });
    }
  };

  const handleAnonymize = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!anonTarget) return;
    setFeedback(null);
    try {
      await anonymizeUser.mutateAsync({
        userId: anonTarget.id,
        confirmation: anonConfirm.trim(),
        reason: anonReason.trim(),
      });
      setFeedback({ tone: 'green', text: `Account #${anonTarget.id} anonymized. Financial order totals preserved.` });
      setAnonTarget(null);
      setAnonConfirm('');
      setAnonReason('');
    } catch (err) {
      setFeedback({ tone: 'red', text: errorMessage(err) });
    }
  };

  return (
    <div className="space-y-3 sm:space-y-4">
      <section className="space-y-2.5 rounded-2xl border border-ink-100 bg-white p-3 shadow-soft sm:space-y-3 sm:rounded-3xl sm:p-5">
        <div>
          <h2 className="flex items-center gap-2 font-display text-base font-bold text-brand-black sm:text-lg">
            <FileLock2 className="size-4.5 text-brand-green-dark sm:size-5" aria-hidden />
            RA 10173 Data Privacy &amp; Audited View-As
          </h2>
          <p className="text-[11px] text-ink-500 sm:text-xs">
            Export customer data packages, anonymize accounts (Right to Erasure) while keeping financial totals intact, or start a 15-minute audited View As session.
          </p>
        </div>

        <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:gap-3">
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute left-3 top-1/2 size-3.5 -translate-y-1/2 text-ink-400 sm:left-3.5 sm:size-4" aria-hidden />
            <Input
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
              placeholder="Search user name or email..."
              className="h-9 pl-9 text-xs sm:h-10 sm:pl-10 sm:text-sm"
            />
          </div>
          <label className="inline-flex cursor-pointer items-center gap-2 text-xs font-semibold text-ink-700">
            <input
              type="checkbox"
              checked={includeDeleted}
              onChange={(e) => {
                setIncludeDeleted(e.target.checked);
                setPage(1);
              }}
              className="size-4 accent-brand-green-dark"
            />
            Include deleted / anonymized
          </label>
        </div>
      </section>

      {feedback && (
        <div
          className={cn(
            'rounded-2xl border px-4 py-3 text-sm font-medium',
            feedback.tone === 'green' ? 'border-brand-green/30 bg-leaf-50 text-brand-green-dark' : 'border-red-200 bg-red-50 text-red-700',
          )}
        >
          {feedback.text}
        </div>
      )}

      {/* User Directory */}
      {isLoading ? (
        <div className="space-y-2">{Array.from({ length: 5 }).map((_, i) => <Skeleton key={i} className="h-20 rounded-2xl" />)}</div>
      ) : users.length === 0 ? (
        <EmptyState
          icon={<FileLock2 className="size-7" aria-hidden />}
          title="No matching accounts"
          description="Try a different search term or toggle deleted accounts."
        />
      ) : (
        <div className="space-y-2">
          {users.map((u) => {
            const isSelf = currentUser?.id === u.id;
            const protectedAccount = isSelf || u.is_super_admin;
            return (
              <article key={u.id} className="rounded-2xl border border-ink-100 bg-white p-3 shadow-soft sm:p-4">
                <div className="flex flex-col gap-2.5 lg:flex-row lg:items-center lg:justify-between lg:gap-3">
                  <div className="min-w-0 space-y-1">
                    <div className="flex flex-wrap items-center gap-1.5 sm:gap-2">
                      <span className="text-sm font-semibold text-brand-black">{u.name}</span>
                      {u.is_anonymized && <Badge tone="dark">Anonymized</Badge>}
                      {u.is_deleted && !u.is_anonymized && <Badge tone="muted">Deleted</Badge>}
                      {u.roles.map((r) => (
                        <span key={r} className="rounded-full bg-leaf-50 px-2 py-0.5 text-[10px] font-semibold text-brand-green-dark">
                          {r}
                        </span>
                      ))}
                    </div>
                    <p className="truncate text-xs text-ink-500">{u.email}</p>
                    <p className="text-[11px] text-ink-500 tabular-nums">
                      Orders: <strong className="text-ink-700">{u.orders_count}</strong> · Loyalty Cards: <strong className="text-ink-700">{u.loyalty_cards_count}</strong>
                    </p>
                  </div>

                  <div className="flex shrink-0 flex-wrap gap-1.5 sm:gap-2">
                    <Button type="button" size="sm" variant="outline" className="h-7 px-2.5 text-[11px] sm:h-8 sm:px-3 sm:text-xs" disabled={exportUserData.isPending} onClick={() => void handleExport(u)}>
                      <Download className="size-3.5" aria-hidden /> Export JSON
                    </Button>
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      className="h-7 px-2.5 text-[11px] sm:h-8 sm:px-3 sm:text-xs"
                      disabled={protectedAccount || u.is_deleted}
                      onClick={() => { setAnonTarget(null); setImpersonateTarget(u); setImpReason(''); }}
                    >
                      <Eye className="size-3.5" aria-hidden /> View As
                    </Button>
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      className="h-7 border-red-200 px-2.5 text-[11px] text-red-700 hover:bg-red-50 disabled:opacity-45 sm:h-8 sm:px-3 sm:text-xs"
                      disabled={protectedAccount || u.is_anonymized}
                      onClick={() => { setImpersonateTarget(null); setAnonTarget(u); setAnonConfirm(''); setAnonReason(''); }}
                    >
                      <UserX className="size-3.5" aria-hidden /> Anonymize
                    </Button>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}

      {(data?.last_page ?? 1) > 1 && (
        <div className="flex items-center justify-between rounded-2xl border border-ink-100 bg-white px-3 py-2 text-xs shadow-soft sm:px-4 sm:py-3">
          <Button type="button" size="sm" variant="outline" disabled={page <= 1} onClick={() => setPage((p) => p - 1)}>Previous</Button>
          <span className="font-semibold text-ink-600 tabular-nums">Page {page} of {data?.last_page}</span>
          <Button type="button" size="sm" variant="outline" disabled={page >= (data?.last_page ?? 1)} onClick={() => setPage((p) => p + 1)}>Next</Button>
        </div>
      )}

      {/* Audited View-As Modal */}
      <Modal
        open={impersonateTarget !== null}
        onClose={() => { setImpersonateTarget(null); setImpReason(''); }}
        title="Start Audited View As"
        subtitle={impersonateTarget ? `${impersonateTarget.name} (${impersonateTarget.email})` : undefined}
        busy={impersonate.isPending}
        asForm
        onSubmit={(e) => void handleStartImpersonation(e)}
        maxWidthClass="sm:max-w-lg"
        footer={
          <>
            <Button
              type="button"
              size="sm"
              variant="outline"
              disabled={impersonate.isPending}
              onClick={() => { setImpersonateTarget(null); setImpReason(''); }}
            >
              Cancel
            </Button>
            <Button
              type="submit"
              size="sm"
              className="bg-amber-600 text-white hover:bg-amber-700"
              disabled={impersonate.isPending || impReason.trim().length < 5}
            >
              {impersonate.isPending ? 'Starting...' : 'Start View As'}
            </Button>
          </>
        }
      >
        <div className="flex items-start gap-2.5 rounded-2xl border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900">
          <Eye className="mt-0.5 size-4 shrink-0 text-amber-700" aria-hidden />
          <p>
            Starts a 15-minute audited session. Password changes, account deletion, and System Console access are blocked. Both start and end are recorded in the immutable audit log.
          </p>
        </div>
        <Input
          required
          minLength={5}
          value={impReason}
          onChange={(e) => setImpReason(e.target.value)}
          placeholder="Reason (e.g. Verifying customer loyalty stamp bug report)"
          className="h-10 bg-white text-sm"
        />
      </Modal>

      {/* Anonymize Account Modal */}
      <Modal
        open={anonTarget !== null}
        onClose={() => { setAnonTarget(null); setAnonConfirm(''); setAnonReason(''); }}
        title="Anonymize Account"
        subtitle={anonTarget ? `${anonTarget.name} (${anonTarget.email})` : undefined}
        busy={anonymizeUser.isPending}
        asForm
        onSubmit={(e) => void handleAnonymize(e)}
        maxWidthClass="sm:max-w-lg"
        footer={
          <>
            <Button
              type="button"
              size="sm"
              variant="outline"
              disabled={anonymizeUser.isPending}
              onClick={() => { setAnonTarget(null); setAnonConfirm(''); setAnonReason(''); }}
            >
              Cancel
            </Button>
            <Button
              type="submit"
              size="sm"
              className="bg-red-600 text-white hover:bg-red-700"
              disabled={anonymizeUser.isPending || anonConfirm.trim() !== 'ANONYMIZE' || anonReason.trim().length < 5}
            >
              {anonymizeUser.isPending ? 'Anonymizing...' : 'Confirm Anonymization'}
            </Button>
          </>
        }
      >
        <div className="flex items-start gap-2.5 rounded-2xl border border-red-200 bg-red-50 p-3 text-xs text-red-800">
          <AlertTriangle className="mt-0.5 size-4 shrink-0 text-red-600" aria-hidden />
          <p>
            Permanently strips name, email, phone, birthday, address, Google link, push devices, and tokens. Order financial totals remain intact for accounting.
          </p>
        </div>
        <div className="space-y-2.5">
          <Input
            required
            minLength={5}
            value={anonReason}
            onChange={(e) => setAnonReason(e.target.value)}
            placeholder="Reason (e.g. RA 10173 erasure email request)"
            className="h-10 bg-white text-sm"
          />
          <Input
            required
            value={anonConfirm}
            onChange={(e) => setAnonConfirm(e.target.value)}
            placeholder='Type "ANONYMIZE" to confirm'
            className="h-10 bg-white text-sm"
          />
        </div>
      </Modal>
    </div>
  );
}
