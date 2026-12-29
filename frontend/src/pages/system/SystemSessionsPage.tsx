import { useState } from 'react';
import { AlertTriangle, ChevronLeft, ChevronRight, KeyRound, RefreshCw, Search, ShieldAlert, Trash2, UserX } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { Input, Select } from '@/components/ui/Field';
import { Badge, EmptyState, Skeleton } from '@/components/ui/primitives';
import { useSystemMutations, useSystemSessions } from '@/lib/systemQueries';
import { errorMessage } from '@/lib/api';
import { cn } from '@/lib/utils';

export default function SystemSessionsPage() {
  const [search, setSearch] = useState('');
  const [role, setRole] = useState('');
  const [page, setPage] = useState(1);
  const [confirmStaffRevoke, setConfirmStaffRevoke] = useState(false);
  const [feedback, setFeedback] = useState<{ tone: 'green' | 'red'; text: string } | null>(null);

  const { data, isLoading, isFetching, refetch } = useSystemSessions({
    search,
    role,
    page,
    per_page: 20,
  });
  const { revokeSession, revokeUserSessions, revokeAllStaffSessions } = useSystemMutations();

  const sessions = data?.data ?? [];
  const total = data?.total ?? 0;
  const lastPage = data?.last_page ?? 1;

  const handleRevokeOne = async (id: number, email: string) => {
    setFeedback(null);
    try {
      await revokeSession.mutateAsync(id);
      setFeedback({ tone: 'green', text: `Revoked session for ${email}.` });
    } catch (err) {
      setFeedback({ tone: 'red', text: errorMessage(err) });
    }
  };

  const handleRevokeUser = async (userId: number, name: string) => {
    setFeedback(null);
    try {
      const res = await revokeUserSessions.mutateAsync(userId);
      setFeedback({ tone: 'green', text: `Revoked ${res.data.revoked_count} session(s) for ${name}.` });
    } catch (err) {
      setFeedback({ tone: 'red', text: errorMessage(err) });
    }
  };

  const handleRevokeStaff = async () => {
    setFeedback(null);
    try {
      const res = await revokeAllStaffSessions.mutateAsync();
      setConfirmStaffRevoke(false);
      setFeedback({
        tone: 'green',
        text: `Terminated ${res.data.revoked_count} staff session(s) across ${res.data.affected_users_count} account(s).`,
      });
    } catch (err) {
      setFeedback({ tone: 'red', text: errorMessage(err) });
    }
  };

  return (
    <div className="space-y-3 sm:space-y-4">
      {/* Toolbar */}
      <section className="space-y-2 rounded-2xl border border-ink-100 bg-white p-2.5 shadow-soft sm:space-y-3 sm:rounded-3xl sm:p-4">
        <div className="grid grid-cols-[1fr_auto] gap-2 sm:grid-cols-[1fr_180px_auto]">
          <div className="relative col-span-2 sm:col-span-1">
            <Search className="pointer-events-none absolute left-3 top-1/2 size-3.5 -translate-y-1/2 text-ink-400 sm:left-3.5 sm:size-4" aria-hidden />
            <Input
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
              placeholder="Search user name, email, or device label..."
              className="h-9 pl-9 text-xs sm:h-10 sm:pl-10 sm:text-sm"
            />
          </div>

          <Select
            aria-label="Filter by role"
            value={role}
            onChange={(e) => {
              setRole(e.target.value);
              setPage(1);
            }}
            className="h-9 text-xs sm:h-10 sm:text-sm"
          >
            <option value="">All roles</option>
            <option value="super-admin">Super Admin</option>
            <option value="admin">Admin</option>
            <option value="workforce-manager">Workforce Manager</option>
            <option value="barista">Barista</option>
            <option value="kitchen-staff">Kitchen Staff</option>
            <option value="customer">Customer</option>
          </Select>

          <Button
            type="button"
            variant="outline"
            size="sm"
            aria-label="Refresh sessions"
            className="size-9 shrink-0 p-0 sm:h-10 sm:w-auto sm:px-4"
            onClick={() => void refetch()}
            disabled={isFetching}
          >
            <RefreshCw className={cn('size-4', isFetching && 'animate-spin')} aria-hidden />
            <span className="hidden sm:inline">Refresh</span>
          </Button>
        </div>

        <div className="flex items-center justify-between gap-2 border-t border-ink-100 pt-2.5">
          <span className="text-[11px] font-medium text-ink-500 tabular-nums sm:text-xs">{total} active session(s)</span>
          <Button
            type="button"
            size="sm"
            variant="outline"
            className="h-8 border-red-200 px-2.5 text-[11px] text-red-700 hover:bg-red-50 hover:text-red-800 sm:px-3.5 sm:text-xs"
            onClick={() => setConfirmStaffRevoke(true)}
          >
            <ShieldAlert className="size-3.5 sm:size-4" aria-hidden />
            <span className="sm:hidden">Revoke Staff</span>
            <span className="hidden sm:inline">Revoke All Staff Sessions</span>
          </Button>
        </div>

        {confirmStaffRevoke && (
          <div className="rounded-2xl border border-red-200 bg-red-50 p-4 text-sm text-red-900">
            <div className="flex items-start gap-2.5">
              <AlertTriangle className="mt-0.5 size-5 shrink-0 text-red-600" aria-hidden />
              <div className="flex-1 space-y-2">
                <p className="font-bold">Force sign out all staff accounts?</p>
                <p className="text-xs text-red-800">
                  This revokes every active token for Barista, Kitchen Staff, Workforce Manager, and Admin accounts.
                  Super Admin accounts and your current session remain signed in.
                </p>
                <div className="flex flex-wrap gap-2">
                  <Button
                    type="button"
                    size="sm"
                    className="bg-red-600 text-white hover:bg-red-700"
                    disabled={revokeAllStaffSessions.isPending}
                    onClick={() => void handleRevokeStaff()}
                  >
                    {revokeAllStaffSessions.isPending ? 'Revoking...' : 'Confirm Force Logout'}
                  </Button>
                  <Button type="button" size="sm" variant="outline" onClick={() => setConfirmStaffRevoke(false)}>
                    Cancel
                  </Button>
                </div>
              </div>
            </div>
          </div>
        )}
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

      {/* Sessions List */}
      {isLoading ? (
        <div className="space-y-2">
          {Array.from({ length: 5 }).map((_, i) => <Skeleton key={i} className="h-20 rounded-2xl" />)}
        </div>
      ) : sessions.length === 0 ? (
        <EmptyState
          icon={<KeyRound className="size-7" aria-hidden />}
          title="No active sessions found"
          description="No non-expired API tokens match your current filter."
        />
      ) : (
        <div className="space-y-2">
          {sessions.map((session) => (
            <article key={session.id} className="rounded-2xl border border-ink-100 bg-white p-3 shadow-soft sm:p-4">
              <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center sm:justify-between sm:gap-3">
                <div className="min-w-0 space-y-1">
                  <div className="flex flex-wrap items-center gap-1.5 sm:gap-2">
                    <span className="text-sm font-semibold text-brand-black">{session.user_name}</span>
                    {session.is_current && <Badge tone="green">Current Session</Badge>}
                    {session.user_roles.map((r) => (
                      <span key={r} className="rounded-full bg-ink-100 px-2 py-0.5 text-[10px] font-semibold text-ink-700 sm:text-[11px]">
                        {r}
                      </span>
                    ))}
                  </div>
                  <p className="truncate text-xs text-ink-500">{session.user_email}</p>
                  <div className="flex flex-wrap gap-x-3 gap-y-0.5 text-[11px] text-ink-500 sm:gap-x-4 sm:gap-y-1">
                    <span>Token: <strong className="text-ink-700">{session.name}</strong></span>
                    <span>Last used: {session.last_used_at ? new Date(session.last_used_at).toLocaleString() : 'Never'}</span>
                    <span>Expires: {session.expires_at ? new Date(session.expires_at).toLocaleDateString() : 'No expiry'}</span>
                  </div>
                </div>

                <div className="flex shrink-0 flex-wrap gap-1.5 sm:gap-2">
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    className="h-7 px-2.5 text-[11px] sm:h-8 sm:px-3 sm:text-xs"
                    disabled={revokeUserSessions.isPending}
                    onClick={() => void handleRevokeUser(session.user_id, session.user_name)}
                  >
                    <UserX className="size-3.5" aria-hidden />
                    Revoke User All
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    className="h-7 border-red-200 px-2.5 text-[11px] text-red-700 hover:bg-red-50 disabled:opacity-50 sm:h-8 sm:px-3 sm:text-xs"
                    disabled={session.is_current || revokeSession.isPending}
                    onClick={() => void handleRevokeOne(session.id, session.user_email)}
                  >
                    <Trash2 className="size-3.5" aria-hidden />
                    Revoke
                  </Button>
                </div>
              </div>
            </article>
          ))}
        </div>
      )}

      {lastPage > 1 && (
        <div className="flex items-center justify-between rounded-2xl border border-ink-100 bg-white px-3 py-2 text-sm shadow-soft sm:px-4 sm:py-3">
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={page <= 1}
            onClick={() => setPage((p) => Math.max(1, p - 1))}
          >
            <ChevronLeft className="size-4" aria-hidden /> Previous
          </Button>
          <span className="text-xs font-semibold text-ink-600 tabular-nums">
            Page {page} of {lastPage}
          </span>
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={page >= lastPage}
            onClick={() => setPage((p) => Math.min(lastPage, p + 1))}
          >
            Next <ChevronRight className="size-4" aria-hidden />
          </Button>
        </div>
      )}
    </div>
  );
}
