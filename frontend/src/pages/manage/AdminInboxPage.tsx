import { useEffect, useMemo, useRef, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import {
  ArrowLeft,
  CheckCheck,
  Inbox,
  Mail,
  MailOpen,
  Phone,
  RefreshCw,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import { Seo } from '@/components/Seo';
import { Button } from '@/components/ui/Button';
import { ScrollStrip } from '@/components/ui/ScrollStrip';
import { Badge, Skeleton } from '@/components/ui/primitives';
import { useAdminContacts, useAdminInquiries } from '@/lib/manageQueries';
import { deleteData, errorMessage, putData } from '@/lib/api';
import { cn, formatDate } from '@/lib/utils';
import type { ContactRecord, InquiryRecord } from '@/types/api';

type Folder = 'all' | 'contacts' | 'inquiries' | 'unread';
type InquiryStatus = 'pending' | 'reviewed' | 'approved' | 'rejected';

type InboxItem =
  | {
      uid: string;
      id: number;
      kind: 'contact';
      senderName: string;
      senderEmail: string;
      phone?: string | null;
      subject: string;
      categoryLabel: string;
      snippet: string;
      status: string;
      isUnread: boolean;
      createdAt: string;
      raw: ContactRecord;
    }
  | {
      uid: string;
      id: number;
      kind: 'inquiry';
      senderName: string;
      senderEmail: string;
      phone?: string | null;
      subject: string;
      categoryLabel: string;
      snippet: string;
      status: string;
      isUnread: boolean;
      createdAt: string;
      raw: InquiryRecord;
    };

const AVATAR_TONES = [
  'bg-emerald-100 text-emerald-800',
  'bg-amber-100 text-amber-800',
  'bg-sky-100 text-sky-800',
  'bg-rose-100 text-rose-800',
  'bg-violet-100 text-violet-800',
  'bg-teal-100 text-teal-800',
];

function avatarToneFor(seed: string): string {
  let hash = 0;
  for (let i = 0; i < seed.length; i++) {
    hash = (hash * 31 + seed.charCodeAt(i)) >>> 0;
  }
  return AVATAR_TONES[hash % AVATAR_TONES.length];
}

function initialsOf(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return '?';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
}

function formatLabel(raw: string): string {
  return raw
    .replace(/[_-]+/g, ' ')
    .replace(/\b\w/g, (ch) => ch.toUpperCase());
}

function formatShortTime(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  const now = new Date();
  const sameDay =
    d.getFullYear() === now.getFullYear() &&
    d.getMonth() === now.getMonth() &&
    d.getDate() === now.getDate();
  if (sameDay) {
    return new Intl.DateTimeFormat('en-PH', { hour: 'numeric', minute: '2-digit' }).format(d);
  }
  const sameYear = d.getFullYear() === now.getFullYear();
  return new Intl.DateTimeFormat('en-PH', {
    month: 'short',
    day: 'numeric',
    ...(sameYear ? {} : { year: 'numeric' }),
  }).format(d);
}

function formatDetailValue(value: unknown): string {
  if (value === null || value === undefined || value === '') return '—';
  if (typeof value === 'boolean') return value ? 'Yes' : 'No';
  if (Array.isArray(value)) return value.map((v) => formatDetailValue(v)).join(', ');
  if (typeof value === 'object') {
    return Object.entries(value as Record<string, unknown>)
      .map(([k, v]) => `${formatLabel(k)}: ${formatDetailValue(v)}`)
      .join(' · ');
  }
  return String(value);
}

function inquirySnippet(inq: InquiryRecord): string {
  const details = inq.details ?? {};
  const parts: string[] = [];
  for (const [k, v] of Object.entries(details)) {
    if (v === null || v === undefined || v === '') continue;
    parts.push(`${formatLabel(k)}: ${formatDetailValue(v)}`);
    if (parts.length >= 2) break;
  }
  if (parts.length > 0) return parts.join(' · ');
  return inq.phone ? `Phone: ${inq.phone}` : `Submitted ${formatShortTime(inq.created_at)}`;
}

function statusTone(status: string): 'green' | 'dark' | 'muted' {
  if (status === 'responded' || status === 'approved') return 'green';
  if (status === 'rejected') return 'dark';
  return 'muted';
}

export default function AdminInboxPage() {
  const queryClient = useQueryClient();
  const [folder, setFolder] = useState<Folder>('all');
  const [search, setSearch] = useState('');
  const [selectedUid, setSelectedUid] = useState<string | null>(null);
  const [confirmDeleteUid, setConfirmDeleteUid] = useState<string | null>(null);
  const [updatingStatus, setUpdatingStatus] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const didAutoSelectRef = useRef(false);

  const {
    data: contacts = [],
    isLoading: loadingContacts,
    isFetching: fetchingContacts,
    refetch: refetchContacts,
  } = useAdminContacts();
  const {
    data: inquiries = [],
    isLoading: loadingInquiries,
    isFetching: fetchingInquiries,
    refetch: refetchInquiries,
  } = useAdminInquiries();

  const allItems = useMemo<InboxItem[]>(() => {
    const contactItems: InboxItem[] = contacts.map((c) => ({
      uid: `c-${c.id}`,
      id: c.id,
      kind: 'contact',
      senderName: c.name,
      senderEmail: c.email,
      phone: c.phone,
      subject: c.subject?.trim() || formatLabel(c.inquiry_type || 'Message'),
      categoryLabel: formatLabel(c.inquiry_type || 'Message'),
      snippet: c.message,
      status: c.status || 'pending',
      isUnread: (c.status || 'pending') === 'pending',
      createdAt: c.created_at,
      raw: c,
    }));

    const inquiryItems: InboxItem[] = inquiries.map((inq) => ({
      uid: `i-${inq.id}`,
      id: inq.id,
      kind: 'inquiry',
      senderName: inq.full_name,
      senderEmail: inq.email,
      phone: inq.phone,
      subject: formatLabel(inq.type || 'Inquiry'),
      categoryLabel: formatLabel(inq.type || 'Inquiry'),
      snippet: inquirySnippet(inq),
      status: inq.status || 'pending',
      isUnread: (inq.status || 'pending') === 'pending',
      createdAt: inq.created_at,
      raw: inq,
    }));

    return [...contactItems, ...inquiryItems].sort(
      (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime(),
    );
  }, [contacts, inquiries]);

  const counts = useMemo(() => {
    const contactUnread = contacts.filter((c) => (c.status || 'pending') === 'pending').length;
    const inquiryUnread = inquiries.filter((i) => (i.status || 'pending') === 'pending').length;
    return {
      all: allItems.length,
      contacts: contacts.length,
      inquiries: inquiries.length,
      unread: contactUnread + inquiryUnread,
      contactUnread,
      inquiryUnread,
    };
  }, [allItems.length, contacts, inquiries]);

  const filteredItems = useMemo(() => {
    const q = search.trim().toLowerCase();
    return allItems.filter((item) => {
      if (folder === 'contacts' && item.kind !== 'contact') return false;
      if (folder === 'inquiries' && item.kind !== 'inquiry') return false;
      if (folder === 'unread' && !item.isUnread) return false;
      if (!q) return true;
      return (
        item.senderName.toLowerCase().includes(q) ||
        item.senderEmail.toLowerCase().includes(q) ||
        item.subject.toLowerCase().includes(q) ||
        item.categoryLabel.toLowerCase().includes(q) ||
        item.snippet.toLowerCase().includes(q)
      );
    });
  }, [allItems, folder, search]);

  // Auto-select first conversation on desktop only so mobile always opens to the inbox list first.
  useEffect(() => {
    if (didAutoSelectRef.current) return;
    if (filteredItems.length === 0) return;
    if (typeof window !== 'undefined' && window.matchMedia('(min-width: 1024px)').matches) {
      didAutoSelectRef.current = true;
      setSelectedUid(filteredItems[0].uid);
    }
  }, [filteredItems]);

  const selectedItem = useMemo(
    () => allItems.find((item) => item.uid === selectedUid) ?? null,
    [allItems, selectedUid],
  );

  const isLoading = loadingContacts || loadingInquiries;
  const isFetching = fetchingContacts || fetchingInquiries;

  const updateContactStatus = async (id: number, status: 'pending' | 'read' | 'responded', silent = false) => {
    if (!silent) {
      setError(null);
      setUpdatingStatus(true);
    }
    try {
      await putData(`/contacts/${id}`, { status });
      await queryClient.invalidateQueries({ queryKey: ['manage', 'admin', 'contacts'] });
    } catch (err) {
      if (!silent) setError(errorMessage(err));
    } finally {
      if (!silent) setUpdatingStatus(false);
    }
  };

  const updateInquiryStatus = async (id: number, status: InquiryStatus) => {
    setError(null);
    setUpdatingStatus(true);
    try {
      await putData(`/inquiries/${id}`, { status });
      await queryClient.invalidateQueries({ queryKey: ['manage', 'admin', 'inquiries'] });
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setUpdatingStatus(false);
    }
  };

  const handleOpenItem = (item: InboxItem) => {
    setSelectedUid(item.uid);
    setConfirmDeleteUid(null);
    setError(null);
    if (item.kind === 'contact' && item.status === 'pending') {
      void updateContactStatus(item.id, 'read', true);
    }
  };

  const handleDelete = async (item: InboxItem) => {
    setError(null);
    setConfirmDeleteUid(null);
    try {
      const endpoint = item.kind === 'contact' ? `/contacts/${item.id}` : `/inquiries/${item.id}`;
      await deleteData(endpoint);
      if (selectedUid === item.uid) setSelectedUid(null);
      await queryClient.invalidateQueries({
        queryKey: ['manage', 'admin', item.kind === 'contact' ? 'contacts' : 'inquiries'],
      });
    } catch (err) {
      setError(errorMessage(err));
    }
  };

  const handleRefresh = () => {
    void refetchContacts();
    void refetchInquiries();
  };

  const folders: Array<{ id: Folder; label: string; count: number; badgeUnread?: number }> = [
    { id: 'all', label: 'All Mail', count: counts.all },
    { id: 'contacts', label: 'Messages', count: counts.contacts, badgeUnread: counts.contactUnread },
    { id: 'inquiries', label: 'Inquiries', count: counts.inquiries, badgeUnread: counts.inquiryUnread },
    { id: 'unread', label: 'Unread', count: counts.unread },
  ];

  const inquiryDetails =
    selectedItem?.kind === 'inquiry' && selectedItem.raw.details
      ? Object.entries(selectedItem.raw.details).filter(([, v]) => v !== null && v !== undefined && v !== '')
      : [];

  return (
    <div className="min-w-0 space-y-3 sm:space-y-4">
      <Seo title="Inbox" path="/manage/admin/inbox" />

      {/* Mail Toolbar: Search + Folders */}
      <section className="space-y-2.5 rounded-2xl border border-ink-100 bg-white p-3 shadow-soft sm:rounded-3xl sm:p-3.5">
        <div className="flex items-center gap-2">
          <div className="relative min-w-0 flex-1">
            <Search className="pointer-events-none absolute top-1/2 left-3.5 size-4 -translate-y-1/2 text-ink-400" aria-hidden />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search mail..."
              aria-label="Search inbox"
              className="h-9 w-full rounded-full border border-ink-200 bg-ink-50/70 pr-8 pl-9 text-xs text-ink-800 placeholder:text-ink-400 focus:border-brand-green focus:bg-white focus:outline-none focus:ring-2 focus:ring-brand-green/20 sm:h-10 sm:text-sm"
            />
            {search && (
              <button
                type="button"
                aria-label="Clear search"
                onClick={() => setSearch('')}
                className="absolute top-1/2 right-2.5 -translate-y-1/2 rounded-full p-0.5 text-ink-400 hover:text-brand-black"
              >
                <X className="size-3.5" />
              </button>
            )}
          </div>

          <button
            type="button"
            onClick={handleRefresh}
            disabled={isFetching}
            aria-label="Refresh inbox"
            className="flex size-9 shrink-0 items-center justify-center rounded-full border border-ink-200 bg-white text-ink-600 transition-colors hover:bg-ink-50 hover:text-brand-black disabled:opacity-50 sm:size-10"
          >
            <RefreshCw className={cn('size-4', isFetching && 'animate-spin')} aria-hidden />
          </button>
        </div>

        <ScrollStrip fadeFrom="white" contentClassName="gap-1.5">
          {folders.map((f) => {
            const active = folder === f.id;
            return (
              <button
                key={f.id}
                type="button"
                onClick={() => {
                  setFolder(f.id);
                  setConfirmDeleteUid(null);
                }}
                className={cn(
                  'inline-flex h-8 shrink-0 items-center gap-1.5 rounded-full px-3 text-xs font-semibold transition-colors',
                  active
                    ? 'bg-brand-black text-white shadow-xs'
                    : 'bg-ink-100/80 text-ink-700 hover:bg-ink-200/70',
                )}
              >
                <span>{f.label}</span>
                <span className={cn('tabular-nums text-[11px]', active ? 'text-white/75' : 'text-ink-500')}>
                  {f.count}
                </span>
                {f.badgeUnread !== undefined && f.badgeUnread > 0 && !active && (
                  <span className="size-1.5 rounded-full bg-brand-green-dark" aria-label={`${f.badgeUnread} unread`} />
                )}
              </button>
            );
          })}
        </ScrollStrip>
      </section>

      {error && (
        <div role="alert" className="rounded-2xl bg-red-50 px-4 py-3 text-sm text-red-700">
          {error}
        </div>
      )}

      {/* Gmail-Style Split-Pane Mail Shell */}
      <div className="min-w-0 overflow-hidden rounded-2xl border border-ink-100 bg-white shadow-soft sm:rounded-3xl lg:grid lg:min-h-[32rem] lg:grid-cols-[360px_minmax(0,1fr)] xl:grid-cols-[400px_minmax(0,1fr)]">
        {/* Left Pane: Thread List */}
        <aside
          aria-label="Conversation list"
          className={cn(
            'min-w-0 border-ink-100 lg:max-h-[calc(100dvh-15rem)] lg:overflow-y-auto lg:border-r',
            selectedItem ? 'hidden lg:block' : 'block',
          )}
        >
          {isLoading ? (
            <div className="space-y-2 p-3">
              {Array.from({ length: 5 }).map((_, i) => <Skeleton key={i} className="h-16 rounded-2xl" />)}
            </div>
          ) : filteredItems.length === 0 ? (
            <div className="flex flex-col items-center justify-center px-6 py-16 text-center">
              <Inbox className="size-8 text-ink-300" aria-hidden />
              <p className="mt-2.5 font-display text-base font-bold text-brand-black">All caught up</p>
              <p className="mt-1 text-xs text-ink-500">
                {search.trim() || folder !== 'all'
                  ? 'No conversations match your search or folder.'
                  : 'Customer messages and training inquiries will appear here.'}
              </p>
            </div>
          ) : (
            <ul className="divide-y divide-ink-100">
              {filteredItems.map((item) => {
                const isSelected = selectedItem?.uid === item.uid;
                return (
                  <li key={item.uid}>
                    <button
                      type="button"
                      onClick={() => handleOpenItem(item)}
                      className={cn(
                        'flex w-full min-w-0 items-start gap-3 border-l-4 px-3.5 py-3 text-left transition-colors',
                        isSelected
                          ? 'border-l-brand-green-dark bg-leaf-50/75'
                          : item.isUnread
                            ? 'border-l-transparent bg-white hover:bg-ink-50/80'
                            : 'border-l-transparent bg-ink-50/35 hover:bg-ink-50',
                      )}
                    >
                      <span
                        className={cn(
                          'mt-0.5 flex size-9 shrink-0 items-center justify-center rounded-full text-xs font-bold',
                          avatarToneFor(item.senderEmail || item.senderName),
                        )}
                      >
                        {initialsOf(item.senderName)}
                      </span>

                      <div className="min-w-0 flex-1">
                        <div className="flex items-center justify-between gap-2">
                          <span
                            className={cn(
                              'truncate text-sm',
                              item.isUnread ? 'font-bold text-brand-black' : 'font-medium text-ink-700',
                            )}
                          >
                            {item.senderName}
                          </span>
                          <span className="flex shrink-0 items-center gap-1.5 text-[11px] tabular-nums text-ink-500">
                            {item.isUnread && <span className="size-2 rounded-full bg-brand-green-dark" aria-label="Unread" />}
                            {formatShortTime(item.createdAt)}
                          </span>
                        </div>

                        <p
                          className={cn(
                            'mt-0.5 truncate text-xs',
                            item.isUnread ? 'font-semibold text-ink-800' : 'text-ink-600',
                          )}
                        >
                          {item.subject}
                        </p>

                        <div className="mt-1 flex min-w-0 items-center gap-1.5">
                          <span
                            className={cn(
                              'shrink-0 rounded-full px-2 py-0.5 text-[10px] font-semibold',
                              item.kind === 'inquiry'
                                ? 'bg-leaf-50 text-brand-green-dark'
                                : 'bg-ink-100 text-ink-600',
                            )}
                          >
                            {item.kind === 'inquiry' ? 'Inquiry' : item.categoryLabel}
                          </span>
                          {!item.isUnread && item.status !== 'read' && (
                            <span className="shrink-0 rounded-full bg-ink-100 px-1.5 py-0.5 text-[10px] font-medium capitalize text-ink-600">
                              {item.status}
                            </span>
                          )}
                          <span className="truncate text-[11px] text-ink-500">{item.snippet}</span>
                        </div>
                      </div>
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </aside>

        {/* Right Pane: Reading Pane */}
        <section
          aria-label="Message viewer"
          className={cn(
            'min-w-0 flex-col bg-white lg:flex lg:max-h-[calc(100dvh-15rem)]',
            selectedItem ? 'flex' : 'hidden lg:flex',
          )}
        >
          {!selectedItem ? (
            <div className="flex flex-1 flex-col items-center justify-center p-10 text-center text-ink-500">
              <div className="flex size-14 items-center justify-center rounded-2xl bg-ink-50 text-ink-300">
                <Mail className="size-7" aria-hidden />
              </div>
              <p className="mt-3 font-display text-lg font-bold text-brand-black">Select a conversation</p>
              <p className="mt-1 max-w-xs text-xs text-ink-500">
                Choose a message or inquiry on the left to read the full thread, update its status, or reply.
              </p>
            </div>
          ) : (
            <>
              {/* Sticky Reading Action Bar */}
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-ink-100 bg-ink-50/60 px-3.5 py-2.5 sm:px-5">
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedUid(null);
                      setConfirmDeleteUid(null);
                    }}
                    className="inline-flex h-8 items-center gap-1 rounded-full border border-ink-200 bg-white px-2.5 text-xs font-semibold text-ink-700 hover:bg-ink-50 lg:hidden"
                  >
                    <ArrowLeft className="size-3.5" aria-hidden /> Back
                  </button>

                  {selectedItem.kind === 'contact' ? (
                    <>
                      <button
                        type="button"
                        disabled={updatingStatus}
                        onClick={() =>
                          void updateContactStatus(
                            selectedItem.id,
                            selectedItem.isUnread ? 'read' : 'pending',
                          )
                        }
                        className="inline-flex h-8 items-center gap-1 rounded-full border border-ink-200 bg-white px-2.5 text-xs font-semibold text-ink-700 transition-colors hover:bg-ink-100 disabled:opacity-50"
                      >
                        {selectedItem.isUnread ? (
                          <><MailOpen className="size-3.5" aria-hidden /> Mark Read</>
                        ) : (
                          <><Mail className="size-3.5" aria-hidden /> Unread</>
                        )}
                      </button>

                      {selectedItem.status !== 'responded' && (
                        <button
                          type="button"
                          disabled={updatingStatus}
                          onClick={() => void updateContactStatus(selectedItem.id, 'responded')}
                          className="inline-flex h-8 items-center gap-1 rounded-full border border-brand-green/30 bg-leaf-50 px-2.5 text-xs font-semibold text-brand-green-dark transition-colors hover:bg-leaf-100 disabled:opacity-50"
                        >
                          <CheckCheck className="size-3.5" aria-hidden /> Responded
                        </button>
                      )}
                    </>
                  ) : (
                    <select
                      value={selectedItem.status}
                      disabled={updatingStatus}
                      aria-label="Update inquiry status"
                      onChange={(e) => void updateInquiryStatus(selectedItem.id, e.target.value as InquiryStatus)}
                      className="h-8 rounded-full border border-ink-200 bg-white px-3 text-xs font-semibold text-ink-800 disabled:opacity-50"
                    >
                      <option value="pending">Pending</option>
                      <option value="reviewed">Reviewed</option>
                      <option value="approved">Approved</option>
                      <option value="rejected">Rejected</option>
                    </select>
                  )}
                </div>

                {confirmDeleteUid === selectedItem.uid ? (
                  <div className="flex items-center gap-1.5">
                    <Button
                      size="sm"
                      className="h-8 bg-red-600 px-2.5 text-xs text-white hover:bg-red-700"
                      onClick={() => void handleDelete(selectedItem)}
                    >
                      Delete
                    </Button>
                    <Button
                      size="sm"
                      variant="outline"
                      className="h-8 px-2.5 text-xs"
                      onClick={() => setConfirmDeleteUid(null)}
                    >
                      Cancel
                    </Button>
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => setConfirmDeleteUid(selectedItem.uid)}
                    aria-label={`Delete message from ${selectedItem.senderName}`}
                    className="flex size-8 items-center justify-center rounded-full text-ink-500 transition-colors hover:bg-red-50 hover:text-red-600"
                  >
                    <Trash2 className="size-4" aria-hidden />
                  </button>
                )}
              </div>

              {/* Scrollable Message Content */}
              <div className="flex-1 space-y-5 overflow-y-auto p-4 sm:p-6">
                <div className="space-y-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <h2 className="font-display text-xl font-bold text-brand-black sm:text-2xl">
                      {selectedItem.subject}
                    </h2>
                    <Badge tone={selectedItem.kind === 'inquiry' ? 'green' : 'muted'}>
                      {selectedItem.kind === 'inquiry' ? 'Inquiry' : selectedItem.categoryLabel}
                    </Badge>
                    <Badge tone={statusTone(selectedItem.status)} className="capitalize">
                      {selectedItem.status}
                    </Badge>
                  </div>
                </div>

                {/* Sender Metadata */}
                <div className="flex items-start gap-3 border-b border-ink-100 pb-4">
                  <span
                    className={cn(
                      'flex size-10 shrink-0 items-center justify-center rounded-full text-xs font-bold',
                      avatarToneFor(selectedItem.senderEmail || selectedItem.senderName),
                    )}
                  >
                    {initialsOf(selectedItem.senderName)}
                  </span>
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-baseline justify-between gap-x-2 gap-y-0.5">
                      <p className="font-semibold text-brand-black">{selectedItem.senderName}</p>
                      <span className="text-xs text-ink-500">{formatDate(selectedItem.createdAt)}</span>
                    </div>
                    <p className="break-all text-xs text-ink-600">&lt;{selectedItem.senderEmail}&gt;</p>
                    {selectedItem.phone && (
                      <p className="mt-0.5 text-xs text-ink-500">{selectedItem.phone}</p>
                    )}
                  </div>
                </div>

                {/* Body */}
                {selectedItem.kind === 'contact' ? (
                  <p className="whitespace-pre-wrap break-words text-sm leading-relaxed text-ink-800">
                    {selectedItem.raw.message}
                  </p>
                ) : (
                  <div className="space-y-4">
                    {inquiryDetails.length > 0 ? (
                      <dl className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                        {inquiryDetails.map(([key, val]) => (
                          <div key={key} className="rounded-2xl border border-ink-100 bg-ink-50/60 p-3">
                            <dt className="text-[10px] font-semibold uppercase tracking-wider text-ink-500">
                              {formatLabel(key)}
                            </dt>
                            <dd className="mt-1 break-words text-sm font-medium text-brand-black">
                              {formatDetailValue(val)}
                            </dd>
                          </div>
                        ))}
                      </dl>
                    ) : (
                      <p className="rounded-2xl bg-ink-50 p-4 text-sm text-ink-600">
                        No additional form details were included with this inquiry.
                      </p>
                    )}
                  </div>
                )}
              </div>

              {/* Reply / Call Footer */}
              <div className="flex flex-wrap items-center gap-2 border-t border-ink-100 bg-ink-50/40 px-4 py-3 sm:px-6">
                <a
                  href={`mailto:${selectedItem.senderEmail}?subject=${encodeURIComponent(`Re: ${selectedItem.subject}`)}`}
                  className="inline-flex h-9 items-center gap-1.5 rounded-full bg-brand-green-dark px-4 text-xs font-semibold text-white transition-colors hover:bg-brand-green"
                >
                  <Mail className="size-3.5" aria-hidden /> Reply
                </a>
                {selectedItem.phone && (
                  <a
                    href={`tel:${selectedItem.phone}`}
                    className="inline-flex h-9 items-center gap-1.5 rounded-full border border-ink-200 bg-white px-4 text-xs font-semibold text-ink-700 transition-colors hover:bg-ink-100"
                  >
                    <Phone className="size-3.5" aria-hidden /> Call {selectedItem.phone}
                  </a>
                )}
              </div>
            </>
          )}
        </section>
      </div>
    </div>
  );
}
