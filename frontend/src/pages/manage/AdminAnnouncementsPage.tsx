import { useCallback, useEffect, useMemo, useRef, useState, type ChangeEvent, type DragEvent } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import {
  ArrowLeft,
  ArrowRight,
  Calendar,
  Clock,
  Coffee,
  Eye,
  EyeOff,
  Globe,
  ImagePlus,
  LayoutGrid,
  List,
  Lock,
  Megaphone,
  Pencil,
  Pin,
  Plus,
  Search,
  Sparkles,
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
import {
  ANNOUNCEMENT_CATEGORY_META,
  getAnnouncementStatus,
  toDateTimeLocalInput,
  type AnnouncementCategory,
  type AnnouncementLifecycleStatus,
} from '@/lib/announcements';
import { assetUrl, deleteData, errorMessage, postData, putData, validationErrors } from '@/lib/api';
import { cn, excerpt, formatDate } from '@/lib/utils';
import type { Announcement, AnnouncementLayout } from '@/types/api';

type AdminAnnouncement = Announcement & { is_published?: boolean };
type StatusFilter = 'all' | AnnouncementLifecycleStatus | 'pinned';
type AudienceFilter = 'all' | 'public' | 'vip_only';
type ViewMode = 'compact' | 'feed';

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

const STATUS_TABS: Array<{ id: StatusFilter; label: string }> = [
  { id: 'all', label: 'All' },
  { id: 'published', label: 'Published' },
  { id: 'draft', label: 'Drafts' },
  { id: 'expired', label: 'Expired' },
];

const EMPTY_FORM = {
  title: '',
  content: '',
  category: 'promo' as AnnouncementCategory,
  audience: 'public' as 'public' | 'vip_only',
  layout: 'classic' as AnnouncementLayout,
  is_published: true,
  is_pinned: false,
  expires_at: '',
};

function CategoryIcon({ category, className }: { category: AnnouncementCategory; className?: string }) {
  if (category === 'promo') return <Tag className={className} aria-hidden />;
  if (category === 'event') return <Calendar className={className} aria-hidden />;
  return <Megaphone className={className} aria-hidden />;
}

function CategoryChip({ category }: { category: AnnouncementCategory }) {
  const meta = ANNOUNCEMENT_CATEGORY_META[category] ?? ANNOUNCEMENT_CATEGORY_META.update;
  return (
    <span
      className={cn(
        'inline-flex items-center rounded-full px-2 py-0.5 text-[10px] font-semibold ring-1 ring-inset',
        meta.badgeClass,
      )}
    >
      {meta.label}
    </span>
  );
}

function StatusIndicator({ status }: { status: AnnouncementLifecycleStatus }) {
  if (status === 'published') {
    return (
      <span className="inline-flex items-center gap-1 font-semibold text-brand-green-dark">
        <span className="size-1.5 rounded-full bg-brand-green" aria-hidden />
        Published
      </span>
    );
  }
  if (status === 'expired') {
    return (
      <span className="inline-flex items-center gap-1 font-semibold text-amber-700">
        <span className="size-1.5 rounded-full bg-amber-500" aria-hidden />
        Expired
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1 font-semibold text-ink-500">
      <span className="size-1.5 rounded-full bg-ink-300" aria-hidden />
      Draft
    </span>
  );
}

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
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('all');
  const [audienceFilter, setAudienceFilter] = useState<AudienceFilter>('all');
  const [viewMode, setViewMode] = useState<ViewMode>('compact');
  const [showModal, setShowModal] = useState(false);
  const [editingId, setEditingId] = useState<number | null>(null);
  const [editingPublishedAt, setEditingPublishedAt] = useState<string | null>(null);
  const [form, setForm] = useState(EMPTY_FORM);
  const [photos, setPhotos] = useState<ComposerPhoto[]>([]);
  const [mode, setMode] = useState<'compose' | 'preview'>('compose');
  const [showLayoutPicker, setShowLayoutPicker] = useState(true);
  const [isDragging, setIsDragging] = useState(false);
  const [confirmDeleteId, setConfirmDeleteId] = useState<number | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const photosRef = useRef<ComposerPhoto[]>([]);

  useEffect(() => {
    photosRef.current = photos;
  }, [photos]);

  useEffect(() => {
    return () => {
      revokePhotoBlobs(photosRef.current);
    };
  }, []);

  const { categoryCounts, statusCounts, pinnedCount } = useMemo(() => {
    const catMap: Record<string, number> = { all: announcements.length };
    const stMap: Record<StatusFilter, number> = {
      all: announcements.length,
      published: 0,
      draft: 0,
      expired: 0,
      pinned: 0,
    };
    let pinned = 0;

    for (const a of announcements) {
      catMap[a.category] = (catMap[a.category] ?? 0) + 1;
      const st = getAnnouncementStatus(a);
      stMap[st] += 1;
      if (a.is_pinned) {
        pinned += 1;
        stMap.pinned += 1;
      }
    }

    return { categoryCounts: catMap, statusCounts: stMap, pinnedCount: pinned };
  }, [announcements]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return [...announcements]
      .filter((a) => {
        if (catFilter !== 'all' && a.category !== catFilter) return false;
        if (audienceFilter !== 'all' && (a.audience ?? 'public') !== audienceFilter) return false;
        if (statusFilter === 'pinned') {
          if (!a.is_pinned) return false;
        } else if (statusFilter !== 'all' && getAnnouncementStatus(a) !== statusFilter) {
          return false;
        }
        if (q && !a.title.toLowerCase().includes(q) && !a.content.toLowerCase().includes(q)) return false;
        return true;
      })
      .sort((a, b) => {
        const pinDiff = Number(Boolean(b.is_pinned)) - Number(Boolean(a.is_pinned));
        if (pinDiff !== 0) return pinDiff;
        const aTime = Date.parse(a.published_at ?? a.created_at ?? '') || 0;
        const bTime = Date.parse(b.published_at ?? b.created_at ?? '') || 0;
        return bTime - aTime;
      });
  }, [announcements, search, catFilter, audienceFilter, statusFilter]);

  const hasActiveFilters =
    Boolean(search.trim()) ||
    catFilter !== 'all' ||
    statusFilter !== 'all' ||
    audienceFilter !== 'all';

  const resetFilters = () => {
    setSearch('');
    setCatFilter('all');
    setStatusFilter('all');
    setAudienceFilter('all');
  };

  const openCreate = () => {
    revokePhotoBlobs(photosRef.current);
    setEditingId(null);
    setEditingPublishedAt(null);
    setForm(EMPTY_FORM);
    setPhotos([]);
    setMode('compose');
    setShowLayoutPicker(true);
    setError(null);
    setShowModal(true);
  };

  const openEdit = (ann: AdminAnnouncement) => {
    revokePhotoBlobs(photosRef.current);
    const existingUrls = getAnnouncementImages(ann);
    setEditingId(ann.id);
    setEditingPublishedAt(ann.published_at ?? null);
    setForm({
      title: ann.title,
      content: ann.content,
      category: ann.category,
      audience: ann.audience === 'vip_only' ? 'vip_only' : 'public',
      layout: ann.layout ?? 'classic',
      is_published: ann.is_published !== false,
      is_pinned: Boolean(ann.is_pinned),
      expires_at: toDateTimeLocalInput(ann.expires_at),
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
    setShowModal(true);
  };

  const closeModal = useCallback(() => {
    revokePhotoBlobs(photosRef.current);
    setShowModal(false);
    setEditingId(null);
    setEditingPublishedAt(null);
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
    formData.append('is_pinned', form.is_pinned ? '1' : '0');
    formData.append('expires_at', form.expires_at ? new Date(form.expires_at).toISOString() : '');
    if (shouldPublish) {
      formData.append('published_at', editingPublishedAt ?? new Date().toISOString());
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

  const handleTogglePin = async (ann: AdminAnnouncement) => {
    setError(null);
    try {
      await putData(`/announcements/${ann.id}`, {
        is_pinned: !ann.is_pinned,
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

  const renderActions = (a: AdminAnnouncement) => {
    const isPublished = a.is_published !== false;
    const confirming = confirmDeleteId === a.id;

    if (confirming) {
      return (
        <div className="flex shrink-0 items-center gap-1.5 rounded-xl bg-red-50 px-2.5 py-1.5 text-xs">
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
      );
    }

    return (
      <div className="flex shrink-0 items-center gap-1.5">
        <button
          type="button"
          onClick={() => void handleTogglePin(a)}
          title={a.is_pinned ? 'Unpin announcement' : 'Pin to top'}
          aria-label={a.is_pinned ? 'Unpin announcement' : 'Pin to top'}
          className={cn(
            'flex size-8 shrink-0 items-center justify-center rounded-full border transition-colors',
            a.is_pinned
              ? 'border-amber-300 bg-amber-50 text-amber-700 hover:bg-amber-100'
              : 'border-ink-200 bg-white text-ink-500 hover:border-amber-300 hover:bg-amber-50 hover:text-amber-700',
          )}
        >
          <Pin className={cn('size-3.5', a.is_pinned && 'fill-amber-500')} aria-hidden />
        </button>
        <button
          type="button"
          onClick={() => void handleTogglePublished(a)}
          title={isPublished ? 'Unpublish announcement' : 'Publish announcement'}
          aria-label={isPublished ? 'Unpublish announcement' : 'Publish announcement'}
          className="inline-flex h-8 items-center gap-1 rounded-full border border-ink-200 bg-white px-2.5 text-xs font-semibold text-ink-700 transition-colors hover:border-brand-green-dark hover:text-brand-green-dark"
        >
          {isPublished ? <EyeOff className="size-3.5" aria-hidden /> : <Eye className="size-3.5" aria-hidden />}
          <span className="hidden sm:inline">{isPublished ? 'Unpublish' : 'Publish'}</span>
        </button>
        <button
          type="button"
          onClick={() => openEdit(a)}
          title="Edit announcement"
          aria-label="Edit announcement"
          className="flex size-8 shrink-0 items-center justify-center rounded-full border border-ink-200 bg-white text-ink-500 transition-colors hover:border-brand-green-dark hover:text-brand-green-dark"
        >
          <Pencil className="size-3.5" aria-hidden />
        </button>
        <button
          type="button"
          onClick={() => setConfirmDeleteId(a.id)}
          title="Delete announcement"
          aria-label="Delete announcement"
          className="flex size-8 shrink-0 items-center justify-center rounded-full border border-ink-200 bg-white text-ink-500 transition-colors hover:border-red-300 hover:bg-red-50 hover:text-red-600"
        >
          <Trash2 className="size-3.5" aria-hidden />
        </button>
      </div>
    );
  };

  return (
    <div className="min-w-0 space-y-4">
      <Seo title="Announcements" path="/manage/admin/announcements" />

      {/* Streamlined Filter & Action Bar */}
      <div className="space-y-3 rounded-2xl border border-ink-100 bg-white p-3 shadow-soft sm:rounded-3xl sm:p-4">
        <div className="flex flex-wrap items-center gap-2">
          <div className="relative min-w-45 flex-1 sm:max-w-sm">
            <Search
              className="pointer-events-none absolute top-1/2 left-3.5 size-4 -translate-y-1/2 text-ink-400"
              aria-hidden
            />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search announcements..."
              aria-label="Search announcements"
              className="h-9 w-full rounded-full border border-ink-200 bg-ink-50 pr-8 pl-9 text-sm focus:border-brand-green-dark focus:bg-white focus:outline-none sm:h-10"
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

          <select
            aria-label="Filter by audience"
            value={audienceFilter}
            onChange={(e) => setAudienceFilter(e.target.value as AudienceFilter)}
            className="h-9 rounded-full border border-ink-200 bg-white px-3 text-xs font-semibold text-ink-700 focus:border-brand-green-dark focus:outline-none sm:h-10"
          >
            <option value="all">All Audiences</option>
            <option value="public">Public</option>
            <option value="vip_only">VIP Only</option>
          </select>

          <div
            className="inline-flex h-9 items-center rounded-full border border-ink-200 bg-ink-50 p-0.5 sm:h-10"
            role="group"
            aria-label="View mode"
          >
            <button
              type="button"
              onClick={() => setViewMode('compact')}
              aria-pressed={viewMode === 'compact'}
              title="Compact list view"
              className={cn(
                'inline-flex h-full items-center gap-1 rounded-full px-2.5 text-xs font-semibold transition-colors',
                viewMode === 'compact' ? 'bg-white text-brand-black shadow-xs' : 'text-ink-500 hover:text-brand-black',
              )}
            >
              <List className="size-3.5" aria-hidden />
              <span className="hidden sm:inline">Compact</span>
            </button>
            <button
              type="button"
              onClick={() => setViewMode('feed')}
              aria-pressed={viewMode === 'feed'}
              title="Feed preview grid"
              className={cn(
                'inline-flex h-full items-center gap-1 rounded-full px-2.5 text-xs font-semibold transition-colors',
                viewMode === 'feed' ? 'bg-white text-brand-black shadow-xs' : 'text-ink-500 hover:text-brand-black',
              )}
            >
              <LayoutGrid className="size-3.5" aria-hidden />
              <span className="hidden sm:inline">Feed</span>
            </button>
          </div>

          <Button size="sm" onClick={openCreate} className="ml-auto h-9 shrink-0 px-3.5 sm:h-10 sm:px-4">
            <Plus className="size-4" aria-hidden />
            <span className="sm:hidden">New</span>
            <span className="hidden sm:inline">New Announcement</span>
          </Button>
        </div>

        {/* Status & Pinned Filters */}
        <ScrollStrip fadeFrom="white" contentClassName="gap-1.5 pb-0.5">
          {STATUS_TABS.map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setStatusFilter(t.id)}
              className={cn(
                'inline-flex h-8 shrink-0 items-center gap-1.5 rounded-full border px-3 text-xs font-semibold transition-colors',
                statusFilter === t.id
                  ? 'border-brand-green-dark bg-brand-green-dark text-white'
                  : 'border-ink-200 bg-white text-ink-600 hover:bg-ink-50',
              )}
            >
              <span>{t.label}</span>
              <span
                className={cn(
                  'rounded-full px-1.5 py-0.5 text-[10px] font-bold tabular-nums',
                  statusFilter === t.id ? 'bg-white/20 text-white' : 'bg-ink-100 text-ink-600',
                )}
              >
                {statusCounts[t.id] ?? 0}
              </span>
            </button>
          ))}

          <button
            type="button"
            onClick={() => setStatusFilter((prev) => (prev === 'pinned' ? 'all' : 'pinned'))}
            className={cn(
              'inline-flex h-8 shrink-0 items-center gap-1.5 rounded-full border px-3 text-xs font-semibold transition-colors',
              statusFilter === 'pinned'
                ? 'border-amber-500 bg-amber-500 text-white'
                : 'border-amber-200 bg-amber-50/70 text-amber-800 hover:bg-amber-100',
            )}
          >
            <Pin className={cn('size-3', statusFilter === 'pinned' && 'fill-white')} aria-hidden />
            <span>Pinned</span>
            <span
              className={cn(
                'rounded-full px-1.5 py-0.5 text-[10px] font-bold tabular-nums',
                statusFilter === 'pinned' ? 'bg-white/25 text-white' : 'bg-amber-200/70 text-amber-900',
              )}
            >
              {pinnedCount}
            </span>
          </button>

          <span className="mx-1 h-5 w-px shrink-0 self-center bg-ink-200" aria-hidden />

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
                {categoryCounts[c.id] ?? 0}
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
        <div className="space-y-2.5">
          {Array.from({ length: 4 }).map((_, i) => <Skeleton key={i} className="h-24 rounded-2xl" />)}
        </div>
      ) : filtered.length === 0 ? (
        <EmptyState
          icon={<Megaphone className="size-6" />}
          title="No announcements found"
          description={
            hasActiveFilters
              ? 'Try clearing your search or filters.'
              : 'Share promos, events, and photo updates with your customers.'
          }
          action={
            hasActiveFilters ? (
              <Button variant="outline" size="sm" onClick={resetFilters}>
                Reset Filters
              </Button>
            ) : (
              <Button size="sm" onClick={openCreate}>
                <Plus className="size-4" aria-hidden /> New Announcement
              </Button>
            )
          }
        />
      ) : viewMode === 'compact' ? (
        /* Default Compact Scannable List */
        <div className="space-y-2.5">
          {filtered.map((a) => {
            const status = getAnnouncementStatus(a);
            const meta = ANNOUNCEMENT_CATEGORY_META[a.category] ?? ANNOUNCEMENT_CATEGORY_META.update;
            const imgs = getAnnouncementImages(a)
              .map((u) => assetUrl(u))
              .filter((u): u is string => Boolean(u));

            return (
              <article
                key={a.id}
                className={cn(
                  'flex flex-col gap-3 rounded-2xl border bg-white p-3 shadow-soft transition-colors sm:flex-row sm:items-center sm:gap-4 sm:p-3.5',
                  status === 'published' && 'border-ink-100',
                  status === 'draft' && 'border-dashed border-ink-200 bg-ink-50/40',
                  status === 'expired' && 'border-amber-200/80 bg-amber-50/25',
                )}
              >
                <div className="flex min-w-0 flex-1 items-start gap-3 sm:items-center sm:gap-4">
                  {/* Cover Thumbnail or Category Icon */}
                  <div className="relative size-16 shrink-0 overflow-hidden rounded-xl sm:size-20">
                    {imgs.length > 0 ? (
                      <>
                        <img
                          src={imgs[0]}
                          alt={a.title}
                          loading="lazy"
                          decoding="async"
                          className="h-full w-full object-cover"
                        />
                        {imgs.length > 1 && (
                          <span className="absolute right-1 bottom-1 rounded-md bg-brand-black/75 px-1.5 py-0.5 text-[10px] font-bold text-white tabular-nums">
                            +{imgs.length - 1}
                          </span>
                        )}
                      </>
                    ) : (
                      <div className={cn('flex h-full w-full items-center justify-center rounded-xl', meta.iconBgClass)}>
                        <CategoryIcon category={a.category} className="size-6 sm:size-7" />
                      </div>
                    )}
                  </div>

                  {/* Content & Clean Metadata Line */}
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-1.5">
                      {a.is_pinned && (
                        <Pin className="size-3.5 shrink-0 fill-amber-500 text-amber-600" aria-label="Pinned" />
                      )}
                      <h2 className="truncate font-display text-sm font-bold text-brand-black sm:text-base">
                        {a.title}
                      </h2>
                    </div>

                    <p className="mt-0.5 line-clamp-1 text-xs text-ink-600 sm:line-clamp-2">
                      {excerpt(a.content, 160)}
                    </p>

                    <div className="mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-[11px] text-ink-500">
                      <CategoryChip category={a.category} />
                      <span aria-hidden className="text-ink-300">·</span>
                      <StatusIndicator status={status} />
                      {a.audience === 'vip_only' && (
                        <>
                          <span aria-hidden className="text-ink-300">·</span>
                          <span className="inline-flex items-center gap-0.5 rounded-full bg-[#fdf9ef] px-2 py-0.5 text-[10px] font-semibold text-[#7b5c14] ring-1 ring-[#d9b15e]/40">
                            <Sparkles className="size-2.5" aria-hidden />
                            VIP Only
                          </span>
                        </>
                      )}
                      {(a.published_at || a.created_at) && (
                        <>
                          <span aria-hidden className="text-ink-300">·</span>
                          <span>{formatDate(a.published_at ?? a.created_at ?? '')}</span>
                        </>
                      )}
                      {a.expires_at && (
                        <>
                          <span aria-hidden className="text-ink-300">·</span>
                          <span className={cn('inline-flex items-center gap-1', status === 'expired' && 'font-semibold text-amber-700')}>
                            <Clock className="size-3" aria-hidden />
                            {status === 'expired' ? 'Expired' : 'Expires'} {formatDate(a.expires_at)}
                          </span>
                        </>
                      )}
                    </div>
                  </div>
                </div>

                <div className="flex items-center justify-end border-t border-ink-100 pt-2 sm:border-t-0 sm:pt-0">
                  {renderActions(a)}
                </div>
              </article>
            );
          })}
        </div>
      ) : (
        /* Optional Feed Preview Grid */
        <div className="grid grid-cols-1 items-start gap-4 lg:grid-cols-2">
          {filtered.map((a) => {
            const status = getAnnouncementStatus(a);
            const meta = ANNOUNCEMENT_CATEGORY_META[a.category] ?? ANNOUNCEMENT_CATEGORY_META.update;
            const imgs = getAnnouncementImages(a)
              .map((u) => assetUrl(u))
              .filter((u): u is string => Boolean(u));

            return (
              <article
                key={a.id}
                className={cn(
                  'min-w-0 overflow-hidden rounded-2xl border bg-white shadow-soft',
                  status === 'published' && 'border-ink-100',
                  status === 'draft' && 'border-dashed border-ink-200 bg-ink-50/40',
                  status === 'expired' && 'border-amber-200/80 bg-amber-50/25',
                )}
              >
                {imgs.length > 0 ? (
                  <AnnouncementMedia
                    images={imgs}
                    layout={a.layout ?? 'classic'}
                    alt={a.title}
                    compact
                  />
                ) : (
                  <div className={cn('h-1.5 w-full', meta.accentBarClass)} aria-hidden />
                )}

                <div className="p-3.5 sm:p-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-1.5 text-[11px] text-ink-500">
                      {a.is_pinned && (
                        <span className="inline-flex items-center gap-0.5 rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-bold text-amber-900">
                          <Pin className="size-2.5 fill-amber-600 text-amber-700" aria-hidden />
                          Pinned
                        </span>
                      )}
                      <CategoryChip category={a.category} />
                      <StatusIndicator status={status} />
                      {a.audience === 'vip_only' && (
                        <Badge tone="dark" className="border-[#d9b15e]/40 text-[#f3d88e]">VIP Only</Badge>
                      )}
                    </div>
                    {renderActions(a)}
                  </div>

                  <h2 className="mt-2.5 wrap-break-word font-display text-base font-bold text-brand-black sm:text-lg">
                    {a.title}
                  </h2>
                  <p className="mt-1 line-clamp-3 whitespace-pre-line wrap-break-word text-xs leading-relaxed text-ink-600 sm:text-sm">
                    {a.content}
                  </p>
                  <div className="mt-2.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-[11px] text-ink-500">
                    {(a.published_at || a.created_at) && (
                      <span>{formatDate(a.published_at ?? a.created_at ?? '')}</span>
                    )}
                    {imgs.length >= 2 && a.layout && (
                      <>
                        <span aria-hidden className="text-ink-300">·</span>
                        <span className="capitalize">{a.layout} · {imgs.length} photos</span>
                      </>
                    )}
                    {a.expires_at && (
                      <>
                        <span aria-hidden className="text-ink-300">·</span>
                        <span className={cn('inline-flex items-center gap-1', status === 'expired' && 'font-semibold text-amber-700')}>
                          <Clock className="size-3" aria-hidden />
                          {status === 'expired' ? 'Expired' : 'Expires'} {formatDate(a.expires_at)}
                        </span>
                      </>
                    )}
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}

      {/* Create / Edit Post Modal */}
      <Modal
        open={showModal}
        onClose={closeModal}
        title={editingId === null ? 'New Announcement' : 'Edit Announcement'}
        subtitle="Organize copy, photos, pinning, and optional auto-expiry before posting"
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
                  {form.is_published ? 'Publish now' : 'Save as draft'}
                </button>
                <button
                  type="button"
                  onClick={() => setForm((f) => ({ ...f, is_pinned: !f.is_pinned }))}
                  className={cn(
                    'inline-flex h-6 items-center gap-1 rounded-full border px-2 text-[11px] font-semibold transition-colors',
                    form.is_pinned
                      ? 'border-amber-300 bg-amber-100 text-amber-900'
                      : 'border-ink-200 bg-white text-ink-600 hover:bg-amber-50 hover:text-amber-800',
                  )}
                >
                  <Pin className={cn('size-3', form.is_pinned && 'fill-amber-600')} aria-hidden />
                  {form.is_pinned ? 'Pinned to top' : 'Pin to top'}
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

            {/* Optional Auto-Expire Schedule */}
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-ink-200 bg-ink-50/50 px-3.5 py-2.5">
              <div className="min-w-0">
                <p className="flex items-center gap-1.5 text-xs font-semibold text-brand-black">
                  <Clock className="size-3.5 text-ink-500" aria-hidden />
                  Auto-Expire (Optional)
                </p>
                <p className="text-[11px] text-ink-500">
                  Optional — auto-hides from public feed after this time.
                </p>
              </div>
              <div className="flex items-center gap-1.5">
                <input
                  type="datetime-local"
                  aria-label="Auto-expire date and time"
                  value={form.expires_at}
                  onChange={(e) => setForm((f) => ({ ...f, expires_at: e.target.value }))}
                  className="h-8 rounded-lg border border-ink-200 bg-white px-2.5 text-xs text-ink-800 focus:border-brand-green-dark focus:outline-none"
                />
                {form.expires_at && (
                  <button
                    type="button"
                    onClick={() => setForm((f) => ({ ...f, expires_at: '' }))}
                    className="h-8 rounded-lg border border-ink-200 bg-white px-2.5 text-xs font-semibold text-ink-600 hover:bg-ink-100 hover:text-brand-black"
                  >
                    Clear
                  </button>
                )}
              </div>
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

                  <div className="mx-auto w-full max-w-md overflow-hidden rounded-xl border border-ink-200 bg-white">
                    <AnnouncementMedia
                      images={previewUrls}
                      layout={form.layout}
                      alt={form.title || 'Post preview'}
                      compact
                    />
                  </div>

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

            {/* Action Bar */}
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
              {previewUrls.length > 0 ? (
                <AnnouncementMedia
                  images={previewUrls}
                  layout={form.layout}
                  alt={form.title || 'Post preview'}
                  compact
                />
              ) : (
                <div
                  className={cn(
                    'h-1.5 w-full',
                    (ANNOUNCEMENT_CATEGORY_META[form.category] ?? ANNOUNCEMENT_CATEGORY_META.update).accentBarClass,
                  )}
                  aria-hidden
                />
              )}
              <div className="p-4 sm:p-5">
                <div className="flex flex-wrap items-center gap-2 text-[11px] text-ink-500">
                  {form.is_pinned && (
                    <span className="inline-flex items-center gap-1 rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-bold text-amber-900">
                      <Pin className="size-2.5 fill-amber-600 text-amber-700" aria-hidden />
                      Pinned
                    </span>
                  )}
                  <CategoryChip category={form.category} />
                  {form.audience === 'vip_only' && (
                    <Badge tone="dark" className="gap-1 border-[#d9b15e]/40 text-[#f3d88e]">
                      <Sparkles className="size-2.5" aria-hidden />
                      VIP Exclusive
                    </Badge>
                  )}
                  <span>{form.is_published ? 'Just now · Public' : 'Draft preview'}</span>
                  {form.expires_at && (
                    <span className="inline-flex items-center gap-1 text-amber-700">
                      <Clock className="size-3" aria-hidden />
                      Expires {formatDate(new Date(form.expires_at).toISOString())}
                    </span>
                  )}
                </div>

                <h3 className="mt-2.5 font-display text-lg font-bold text-brand-black sm:text-xl">
                  {form.title.trim() || 'Your headline will appear here'}
                </h3>
                <p className="mt-1.5 whitespace-pre-line text-sm leading-relaxed text-ink-700">
                  {form.content.trim() || 'Your announcement content will appear here.'}
                </p>
              </div>
            </article>
          </div>
        )}
      </Modal>
    </div>
  );
}
