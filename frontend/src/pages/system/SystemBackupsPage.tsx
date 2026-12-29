import { useState } from 'react';
import { DatabaseBackup, Download, Plus, RefreshCw, ShieldCheck, Trash2 } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { EmptyState, Skeleton } from '@/components/ui/primitives';
import { downloadSystemBackupBlob, useSystemAdvancedMutations, useSystemBackups } from '@/lib/systemQueries';
import { errorMessage } from '@/lib/api';
import { cn } from '@/lib/utils';

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export default function SystemBackupsPage() {
  const { data: backups = [], isLoading, isFetching, refetch } = useSystemBackups();
  const { createBackup, deleteBackup } = useSystemAdvancedMutations();
  const [downloading, setDownloading] = useState<string | null>(null);
  const [confirmDelete, setConfirmDelete] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{ tone: 'green' | 'red'; text: string } | null>(null);

  const handleCreate = async () => {
    setFeedback(null);
    try {
      const res = await createBackup.mutateAsync();
      setFeedback({
        tone: 'green',
        text: `Created snapshot "${res.data.filename}" (${res.data.table_count ?? 0} tables, ${res.data.row_count ?? 0} rows, ${formatBytes(res.data.size_bytes)}).`,
      });
    } catch (err) {
      setFeedback({ tone: 'red', text: errorMessage(err) });
    }
  };

  const handleDownload = async (filename: string) => {
    setDownloading(filename);
    setFeedback(null);
    try {
      await downloadSystemBackupBlob(filename);
    } catch (err) {
      setFeedback({ tone: 'red', text: errorMessage(err) });
    } finally {
      setDownloading(null);
    }
  };

  const handleDelete = async (filename: string) => {
    setFeedback(null);
    try {
      await deleteBackup.mutateAsync(filename);
      setConfirmDelete(null);
      setFeedback({ tone: 'green', text: `Deleted backup "${filename}".` });
    } catch (err) {
      setFeedback({ tone: 'red', text: errorMessage(err) });
    }
  };

  return (
    <div className="space-y-4">
      <section className="flex flex-col gap-3 rounded-2xl border border-ink-100 bg-white p-3.5 shadow-soft sm:flex-row sm:items-center sm:justify-between sm:rounded-3xl sm:p-5">
        <div>
          <h2 className="flex items-center gap-2 font-display text-lg font-bold text-brand-black">
            <DatabaseBackup className="size-5 text-brand-green-dark" aria-hidden />
            On-Demand Database Snapshots
          </h2>
          <p className="mt-0.5 text-xs text-ink-500">
            Pure-PHP gzipped JSON snapshots stored privately outside public web root (no shell <code className="font-mono">mysqldump</code> required). Excludes volatile caches and Sanctum token hashes.
          </p>
        </div>

        <div className="flex shrink-0 flex-wrap gap-2">
          <Button type="button" variant="outline" size="sm" onClick={() => void refetch()} disabled={isFetching}>
            <RefreshCw className={cn('size-4', isFetching && 'animate-spin')} aria-hidden /> Refresh
          </Button>
          <Button type="button" size="sm" disabled={createBackup.isPending} onClick={() => void handleCreate()}>
            <Plus className="size-4" aria-hidden />
            {createBackup.isPending ? 'Creating...' : 'Create Snapshot'}
          </Button>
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

      {isLoading ? (
        <div className="space-y-2">{Array.from({ length: 3 }).map((_, i) => <Skeleton key={i} className="h-20 rounded-2xl" />)}</div>
      ) : backups.length === 0 ? (
        <EmptyState
          icon={<DatabaseBackup className="size-7" aria-hidden />}
          title="No snapshots yet"
          description="Create your first compressed database snapshot to download an offline copy anytime."
          action={
            <Button type="button" size="sm" disabled={createBackup.isPending} onClick={() => void handleCreate()}>
              <Plus className="size-4" aria-hidden /> Create First Snapshot
            </Button>
          }
        />
      ) : (
        <div className="space-y-2.5">
          {backups.map((b) => (
            <article key={b.filename} className="rounded-2xl border border-ink-100 bg-white p-4 shadow-soft">
              <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                <div className="min-w-0 space-y-1">
                  <p className="truncate font-mono text-sm font-bold text-brand-black">{b.filename}</p>
                  <p className="text-xs text-ink-500 tabular-nums">
                    {formatBytes(b.size_bytes)} · Created {b.created_at ? new Date(b.created_at).toLocaleString() : '—'}
                  </p>
                </div>

                <div className="flex shrink-0 flex-wrap gap-2">
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    disabled={downloading === b.filename}
                    onClick={() => void handleDownload(b.filename)}
                  >
                    <Download className="size-3.5" aria-hidden />
                    {downloading === b.filename ? 'Downloading...' : 'Download'}
                  </Button>
                  {confirmDelete === b.filename ? (
                    <>
                      <Button
                        type="button"
                        size="sm"
                        className="bg-red-600 text-white hover:bg-red-700"
                        disabled={deleteBackup.isPending}
                        onClick={() => void handleDelete(b.filename)}
                      >
                        Confirm
                      </Button>
                      <Button type="button" size="sm" variant="outline" onClick={() => setConfirmDelete(null)}>
                        Cancel
                      </Button>
                    </>
                  ) : (
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      className="border-red-200 text-red-700 hover:bg-red-50"
                      onClick={() => setConfirmDelete(b.filename)}
                    >
                      <Trash2 className="size-3.5" aria-hidden />
                    </Button>
                  )}
                </div>
              </div>
            </article>
          ))}
        </div>
      )}

      <div className="flex items-start gap-2.5 rounded-2xl border border-ink-100 bg-ink-50 p-4 text-xs text-ink-600">
        <ShieldCheck className="mt-0.5 size-4 shrink-0 text-brand-green-dark" aria-hidden />
        <p>
          Every backup creation, download, and deletion is recorded in the immutable Audit Log. Store downloaded copies securely off-server and delete stale snapshots periodically to conserve Hostinger disk quota.
        </p>
      </div>
    </div>
  );
}
