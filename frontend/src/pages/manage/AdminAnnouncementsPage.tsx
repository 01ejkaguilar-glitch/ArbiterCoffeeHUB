import { useCallback, useEffect, useMemo, useRef, useState, type ChangeEvent, type DragEvent } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import {
  ArrowLeft,
  ArrowRight,
  Calendar,
  Coffee,
  Eye,
  EyeOff,
  Globe,
  ImagePlus,
  LayoutGrid,
  Lock,
  Megaphone,
  Pencil,
  Plus,
  Search,
  Star,
  Tag,
  Trash2,
  X,
} from 'lucide-react';
import { Seo } from '@/components/Seo';
import {
  ANNOUNCEMENT_LAYOUTS,
  AnnouncementMedia,
  getAnnouncementImages,
} from '@/components/AnnouncementMedia';
import { Button } from '@/components/ui/Button';
import { Modal } from '@/components/ui/Modal';
import { ScrollStrip } from '@/components/ui/ScrollStrip';
import { Badge, EmptyState, Skeleton } from '@/components/ui/primitives';
import { useAdminAnnouncements } from '@/lib/manageQueries';
import { assetUrl, deleteData, errorMessage, postData, putData, validationErrors } from '@/lib/api';
import { cn, formatDate } from '@/lib/utils';
import type { Announcement, AnnouncementLayout } from '@/types/api';

type AnnouncementCategory = Announcement['category'];
type AdminAnnouncement = Announcement & { is_published?: boolean };

type ComposerPhoto =
  | { id: string; kind: 'existing'; url: string; previewUrl: string }
  | { id: string; kind: 'new'; file: File; previewUrl: string };

const MAX_PHOTOS = 8;
const MAX_PHOTO_BYTES = 4 * 1024 * 1024;
const ALLOWED_MIME = new Set(['image/jpeg', 'image/png', 'image/webp', 'image/gif']);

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
  audience: 'public' as 'public' | 'vip_only',
  layout: 'classic' as AnnouncementLayout,
  is_published: true,
};

function LayoutGlyph({ layout }: { layout: AnnouncementLayout }) {
  if (layout === 'columns') {
    return (
      <span className="grid h-4 w-5 grid-cols-3 gap-0.5" aria-hidden>
        <span className="rounded-[1px] bg-current opacity-85" />
        <span className="rounded-[1px] bg-current opacity-65" />
        <span className="rounded-[1px] bg-current opacity-85" />
      </span>
    );
  }
  if (layout === 'banner') {
    return (
      <span className="grid h-4 w-5 grid-rows-2 gap-0.5" aria-hidden>
        <span className="rounded-[1px] bg-current opacity-90" />
        <span className="grid grid-cols-3 gap-0.5">
          <span className="rounded-[1px] bg-current opacity-65" />
          <span className="rounded-[1px] bg-current opacity-65" />
          <span className="rounded-[1px] bg-current opacity-65" />
        </span>
      </span>
    );
  }
  if (layout === 'frame') {
    return (
      <span className="grid h-4 w-5 grid-cols-3 gap-0.5" aria-hidden>
        <span className="col-span-2 rounded-[1px] bg-current opacity-90" />
        <span className="grid grid-rows-2 gap-0.5">
          <span className="rounded-[1px] bg-current opacity-65" />
          <span className="rounded-[1px] bg-current opacity-65" />
        </span>
      </span>
    );
  }
  if (layout === 'grid') {
    return (
      <span className="grid h-4 w-5 grid-cols-2 grid-rows-2 gap-0.5" aria-hidden>
        <span className="rounded-[1px] bg-current opacity-85" />
        <span className="rounded-[1px] bg-current opacity-65" />
        <span className="rounded-[1px] bg-current opacity-65" />
        <span className="rounded-[1px] bg-current opacity-85" />
      </span>
    );
  }
  // classic
  return (
    <span className="grid h-4 w-5 grid-rows-2 gap-0.5" aria-hidden>
      <span className="rounded-[1px] bg-current opacity-90" />
      <span className="grid grid-cols-2 gap-0.5">
        <span className="rounded-[1px] bg-current opacity-65" />
        <span className="rounded-[1px] bg-current opacity-65" />
      </span>
    </span>
  );
}

function revokePhotoBlobs(list: ComposerPhoto[]) {
  for (const p of list) {
    if (p.kind === 'new') {
      URL.revokeObjectURL(p.previewUrl);
    }
  }
}

export default function AdminAnnouncementsPage() {
  const queryClient = useQueryClient();
  const { data: announcements = [], isLoading } = useAdminAnnouncements();

  const [search, setSearch] = useState('');
  const [catFilter, setCatFilter] = useState<'all' | AnnouncementCategory>('all');
  const [showModal, setShowModal] = useState(false);
  const [editingId, setEditingId] = useState<number | null>(null);
  const [form, setForm] = useState(EMPTY_FORM);
  const [photos, setPhotos] = useState<ComposerPhoto[]>([]);
  const [mode, setMode] = useState<'compose' | 'preview'>('compose');
  const [showLayoutPicker, setShowLayoutPicker] = useState(true);
  const [isDragging, setIsDragging] = useState(false);
  const [confirmDeleteId, setConfirmDeleteId] = useState<number | null>(null);
  const [expandedIds, setExpandedIds] = useState<Set<number>>(() => new Set());
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const toggleExpanded = (id: number) => {
    setExpandedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) {
        next.delete(id);
      } else {
        next.add(id);
      }
      return next;
    });
  };

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const photosRef = useRef<ComposerPhoto[]>([]);
  const pendingFileOpenRef = useRef(false);

  useEffect(() => {
    photosRef.current = photos;
  }, [photos]);

  useEffect(() => {
    return () => {
      revokePhotoBlobs(photosRef.current);
    };
  }, []);

  useEffect(() => {
    if (showModal && pendingFileOpenRef.current) {
      pendingFileOpenRef.current = false;
      const timer = window.setTimeout(() => {
        fileInputRef.current?.click();
      }, 120);
      return () => window.clearTimeout(timer);
    }
  }, [showModal]);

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

  const openCreate = (opts?: { category?: AnnouncementCategory; triggerPhoto?: boolean }) => {
    revokePhotoBlobs(photosRef.current);
    setEditingId(null);
    setForm({
      ...EMPTY_FORM,
      category: opts?.category ?? 'promo',
    });
    setPhotos([]);
    setMode('compose');
    setShowLayoutPicker(true);
    setError(null);
    pendingFileOpenRef.current = Boolean(opts?.triggerPhoto);
    setShowModal(true);
  };

  const openEdit = (ann: AdminAnnouncement) => {
    revokePhotoBlobs(photosRef.current);
    const existingUrls = getAnnouncementImages(ann);
    setEditingId(ann.id);
    setForm({
      title: ann.title,
      content: ann.content,
      category: ann.category,
      audience: ann.audience === 'vip_only' ? 'vip_only' : 'public',
      layout: ann.layout ?? 'classic',
      is_published: ann.is_published !== false,
    });
    setPhotos(
      existingUrls.map((url, idx) => ({
        id: `existing-${ann.id}-${idx}-${url}`,
        kind: 'existing',
        url,
        previewUrl: assetUrl(url) ?? url,
      })),
    );
    setMode('compose');
    setShowLayoutPicker(true);
    setError(null);
    pendingFileOpenRef.current = false;
    setShowModal(true);
  };

  const closeModal = useCallback(() => {
    revokePhotoBlobs(photosRef.current);
    setShowModal(false);
    setEditingId(null);
    setForm(EMPTY_FORM);
    setPhotos([]);
    setMode('compose');
    setIsDragging(false);
    setError(null);
  }, []);

  const addFiles = (fileList: FileList | File[]) => {
    const incoming = Array.from(fileList);
    if (incoming.length === 0) return;

    const currentCount = photosRef.current.length;
    const remaining = MAX_PHOTOS - currentCount;
    if (remaining <= 0) {
      setError(`You can attach up to ${MAX_PHOTOS} photos per post.`);
      return;
    }

    const accepted: ComposerPhoto[] = [];
    let rejectedMsg: string | null = null;

    for (const file of incoming) {
      if (accepted.length >= remaining) {
        rejectedMsg = `Limit reached: only the first ${MAX_PHOTOS} photos were kept.`;
        break;
      }
      if (!ALLOWED_MIME.has(file.type)) {
        rejectedMsg = 'Only JPEG, PNG, WebP, or GIF images are supported.';
        continue;
      }
      if (file.size > MAX_PHOTO_BYTES) {
        rejectedMsg = `"${file.name}" exceeds the 4 MB photo limit.`;
        continue;
      }
      accepted.push({
        id: `new-${Date.now()}-${Math.random().toString(36).slice(2, 9)}`,
        kind: 'new',
        file,
        previewUrl: URL.createObjectURL(file),
      });
    }

    if (accepted.length > 0) {
      setPhotos((prev) => [...prev, ...accepted]);
      setShowLayoutPicker(true);
    }
    setError(rejectedMsg);
  };

  const handleFileChange = (e: ChangeEvent<HTMLInputElement>) => {
    if (e.target.files) {
      addFiles(e.target.files);
    }
    e.target.value = '';
  };

  const handleDrop = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setIsDragging(false);
    if (e.dataTransfer.files?.length) {
      addFiles(e.dataTransfer.files);
    }
  };

  const removePhoto = (id: string) => {
    setPhotos((prev) => {
      const target = prev.find((p) => p.id === id);
      if (target && target.kind === 'new') {
        URL.revokeObjectURL(target.previewUrl);
      }
      return prev.filter((p) => p.id !== id);
    });
  };

  const movePhoto = (index: number, delta: -1 | 1) => {
    setPhotos((prev) => {
      const nextIndex = index + delta;
      if (nextIndex < 0 || nextIndex >= prev.length) return prev;
      const copy = [...prev];
      const [item] = copy.splice(index, 1);
      copy.splice(nextIndex, 0, item);
      return copy;
    });
  };

  const setAsCover = (index: number) => {
    if (index <= 0) return;
    setPhotos((prev) => {
      if (index >= prev.length) return prev;
      const copy = [...prev];
      const [item] = copy.splice(index, 1);
      copy.unshift(item);
      return copy;
    });
  };

  const invalidate = async () => {
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: ['manage', 'admin', 'announcements'] }),
      queryClient.invalidateQueries({ queryKey: ['announcements'] }),
    ]);
  };

  const submitPost = async (publishOverride?: boolean) => {
    setError(null);
    const title = form.title.trim();
    const content = form.content.trim();
    if (!title) {
      setError('Add a headline or title before posting.');
      setMode('compose');
      return;
    }
    if (!content) {
      setError('Write something in your post before publishing.');
      setMode('compose');
      return;
    }

    const shouldPublish = publishOverride !== undefined ? publishOverride : form.is_published;
    const formData = new FormData();
    formData.append('title', title);
    formData.append('content', content);
    formData.append('category', form.category);
    formData.append('audience', form.audience);
    formData.append('layout', form.layout);
    formData.append('is_published', shouldPublish ? '1' : '0');
    if (shouldPublish) {
      formData.append('published_at', new Date().toISOString());
    }

    const manifest: string[] = [];
    let newIdx = 0;
    for (const p of photos) {
      if (p.kind === 'existing') {
        manifest.push(`existing:${p.url}`);
      } else {
        formData.append('new_images[]', p.file);
        manifest.push(`new:${newIdx++}`);
      }
    }
    formData.append('photo_manifest', JSON.stringify(manifest));

    setBusy(true);
    try {
      if (editingId === null) {
        await postData('/announcements', formData);
      } else {
        formData.append('_method', 'PUT');
        await postData(`/announcements/${editingId}`, formData);
      }
      closeModal();
      await invalidate();
    } catch (err) {
      setError(Object.values(validationErrors(err))[0] ?? errorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    void submitPost();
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

  const previewUrls = useMemo(() => photos.map((p) => p.previewUrl), [photos]);

  return (
    <div className="min-w-0 space-y-4 sm:space-y-5">
      <Seo title="Announcements" path="/manage/admin/announcements" />

      {/* Facebook-style Quick Post Composer Bar */}
      <div className="rounded-2xl border border-ink-100 bg-white p-3 shadow-soft sm:rounded-3xl sm:p-4">
        <div className="flex items-center gap-2.5 sm:gap-3">
          <div className="flex size-9 shrink-0 items-center justify-center rounded-full bg-brand-green-dark text-white sm:size-10">
            <Coffee className="size-4 sm:size-5" aria-hidden />
          </div>
          <button
            type="button"
            onClick={() => openCreate()}
            className="h-9 flex-1 truncate rounded-full border border-ink-200 bg-ink-50 px-3.5 text-left text-xs text-ink-500 transition-colors hover:bg-ink-100 sm:h-10 sm:px-4 sm:text-sm"
          >
            What&apos;s brewing? Share a promo, event, or update...
          </button>
        </div>

        <div className="mt-2.5 grid grid-cols-3 gap-1 border-t border-ink-100 pt-2 sm:mt-3 sm:gap-2 sm:pt-2.5">
          <button
            type="button"
            onClick={() => openCreate({ triggerPhoto: true })}
            className="flex h-8 items-center justify-center gap-1.5 rounded-xl px-2 text-xs font-semibold text-ink-700 transition-colors hover:bg-leaf-50 hover:text-brand-green-dark sm:h-9 sm:text-sm"
          >
            <ImagePlus className="size-4 text-emerald-600" aria-hidden />
            <span>Photo / Gallery</span>
          </button>
          <button
            type="button"
            onClick={() => openCreate({ category: 'promo' })}
            className="flex h-8 items-center justify-center gap-1.5 rounded-xl px-2 text-xs font-semibold text-ink-700 transition-colors hover:bg-amber-50 hover:text-amber-700 sm:h-9 sm:text-sm"
          >
            <Tag className="size-4 text-amber-600" aria-hidden />
            <span>Promo</span>
          </button>
          <button
            type="button"
            onClick={() => openCreate({ category: 'event' })}
            className="flex h-8 items-center justify-center gap-1.5 rounded-xl px-2 text-xs font-semibold text-ink-700 transition-colors hover:bg-sky-50 hover:text-sky-700 sm:h-9 sm:text-sm"
          >
            <Calendar className="size-4 text-sky-600" aria-hidden />
            <span>Event</span>
          </button>
        </div>
      </div>

      {/* Search & Category Filters */}
      <div className="space-y-2.5">
        <div className="flex items-center gap-2">
          <div className="relative flex-1 sm:max-w-sm">
            <Search className="pointer-events-none absolute top-1/2 left-3.5 size-4 -translate-y-1/2 text-ink-400" aria-hidden />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search announcements..."
              aria-label="Search announcements"
              className="h-9 w-full rounded-full border border-ink-200 bg-white pr-8 pl-9 text-sm focus:border-brand-green-dark focus:outline-none sm:h-10"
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

          <Button size="sm" onClick={() => openCreate()} className="h-9 shrink-0 px-3 sm:h-auto sm:px-4">
            <Plus className="size-4" aria-hidden />
            <span className="sm:hidden">Post</span>
            <span className="hidden sm:inline">Create Post</span>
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
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
          {Array.from({ length: 4 }).map((_, i) => <Skeleton key={i} className="h-28 rounded-2xl" />)}
        </div>
      ) : filtered.length === 0 ? (
        <EmptyState
          icon={<Megaphone className="size-6" />}
          title="No announcements yet"
          description={
            search.trim() || catFilter !== 'all'
              ? 'Try clearing your search or category filter.'
              : 'Share promos, events, and photo updates with your customers.'
          }
          action={
            search.trim() || catFilter !== 'all' ? (
              <Button variant="outline" size="sm" onClick={() => { setSearch(''); setCatFilter('all'); }}>
                Reset Filters
              </Button>
            ) : (
              <Button size="sm" onClick={() => openCreate()}>
                <Plus className="size-4" aria-hidden /> Create Post
              </Button>
            )
          }
        />
      ) : (
        <div className="grid grid-cols-1 items-start gap-4 lg:grid-cols-2">
          {filtered.map((a) => {
            const isPublished = a.is_published !== false;
            const confirming = confirmDeleteId === a.id;
            const isLong = a.content.length > 160 || a.content.split('\n').length > 3;
            const isExpanded = expandedIds.has(a.id);
            const imgs = getAnnouncementImages(a)
              .map((u) => assetUrl(u))
              .filter((u): u is string => Boolean(u));

            return (
              <article
                key={a.id}
                className={cn(
                  'min-w-0 overflow-hidden rounded-2xl border bg-white shadow-soft',
                  isPublished ? 'border-ink-100' : 'border-dashed border-ink-200 bg-ink-50/40',
                )}
              >
                <div className="p-3 sm:p-4">
                  <div className="flex min-w-0 flex-col gap-2.5 sm:flex-row sm:items-start sm:justify-between">
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <Badge tone="green" className="capitalize">{a.category}</Badge>
                        {a.audience === 'vip_only' && (
                          <Badge tone="dark" className="border-[#d9b15e]/40 text-[#f3d88e]">VIP Only</Badge>
                        )}
                        <Badge tone={isPublished ? 'dark' : 'muted'}>
                          {isPublished ? 'Published' : 'Draft'}
                        </Badge>
                        {imgs.length >= 2 && a.layout && (
                          <Badge tone="muted" className="capitalize">
                            {a.layout} · {imgs.length} photos
                          </Badge>
                        )}
                        {(a.published_at || a.created_at) && (
                          <span className="text-[11px] text-ink-500">
                            {formatDate(a.published_at ?? a.created_at ?? '')}
                          </span>
                        )}
                      </div>
                      <h2 className="mt-2 wrap-break-word font-display text-base font-bold text-brand-black sm:text-lg">
                        {a.title}
                      </h2>
                      <p
                        className={cn(
                          'mt-1 whitespace-pre-line wrap-break-word text-xs leading-relaxed text-ink-600 sm:text-sm',
                          !isExpanded && isLong && 'line-clamp-3',
                        )}
                      >
                        {a.content}
                      </p>
                      {isLong && (
                        <button
                          type="button"
                          onClick={() => toggleExpanded(a.id)}
                          className="mt-1 text-xs font-semibold text-brand-green-dark hover:underline"
                        >
                          {isExpanded ? 'Show less' : 'See more'}
                        </button>
                      )}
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
                          className="inline-flex h-7 items-center gap-1 rounded-full border border-ink-200 bg-white px-2.5 text-[11px] font-semibold text-ink-700 transition-colors hover:border-brand-green-dark hover:text-brand-green-dark sm:h-8 sm:text-xs"
                        >
                          {isPublished ? <EyeOff className="size-3.5" aria-hidden /> : <Eye className="size-3.5" aria-hidden />}
                          <span>{isPublished ? 'Unpublish' : 'Publish'}</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => openEdit(a)}
                          aria-label="Edit announcement"
                          className="flex size-7 shrink-0 items-center justify-center rounded-full border border-ink-200 text-ink-500 transition-colors hover:border-brand-green-dark hover:text-brand-green-dark sm:size-8"
                        >
                          <Pencil className="size-3.5" aria-hidden />
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteId(a.id)}
                          aria-label="Delete announcement"
                          className="flex size-7 shrink-0 items-center justify-center rounded-full border border-ink-200 text-ink-500 transition-colors hover:border-red-300 hover:bg-red-50 hover:text-red-600 sm:size-8"
                        >
                          <Trash2 className="size-3.5" aria-hidden />
                        </button>
                      </div>
                    )}
                  </div>
                </div>

                {imgs.length > 0 && (
                  <AnnouncementMedia
                    images={imgs}
                    layout={a.layout ?? 'classic'}
                    alt={a.title}
                    compact
                    className="border-t border-ink-100"
                  />
                )}
              </article>
            );
          })}
        </div>
      )}

      {/* Facebook-Style Create / Edit Post Modal */}
      <Modal
        open={showModal}
        onClose={closeModal}
        title={editingId === null ? 'Create Post' : 'Edit Post'}
        subtitle="Preview, reorder photos, and pick a layout before posting"
        busy={busy}
        asForm
        onSubmit={handleSubmit}
        maxWidthClass="sm:max-w-2xl"
        bodyClassName="space-y-3.5"
        footer={
          <div className="flex w-full flex-wrap items-center justify-between gap-2">
            <Button
              type="button"
              variant="ghost"
              size="sm"
              disabled={busy}
              onClick={closeModal}
              className="h-8 px-3 text-xs"
            >
              Cancel
            </Button>
            <div className="flex items-center gap-2">
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={busy}
                onClick={() => void submitPost(false)}
                className="h-9 px-3.5 text-xs sm:text-sm"
              >
                Save Draft
              </Button>
              <Button
                type="submit"
                size="sm"
                loading={busy}
                className="h-9 px-4 text-xs sm:text-sm"
              >
                {editingId === null ? (form.is_published ? 'Post Now' : 'Save Post') : 'Save Changes'}
              </Button>
            </div>
          </div>
        }
      >
        <input
          ref={fileInputRef}
          type="file"
          multiple
          accept="image/jpeg,image/png,image/webp,image/gif"
          onChange={handleFileChange}
          className="hidden"
          aria-hidden
        />

        {/* Composer Top Bar */}
        <div className="flex flex-wrap items-center justify-between gap-2.5">
          <div className="flex items-center gap-2.5">
            <div className="flex size-10 shrink-0 items-center justify-center rounded-full bg-brand-green-dark text-white">
              <Coffee className="size-5" aria-hidden />
            </div>
            <div>
              <p className="text-sm font-bold text-brand-black">Arbiter Coffee Shop</p>
              <div className="mt-0.5 flex flex-wrap items-center gap-1.5">
                <select
                  aria-label="Post category"
                  value={form.category}
                  onChange={(e) => setForm((f) => ({ ...f, category: e.target.value as AnnouncementCategory }))}
                  className="h-6 rounded-full border border-ink-200 bg-ink-100 px-2 text-[11px] font-semibold text-ink-800 focus:border-brand-green-dark focus:outline-none"
                >
                  <option value="promo">Promo</option>
                  <option value="event">Event</option>
                  <option value="news">News</option>
                  <option value="update">Update</option>
                </select>
                <select
                  aria-label="Post audience"
                  value={form.audience}
                  onChange={(e) => setForm((f) => ({ ...f, audience: e.target.value as 'public' | 'vip_only' }))}
                  className="h-6 rounded-full border border-[#d9b15e]/40 bg-[#fdf9ef] px-2 text-[11px] font-semibold text-[#7b5c14] focus:border-[#b88b2e] focus:outline-none"
                >
                  <option value="public">Everyone (Public)</option>
                  <option value="vip_only">Arbiter Pass VIPs Only</option>
                </select>
                <button
                  type="button"
                  onClick={() => setForm((f) => ({ ...f, is_published: !f.is_published }))}
                  className={cn(
                    'inline-flex h-6 items-center gap-1 rounded-full border px-2 text-[11px] font-semibold transition-colors',
                    form.is_published
                      ? 'border-brand-green/30 bg-leaf-50 text-brand-green-dark'
                      : 'border-ink-200 bg-ink-100 text-ink-600',
                  )}
                >
                  {form.is_published ? <Globe className="size-3" aria-hidden /> : <Lock className="size-3" aria-hidden />}
                  {form.is_published ? 'Public · Publish now' : 'Draft · Save for later'}
                </button>
              </div>
            </div>
          </div>

          <div className="inline-flex rounded-full border border-ink-200 bg-ink-50 p-0.5">
            <button
              type="button"
              onClick={() => setMode('compose')}
              className={cn(
                'rounded-full px-3 py-1 text-xs font-semibold transition-colors',
                mode === 'compose' ? 'bg-white text-brand-black shadow-xs' : 'text-ink-500 hover:text-brand-black',
              )}
            >
              Compose
            </button>
            <button
              type="button"
              onClick={() => setMode('preview')}
              className={cn(
                'rounded-full px-3 py-1 text-xs font-semibold transition-colors',
                mode === 'preview' ? 'bg-white text-brand-black shadow-xs' : 'text-ink-500 hover:text-brand-black',
              )}
            >
              Preview
            </button>
          </div>
        </div>

        {error && (
          <div role="alert" className="rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700 sm:text-sm">
            {error}
          </div>
        )}

        {mode === 'compose' ? (
          <div className="space-y-3">
            {/* Headline & Body */}
            <div className="rounded-2xl border border-ink-200 bg-white focus-within:border-brand-green-dark">
              <input
                type="text"
                required
                placeholder="Post headline..."
                aria-label="Post headline"
                value={form.title}
                onChange={(e) => setForm((f) => ({ ...f, title: e.target.value }))}
                className="w-full rounded-t-2xl border-b border-ink-100 bg-transparent px-3.5 py-2.5 font-display text-base font-bold text-brand-black placeholder:text-ink-400 focus:outline-none sm:text-lg"
              />
              <textarea
                required
                rows={4}
                placeholder="Write the story, promo mechanics, or event details..."
                aria-label="Post content"
                value={form.content}
                onChange={(e) => setForm((f) => ({ ...f, content: e.target.value }))}
                className="w-full resize-y rounded-b-2xl bg-transparent px-3.5 py-2.5 text-sm leading-relaxed text-ink-800 placeholder:text-ink-400 focus:outline-none"
              />
            </div>

            {/* Photo Collage & Editor Zone */}
            <div
              onDragOver={(e) => {
                e.preventDefault();
                setIsDragging(true);
              }}
              onDragLeave={() => setIsDragging(false)}
              onDrop={handleDrop}
              className={cn(
                'rounded-2xl border transition-colors',
                isDragging
                  ? 'border-brand-green-dark bg-leaf-50/70'
                  : photos.length > 0
                    ? 'border-ink-200 bg-ink-50/50 p-2.5 sm:p-3'
                    : 'border-dashed border-ink-200 bg-ink-50/40',
              )}
            >
              {photos.length === 0 ? (
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="flex w-full flex-col items-center justify-center gap-1.5 rounded-2xl px-4 py-6 text-center transition-colors hover:bg-ink-100/70"
                >
                  <span className="flex size-10 items-center justify-center rounded-full bg-white text-brand-green-dark shadow-xs ring-1 ring-ink-100">
                    <ImagePlus className="size-5" aria-hidden />
                  </span>
                  <span className="text-sm font-semibold text-brand-black">Add photos or drag and drop</span>
                  <span className="text-[11px] text-ink-500">Up to {MAX_PHOTOS} images · JPEG, PNG, WebP, or GIF (max 4 MB each)</span>
                </button>
              ) : (
                <div className="space-y-2.5">
                  {/* Layout Picker (when 2+ photos) */}
                  {photos.length >= 2 && showLayoutPicker && (
                    <div className="space-y-1.5">
                      <p className="text-[11px] font-semibold tracking-wide text-ink-500 uppercase">
                        Choose photo layout
                      </p>
                      <div className="flex flex-wrap gap-1.5">
                        {ANNOUNCEMENT_LAYOUTS.map((opt) => {
                          const active = form.layout === opt.id;
                          return (
                            <button
                              key={opt.id}
                              type="button"
                              title={opt.description}
                              onClick={() => setForm((f) => ({ ...f, layout: opt.id }))}
                              className={cn(
                                'inline-flex items-center gap-1.5 rounded-xl border px-2.5 py-1.5 text-xs font-semibold transition-colors',
                                active
                                  ? 'border-brand-green-dark bg-brand-green-dark text-white shadow-xs'
                                  : 'border-ink-200 bg-white text-ink-700 hover:border-brand-green-dark hover:text-brand-green-dark',
                              )}
                            >
                              <LayoutGlyph layout={opt.id} />
                              <span>{opt.label}</span>
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  )}

                  {/* Live Collage Preview */}
                  <div className="mx-auto w-full max-w-md overflow-hidden rounded-xl border border-ink-200 bg-white">
                    <AnnouncementMedia
                      images={previewUrls}
                      layout={form.layout}
                      alt={form.title || 'Post preview'}
                      compact
                    />
                  </div>

                  {/* Pre-Post Photo Reorder / Remove Strip */}
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between text-[11px] text-ink-500">
                      <span className="font-semibold">
                        {photos.length} / {MAX_PHOTOS} photos · Use arrows to reorder or star for cover
                      </span>
                      {photos.length < MAX_PHOTOS && (
                        <button
                          type="button"
                          onClick={() => fileInputRef.current?.click()}
                          className="inline-flex items-center gap-1 font-semibold text-brand-green-dark hover:underline"
                        >
                          <Plus className="size-3" aria-hidden /> Add more
                        </button>
                      )}
                    </div>

                    <div className="grid grid-cols-3 gap-2 sm:grid-cols-4">
                      {photos.map((photo, idx) => (
                        <div
                          key={photo.id}
                          className="group relative overflow-hidden rounded-xl border border-ink-200 bg-white"
                        >
                          <img
                            src={photo.previewUrl}
                            alt={`Attached photo ${idx + 1}`}
                            className="aspect-square w-full object-cover"
                          />
                          <span
                            className={cn(
                              'absolute top-1.5 left-1.5 rounded-md px-1.5 py-0.5 text-[10px] font-bold shadow-xs',
                              idx === 0
                                ? 'bg-brand-green-dark text-white'
                                : 'bg-brand-black/75 text-white',
                            )}
                          >
                            {idx === 0 ? 'Cover' : `#${idx + 1}`}
                          </span>
                          <button
                            type="button"
                            onClick={() => removePhoto(photo.id)}
                            aria-label={`Remove photo ${idx + 1}`}
                            className="absolute top-1.5 right-1.5 flex size-6 items-center justify-center rounded-full bg-brand-black/75 text-white hover:bg-red-600"
                          >
                            <X className="size-3.5" aria-hidden />
                          </button>

                          <div className="flex items-center justify-between gap-0.5 border-t border-ink-100 bg-white px-1 py-1">
                            <button
                              type="button"
                              disabled={idx === 0}
                              onClick={() => movePhoto(idx, -1)}
                              aria-label="Move photo left"
                              className="flex size-6 items-center justify-center rounded-md text-ink-600 hover:bg-ink-100 disabled:opacity-30"
                            >
                              <ArrowLeft className="size-3" aria-hidden />
                            </button>
                            {idx > 0 ? (
                              <button
                                type="button"
                                onClick={() => setAsCover(idx)}
                                title="Set as cover photo"
                                aria-label="Set as cover photo"
                                className="flex size-6 items-center justify-center rounded-md text-amber-600 hover:bg-amber-50"
                              >
                                <Star className="size-3" aria-hidden />
                              </button>
                            ) : (
                              <span className="flex size-6 items-center justify-center text-brand-green-dark" title="Cover photo">
                                <Star className="size-3 fill-current" aria-hidden />
                              </span>
                            )}
                            <button
                              type="button"
                              disabled={idx === photos.length - 1}
                              onClick={() => movePhoto(idx, 1)}
                              aria-label="Move photo right"
                              className="flex size-6 items-center justify-center rounded-md text-ink-600 hover:bg-ink-100 disabled:opacity-30"
                            >
                              <ArrowRight className="size-3" aria-hidden />
                            </button>
                          </div>
                        </div>
                      ))}

                      {photos.length < MAX_PHOTOS && (
                        <button
                          type="button"
                          onClick={() => fileInputRef.current?.click()}
                          className="flex aspect-square flex-col items-center justify-center gap-1 rounded-xl border border-dashed border-ink-300 bg-white text-ink-500 transition-colors hover:border-brand-green-dark hover:bg-leaf-50 hover:text-brand-green-dark"
                        >
                          <Plus className="size-5" aria-hidden />
                          <span className="text-[11px] font-semibold">Add</span>
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              )}
            </div>

            {/* Facebook-style "Add to your post" Action Bar */}
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-ink-200 bg-white px-3.5 py-2 shadow-2xs">
              <span className="text-xs font-semibold text-ink-700">Add to your post</span>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="inline-flex h-8 items-center gap-1.5 rounded-full bg-leaf-50 px-3 text-xs font-semibold text-brand-green-dark transition-colors hover:bg-brand-green-dark hover:text-white"
                >
                  <ImagePlus className="size-3.5" aria-hidden />
                  <span>Photos</span>
                  {photos.length > 0 && (
                    <span className="rounded-full bg-brand-green-dark px-1.5 py-0.5 text-[10px] font-bold text-white">
                      {photos.length}
                    </span>
                  )}
                </button>
                {photos.length >= 2 && (
                  <button
                    type="button"
                    onClick={() => setShowLayoutPicker((v) => !v)}
                    className={cn(
                      'inline-flex h-8 items-center gap-1.5 rounded-full px-3 text-xs font-semibold transition-colors',
                      showLayoutPicker
                        ? 'bg-brand-black text-white'
                        : 'bg-ink-100 text-ink-700 hover:bg-ink-200',
                    )}
                  >
                    <LayoutGrid className="size-3.5" aria-hidden />
                    <span>Layout</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setMode('preview')}
                  className="inline-flex h-8 items-center gap-1.5 rounded-full bg-ink-100 px-3 text-xs font-semibold text-ink-700 transition-colors hover:bg-ink-200"
                >
                  <Eye className="size-3.5" aria-hidden />
                  <span>Preview</span>
                </button>
              </div>
            </div>
          </div>
        ) : (
          /* Live Customer-Facing Preview */
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <p className="text-xs font-semibold text-ink-500">Customer feed preview</p>
              <button
                type="button"
                onClick={() => setMode('compose')}
                className="inline-flex items-center gap-1 text-xs font-semibold text-brand-green-dark hover:underline"
              >
                <ArrowLeft className="size-3" aria-hidden /> Back to Edit
              </button>
            </div>

            <article className="overflow-hidden rounded-2xl border border-ink-200 bg-white shadow-soft">
              <div className="p-4 sm:p-5">
                <div className="flex items-center gap-2.5">
                  <div className="flex size-9 shrink-0 items-center justify-center rounded-full bg-brand-green-dark text-white">
                    <Coffee className="size-4" aria-hidden />
                  </div>
                  <div className="min-w-0">
                    <p className="truncate text-sm font-bold text-brand-black">Arbiter Coffee Shop</p>
                    <div className="flex items-center gap-2 text-[11px] text-ink-500">
                      <Badge className="px-2 py-0 text-[10px] capitalize">{form.category}</Badge>
                      <span>{form.is_published ? 'Just now · Public' : 'Draft preview'}</span>
                    </div>
                  </div>
                </div>

                <h3 className="mt-3 font-display text-lg font-bold text-brand-black sm:text-xl">
                  {form.title.trim() || 'Your headline will appear here'}
                </h3>
                <p className="mt-1.5 whitespace-pre-line text-sm leading-relaxed text-ink-700">
                  {form.content.trim() || 'Your announcement content will appear here.'}
                </p>
              </div>

              {previewUrls.length > 0 && (
                <AnnouncementMedia
                  images={previewUrls}
                  layout={form.layout}
                  alt={form.title || 'Post preview'}
                />
              )}
            </article>
          </div>
        )}
      </Modal>
    </div>
  );
}
