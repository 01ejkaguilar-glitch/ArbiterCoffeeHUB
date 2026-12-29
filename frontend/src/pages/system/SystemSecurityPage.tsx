import { useState } from 'react';
import { AlertTriangle, Lock, RefreshCw, ShieldAlert, Unlock } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { Badge, EmptyState, Skeleton } from '@/components/ui/primitives';
import { useSystemAdvancedMutations, useSystemSecurity } from '@/lib/systemQueries';
import { errorMessage } from '@/lib/api';
import { cn, formatPrice } from '@/lib/utils';

export default function SystemSecurityPage() {
  const { data, isLoading, isFetching, refetch } = useSystemSecurity();
  const { unlockAccount } = useSystemAdvancedMutations();
  const [feedback, setFeedback] = useState<{ tone: 'green' | 'red'; text: string } | null>(null);

  const handleUnlock = async (userId: number, email: string) => {
    setFeedback(null);
    try {
      await unlockAccount.mutateAsync(userId);
      setFeedback({ tone: 'green', text: `Unlocked account ${email}.` });
    } catch (err) {
      setFeedback({ tone: 'red', text: errorMessage(err) });
    }
  };

  if (isLoading || !data) {
    return (
      <div className="space-y-4">
        <Skeleton className="h-52 rounded-3xl" />
        <div className="grid gap-4 md:grid-cols-2">
          <Skeleton className="h-44 rounded-3xl" />
          <Skeleton className="h-44 rounded-3xl" />
        </div>
      </div>
    );
  }

  const maxBar = Math.max(
    1,
    ...data.auth_heatmap_7d.map((d) => d.succeeded + d.failed),
  );

  return (
    <div className="space-y-3 sm:space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="flex items-center gap-2 font-display text-lg font-bold text-brand-black">
            <ShieldAlert className="size-5 text-brand-green-dark" aria-hidden />
            Security &amp; Fraud Anomaly Center
          </h2>
          <p className="text-xs text-ink-500">
            7-day authentication activity, brute-force hotspots, account lockouts, and 30-day POS / loyalty anomaly flags.
          </p>
        </div>
        <Button type="button" variant="outline" size="sm" onClick={() => void refetch()} disabled={isFetching}>
          <RefreshCw className={cn('size-4', isFetching && 'animate-spin')} aria-hidden /> Refresh
        </Button>
      </div>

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

      {/* 7-day Auth Heatmap */}
      <section className="rounded-2xl border border-ink-100 bg-white p-3.5 shadow-soft sm:rounded-3xl sm:p-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="font-display text-base font-bold">7-Day Sign-In Activity</h3>
          <div className="flex items-center gap-3 text-[11px] font-semibold">
            <span className="inline-flex items-center gap-1.5 text-brand-green-dark">
              <span className="size-2.5 rounded-full bg-brand-green" /> Succeeded
            </span>
            <span className="inline-flex items-center gap-1.5 text-red-700">
              <span className="size-2.5 rounded-full bg-red-500" /> Failed
            </span>
          </div>
        </div>

        <div className="mt-5 grid grid-cols-7 gap-2 items-end h-36">
          {data.auth_heatmap_7d.map((day) => {
            const total = day.succeeded + day.failed;
            const okPct = Math.round((day.succeeded / maxBar) * 100);
            const failPct = Math.round((day.failed / maxBar) * 100);
            return (
              <div key={day.date} className="flex flex-col items-center gap-1.5 h-full justify-end">
                <span className="text-[10px] font-semibold text-ink-500 tabular-nums">{total}</span>
                <div className="flex w-full max-w-10 flex-1 flex-col justify-end gap-0.5 rounded-lg bg-ink-50 p-0.5">
                  {day.failed > 0 && (
                    <div
                      style={{ height: `${Math.max(8, failPct)}%` }}
                      className="w-full rounded bg-red-500 transition-all"
                      title={`${day.failed} failed`}
                    />
                  )}
                  {day.succeeded > 0 && (
                    <div
                      style={{ height: `${Math.max(8, okPct)}%` }}
                      className="w-full rounded bg-brand-green transition-all"
                      title={`${day.succeeded} succeeded`}
                    />
                  )}
                </div>
                <span className="text-[10px] text-ink-500 tabular-nums">{day.date.slice(5)}</span>
              </div>
            );
          })}
        </div>
      </section>

      {/* Locked Accounts */}
      <section className="rounded-2xl border border-ink-100 bg-white p-3.5 shadow-soft sm:rounded-3xl sm:p-5">
        <div className="flex items-center justify-between gap-2">
          <h3 className="flex items-center gap-2 font-display text-base font-bold">
            <Lock className="size-4 text-brand-green-dark" aria-hidden /> Currently Locked Accounts
          </h3>
          <Badge tone={data.locked_accounts.length > 0 ? 'dark' : 'green'}>
            {data.locked_accounts.length} locked
          </Badge>
        </div>

        {data.locked_accounts.length === 0 ? (
          <p className="mt-3 text-sm text-ink-500">No accounts are currently locked out.</p>
        ) : (
          <div className="mt-4 divide-y divide-ink-100">
            {data.locked_accounts.map((acc) => (
              <div key={acc.id} className="flex flex-col gap-2 py-3 sm:flex-row sm:items-center sm:justify-between">
                <div>
                  <p className="font-semibold text-brand-black">{acc.name} <span className="font-normal text-ink-500">({acc.email})</span></p>
                  <p className="text-xs text-red-700">
                    {acc.failed_login_attempts} failed attempts · Locked until {acc.locked_until ? new Date(acc.locked_until).toLocaleString() : '—'}
                  </p>
                </div>
                <Button type="button" size="sm" variant="outline" disabled={unlockAccount.isPending} onClick={() => void handleUnlock(acc.id, acc.email)}>
                  <Unlock className="size-3.5" aria-hidden /> Unlock
                </Button>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Hotspots */}
      <section className="grid gap-4 md:grid-cols-2">
        <article className="rounded-2xl border border-ink-100 bg-white p-3.5 shadow-soft sm:rounded-3xl sm:p-5">
          <h3 className="font-display text-base font-bold">Top Failed IPs (7d)</h3>
          {data.top_failed_ips.length === 0 ? (
            <p className="mt-3 text-xs text-ink-500">No failed authentication IPs recorded.</p>
          ) : (
            <ul className="mt-3 divide-y divide-ink-100 text-xs">
              {data.top_failed_ips.map((row) => (
                <li key={row.ip_address} className="flex items-center justify-between py-2">
                  <code className="font-mono text-brand-black">{row.ip_address}</code>
                  <span className="rounded-full bg-red-100 px-2 py-0.5 font-bold text-red-800 tabular-nums">{row.count}</span>
                </li>
              ))}
            </ul>
          )}
        </article>

        <article className="rounded-2xl border border-ink-100 bg-white p-3.5 shadow-soft sm:rounded-3xl sm:p-5">
          <h3 className="font-display text-base font-bold">Most Targeted Emails (7d)</h3>
          {data.top_targeted_emails.length === 0 ? (
            <p className="mt-3 text-xs text-ink-500">No repeated failed targets recorded.</p>
          ) : (
            <ul className="mt-3 divide-y divide-ink-100 text-xs">
              {data.top_targeted_emails.map((row) => (
                <li key={row.email} className="flex items-center justify-between py-2">
                  <span className="truncate font-medium text-brand-black">{row.email}</span>
                  <span className="rounded-full bg-amber-100 px-2 py-0.5 font-bold text-amber-800 tabular-nums">{row.count}</span>
                </li>
              ))}
            </ul>
          )}
        </article>
      </section>

      {/* Fraud Alerts */}
      <section className="space-y-3 rounded-2xl border border-ink-100 bg-white p-3.5 shadow-soft sm:space-y-4 sm:rounded-3xl sm:p-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="flex items-center gap-2 font-display text-base font-bold">
            <AlertTriangle className="size-4 text-amber-600" aria-hidden /> POS &amp; Loyalty Anomaly Alerts (30d)
          </h3>
          <span className="text-xs text-ink-500 tabular-nums">
            {data.fraud_alerts.cancelled_orders_30d} cancelled · {formatPrice(data.fraud_alerts.cancelled_amount_30d)}
          </span>
        </div>

        <div className="grid gap-4 lg:grid-cols-2">
          <div className="rounded-2xl bg-ink-50 p-4">
            <h4 className="text-xs font-bold uppercase tracking-wide text-ink-600">
              Cancelled Orders ≥ ₱600 (Stamp Threshold)
            </h4>
            {data.fraud_alerts.stamp_threshold_cancellations.length === 0 ? (
              <p className="mt-2 text-xs text-ink-500">No suspicious threshold cancellations found.</p>
            ) : (
              <ul className="mt-2 divide-y divide-ink-200/70 text-xs">
                {data.fraud_alerts.stamp_threshold_cancellations.map((o) => (
                  <li key={o.id} className="flex items-center justify-between gap-2 py-2">
                    <div className="min-w-0">
                      <p className="font-mono font-bold text-brand-black">{o.order_number}</p>
                      <p className="truncate text-ink-500">{o.order_type} · {o.customer_email ?? 'Walk-in'}</p>
                    </div>
                    <span className="shrink-0 font-bold text-red-700 tabular-nums">{formatPrice(o.total_amount)}</span>
                  </li>
                ))}
              </ul>
            )}
          </div>

          <div className="space-y-4">
            <div className="rounded-2xl bg-ink-50 p-4">
              <h4 className="text-xs font-bold uppercase tracking-wide text-ink-600">Staff Void / Cancellation Spikes</h4>
              {data.fraud_alerts.staff_void_leaders.length === 0 ? (
                <p className="mt-2 text-xs text-ink-500">No staff accounts with 2+ cancellations.</p>
              ) : (
                <ul className="mt-2 divide-y divide-ink-200/70 text-xs">
                  {data.fraud_alerts.staff_void_leaders.map((s) => (
                    <li key={s.user_id} className="flex items-center justify-between gap-2 py-2">
                      <span className="truncate font-semibold text-brand-black">{s.name}</span>
                      <span className="shrink-0 text-amber-800 font-bold tabular-nums">{s.void_count} voids · {formatPrice(s.void_amount)}</span>
                    </li>
                  ))}
                </ul>
              )}
            </div>

            <div className="rounded-2xl bg-ink-50 p-4">
              <h4 className="text-xs font-bold uppercase tracking-wide text-ink-600">Rapid Loyalty Stamping (≥ 3 stamps/day)</h4>
              {data.fraud_alerts.rapid_stamp_cards.length === 0 ? (
                <EmptyState
                  title="No rapid-stamp flags"
                  description="Stamp velocity looks normal over the last 30 days."
                />
              ) : (
                <ul className="mt-2 divide-y divide-ink-200/70 text-xs">
                  {data.fraud_alerts.rapid_stamp_cards.map((c) => (
                    <li key={`${c.loyalty_card_id}-${c.stamp_day}`} className="flex items-center justify-between gap-2 py-2">
                      <div className="min-w-0">
                        <p className="font-mono font-bold text-brand-black">{c.card_number}</p>
                        <p className="truncate text-ink-500">{c.user_email} · {c.stamp_day}</p>
                      </div>
                      <span className="shrink-0 rounded-full bg-amber-100 px-2 py-0.5 font-bold text-amber-800 tabular-nums">
                        {c.stamp_count} stamps
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
