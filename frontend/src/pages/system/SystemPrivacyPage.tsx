import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { AlertTriangle, Download, Eye, FileLock2, Search, UserX } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Field';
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
    <div className="space-y-4">
      <section className="space-y-2.5 rounded-2xl border border-ink-100 bg-white p-3 shadow-soft sm:space-y-3 sm:rounded-3xl sm:p-5">
        <div>
          <h2 className="flex items-center gap-2 font-display text-lg font-bold text-brand-black">
            <FileLock2 className="size-5 text-brand-green-dark" aria-hidden />
            RA 10173 Data Privacy &amp; Audited View-As
          </h2>
          <p className="text-xs text-ink-500">
            Export customer data packages, anonymize accounts (Right to Erasure) while keeping financial totals intact, or start a 15-minute audited View As session.
          </p>
        </div>

        <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-ink-400" aria-hidden />
            <Input
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
              placeholder="Search user name or email..."
              className="pl-10"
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

      {/* Inline View-As Form */}
      {impersonateTarget && (
        <form onSubmit={(e) => void handleStartImpersonation(e)} className="space-y-2.5 rounded-2xl border border-amber-300 bg-amber-50 p-3.5 text-amber-950 shadow-soft sm:space-y-3 sm:rounded-3xl sm:p-5">
          <div className="flex items-start gap-2.5">
            <Eye className="mt-0.5 size-5 shrink-0 text-amber-700" aria-hidden />
            <div className="flex-1 space-y-2">
              <p className="font-bold">Start audited 15-minute View As session for {impersonateTarget.name}?</p>
              <p className="text-xs text-amber-900">
                Password changes, account deletion, and System Console access are blocked. Both start and end are logged in the immutable audit log.
              </p>
              <Input
                required
                minLength={5}
                value={impReason}
                onChange={(e) => setImpReason(e.target.value)}
                placeholder="Reason (e.g. Verifying customer loyalty stamp bug report)"
                className="h-10 bg-white"
              />
              <div className="flex flex-wrap gap-2">
                <Button type="submit" size="sm" className="bg-amber-600 text-white hover:bg-amber-700" disabled={impersonate.isPending || impReason.trim().length < 5}>
                  {impersonate.isPending ? 'Starting...' : 'Start View As'}
                </Button>
                <Button type="button" size="sm" variant="outline" onClick={() => { setImpersonateTarget(null); setImpReason(''); }}>
                  Cancel
                </Button>
              </div>
            </div>
          </div>
        </form>
      )}

      {/* Inline Anonymize Form */}
      {anonTarget && (
        <form onSubmit={(e) => void handleAnonymize(e)} className="space-y-2.5 rounded-2xl border border-red-300 bg-red-50 p-3.5 text-red-950 shadow-soft sm:space-y-3 sm:rounded-3xl sm:p-5">
          <div className="flex items-start gap-2.5">
            <AlertTriangle className="mt-0.5 size-5 shrink-0 text-red-600" aria-hidden />
            <div className="flex-1 space-y-2">
              <p className="font-bold">Permanently anonymize {anonTarget.name} ({anonTarget.email})?</p>
              <p className="text-xs text-red-800">
                This strips name, email, phone, birthday, address, Google link, push devices, and tokens. Order financial totals remain intact for accounting.
              </p>
              <div className="grid gap-2 sm:grid-cols-2">
                <Input
                  required
                  minLength={5}
                  value={anonReason}
                  onChange={(e) => setAnonReason(e.target.value)}
                  placeholder="Reason (e.g. RA 10173 erasure email request)"
                  className="h-10 bg-white"
                />
                <Input
                  required
                  value={anonConfirm}
                  onChange={(e) => setAnonConfirm(e.target.value)}
                  placeholder='Type "ANONYMIZE" to confirm'
                  className="h-10 bg-white"
                />
              </div>
              <div className="flex flex-wrap gap-2">
                <Button
                  type="submit"
                  size="sm"
                  className="bg-red-600 text-white hover:bg-red-700"
                  disabled={anonymizeUser.isPending || anonConfirm.trim() !== 'ANONYMIZE' || anonReason.trim().length < 5}
                >
                  {anonymizeUser.isPending ? 'Anonymizing...' : 'Confirm Anonymization'}
                </Button>
                <Button type="button" size="sm" variant="outline" onClick={() => { setAnonTarget(null); setAnonConfirm(''); setAnonReason(''); }}>
                  Cancel
                </Button>
              </div>
            </div>
          </div>
        </form>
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
        <div className="space-y-2.5">
          {users.map((u) => {
            const isSelf = currentUser?.id === u.id;
            const protectedAccount = isSelf || u.is_super_admin;
            return (
              <article key={u.id} className="rounded-2xl border border-ink-100 bg-white p-4 shadow-soft">
                <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
                  <div className="min-w-0 space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-semibold text-brand-black">{u.name}</span>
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

                  <div className="flex shrink-0 flex-wrap gap-2">
                    <Button type="button" size="sm" variant="outline" disabled={exportUserData.isPending} onClick={() => void handleExport(u)}>
                      <Download className="size-3.5" aria-hidden /> Export JSON
                    </Button>
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      disabled={protectedAccount || u.is_deleted}
                      onClick={() => { setAnonTarget(null); setImpersonateTarget(u); setImpReason(''); }}
                    >
                      <Eye className="size-3.5" aria-hidden /> View As
                    </Button>
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      className="border-red-200 text-red-700 hover:bg-red-50 disabled:opacity-45"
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
        <div className="flex items-center justify-between rounded-2xl border border-ink-100 bg-white px-4 py-3 text-xs shadow-soft">
          <Button type="button" size="sm" variant="outline" disabled={page <= 1} onClick={() => setPage((p) => p - 1)}>Previous</Button>
          <span className="font-semibold text-ink-600 tabular-nums">Page {page} of {data?.last_page}</span>
          <Button type="button" size="sm" variant="outline" disabled={page >= (data?.last_page ?? 1)} onClick={() => setPage((p) => p + 1)}>Next</Button>
        </div>
      )}
    </div>
  );
}
