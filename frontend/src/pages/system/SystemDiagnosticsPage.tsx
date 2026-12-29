import { useState } from 'react';
import {
  AlertTriangle,
  ChevronDown,
  ChevronUp,
  HardDrive,
  Layers,
  RefreshCw,
  RotateCcw,
  Search,
  Terminal,
  Trash2,
} from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { Input, Select } from '@/components/ui/Field';
import { Badge, EmptyState, Skeleton } from '@/components/ui/primitives';
import {
  useSystemControlMutations,
  useSystemFailedJobs,
  useSystemLogs,
  useSystemStorage,
} from '@/lib/systemQueries';
import { errorMessage } from '@/lib/api';
import { cn } from '@/lib/utils';

type Tab = 'logs' | 'jobs' | 'storage';

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

function logLevelClass(level: string): string {
  if (['emergency', 'alert', 'critical'].includes(level)) return 'bg-red-700 text-white';
  if (level === 'error') return 'bg-red-100 text-red-800';
  if (level === 'warning') return 'bg-amber-100 text-amber-800';
  return 'bg-leaf-50 text-brand-green-dark';
}

export default function SystemDiagnosticsPage() {
  const [tab, setTab] = useState<Tab>('logs');
  const [feedback, setFeedback] = useState<{ tone: 'green' | 'red'; text: string } | null>(null);

  // Logs state
  const [logFile, setLogFile] = useState('');
  const [logLevel, setLogLevel] = useState('all');
  const [logSearch, setLogSearch] = useState('');
  const [expandedLogIdx, setExpandedLogIdx] = useState<number | null>(null);

  // Failed jobs state
  const [jobsPage, setJobsPage] = useState(1);
  const [expandedJobId, setExpandedJobId] = useState<number | null>(null);

  // Storage state
  const [confirmCleanup, setConfirmCleanup] = useState(false);

  const logsQuery = useSystemLogs({ file: logFile || undefined, level: logLevel, search: logSearch });
  const jobsQuery = useSystemFailedJobs(jobsPage);
  const storageQuery = useSystemStorage();
  const { retryFailedJob, retryAllFailedJobs, deleteFailedJob, cleanupOrphans } = useSystemControlMutations();

  const failedCount = jobsQuery.data?.total ?? 0;
  const orphanCount = storageQuery.data?.orphan_count ?? 0;

  const handleRetryJob = async (uuid: string) => {
    setFeedback(null);
    try {
      await retryFailedJob.mutateAsync(uuid);
      setFeedback({ tone: 'green', text: 'Failed job queued for retry.' });
    } catch (err) {
      setFeedback({ tone: 'red', text: errorMessage(err) });
    }
  };

  const handleRetryAll = async () => {
    setFeedback(null);
    try {
      const res = await retryAllFailedJobs.mutateAsync();
      setFeedback({ tone: 'green', text: `Queued retry for ${res.data.retried_count} failed job(s).` });
    } catch (err) {
      setFeedback({ tone: 'red', text: errorMessage(err) });
    }
  };

  const handleDeleteJob = async (uuid: string) => {
    setFeedback(null);
    try {
      await deleteFailedJob.mutateAsync(uuid);
      setFeedback({ tone: 'green', text: 'Failed job deleted.' });
    } catch (err) {
      setFeedback({ tone: 'red', text: errorMessage(err) });
    }
  };

  const handleCleanup = async () => {
    setFeedback(null);
    try {
      const res = await cleanupOrphans.mutateAsync(undefined);
      setConfirmCleanup(false);
      setFeedback({
        tone: 'green',
        text: `Deleted ${res.data.deleted_count} orphaned file(s) and freed ${formatBytes(res.data.freed_bytes)}.`,
      });
    } catch (err) {
      setFeedback({ tone: 'red', text: errorMessage(err) });
    }
  };

  return (
    <div className="space-y-3 sm:space-y-4">
      {/* Tab switcher */}
      <div className="grid grid-cols-3 gap-1 rounded-2xl border border-ink-100 bg-white p-1 shadow-soft sm:flex sm:gap-2 sm:rounded-3xl sm:p-1.5">
        <button
          type="button"
          onClick={() => setTab('logs')}
          className={cn(
            'inline-flex items-center justify-center gap-1.5 rounded-xl px-2 py-2 text-[11px] font-semibold transition-colors sm:rounded-2xl sm:px-4 sm:py-2 sm:text-sm',
            tab === 'logs' ? 'bg-brand-black text-white' : 'text-ink-600 hover:bg-ink-100',
          )}
        >
          <Terminal className="size-3.5 shrink-0 sm:size-4" aria-hidden />
          <span className="sm:hidden">Logs</span>
          <span className="hidden sm:inline">App Logs</span>
        </button>
        <button
          type="button"
          onClick={() => setTab('jobs')}
          className={cn(
            'inline-flex items-center justify-center gap-1.5 rounded-xl px-2 py-2 text-[11px] font-semibold transition-colors sm:rounded-2xl sm:px-4 sm:py-2 sm:text-sm',
            tab === 'jobs' ? 'bg-brand-black text-white' : 'text-ink-600 hover:bg-ink-100',
          )}
        >
          <Layers className="size-3.5 shrink-0 sm:size-4" aria-hidden />
          <span className="sm:hidden">Jobs</span>
          <span className="hidden sm:inline">Failed Jobs</span>
          {failedCount > 0 && (
            <span className="rounded-full bg-red-500 px-1.5 py-0.5 text-[10px] font-bold text-white tabular-nums">
              {failedCount}
            </span>
          )}
        </button>
        <button
          type="button"
          onClick={() => setTab('storage')}
          className={cn(
            'inline-flex items-center justify-center gap-1.5 rounded-xl px-2 py-2 text-[11px] font-semibold transition-colors sm:rounded-2xl sm:px-4 sm:py-2 sm:text-sm',
            tab === 'storage' ? 'bg-brand-black text-white' : 'text-ink-600 hover:bg-ink-100',
          )}
        >
          <HardDrive className="size-3.5 shrink-0 sm:size-4" aria-hidden />
          <span className="sm:hidden">Storage</span>
          <span className="hidden sm:inline">Storage Hygiene</span>
          {orphanCount > 0 && (
            <span className="rounded-full bg-amber-500 px-1.5 py-0.5 text-[10px] font-bold text-white tabular-nums">
              {orphanCount}
            </span>
          )}
        </button>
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

      {/* TAB 1: APP LOGS */}
      {tab === 'logs' && (
        <div className="space-y-2.5 sm:space-y-3">
          <section className="space-y-2 rounded-2xl border border-ink-100 bg-white p-2.5 shadow-soft sm:space-y-3 sm:rounded-3xl sm:p-4">
            <div className="grid grid-cols-[1fr_auto] gap-2 sm:grid-cols-[200px_1fr_auto]">
              <Select
                aria-label="Select log file"
                value={logFile || logsQuery.data?.selected_file || ''}
                onChange={(e) => {
                  setLogFile(e.target.value);
                  setExpandedLogIdx(null);
                }}
                className="order-1 h-9 text-xs sm:h-10 sm:text-sm"
              >
                {(logsQuery.data?.files ?? []).length === 0 ? (
                  <option value="">No log files</option>
                ) : (
                  (logsQuery.data?.files ?? []).map((f) => (
                    <option key={f.name} value={f.name}>
                      {f.name} ({formatBytes(f.size_bytes)})
                    </option>
                  ))
                )}
              </Select>

              <div className="relative order-3 col-span-2 sm:order-2 sm:col-span-1">
                <Search className="pointer-events-none absolute left-3 top-1/2 size-3.5 -translate-y-1/2 text-ink-400 sm:left-3.5 sm:size-4" aria-hidden />
                <Input
                  value={logSearch}
                  onChange={(e) => setLogSearch(e.target.value)}
                  placeholder="Search log message or stack trace..."
                  className="h-9 pl-9 text-xs sm:h-10 sm:pl-10 sm:text-sm"
                />
              </div>

              <Button
                type="button"
                variant="outline"
                size="sm"
                aria-label="Refresh logs"
                className="order-2 size-9 shrink-0 p-0 sm:order-3 sm:h-10 sm:w-auto sm:px-4"
                onClick={() => void logsQuery.refetch()}
                disabled={logsQuery.isFetching}
              >
                <RefreshCw className={cn('size-4', logsQuery.isFetching && 'animate-spin')} aria-hidden />
                <span className="hidden sm:inline">Refresh</span>
              </Button>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap gap-1.5">
                {[
                  { value: 'all', label: 'All' },
                  { value: 'error_plus', label: 'Error+' },
                  { value: 'warning', label: 'Warning' },
                  { value: 'info', label: 'Info' },
                ].map((pill) => (
                  <button
                    key={pill.value}
                    type="button"
                    onClick={() => setLogLevel(pill.value)}
                    className={cn(
                      'rounded-full px-3 py-1 text-xs font-semibold transition-colors',
                      logLevel === pill.value ? 'bg-brand-black text-white' : 'bg-ink-100 text-ink-600 hover:bg-ink-200',
                    )}
                  >
                    {pill.label}
                  </button>
                ))}
              </div>
              {logsQuery.data?.truncated_tail && (
                <span className="text-[11px] text-amber-700">Showing tail (latest 512 KB)</span>
              )}
            </div>
          </section>

          {logsQuery.isLoading ? (
            <div className="space-y-2">{Array.from({ length: 5 }).map((_, i) => <Skeleton key={i} className="h-20 rounded-2xl" />)}</div>
          ) : (logsQuery.data?.entries ?? []).length === 0 ? (
            <EmptyState
              icon={<Terminal className="size-7" aria-hidden />}
              title="No log entries matched"
              description="Either the selected log file is empty or no entries match your current filter."
            />
          ) : (
            <div className="space-y-2">
              {(logsQuery.data?.entries ?? []).map((entry, idx) => {
                const expanded = expandedLogIdx === idx;
                return (
                  <article key={`${entry.timestamp}-${idx}`} className="rounded-2xl border border-ink-100 bg-white p-3 shadow-soft sm:p-4">
                    <div className="flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between">
                      <div className="min-w-0 space-y-1">
                        <div className="flex flex-wrap items-center gap-1.5 sm:gap-2">
                          <span className={cn('rounded-full px-2 py-0.5 text-[10px] font-bold uppercase', logLevelClass(entry.level))}>
                            {entry.level}
                          </span>
                          <span className="rounded-full bg-ink-100 px-2 py-0.5 text-[10px] font-semibold text-ink-700">
                            {entry.channel}
                          </span>
                          <span className="text-[10px] text-ink-500 tabular-nums sm:text-[11px]">{entry.timestamp}</span>
                        </div>
                        <p className="break-words text-xs font-medium text-brand-black sm:text-sm">{entry.message}</p>
                      </div>

                      {entry.context && (
                        <button
                          type="button"
                          onClick={() => setExpandedLogIdx(expanded ? null : idx)}
                          className="inline-flex shrink-0 items-center gap-1 self-start rounded-full bg-ink-50 px-2.5 py-1 text-xs font-semibold text-ink-700 hover:bg-ink-100"
                        >
                          {expanded ? 'Hide trace' : 'Trace'}
                          {expanded ? <ChevronUp className="size-3.5" aria-hidden /> : <ChevronDown className="size-3.5" aria-hidden />}
                        </button>
                      )}
                    </div>

                    {expanded && entry.context && (
                      <pre className="mt-3 max-h-64 overflow-auto rounded-xl bg-brand-black p-3 text-xs text-leaf-100">
                        {entry.context}
                      </pre>
                    )}
                  </article>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* TAB 2: FAILED JOBS */}
      {tab === 'jobs' && (
        <div className="space-y-2.5 sm:space-y-3">
          <section className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-ink-100 bg-white p-2.5 shadow-soft sm:gap-3 sm:rounded-3xl sm:p-4">
            <div className="flex flex-wrap items-center gap-2 text-xs sm:gap-3 sm:text-sm">
              <span className="rounded-full bg-ink-100 px-2.5 py-1 text-[11px] font-semibold text-ink-700 tabular-nums sm:px-3 sm:text-xs">
                Pending: {jobsQuery.data?.pending_jobs_count ?? 0}
              </span>
              <span className={cn('rounded-full px-2.5 py-1 text-[11px] font-semibold tabular-nums sm:px-3 sm:text-xs', failedCount > 0 ? 'bg-red-100 text-red-800' : 'bg-leaf-50 text-brand-green-dark')}>
                Failed: {failedCount}
              </span>
            </div>
            <div className="flex items-center gap-1.5 sm:gap-2">
              <Button
                type="button"
                variant="outline"
                size="sm"
                aria-label="Refresh failed jobs"
                className="size-8 shrink-0 p-0 sm:h-9 sm:w-auto sm:px-3.5"
                onClick={() => void jobsQuery.refetch()}
                disabled={jobsQuery.isFetching}
              >
                <RefreshCw className={cn('size-3.5 sm:size-4', jobsQuery.isFetching && 'animate-spin')} aria-hidden />
                <span className="hidden sm:inline">Refresh</span>
              </Button>
              <Button
                type="button"
                size="sm"
                className="h-8 px-2.5 text-[11px] sm:h-9 sm:px-3.5 sm:text-xs"
                disabled={failedCount === 0 || retryAllFailedJobs.isPending}
                onClick={() => void handleRetryAll()}
              >
                <RotateCcw className="size-3.5 sm:size-4" aria-hidden /> Retry All
              </Button>
            </div>
          </section>

          {jobsQuery.isLoading ? (
            <div className="space-y-2">{Array.from({ length: 4 }).map((_, i) => <Skeleton key={i} className="h-24 rounded-2xl" />)}</div>
          ) : (jobsQuery.data?.data ?? []).length === 0 ? (
            <EmptyState
              icon={<Layers className="size-7" aria-hidden />}
              title="Queue is clean"
              description="There are no failed background jobs right now."
            />
          ) : (
            <div className="space-y-2">
              {(jobsQuery.data?.data ?? []).map((job) => {
                const expanded = expandedJobId === job.id;
                return (
                  <article key={job.uuid} className="rounded-2xl border border-ink-100 bg-white p-3 shadow-soft sm:p-4">
                    <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                      <div className="min-w-0 space-y-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-semibold text-brand-black break-all">{job.job_name}</span>
                          <Badge tone="muted">{job.queue}</Badge>
                        </div>
                        <p className="text-xs text-red-700 break-words">{job.exception_summary}</p>
                        <p className="text-[11px] text-ink-500 font-mono">
                          {job.failed_at} · {job.uuid}
                        </p>
                      </div>

                      <div className="flex shrink-0 flex-wrap gap-2">
                        <Button type="button" size="sm" variant="outline" onClick={() => setExpandedJobId(expanded ? null : job.id)}>
                          {expanded ? 'Hide' : 'Trace'}
                        </Button>
                        <Button type="button" size="sm" variant="outline" disabled={retryFailedJob.isPending} onClick={() => void handleRetryJob(job.uuid)}>
                          <RotateCcw className="size-3.5" aria-hidden /> Retry
                        </Button>
                        <Button
                          type="button"
                          size="sm"
                          variant="outline"
                          className="border-red-200 text-red-700 hover:bg-red-50"
                          disabled={deleteFailedJob.isPending}
                          onClick={() => void handleDeleteJob(job.uuid)}
                        >
                          <Trash2 className="size-3.5" aria-hidden />
                        </Button>
                      </div>
                    </div>

                    {expanded && (
                      <pre className="mt-3 max-h-64 overflow-auto rounded-xl bg-brand-black p-3 text-xs text-red-100">
                        {job.exception_full}
                      </pre>
                    )}
                  </article>
                );
              })}

              {(jobsQuery.data?.last_page ?? 1) > 1 && (
                <div className="flex items-center justify-between pt-2 text-xs">
                  <Button type="button" size="sm" variant="outline" disabled={jobsPage <= 1} onClick={() => setJobsPage((p) => p - 1)}>
                    Previous
                  </Button>
                  <span className="font-semibold text-ink-600 tabular-nums">
                    Page {jobsPage} of {jobsQuery.data?.last_page}
                  </span>
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    disabled={jobsPage >= (jobsQuery.data?.last_page ?? 1)}
                    onClick={() => setJobsPage((p) => p + 1)}
                  >
                    Next
                  </Button>
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {/* TAB 3: STORAGE HYGIENE */}
      {tab === 'storage' && (
        <div className="space-y-3 sm:space-y-4">
          {storageQuery.isLoading || !storageQuery.data ? (
            <Skeleton className="h-48 rounded-3xl" />
          ) : (
            <>
              <section className="grid grid-cols-2 gap-2 sm:gap-3 lg:grid-cols-4">
                <article className="rounded-2xl border border-ink-100 bg-white p-2.5 shadow-soft sm:rounded-3xl sm:p-4">
                  <p className="text-[10px] font-semibold uppercase tracking-wide text-ink-500 sm:text-[11px]">Total Media Files</p>
                  <p className="mt-1 font-display text-xl font-bold tabular-nums sm:text-2xl">{storageQuery.data.total_files}</p>
                  <p className="text-[11px] text-ink-500 sm:text-xs">{formatBytes(storageQuery.data.total_bytes)}</p>
                </article>
                <article className="rounded-2xl border border-ink-100 bg-white p-2.5 shadow-soft sm:rounded-3xl sm:p-4">
                  <p className="text-[10px] font-semibold uppercase tracking-wide text-ink-500 sm:text-[11px]">Orphaned Files</p>
                  <p className={cn('mt-1 font-display text-xl font-bold tabular-nums sm:text-2xl', orphanCount > 0 ? 'text-amber-700' : 'text-brand-green-dark')}>
                    {orphanCount}
                  </p>
                  <p className="text-[11px] text-ink-500 sm:text-xs">{formatBytes(storageQuery.data.orphan_bytes)} reclaimable</p>
                </article>
                <div className="col-span-2 flex items-center justify-end gap-2">
                  <Button type="button" variant="outline" size="sm" onClick={() => void storageQuery.refetch()} disabled={storageQuery.isFetching}>
                    <RefreshCw className={cn('size-4', storageQuery.isFetching && 'animate-spin')} aria-hidden /> Rescan
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    disabled={orphanCount === 0 || cleanupOrphans.isPending}
                    onClick={() => setConfirmCleanup(true)}
                  >
                    <Trash2 className="size-4" aria-hidden /> Clean Up Orphans
                  </Button>
                </div>
              </section>

              {confirmCleanup && (
                <div className="rounded-2xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900">
                  <div className="flex items-start gap-2.5">
                    <AlertTriangle className="mt-0.5 size-5 shrink-0 text-amber-700" aria-hidden />
                    <div className="space-y-2">
                      <p className="font-bold">Delete {orphanCount} unreferenced file(s)?</p>
                      <p className="text-xs text-amber-800">
                        Only files not referenced by any active or soft-deleted product, bean, announcement, profile, team member, or timeline entry are removed.
                      </p>
                      <div className="flex flex-wrap gap-2">
                        <Button
                          type="button"
                          size="sm"
                          className="bg-amber-600 text-white hover:bg-amber-700"
                          disabled={cleanupOrphans.isPending}
                          onClick={() => void handleCleanup()}
                        >
                          {cleanupOrphans.isPending ? 'Cleaning...' : 'Confirm Delete'}
                        </Button>
                        <Button type="button" size="sm" variant="outline" onClick={() => setConfirmCleanup(false)}>
                          Cancel
                        </Button>
                      </div>
                    </div>
                  </div>
                </div>
              )}

              <div className="grid grid-cols-2 gap-2 sm:gap-3 lg:grid-cols-4">
                {storageQuery.data.folders.map((folder) => (
                  <article key={folder.folder} className="rounded-2xl border border-ink-100 bg-white p-2.5 shadow-soft sm:p-4">
                    <p className="truncate font-mono text-[11px] font-bold text-brand-black sm:text-xs">/{folder.folder}</p>
                    <p className="mt-1 text-xs font-semibold text-ink-800 tabular-nums sm:text-sm">
                      {folder.file_count} files · {formatBytes(folder.total_bytes)}
                    </p>
                    <p className={cn('mt-0.5 text-[11px] tabular-nums sm:mt-1 sm:text-xs', folder.orphan_count > 0 ? 'font-semibold text-amber-700' : 'text-ink-500')}>
                      {folder.orphan_count} orphan(s)
                    </p>
                  </article>
                ))}
              </div>

              {orphanCount === 0 ? (
                <EmptyState
                  icon={<HardDrive className="size-7" aria-hidden />}
                  title="Storage is clean"
                  description="Every file in managed upload folders is referenced by the database."
                />
              ) : (
                <div className="max-h-96 overflow-y-auto rounded-2xl border border-ink-100 bg-white p-3 shadow-soft sm:rounded-3xl sm:p-4">
                  <ul className="divide-y divide-ink-100 text-xs">
                    {storageQuery.data.orphans.map((o) => (
                      <li key={o.path} className="flex items-center justify-between gap-3 py-2">
                        <span className="truncate font-mono text-ink-800">{o.path}</span>
                        <span className="shrink-0 text-ink-500 tabular-nums">{formatBytes(o.size_bytes)}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </>
          )}
        </div>
      )}
    </div>
  );
}
