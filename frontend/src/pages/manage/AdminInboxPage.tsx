import { useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { Inbox, Mail, Trash2 } from 'lucide-react';
import { Seo } from '@/components/Seo';
import { Badge, Skeleton } from '@/components/ui/primitives';
import { useAdminContacts, useAdminInquiries } from '@/lib/manageQueries';
import { deleteData, errorMessage } from '@/lib/api';
import { formatDate } from '@/lib/utils';

export default function AdminInboxPage() {
  const queryClient = useQueryClient();
  const [error, setError] = useState<string | null>(null);

  const { data: contacts = [], isLoading: loadingContacts } = useAdminContacts();
  const { data: inquiries = [], isLoading: loadingInquiries } = useAdminInquiries();

  const handleDeleteInbox = async (endpoint: string, key: 'contacts' | 'inquiries') => {
    setError(null);
    try {
      await deleteData(endpoint);
      await queryClient.invalidateQueries({ queryKey: ['manage', 'admin', key] });
    } catch (err) {
      setError(errorMessage(err));
    }
  };

  return (
    <div className="min-w-0 space-y-4 sm:space-y-6">
      <Seo title="Inbox" path="/manage/admin/inbox" />

      {error && (
        <div role="alert" className="rounded-2xl bg-red-50 px-4 py-3 text-sm text-red-700">
          {error}
        </div>
      )}

      <div className="grid gap-4 sm:gap-6 lg:grid-cols-2">
        <section className="min-w-0 space-y-3 rounded-3xl border border-ink-100 bg-white p-4 shadow-soft sm:p-6">
          <div className="flex items-center justify-between gap-2">
            <h2 className="font-display text-lg font-bold text-brand-black sm:text-xl">
              Contact Messages ({contacts.length})
            </h2>
          </div>

          {loadingContacts ? (
            <Skeleton className="h-40 rounded-2xl" />
          ) : contacts.length === 0 ? (
            <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-ink-200 bg-ink-50/50 py-10 text-center">
              <Mail className="size-7 text-ink-300" aria-hidden />
              <p className="mt-2 text-sm font-medium text-ink-600">No contact messages yet</p>
              <p className="mt-0.5 text-xs text-ink-400">Messages sent via the Contact page will show up here.</p>
            </div>
          ) : (
            <div className="space-y-3">
              {contacts.map((c) => (
                <div key={c.id} className="min-w-0 rounded-2xl bg-ink-50 p-4 text-sm">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="break-words font-semibold text-brand-black">
                        {c.name}{' '}
                        <span className="break-all text-xs font-normal text-ink-500">({c.email})</span>
                      </p>
                      <Badge tone="muted" className="mt-1 capitalize">{c.inquiry_type}</Badge>
                    </div>
                    <button
                      type="button"
                      onClick={() => void handleDeleteInbox(`/contacts/${c.id}`, 'contacts')}
                      className="shrink-0 rounded-lg p-1.5 text-ink-400 transition-colors hover:bg-red-50 hover:text-red-600"
                      aria-label={`Delete message from ${c.name}`}
                    >
                      <Trash2 className="size-4" aria-hidden />
                    </button>
                  </div>
                  <p className="mt-2 break-words text-ink-700">{c.message}</p>
                </div>
              ))}
            </div>
          )}
        </section>

        <section className="min-w-0 space-y-3 rounded-3xl border border-ink-100 bg-white p-4 shadow-soft sm:p-6">
          <div className="flex items-center justify-between gap-2">
            <h2 className="font-display text-lg font-bold text-brand-black sm:text-xl">
              Training & Express Inquiries ({inquiries.length})
            </h2>
          </div>

          {loadingInquiries ? (
            <Skeleton className="h-40 rounded-2xl" />
          ) : inquiries.length === 0 ? (
            <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-ink-200 bg-ink-50/50 py-10 text-center">
              <Inbox className="size-7 text-ink-300" aria-hidden />
              <p className="mt-2 text-sm font-medium text-ink-600">No inquiries yet</p>
              <p className="mt-0.5 text-xs text-ink-400">Training and express bar inquiries will show up here.</p>
            </div>
          ) : (
            <div className="space-y-3">
              {inquiries.map((inq) => (
                <div key={inq.id} className="min-w-0 rounded-2xl bg-ink-50 p-4 text-sm">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="break-words font-semibold text-brand-black">
                        {inq.full_name}{' '}
                        <span className="break-all text-xs font-normal text-ink-500">({inq.email})</span>
                      </p>
                      <Badge tone="green" className="mt-1 capitalize">{inq.type.replace('_', ' ')}</Badge>
                    </div>
                    <button
                      type="button"
                      onClick={() => void handleDeleteInbox(`/inquiries/${inq.id}`, 'inquiries')}
                      className="shrink-0 rounded-lg p-1.5 text-ink-400 transition-colors hover:bg-red-50 hover:text-red-600"
                      aria-label={`Delete inquiry from ${inq.full_name}`}
                    >
                      <Trash2 className="size-4" aria-hidden />
                    </button>
                  </div>
                  <p className="mt-2 break-words text-xs text-ink-500">
                    Phone: {inq.phone ?? '—'} · Submitted {formatDate(inq.created_at)}
                  </p>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
