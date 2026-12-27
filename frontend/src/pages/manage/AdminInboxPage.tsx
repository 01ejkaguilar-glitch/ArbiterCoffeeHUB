import { useMemo, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { Inbox, Mail, Phone, Search, Trash2 } from 'lucide-react';
import { Seo } from '@/components/Seo';
import { Button } from '@/components/ui/Button';
import { Badge, Skeleton } from '@/components/ui/primitives';
import { useAdminContacts, useAdminInquiries } from '@/lib/manageQueries';
import { deleteData, errorMessage } from '@/lib/api';
import { cn, formatDate } from '@/lib/utils';

type MobileTab = 'contacts' | 'inquiries';

export default function AdminInboxPage() {
  const queryClient = useQueryClient();
  const [search, setSearch] = useState('');
  const [mobileTab, setMobileTab] = useState<MobileTab>('contacts');
  const [confirmKey, setConfirmKey] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const { data: contacts = [], isLoading: loadingContacts } = useAdminContacts();
  const { data: inquiries = [], isLoading: loadingInquiries } = useAdminInquiries();

  const filteredContacts = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return contacts;
    return contacts.filter(
      (c) =>
        c.name.toLowerCase().includes(q) ||
        c.email.toLowerCase().includes(q) ||
        c.message.toLowerCase().includes(q) ||
        c.inquiry_type.toLowerCase().includes(q),
    );
  }, [contacts, search]);

  const filteredInquiries = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return inquiries;
    return inquiries.filter(
      (i) =>
        i.full_name.toLowerCase().includes(q) ||
        i.email.toLowerCase().includes(q) ||
        i.type.toLowerCase().includes(q),
    );
  }, [inquiries, search]);

  const handleDeleteInbox = async (endpoint: string, key: 'contacts' | 'inquiries') => {
    setError(null);
    setConfirmKey(null);
    try {
      await deleteData(endpoint);
      await queryClient.invalidateQueries({ queryKey: ['manage', 'admin', key] });
    } catch (err) {
      setError(errorMessage(err));
    }
  };

  return (
    <div className="min-w-0 space-y-4 sm:space-y-5">
      <Seo title="Inbox" path="/manage/admin/inbox" />

      {/* Search + Mobile Tabs */}
      <section className="space-y-3 rounded-3xl border border-ink-100 bg-white p-3.5 shadow-soft sm:p-4">
        <div className="relative">
          <Search className="pointer-events-none absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-ink-400" aria-hidden />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search sender, email, topic, or message..."
            aria-label="Search inbox"
            className="h-10 w-full rounded-full border border-ink-200 bg-ink-50/60 pl-10 pr-4 text-xs text-ink-800 placeholder:text-ink-400 focus:border-brand-green focus:bg-white focus:outline-none focus:ring-2 focus:ring-brand-green/20 sm:text-sm"
          />
        </div>

        <div className="grid grid-cols-2 gap-1.5 rounded-full bg-ink-100 p-1 lg:hidden">
          <button
            type="button"
            onClick={() => setMobileTab('contacts')}
            className={cn(
              'h-9 rounded-full text-xs font-semibold transition-colors',
              mobileTab === 'contacts' ? 'bg-brand-black text-white shadow-sm' : 'text-ink-600',
            )}
          >
            Messages ({filteredContacts.length})
          </button>
          <button
            type="button"
            onClick={() => setMobileTab('inquiries')}
            className={cn(
              'h-9 rounded-full text-xs font-semibold transition-colors',
              mobileTab === 'inquiries' ? 'bg-brand-black text-white shadow-sm' : 'text-ink-600',
            )}
          >
            Inquiries ({filteredInquiries.length})
          </button>
        </div>
      </section>

      {error && (
        <div role="alert" className="rounded-2xl bg-red-50 px-4 py-3 text-sm text-red-700">
          {error}
        </div>
      )}

      <div className="grid gap-4 sm:gap-5 lg:grid-cols-2">
        <section
          className={cn(
            'min-w-0 space-y-3 rounded-3xl border border-ink-100 bg-white p-4 shadow-soft sm:p-6',
            mobileTab !== 'contacts' && 'hidden lg:block',
          )}
        >
          <div className="flex items-center justify-between gap-2">
            <h2 className="font-display text-lg font-bold text-brand-black sm:text-xl">
              Contact Messages
            </h2>
            <Badge tone="muted">{filteredContacts.length}</Badge>
          </div>

          {loadingContacts ? (
            <Skeleton className="h-40 rounded-2xl" />
          ) : filteredContacts.length === 0 ? (
            <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-ink-200 bg-ink-50/50 py-10 text-center">
              <Mail className="size-7 text-ink-300" aria-hidden />
              <p className="mt-2 text-sm font-medium text-ink-600">No contact messages</p>
              <p className="mt-0.5 text-xs text-ink-400">Messages sent via the Contact page will show up here.</p>
            </div>
          ) : (
            <div className="space-y-3">
              {filteredContacts.map((c) => {
                const key = `c-${c.id}`;
                return (
                  <article key={c.id} className="min-w-0 rounded-2xl border border-ink-100 bg-ink-50/70 p-4 text-sm">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <p className="break-words font-semibold text-brand-black">{c.name}</p>
                        <p className="break-all text-xs text-ink-500">{c.email}</p>
                        <Badge tone="muted" className="mt-1.5 capitalize">{c.inquiry_type}</Badge>
                      </div>
                      {confirmKey === key ? (
                        <div className="flex shrink-0 gap-1">
                          <Button size="sm" className="h-8 bg-red-600 px-2.5 text-xs text-white hover:bg-red-700" onClick={() => void handleDeleteInbox(`/contacts/${c.id}`, 'contacts')}>
                            Delete
                          </Button>
                          <Button size="sm" variant="outline" className="h-8 px-2.5 text-xs" onClick={() => setConfirmKey(null)}>
                            No
                          </Button>
                        </div>
                      ) : (
                        <button
                          type="button"
                          onClick={() => setConfirmKey(key)}
                          className="shrink-0 rounded-lg p-1.5 text-ink-400 transition-colors hover:bg-red-50 hover:text-red-600"
                          aria-label={`Delete message from ${c.name}`}
                        >
                          <Trash2 className="size-4" aria-hidden />
                        </button>
                      )}
                    </div>
                    <p className="mt-2.5 break-words text-ink-700">{c.message}</p>
                    <div className="mt-3 flex flex-wrap gap-2 border-t border-ink-200/70 pt-2.5">
                      <a
                        href={`mailto:${c.email}`}
                        className="inline-flex h-8 items-center gap-1.5 rounded-full bg-white px-3 text-xs font-semibold text-brand-green-dark ring-1 ring-ink-200 hover:bg-leaf-50"
                      >
                        <Mail className="size-3.5" aria-hidden /> Reply
                      </a>
                      {c.phone && (
                        <a
                          href={`tel:${c.phone}`}
                          className="inline-flex h-8 items-center gap-1.5 rounded-full bg-white px-3 text-xs font-semibold text-ink-700 ring-1 ring-ink-200 hover:bg-ink-100"
                        >
                          <Phone className="size-3.5" aria-hidden /> Call
                        </a>
                      )}
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </section>

        <section
          className={cn(
            'min-w-0 space-y-3 rounded-3xl border border-ink-100 bg-white p-4 shadow-soft sm:p-6',
            mobileTab !== 'inquiries' && 'hidden lg:block',
          )}
        >
          <div className="flex items-center justify-between gap-2">
            <h2 className="font-display text-lg font-bold text-brand-black sm:text-xl">
              Training &amp; Express Inquiries
            </h2>
            <Badge tone="green">{filteredInquiries.length}</Badge>
          </div>

          {loadingInquiries ? (
            <Skeleton className="h-40 rounded-2xl" />
          ) : filteredInquiries.length === 0 ? (
            <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-ink-200 bg-ink-50/50 py-10 text-center">
              <Inbox className="size-7 text-ink-300" aria-hidden />
              <p className="mt-2 text-sm font-medium text-ink-600">No inquiries yet</p>
              <p className="mt-0.5 text-xs text-ink-400">Training and express bar inquiries will show up here.</p>
            </div>
          ) : (
            <div className="space-y-3">
              {filteredInquiries.map((inq) => {
                const key = `i-${inq.id}`;
                return (
                  <article key={inq.id} className="min-w-0 rounded-2xl border border-ink-100 bg-ink-50/70 p-4 text-sm">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <p className="break-words font-semibold text-brand-black">{inq.full_name}</p>
                        <p className="break-all text-xs text-ink-500">{inq.email}</p>
                        <Badge tone="green" className="mt-1.5 capitalize">{inq.type.replace('_', ' ')}</Badge>
                      </div>
                      {confirmKey === key ? (
                        <div className="flex shrink-0 gap-1">
                          <Button size="sm" className="h-8 bg-red-600 px-2.5 text-xs text-white hover:bg-red-700" onClick={() => void handleDeleteInbox(`/inquiries/${inq.id}`, 'inquiries')}>
                            Delete
                          </Button>
                          <Button size="sm" variant="outline" className="h-8 px-2.5 text-xs" onClick={() => setConfirmKey(null)}>
                            No
                          </Button>
                        </div>
                      ) : (
                        <button
                          type="button"
                          onClick={() => setConfirmKey(key)}
                          className="shrink-0 rounded-lg p-1.5 text-ink-400 transition-colors hover:bg-red-50 hover:text-red-600"
                          aria-label={`Delete inquiry from ${inq.full_name}`}
                        >
                          <Trash2 className="size-4" aria-hidden />
                        </button>
                      )}
                    </div>
                    <p className="mt-2.5 break-words text-xs text-ink-500">
                      Phone: {inq.phone ?? '—'} · Submitted {formatDate(inq.created_at)}
                    </p>
                    <div className="mt-3 flex flex-wrap gap-2 border-t border-ink-200/70 pt-2.5">
                      <a
                        href={`mailto:${inq.email}`}
                        className="inline-flex h-8 items-center gap-1.5 rounded-full bg-white px-3 text-xs font-semibold text-brand-green-dark ring-1 ring-ink-200 hover:bg-leaf-50"
                      >
                        <Mail className="size-3.5" aria-hidden /> Reply
                      </a>
                      {inq.phone && (
                        <a
                          href={`tel:${inq.phone}`}
                          className="inline-flex h-8 items-center gap-1.5 rounded-full bg-white px-3 text-xs font-semibold text-ink-700 ring-1 ring-ink-200 hover:bg-ink-100"
                        >
                          <Phone className="size-3.5" aria-hidden /> Call
                        </a>
                      )}
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
