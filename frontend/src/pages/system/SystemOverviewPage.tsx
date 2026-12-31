import { useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Activity,
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  Cpu,
  Crown,
  Database,
  HardDrive,
  KeyRound,
  Layers,
  Lock,
  MapPin,
  RefreshCw,
  ScrollText,
  Server,
  ShieldCheck,
  SlidersHorizontal,
  Trash2,
  Wifi,
} from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { Badge, Skeleton } from '@/components/ui/primitives';
import { useSystemMutations, useSystemOverview } from '@/lib/systemQueries';
import { errorMessage } from '@/lib/api';
import { cn } from '@/lib/utils';

const SERVICE_META = [
  { key: 'database', label: 'Database', Icon: Database },
  { key: 'cache', label: 'Cache Store', Icon: Cpu },
  { key: 'storage', label: 'File Storage', Icon: HardDrive },
  { key: 'queue', label: 'Job Queue', Icon: Layers },
] as const;

export default function SystemOverviewPage() {
  const { data, isLoading, isFetching, error, refetch } = useSystemOverview();
  const { clearCache } = useSystemMutations();
  const [feedback, setFeedback] = useState<{ tone: 'green' | 'red'; text: string } | null>(null);

  const handleClearCache = async () => {
    setFeedback(null);
    try {
      await clearCache.mutateAsync();
      setFeedback({ tone: 'green', text: 'Platform API, status, permission, and view caches cleared.' });
      await refetch();
    } catch (err) {
      setFeedback({ tone: 'red', text: errorMessage(err) });
    }
  };

  if (isLoading) {
    return (
      <div className="space-y-4">
        <Skeleton className="h-32 rounded-3xl" />
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {Array.from({ length: 4 }).map((_, i) => <Skeleton key={i} className="h-28 rounded-3xl" />)}
        </div>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {Array.from({ length: 4 }).map((_, i) => <Skeleton key={i} className="h-28 rounded-3xl" />)}
        </div>
      </div>
    );
  }

  if (error || !data) {
    return (
      <div className="rounded-3xl border border-red-200 bg-red-50 p-6 text-red-900">
        <div className="flex items-start gap-3">
          <AlertTriangle className="mt-0.5 size-5 shrink-0 text-red-600" aria-hidden />
          <div className="space-y-2">
            <h2 className="font-display text-lg font-bold">Unable to load system overview</h2>
            <p className="text-sm text-red-700">{errorMessage(error)}</p>
            <Button type="button" size="sm" variant="outline" onClick={() => void refetch()}>
              <RefreshCw className="size-4" aria-hidden /> Retry
            </Button>
          </div>
        </div>
      </div>
    );
  }

  const healthy = data.status === 'healthy';

  return (
    <div className="space-y-3 sm:space-y-5">
      {/* Status Hero */}
      <section
        className={cn(
          'rounded-2xl p-3 text-white shadow-soft sm:rounded-3xl sm:p-6',
          healthy ? 'bg-linear-to-br from-brand-black via-[#162920] to-brand-green-dark' : 'bg-linear-to-br from-brand-black via-red-950 to-red-900',
        )}
      >
        <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between md:gap-4">
          <div className="space-y-1.5 sm:space-y-2">
            <div className="flex flex-wrap items-center gap-1.5 sm:gap-2">
              <span
                className={cn(
                  'inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-semibold sm:gap-1.5 sm:px-3 sm:py-1 sm:text-xs',
                  healthy ? 'bg-brand-green/20 text-leaf-100 ring-1 ring-brand-green/40' : 'bg-red-500/20 text-red-100 ring-1 ring-red-400/40',
                )}
              >
                {healthy ? <CheckCircle2 className="size-3 sm:size-3.5" aria-hidden /> : <AlertTriangle className="size-3 sm:size-3.5" aria-hidden />}
                {healthy ? 'All Systems Operational' : 'Degraded Service Detected'}
              </span>
              <span className="rounded-full bg-white/10 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-white/85 sm:px-2.5 sm:py-1 sm:text-[11px]">
                {data.runtime.environment}
              </span>
              <span className="rounded-full bg-white/10 px-2 py-0.5 text-[10px] font-medium text-white/80 sm:px-2.5 sm:py-1 sm:text-[11px]">
                PHP {data.runtime.php_version} · Laravel {data.runtime.laravel_version}
              </span>
            </div>
            <h2 className="font-display text-lg font-bold sm:text-3xl">
              Arbiter Coffee Shop Control Plane
            </h2>
            <p className="text-xs text-white/70 sm:text-sm">
              Last checked {new Date(data.timestamp).toLocaleTimeString()} · Auto-refreshes every 30s
            </p>
          </div>

          <div className="flex flex-wrap gap-2">
            <Button
              type="button"
              size="sm"
              variant="light"
              onClick={() => void handleClearCache()}
              disabled={clearCache.isPending}
            >
              <Trash2 className="size-4" aria-hidden />
              {clearCache.isPending ? 'Clearing...' : 'Clear Cache'}
            </Button>
            <Button
              type="button"
              size="sm"
              variant="outline"
              className="border-white/25 text-white hover:bg-white/10 hover:text-white"
              onClick={() => void refetch()}
              disabled={isFetching}
            >
              <RefreshCw className={cn('size-4', isFetching && 'animate-spin')} aria-hidden />
              Refresh
            </Button>
          </div>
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

      {/* Service Health Checks */}
      <section className="space-y-2 sm:space-y-3">
        <div className="flex items-center justify-between">
          <h3 className="font-display text-base font-bold text-brand-black sm:text-lg">Infrastructure Health</h3>
          <span className="text-[11px] font-medium text-ink-500 sm:text-xs">Live probes</span>
        </div>
        <div className="grid grid-cols-2 gap-2 sm:gap-3 lg:grid-cols-4">
          {SERVICE_META.map(({ key, label, Icon }) => {
            const svc = data.services[key];
            const ok = svc.status === 'ok';
            return (
              <article
                key={key}
                className={cn(
                  'rounded-2xl border bg-white p-2.5 shadow-soft sm:rounded-3xl sm:p-4',
                  ok ? 'border-ink-100' : 'border-red-200 bg-red-50/40',
                )}
              >
                <div className="flex items-start justify-between gap-1.5 sm:gap-2">
                  <span
                    className={cn(
                      'flex size-8 items-center justify-center rounded-xl sm:size-10 sm:rounded-2xl',
                      ok ? 'bg-leaf-50 text-brand-green-dark' : 'bg-red-100 text-red-700',
                    )}
                  >
                    <Icon className="size-4 sm:size-5" aria-hidden />
                  </span>
                  <Badge tone={ok ? 'green' : 'muted'} className={cn('px-2 py-0.5 text-[10px] sm:px-2.5 sm:py-1 sm:text-xs', !ok && 'bg-red-100 text-red-800 ring-red-200')}>{ok ? 'OK' : 'ERROR'}</Badge>
                </div>
                <p className="mt-2 text-xs font-bold text-brand-black sm:mt-3 sm:text-sm">{label}</p>
                <p className="mt-0.5 truncate text-[11px] text-ink-500 sm:text-xs">{svc.message}</p>
                <div className="mt-2 flex items-center justify-between border-t border-ink-100 pt-1.5 text-[10px] text-ink-500 tabular-nums sm:mt-3 sm:pt-2 sm:text-[11px]">
                  <span className="truncate">{svc.driver ?? svc.disk ?? (svc.queue_size !== undefined ? `Depth: ${svc.queue_size ?? 0}` : 'Probe')}</span>
                  <span className="shrink-0 font-semibold text-brand-black">
                    {svc.response_time_ms !== null ? `${svc.response_time_ms} ms` : '—'}
                  </span>
                </div>
              </article>
            );
          })}
        </div>
      </section>

      {/* Runtime & Security KPIs */}
      <section className="grid grid-cols-2 gap-2 sm:gap-3 lg:grid-cols-4">
        <article className="rounded-2xl border border-ink-100 bg-white p-2.5 shadow-soft sm:rounded-3xl sm:p-4">
          <div className="flex items-center justify-between">
            <span className="text-[10px] font-semibold uppercase tracking-wide text-ink-500 sm:text-[11px]">Memory Peak</span>
            <Server className="size-3.5 text-brand-green-dark sm:size-4" aria-hidden />
          </div>
          <p className="mt-1.5 font-display text-xl font-bold tabular-nums text-brand-black sm:mt-2 sm:text-2xl">
            {data.runtime.memory_peak_mb} <span className="text-xs font-medium text-ink-500 sm:text-sm">MB</span>
          </p>
          <p className="mt-0.5 text-[11px] text-ink-500 tabular-nums sm:mt-1 sm:text-xs">Current: {data.runtime.memory_usage_mb} MB</p>
        </article>

        <article className="rounded-2xl border border-ink-100 bg-white p-2.5 shadow-soft sm:rounded-3xl sm:p-4">
          <div className="flex items-center justify-between">
            <span className="text-[10px] font-semibold uppercase tracking-wide text-ink-500 sm:text-[11px]">Cache Hit Rate</span>
            <Activity className="size-3.5 text-brand-green-dark sm:size-4" aria-hidden />
          </div>
          <p className="mt-1.5 font-display text-xl font-bold tabular-nums text-brand-black sm:mt-2 sm:text-2xl">
            {Math.round((data.runtime.cache_hit_rate <= 1 ? data.runtime.cache_hit_rate * 100 : data.runtime.cache_hit_rate))}%
          </p>
          <p className="mt-0.5 truncate text-[11px] text-ink-500 tabular-nums sm:mt-1 sm:text-xs">
            {data.runtime.cache_hits} hits · {data.runtime.cache_misses} misses
          </p>
        </article>

        <Link
          to="/system/sessions"
          className="group rounded-2xl border border-ink-100 bg-white p-2.5 shadow-soft transition-colors hover:border-brand-green/40 sm:rounded-3xl sm:p-4"
        >
          <div className="flex items-center justify-between">
            <span className="text-[10px] font-semibold uppercase tracking-wide text-ink-500 sm:text-[11px]">Active Sessions</span>
            <KeyRound className="size-3.5 text-brand-green-dark sm:size-4" aria-hidden />
          </div>
          <p className="mt-1.5 font-display text-xl font-bold tabular-nums text-brand-black sm:mt-2 sm:text-2xl">
            {data.governance.active_sessions_count}
          </p>
          <p className="mt-0.5 inline-flex items-center gap-1 text-[11px] font-medium text-brand-green-dark sm:mt-1 sm:text-xs">
            Manage tokens <ArrowRight className="size-3 transition-transform group-hover:translate-x-0.5" aria-hidden />
          </p>
        </Link>

        <Link
          to="/system/audit"
          className="group rounded-2xl border border-ink-100 bg-white p-2.5 shadow-soft transition-colors hover:border-brand-green/40 sm:rounded-3xl sm:p-4"
        >
          <div className="flex items-center justify-between">
            <span className="text-[10px] font-semibold uppercase tracking-wide text-ink-500 sm:text-[11px]">Audit Events (24h)</span>
            <ScrollText className="size-3.5 text-brand-green-dark sm:size-4" aria-hidden />
          </div>
          <p className="mt-1.5 font-display text-xl font-bold tabular-nums text-brand-black sm:mt-2 sm:text-2xl">
            {data.governance.audit_events_24h}
          </p>
          <p className={cn('mt-0.5 text-[11px] font-medium sm:mt-1 sm:text-xs', data.governance.audit_warnings_24h > 0 ? 'text-amber-700' : 'text-ink-500')}>
            {data.governance.audit_warnings_24h} warning / critical
          </p>
        </Link>
      </section>

      {/* Platform Operations Snapshot */}
      <section className="grid grid-cols-1 gap-2 sm:grid-cols-3 sm:gap-3">
        <Link
          to="/manage/admin/arbiter-pass"
          className="group rounded-2xl border border-[#d9b15e]/35 bg-[#141914] p-3 text-white shadow-soft transition-colors hover:border-[#d9b15e]/60 sm:rounded-3xl sm:p-4"
        >
          <div className="flex items-center justify-between gap-2">
            <span className="text-[10px] font-semibold uppercase tracking-wide text-[#f3d88e]/85 sm:text-[11px]">
              Arbiter Pass VIPs
            </span>
            <Crown className="size-4 text-[#f3d88e]" aria-hidden />
          </div>
          <p className="mt-1.5 font-display text-xl font-bold tabular-nums text-[#f3d88e] sm:text-2xl">
            {data.governance.active_vips_count ?? 0}
            {(data.governance.pending_vips_count ?? 0) > 0 && (
              <span className="ml-2 rounded-full bg-amber-500/20 px-2 py-0.5 text-[10px] font-semibold text-amber-200">
                {data.governance.pending_vips_count} pending
              </span>
            )}
          </p>
          <p className="mt-0.5 inline-flex items-center gap-1 text-[11px] font-medium text-white/70">
            Manage memberships <ArrowRight className="size-3 transition-transform group-hover:translate-x-0.5" aria-hidden />
          </p>
        </Link>

        <Link
          to="/system/integrations"
          className="group rounded-2xl border border-ink-100 bg-white p-3 shadow-soft transition-colors hover:border-brand-green/40 sm:rounded-3xl sm:p-4"
        >
          <div className="flex items-center justify-between gap-2">
            <span className="text-[10px] font-semibold uppercase tracking-wide text-ink-500 sm:text-[11px]">
              Realtime Broadcasting
            </span>
            <Wifi className={cn('size-4', data.governance.realtime_configured ? 'text-brand-green-dark' : 'text-ink-400')} aria-hidden />
          </div>
          <div className="mt-1.5 flex items-center gap-2">
            <Badge tone={data.governance.realtime_configured ? 'green' : 'muted'}>
              {data.governance.realtime_configured ? 'LIVE' : 'POLLING'}
            </Badge>
            <span className="font-mono text-xs font-semibold text-brand-black">
              {data.governance.realtime_driver ?? 'log'}
            </span>
          </div>
          <p className="mt-1 inline-flex items-center gap-1 text-[11px] font-medium text-brand-green-dark">
            View integrations <ArrowRight className="size-3 transition-transform group-hover:translate-x-0.5" aria-hidden />
          </p>
        </Link>

        <Link
          to="/system/audit"
          className="group rounded-2xl border border-ink-100 bg-white p-3 shadow-soft transition-colors hover:border-brand-green/40 sm:rounded-3xl sm:p-4"
        >
          <div className="flex items-center justify-between gap-2">
            <span className="text-[10px] font-semibold uppercase tracking-wide text-ink-500 sm:text-[11px]">
              Geofence Blocks (24h)
            </span>
            <MapPin className={cn('size-4', (data.governance.geofence_blocked_24h ?? 0) > 0 ? 'text-amber-600' : 'text-brand-green-dark')} aria-hidden />
          </div>
          <p className="mt-1.5 font-display text-xl font-bold tabular-nums text-brand-black sm:text-2xl">
            {data.governance.geofence_blocked_24h ?? 0}
          </p>
          <p className="mt-0.5 inline-flex items-center gap-1 text-[11px] font-medium text-brand-green-dark">
            Review clock-in audit <ArrowRight className="size-3 transition-transform group-hover:translate-x-0.5" aria-hidden />
          </p>
        </Link>
      </section>

      {/* Governance Snapshot */}
      <section className="grid gap-3 sm:gap-4 lg:grid-cols-2">
        <article className="rounded-2xl border border-ink-100 bg-white p-3 shadow-soft sm:rounded-3xl sm:p-5">
          <div className="flex items-center gap-2">
            <ShieldCheck className="size-4.5 text-brand-green-dark sm:size-5" aria-hidden />
            <h3 className="font-display text-base font-bold text-brand-black sm:text-lg">Security & Accounts</h3>
          </div>
          <dl className="mt-3 grid grid-cols-2 gap-2 text-xs sm:mt-4 sm:gap-3 sm:text-sm">
            <div className="rounded-xl bg-ink-50 p-2.5 sm:rounded-2xl sm:p-3">
              <dt className="text-[11px] text-ink-500 sm:text-xs">Active Users</dt>
              <dd className="mt-0.5 font-display text-lg font-bold tabular-nums text-brand-black sm:mt-1 sm:text-xl">
                {data.governance.active_users}
                <span className="ml-1 text-[11px] font-normal text-ink-500 sm:text-xs">/ {data.governance.total_users}</span>
              </dd>
            </div>
            <div className="rounded-xl bg-ink-50 p-2.5 sm:rounded-2xl sm:p-3">
              <dt className="text-[11px] text-ink-500 sm:text-xs">Super Admins</dt>
              <dd className="mt-0.5 font-display text-lg font-bold tabular-nums text-brand-green-dark sm:mt-1 sm:text-xl">
                {data.governance.super_admins_count}
              </dd>
            </div>
            <div className="rounded-xl bg-ink-50 p-2.5 sm:rounded-2xl sm:p-3">
              <dt className="flex items-center gap-1 text-[11px] text-ink-500 sm:text-xs">
                <Lock className="size-3" aria-hidden /> Locked Accounts
              </dt>
              <dd className={cn('mt-0.5 font-display text-lg font-bold tabular-nums sm:mt-1 sm:text-xl', data.governance.locked_accounts_count > 0 ? 'text-red-600' : 'text-brand-black')}>
                {data.governance.locked_accounts_count}
              </dd>
            </div>
            <div className="rounded-xl bg-ink-50 p-2.5 sm:rounded-2xl sm:p-3">
              <dt className="text-[11px] text-ink-500 sm:text-xs">Queue Jobs</dt>
              <dd className="mt-0.5 font-display text-lg font-bold tabular-nums text-brand-black sm:mt-1 sm:text-xl">
                {data.runtime.pending_jobs}
                <span className={cn('ml-1 text-[11px] font-medium sm:text-xs', data.runtime.failed_jobs > 0 ? 'text-red-600' : 'text-ink-500')}>
                  ({data.runtime.failed_jobs} fail)
                </span>
              </dd>
            </div>
          </dl>
        </article>

        <article className="flex flex-col justify-between rounded-2xl border border-ink-100 bg-white p-3 shadow-soft sm:rounded-3xl sm:p-5">
          <div>
            <div className="flex items-center gap-2">
              <SlidersHorizontal className="size-4.5 text-brand-green-dark sm:size-5" aria-hidden />
              <h3 className="font-display text-base font-bold text-brand-black sm:text-lg">Platform Controls Status</h3>
            </div>
            <div className="mt-3 space-y-2 sm:mt-4 sm:space-y-2.5">
              <div className="flex items-center justify-between rounded-xl bg-ink-50 px-3 py-2 text-xs sm:rounded-2xl sm:px-3.5 sm:py-2.5 sm:text-sm">
                <span className="font-medium text-ink-700">Maintenance Notice Banner</span>
                <Badge tone={data.governance.maintenance_banner_enabled ? 'dark' : 'green'}>
                  {data.governance.maintenance_banner_enabled ? 'VISIBLE' : 'HIDDEN'}
                </Badge>
              </div>
              <div className="flex items-center justify-between rounded-xl bg-ink-50 px-3 py-2 text-xs sm:rounded-2xl sm:px-3.5 sm:py-2.5 sm:text-sm">
                <span className="font-medium text-ink-700">Paused Kill Switches</span>
                <Badge
                  tone={data.governance.paused_switches_count > 0 ? 'muted' : 'green'}
                  className={data.governance.paused_switches_count > 0 ? 'bg-red-100 text-red-800 ring-red-200' : undefined}
                >
                  {data.governance.paused_switches_count > 0 ? `${data.governance.paused_switches_count} paused` : 'All active'}
                </Badge>
              </div>
              <div className="flex items-center justify-between rounded-xl bg-ink-50 px-3 py-2 text-xs sm:rounded-2xl sm:px-3.5 sm:py-2.5 sm:text-sm">
                <span className="font-medium text-ink-700">DB Active Connections</span>
                <span className="font-semibold tabular-nums text-brand-black">{data.runtime.database_connections}</span>
              </div>
            </div>
          </div>
          <div className="mt-3 border-t border-ink-100 pt-2.5 sm:mt-4 sm:pt-3">
            <Link
              to="/system/controls"
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-brand-green-dark hover:text-brand-green sm:text-sm"
            >
              Open Maintenance & Kill Switches <ArrowRight className="size-3.5 sm:size-4" aria-hidden />
            </Link>
          </div>
        </article>
      </section>
    </div>
  );
}
