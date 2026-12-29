import { useCallback, useMemo, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { Eye, EyeOff, Megaphone, Pencil, Plus, Search, Trash2, X } from 'lucide-react';
import { Seo } from '@/components/Seo';
import { Button } from '@/components/ui/Button';
import { Field, Input, Select, Textarea } from '@/components/ui/Field';
import { Modal } from '@/components/ui/Modal';
import { ScrollStrip } from '@/components/ui/ScrollStrip';
import { Badge, EmptyState, Skeleton } from '@/components/ui/primitives';
import { useAdminAnnouncements } from '@/lib/manageQueries';
import { deleteData, errorMessage, postData, putData, validationErrors } from '@/lib/api';
import { cn, formatDate } from '@/lib/utils';
import type { Announcement } from '@/types/api';

type AnnouncementCategory = Announcement['category'];
type AdminAnnouncement = Announcement & { is_published?: boolean };

const CATEGORIES: Array<{ id: 'all' | AnnouncementCategory; label: string }> = [
  { id: 'all', label: 'All' },
  { id: 'promo', label: 'Promo' },
  { id: 'event', label: 'Event' },
  { id: 'news', label: 'News' },
  { id: 'update', label: 'Update' },
];

const EMPTY_FORM = {
  title: '',
  content: '',
  category: 'promo' as AnnouncementCategory,
  is_published: true,
};

export default function AdminAnnouncementsPage() {
  const queryClient = useQueryClient();
  const { data: announcements = [], isLoading } = useAdminAnnouncements();

  const [search, setSearch] = useState('');
  const [catFilter, setCatFilter] = useState<'all' | AnnouncementCategory>('all');
  const [showModal, setShowModal] = useState(false);
  const [editingId, setEditingId] = useState<number | null>(null);
  const [form, setForm] = useState(EMPTY_FORM);
  const [confirmDeleteId, setConfirmDeleteId] = useState<number | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const counts = useMemo(() => {
    const map: Record<string, number> = { all: announcements.length };
    for (const a of announcements) {
      map[a.category] = (map[a.category] ?? 0) + 1;
    }
    return map;
  }, [announcements]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return announcements.filter((a) => {
      if (catFilter !== 'all' && a.category !== catFilter) return false;
      if (q && !a.title.toLowerCase().includes(q) && !a.content.toLowerCase().includes(q)) return false;
      return true;
    });
  }, [announcements, search, catFilter]);

  const openCreate = () => {
    setEditingId(null);
    setForm(EMPTY_FORM);
    setError(null);
    setShowModal(true);
  };

  const openEdit = (ann: AdminAnnouncement) => {
    setEditingId(ann.id);
    setForm({
      title: ann.title,
      content: ann.content,
      category: ann.category,
      is_published: ann.is_published !== false,
    });
    setError(null);
    setShowModal(true);
  };

  const closeModal = useCallback(() => {
    setShowModal(false);
    setEditingId(null);
    setForm(EMPTY_FORM);
    setError(null);
  }, []);

  const invalidate = async () => {
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: ['manage', 'admin', 'announcements'] }),
      queryClient.invalidateQueries({ queryKey: ['announcements'] }),
    ]);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    const title = form.title.trim();
    const content = form.content.trim();
    if (!title) {
      setError('Announcement title is required.');
      return;
    }
    if (!content) {
      setError('Announcement content is required.');
      return;
    }

    setBusy(true);
    try {
      if (editingId === null) {
        await postData('/announcements', {
          title,
          content,
          category: form.category,
          is_published: form.is_published,
          published_at: form.is_published ? new Date().toISOString() : null,
        });
      } else {
        await putData(`/announcements/${editingId}`, {
          title,
          content,
          category: form.category,
          is_published: form.is_published,
          ...(form.is_published ? { published_at: new Date().toISOString() } : {}),
        });
      }
      closeModal();
      await invalidate();
    } catch (err) {
      setError(Object.values(validationErrors(err))[0] ?? errorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  const handleTogglePublished = async (ann: AdminAnnouncement) => {
    setError(null);
    const nextPublished = !(ann.is_published !== false);
    try {
      await putData(`/announcements/${ann.id}`, {
        is_published: nextPublished,
        ...(nextPublished && !ann.published_at ? { published_at: new Date().toISOString() } : {}),
      });
      await invalidate();
    } catch (err) {
      setError(errorMessage(err));
    }
  };

  const handleDelete = async (id: number) => {
    setError(null);
    try {
      await deleteData(`/announcements/${id}`);
      setConfirmDeleteId(null);
      await invalidate();
    } catch (err) {
      setError(errorMessage(err));
    }
  };

  return (
    <div className="min-w-0 space-y-4 sm:space-y-5">
      <Seo title="Announcements" path="/manage/admin/announcements" />

      {/* Toolbar */}
      <div className="space-y-3">
        <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center sm:justify-between">
          <div className="relative flex-1 sm:max-w-sm">
            <Search className="pointer-events-none absolute top-1/2 left-3.5 size-4 -translate-y-1/2 text-ink-400" aria-hidden />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search announcements..."
              aria-label="Search announcements"
              className="h-10 w-full rounded-full border border-ink-200 bg-white pr-8 pl-9 text-sm focus:border-brand-green-dark focus:outline-none"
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

          <Button size="sm" onClick={openCreate} className="self-start sm:self-auto">
            <Plus className="size-4" aria-hidden /> New Announcement
          </Button>
        </div>

        <ScrollStrip fadeFrom="ink-50" contentClassName="pb-1">
          {CATEGORIES.map((c) => (
            <button
              key={c.id}
              type="button"
              onClick={() => setCatFilter(c.id)}
              className={cn(
                'inline-flex h-8 shrink-0 items-center gap-1.5 rounded-full border px-3 text-xs font-semibold transition-colors',
                catFilter === c.id
                  ? 'border-brand-black bg-brand-black text-white'
                  : 'border-ink-200 bg-white text-ink-600 hover:bg-ink-50',
              )}
            >
              <span>{c.label}</span>
              <span
                className={cn(
                  'rounded-full px-1.5 py-0.5 text-[10px] font-bold tabular-nums',
                  catFilter === c.id ? 'bg-white/20 text-white' : 'bg-ink-100 text-ink-600',
                )}
              >
                {counts[c.id] ?? 0}
              </span>
            </button>
          ))}
        </ScrollStrip>
      </div>

      {error && !showModal && (
        <div role="alert" className="rounded-2xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
          {error}
        </div>
      )}

      {isLoading ? (
        <div className="space-y-3">
          {Array.from({ length: 3 }).map((_, i) => <Skeleton key={i} className="h-28 rounded-2xl" />)}
        </div>
      ) : filtered.length === 0 ? (
        <EmptyState
          icon={<Megaphone className="size-6" />}
          title="No announcements yet"
          description={
            search.trim() || catFilter !== 'all'
              ? 'Try clearing your search or category filter.'
              : 'Share promos, events, and shop updates with your customers.'
          }
          action={
            search.trim() || catFilter !== 'all' ? (
              <Button variant="outline" size="sm" onClick={() => { setSearch(''); setCatFilter('all'); }}>
                Reset Filters
              </Button>
            ) : (
              <Button size="sm" onClick={openCreate}>
                <Plus className="size-4" aria-hidden /> New Announcement
              </Button>
            )
          }
        />
      ) : (
        <div className="space-y-3">
          {filtered.map((a) => {
            const isPublished = a.is_published !== false;
            const confirming = confirmDeleteId === a.id;
            return (
              <article
                key={a.id}
                className={cn(
                  'min-w-0 overflow-hidden rounded-2xl border bg-white p-4 shadow-soft sm:p-5',
                  isPublished ? 'border-ink-100' : 'border-dashed border-ink-200 bg-ink-50/40',
                )}
              >
                <div className="flex min-w-0 flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <Badge tone="green" className="capitalize">{a.category}</Badge>
                      <Badge tone={isPublished ? 'dark' : 'muted'}>
                        {isPublished ? 'Published' : 'Draft'}
                      </Badge>
                      {(a.published_at || a.created_at) && (
                        <span className="text-[11px] text-ink-500">
                          {formatDate(a.published_at ?? a.created_at ?? '')}
                        </span>
                      )}
                    </div>
                    <h2 className="mt-2 break-words font-display text-lg font-bold text-brand-black">
                      {a.title}
                    </h2>
                    <p className="mt-1 whitespace-pre-line break-words text-sm text-ink-600">
                      {a.content}
                    </p>
                  </div>

                  {confirming ? (
                    <div className="flex shrink-0 items-center gap-1.5 self-start rounded-xl bg-red-50 px-2.5 py-1.5 text-xs">
                      <span className="font-semibold text-red-800">Delete?</span>
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteId(null)}
                        className="rounded-md bg-white px-2 py-1 font-semibold text-ink-700"
                      >
                        No
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleDelete(a.id)}
                        className="rounded-md bg-red-600 px-2 py-1 font-semibold text-white"
                      >
                        Yes
                      </button>
                    </div>
                  ) : (
                    <div className="flex shrink-0 items-center gap-1.5 self-start">
                      <button
                        type="button"
                        onClick={() => void handleTogglePublished(a)}
                        title={isPublished ? 'Unpublish announcement' : 'Publish announcement'}
                        aria-label={isPublished ? 'Unpublish announcement' : 'Publish announcement'}
                        className="inline-flex h-8 items-center gap-1 rounded-full border border-ink-200 bg-white px-2.5 text-xs font-semibold text-ink-700 transition-colors hover:border-brand-green-dark hover:text-brand-green-dark"
                      >
                        {isPublished ? <EyeOff className="size-3.5" aria-hidden /> : <Eye className="size-3.5" aria-hidden />}
                        <span>{isPublished ? 'Unpublish' : 'Publish'}</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => openEdit(a)}
                        aria-label="Edit announcement"
                        className="flex size-8 shrink-0 items-center justify-center rounded-full border border-ink-200 text-ink-500 transition-colors hover:border-brand-green-dark hover:text-brand-green-dark"
                      >
                        <Pencil className="size-3.5" aria-hidden />
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteId(a.id)}
                        aria-label="Delete announcement"
                        className="flex size-8 shrink-0 items-center justify-center rounded-full border border-ink-200 text-ink-500 transition-colors hover:border-red-300 hover:bg-red-50 hover:text-red-600"
                      >
                        <Trash2 className="size-3.5" aria-hidden />
                      </button>
                    </div>
                  )}
                </div>
              </article>
            );
          })}
        </div>
      )}

      {/* Create / Edit Announcement Modal */}
      <Modal
        open={showModal}
        onClose={closeModal}
        title={editingId === null ? 'New Announcement' : 'Edit Announcement'}
        busy={busy}
        asForm
        onSubmit={handleSubmit}
        maxWidthClass="sm:max-w-lg"
        footer={
          <>
            <Button type="button" variant="ghost" size="sm" disabled={busy} onClick={closeModal} className="h-8 px-3 text-xs">
              Cancel
            </Button>
            <Button type="submit" size="sm" loading={busy} className="h-9 px-4 text-xs sm:text-sm">
              <Plus className="size-4" aria-hidden /> {editingId === null ? 'Save Announcement' : 'Save Changes'}
            </Button>
          </>
        }
      >
        {error && (
          <div role="alert" className="rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700 sm:text-sm">
            {error}
          </div>
        )}

        <Field label="Title" required className="space-y-1">
          {(p) => (
            <Input
              {...p}
              required
              placeholder="e.g. Weekend Pour-Over Promo"
              value={form.title}
              onChange={(e) => setForm((f) => ({ ...f, title: e.target.value }))}
              className="h-9 px-3 py-1.5 text-sm sm:h-10"
            />
          )}
        </Field>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 sm:items-end">
          <Field label="Category" required className="space-y-1">
            {(p) => (
              <Select
                {...p}
                value={form.category}
                onChange={(e) => setForm((f) => ({ ...f, category: e.target.value as AnnouncementCategory }))}
                className="h-9 px-3 py-1.5 pr-8 text-sm sm:h-10"
              >
                <option value="promo">Promo</option>
                <option value="event">Event</option>
                <option value="news">News</option>
                <option value="update">Update</option>
              </Select>
            )}
          </Field>

          <label className="flex h-9 cursor-pointer items-center gap-2.5 rounded-xl border border-ink-200 bg-ink-50/70 px-3 text-sm font-medium text-ink-800 sm:h-10">
            <input
              type="checkbox"
              checked={form.is_published}
              onChange={(e) => setForm((f) => ({ ...f, is_published: e.target.checked }))}
              className="size-4 rounded border-ink-300 text-brand-green-dark accent-brand-green-dark"
            />
            Publish immediately
          </label>
        </div>

        <Field label="Content" required className="space-y-1">
          {(p) => (
            <Textarea
              {...p}
              required
              rows={4}
              placeholder="Write the full announcement details..."
              value={form.content}
              onChange={(e) => setForm((f) => ({ ...f, content: e.target.value }))}
              className="min-h-24 px-3 py-2 text-sm"
            />
          )}
        </Field>
      </Modal>
    </div>
  );
}
