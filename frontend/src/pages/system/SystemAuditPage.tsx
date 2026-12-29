import { useState } from 'react';
import { ChevronDown, ChevronLeft, ChevronRight, ChevronUp, RefreshCw, ScrollText, Search } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { Input, Select } from '@/components/ui/Field';
import { EmptyState, Skeleton } from '@/components/ui/primitives';
import { useSystemAuditLogs } from '@/lib/systemQueries';
import { cn } from '@/lib/utils';

const SEVERITY_PILLS = [
  { value: '', label: 'All' },
  { value: 'info', label: 'Info' },
  { value: 'warning', label: 'Warning' },
  { value: 'error', label: 'Error' },
  { value: 'critical', label: 'Critical' },
] as const;

function severityClass(severity: string): string {
  switch (severity) {
    case 'critical':
      return 'bg-red-700 text-white';
    case 'error':
      return 'bg-red-100 text-red-800';
    case 'warning':
      return 'bg-amber-100 text-amber-800';
    default:
      return 'bg-leaf-50 text-brand-green-dark';
  }
}

export default function SystemAuditPage() {
  const [search, setSearch] = useState('');
  const [eventType, setEventType] = useState('');
  const [severity, setSeverity] = useState('');
  const [page, setPage] = useState(1);
  const [expandedId, setExpandedId] = useState<number | null>(null);

  const { data, isLoading, isFetching, refetch } = useSystemAuditLogs({
    search,
    event_type: eventType,
    severity,
    page,
    per_page: 20,
  });

  const logs = data?.data ?? [];
  const lastPage = data?.last_page ?? 1;
  const total = data?.total ?? 0;

  return (
    <div className="space-y-4">
      {/* Filter Bar */}
      <section className="space-y-2.5 rounded-2xl border border-ink-100 bg-white p-3 shadow-soft sm:space-y-3 sm:rounded-3xl sm:p-4">
        <div className="grid gap-3 sm:grid-cols-[1fr_180px_auto]">
          <div className="relative">
            <Search className="pointer-events-none absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-ink-400" aria-hidden />
            <Input
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
              placeholder="Search action, email, description, or IP..."
              className="pl-10"
            />
          </div>

          <Select
            aria-label="Filter by event type"
            value={eventType}
            onChange={(e) => {
              setEventType(e.target.value);
              setPage(1);
            }}
          >
            <option value="">All event types</option>
            <option value="authentication">Authentication</option>
            <option value="authorization">Authorization</option>
            <option value="data_change">Data Change</option>
            <option value="security">Security</option>
            <option value="system">System</option>
          </Select>

          <Button type="button" variant="outline" size="sm" className="h-11" onClick={() => void refetch()} disabled={isFetching}>
            <RefreshCw className={cn('size-4', isFetching && 'animate-spin')} aria-hidden />
            Refresh
          </Button>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap gap-1.5">
            {SEVERITY_PILLS.map((pill) => (
              <button
                key={pill.label}
                type="button"
                onClick={() => {
                  setSeverity(pill.value);
                  setPage(1);
                }}
                className={cn(
                  'rounded-full px-3 py-1 text-xs font-semibold transition-colors',
                  severity === pill.value
                    ? 'bg-brand-black text-white'
                    : 'bg-ink-100 text-ink-600 hover:bg-ink-200',
                )}
              >
                {pill.label}
              </button>
            ))}
          </div>
          <span className="text-xs font-medium text-ink-500 tabular-nums">{total} event(s)</span>
        </div>
      </section>

      {/* Logs List */}
      {isLoading ? (
        <div className="space-y-2.5">
          {Array.from({ length: 6 }).map((_, i) => <Skeleton key={i} className="h-20 rounded-2xl" />)}
        </div>
      ) : logs.length === 0 ? (
        <EmptyState
          icon={<ScrollText className="size-7" aria-hidden />}
          title="No matching audit events"
          description="Try widening your search or clearing the severity/event filters."
        />
      ) : (
        <div className="space-y-2.5">
          {logs.map((entry) => {
            const expanded = expandedId === entry.id;
            const hasMeta = entry.metadata && Object.keys(entry.metadata).length > 0;
            return (
              <article key={entry.id} className="rounded-2xl border border-ink-100 bg-white p-4 shadow-soft">
                <div className="flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between">
                  <div className="min-w-0 space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className={cn('rounded-full px-2.5 py-0.5 text-[11px] font-bold uppercase tracking-wide', severityClass(entry.severity))}>
                        {entry.severity}
                      </span>
                      <span className="rounded-full bg-ink-100 px-2.5 py-0.5 text-[11px] font-semibold text-ink-700">
                        {entry.event_type}
                      </span>
                      <code className="rounded bg-ink-50 px-1.5 py-0.5 text-[11px] font-semibold text-brand-black">
                        {entry.action}
                      </code>
                    </div>
                    <p className="text-sm font-medium text-brand-black">{entry.description}</p>
                    <p className="text-xs text-ink-500">
                      <span className="font-semibold text-ink-700">{entry.actor_email ?? 'system'}</span>
                      {entry.actor_role && <span className="ml-1 text-brand-green-dark">({entry.actor_role})</span>}
                      {entry.ip_address && <span className="ml-2 font-mono text-[11px]">IP {entry.ip_address}</span>}
                    </p>
                  </div>

                  <div className="flex shrink-0 items-center justify-between gap-3 sm:flex-col sm:items-end">
                    <time className="text-[11px] font-medium text-ink-500 tabular-nums">
                      {new Date(entry.created_at).toLocaleString()}
                    </time>
                    {hasMeta && (
                      <button
                        type="button"
                        onClick={() => setExpandedId(expanded ? null : entry.id)}
                        className="inline-flex items-center gap-1 rounded-full bg-ink-50 px-2.5 py-1 text-xs font-semibold text-ink-700 hover:bg-ink-100"
                      >
                        {expanded ? 'Hide details' : 'Details'}
                        {expanded ? <ChevronUp className="size-3.5" aria-hidden /> : <ChevronDown className="size-3.5" aria-hidden />}
                      </button>
                    )}
                  </div>
                </div>

                {expanded && hasMeta && (
                  <pre className="mt-3 max-h-64 overflow-auto rounded-xl bg-brand-black p-3 text-xs text-leaf-100">
                    {JSON.stringify(entry.metadata, null, 2)}
                  </pre>
                )}
              </article>
            );
          })}
        </div>
      )}

      {/* Pagination */}
      {lastPage > 1 && (
        <div className="flex items-center justify-between rounded-2xl border border-ink-100 bg-white px-4 py-3 text-sm shadow-soft">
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
