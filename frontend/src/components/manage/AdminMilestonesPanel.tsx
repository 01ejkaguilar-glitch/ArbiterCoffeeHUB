import { useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  ArrowDown,
  ArrowUp,
  CheckCircle2,
  ExternalLink,
  ImagePlus,
  Pencil,
  Plus,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import { ImageCropModal } from '@/components/manage/ImageCropModal';
import { Button } from '@/components/ui/Button';
import { Field, Input, Textarea } from '@/components/ui/Field';
import { Modal } from '@/components/ui/Modal';
import { Badge, Skeleton } from '@/components/ui/primitives';
import { MILESTONE_CATEGORY_META, OFFICIAL_TIMELINE } from '@/data/brandStory';
import { api, assetUrl, deleteData, errorMessage, getData, putData, toList } from '@/lib/api';
import { cn } from '@/lib/utils';
import type { MilestoneCategory, TimelineEntry } from '@/types/api';

const CATEGORY_OPTIONS = Object.entries(MILESTONE_CATEGORY_META) as Array<
  [MilestoneCategory, { label: string; badgeClass: string }]
>;

interface MilestoneFormState {
  year: string;
  date_label: string;
  category: MilestoneCategory | '';
  highlight: string;
  title: string;
  description: string;
  image_url: string;
}

const EMPTY_FORM: MilestoneFormState = {
  year: String(new Date().getFullYear()),
  date_label: '',
  category: 'expansion',
  highlight: '',
  title: '',
  description: '',
  image_url: '',
};

function getDateLabel(entry: TimelineEntry): string {
  return entry.date_label?.trim() || String(entry.year);
}

export function AdminMilestonesPanel() {
  const queryClient = useQueryClient();
  const fileInputRef = useRef<HTMLInputElement>(null);

  const { data: items = [], isLoading } = useQuery({
    queryKey: ['admin', 'company-timeline'],
    queryFn: async () => toList<TimelineEntry>(await getData('/admin/company-timeline')),
  });

  const [msg, setMsg] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<number | 'import' | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<number | null>(null);

  const [modalOpen, setModalOpen] = useState(false);
  const [editingEntry, setEditingEntry] = useState<TimelineEntry | null>(null);
  const [form, setForm] = useState<MilestoneFormState>(EMPTY_FORM);
  const [saving, setSaving] = useState(false);
  const [modalErr, setModalErr] = useState<string | null>(null);

  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [removeImage, setRemoveImage] = useState(false);

  const [cropOpen, setCropOpen] = useState(false);
  const [cropSourceUrl, setCropSourceUrl] = useState<string | null>(null);
  const [cropFileName, setCropFileName] = useState('milestone.jpg');
  const [pendingRawFile, setPendingRawFile] = useState<File | null>(null);

  const invalidateTimeline = async () => {
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: ['admin', 'company-timeline'] }),
      queryClient.invalidateQueries({ queryKey: ['company-timeline'] }),
    ]);
  };

  const resetImageState = () => {
    if (previewUrl && previewUrl.startsWith('blob:')) URL.revokeObjectURL(previewUrl);
    if (cropSourceUrl && cropSourceUrl.startsWith('blob:')) URL.revokeObjectURL(cropSourceUrl);
    setSelectedFile(null);
    setPreviewUrl(null);
    setRemoveImage(false);
    setCropOpen(false);
    setCropSourceUrl(null);
    setPendingRawFile(null);
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  const openCreateModal = () => {
    resetImageState();
    setEditingEntry(null);
    setForm(EMPTY_FORM);
    setModalErr(null);
    setModalOpen(true);
  };

  const openEditModal = (entry: TimelineEntry) => {
    resetImageState();
    setEditingEntry(entry);
    setForm({
      year: String(entry.year),
      date_label: entry.date_label ?? '',
      category: (entry.category as MilestoneCategory) || '',
      highlight: entry.highlight ?? '',
      title: entry.title,
      description: entry.description,
      image_url: entry.image_url ?? '',
    });
    setPreviewUrl(assetUrl(entry.image_url) ?? null);
    setModalErr(null);
    setModalOpen(true);
  };

  const closeModal = () => {
    setModalOpen(false);
    resetImageState();
  };

  const handleFilePicked = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (cropSourceUrl && cropSourceUrl.startsWith('blob:')) URL.revokeObjectURL(cropSourceUrl);
    setPendingRawFile(file);
    setCropFileName(file.name);
    setCropSourceUrl(URL.createObjectURL(file));
    setCropOpen(true);
  };

  const applyCroppedFile = (file: File) => {
    if (previewUrl && previewUrl.startsWith('blob:')) URL.revokeObjectURL(previewUrl);
    setSelectedFile(file);
    setPreviewUrl(URL.createObjectURL(file));
    setRemoveImage(false);
    setCropOpen(false);
    if (cropSourceUrl && cropSourceUrl.startsWith('blob:')) URL.revokeObjectURL(cropSourceUrl);
    setCropSourceUrl(null);
    setPendingRawFile(null);
  };

  const handleUseOriginal = () => {
    if (!pendingRawFile) return;
    applyCroppedFile(pendingRawFile);
  };

  const handleClearImage = () => {
    if (previewUrl && previewUrl.startsWith('blob:')) URL.revokeObjectURL(previewUrl);
    setSelectedFile(null);
    setPreviewUrl(null);
    setRemoveImage(true);
    setForm((f) => ({ ...f, image_url: '' }));
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setModalErr(null);
    setMsg(null);
    setErr(null);

    const parsedYear = Number.parseInt(form.year, 10);
    if (!Number.isInteger(parsedYear) || parsedYear < 1900 || parsedYear > 2100) {
      setModalErr('Please enter a valid year between 1900 and 2100.');
      return;
    }
    if (!form.title.trim() || !form.description.trim()) {
      setModalErr('Title and description are required.');
      return;
    }

    setSaving(true);
    try {
      const fd = new FormData();
      fd.append('year', String(parsedYear));
      fd.append('date_label', form.date_label.trim());
      fd.append('category', form.category);
      fd.append('highlight', form.highlight.trim());
      fd.append('title', form.title.trim());
      fd.append('description', form.description.trim());
      if (editingEntry) {
        fd.append('order', String(editingEntry.order ?? items.length + 1));
        if (removeImage && !selectedFile) {
          fd.append('remove_image', '1');
        }
      } else {
        fd.append('order', String(items.length + 1));
      }
      if (selectedFile) {
        fd.append('image', selectedFile);
      }

      const endpoint = editingEntry
        ? `/admin/company-timeline/${editingEntry.id}`
        : '/admin/company-timeline';

      await api.post(endpoint, fd, {
        headers: { 'Content-Type': 'multipart/form-data' },
      });

      await invalidateTimeline();
      setMsg(editingEntry ? 'Milestone updated.' : 'Milestone added.');
      closeModal();
    } catch (error) {
      setModalErr(errorMessage(error, 'Could not save milestone.'));
    } finally {
      setSaving(false);
    }
  };

  const handleMove = async (index: number, direction: -1 | 1) => {
    const targetIndex = index + direction;
    if (targetIndex < 0 || targetIndex >= items.length) return;

    setMsg(null);
    setErr(null);
    const current = items[index];
    setBusyId(current.id);

    const nextList = [...items];
    const [moved] = nextList.splice(index, 1);
    nextList.splice(targetIndex, 0, moved);

    const payload = nextList.map((entry, idx) => ({
      id: entry.id,
      year: entry.year,
      date_label: entry.date_label ?? null,
      category: entry.category ?? null,
      highlight: entry.highlight ?? null,
      title: entry.title,
      description: entry.description,
      image_url: entry.image_url ?? '',
      order: idx + 1,
    }));

    try {
      await putData('/admin/company-timeline', { timeline: payload });
      await invalidateTimeline();
      setMsg('Milestone order updated.');
    } catch (error) {
      setErr(errorMessage(error, 'Could not reorder milestones.'));
    } finally {
      setBusyId(null);
    }
  };

  const handleDelete = async (id: number) => {
    setMsg(null);
    setErr(null);
    setBusyId(id);
    try {
      await deleteData(`/admin/company-timeline/${id}`);
      await invalidateTimeline();
      setConfirmDeleteId(null);
      setMsg('Milestone deleted.');
    } catch (error) {
      setErr(errorMessage(error, 'Could not delete milestone.'));
    } finally {
      setBusyId(null);
    }
  };

  const handleImportOfficial = async () => {
    setMsg(null);
    setErr(null);
    setBusyId('import');
    try {
      const payload = OFFICIAL_TIMELINE.map((entry, idx) => ({
        id: entry.id,
        year: entry.year,
        date_label: entry.date_label,
        category: entry.category,
        highlight: entry.highlight,
        title: entry.title,
        description: entry.description,
        image_url: '',
        order: idx + 1,
      }));
      await putData('/admin/company-timeline', { timeline: payload });
      await invalidateTimeline();
      setMsg('Imported the 7 official Arbiter milestones.');
    } catch (error) {
      setErr(errorMessage(error, 'Could not import official milestones.'));
    } finally {
      setBusyId(null);
    }
  };

  return (
    <section className="space-y-4 rounded-2xl border border-ink-100 bg-white p-3.5 shadow-soft sm:rounded-3xl sm:p-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="font-display text-lg font-bold sm:text-xl">Milestones &amp; Brand Journey</h2>
          <p className="mt-0.5 text-xs text-ink-500 sm:text-sm">
            Manage the interactive timeline chapters shown on the public About page.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Link
            to="/about"
            className="inline-flex h-9 items-center gap-1.5 rounded-full border border-ink-200 px-3.5 text-xs font-semibold text-ink-700 transition-colors hover:bg-ink-50"
          >
            Preview /about <ExternalLink className="size-3.5" aria-hidden />
          </Link>
          <Button size="sm" onClick={openCreateModal}>
            <Plus className="size-4" aria-hidden /> Add Milestone
          </Button>
        </div>
      </div>

      {msg && (
        <p role="status" className="flex items-center gap-1.5 rounded-xl border border-brand-green/25 bg-leaf-50 px-3 py-2 text-xs font-semibold text-brand-green-dark">
          <CheckCircle2 className="size-4 shrink-0" aria-hidden /> {msg}
        </p>
      )}
      {err && (
        <p role="alert" className="rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-xs font-medium text-red-700">
          {err}
        </p>
      )}

      {isLoading ? (
        <div className="space-y-2.5">
          <Skeleton className="h-20 rounded-2xl" />
          <Skeleton className="h-20 rounded-2xl" />
        </div>
      ) : items.length === 0 ? (
        <div className="rounded-2xl border border-brand-green/25 bg-leaf-50/70 p-4 sm:p-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="min-w-0">
              <p className="flex items-center gap-1.5 text-sm font-bold text-brand-black">
                <Sparkles className="size-4 text-brand-green-dark" aria-hidden />
                Using the 7 built-in official milestones
              </p>
              <p className="mt-1 text-xs text-ink-600">
                Your About page currently displays the July 2022 – April 2023 story from code. Import them here to edit, add photos, or append 2024–2026+ milestones.
              </p>
            </div>
            <Button
              size="sm"
              loading={busyId === 'import'}
              onClick={() => void handleImportOfficial()}
            >
              Import 7 Official Milestones
            </Button>
          </div>
        </div>
      ) : (
        <ul className="space-y-2.5">
          {items.map((entry, idx) => {
            const catMeta = entry.category
              ? MILESTONE_CATEGORY_META[entry.category as MilestoneCategory]
              : undefined;
            const thumb = assetUrl(entry.image_url);
            const busy = busyId === entry.id;
            return (
              <li
                key={entry.id}
                className="flex flex-col gap-3 rounded-2xl border border-ink-100 bg-ink-50/50 p-3 sm:flex-row sm:items-center sm:p-3.5"
              >
                <div className="flex min-w-0 flex-1 items-start gap-3">
                  <span className="flex size-8 shrink-0 items-center justify-center rounded-xl bg-white font-mono text-xs font-bold text-ink-600 ring-1 ring-ink-200 tabular-nums">
                    {idx + 1}
                  </span>
                  {thumb && (
                    <img
                      src={thumb}
                      alt={entry.title}
                      className="aspect-16/10 w-20 shrink-0 rounded-xl object-cover ring-1 ring-ink-200"
                    />
                  )}
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <Badge tone="green" className="px-2 py-0.5 text-[10px] tabular-nums">
                        {getDateLabel(entry)}
                      </Badge>
                      {catMeta && (
                        <span
                          className={cn(
                            'inline-flex items-center rounded-full px-2 py-0.5 text-[10px] font-semibold ring-1 ring-inset',
                            catMeta.badgeClass,
                          )}
                        >
                          {catMeta.label}
                        </span>
                      )}
                      {entry.highlight && (
                        <span className="inline-flex items-center rounded-full bg-white px-2 py-0.5 text-[10px] font-semibold text-ink-600 ring-1 ring-ink-200">
                          {entry.highlight}
                        </span>
                      )}
                    </div>
                    <p className="mt-1 truncate text-sm font-bold text-brand-black">{entry.title}</p>
                    <p className="mt-0.5 line-clamp-2 text-xs text-ink-500">{entry.description}</p>
                  </div>
                </div>

                <div className="flex shrink-0 items-center justify-end gap-1">
                  <button
                    type="button"
                    disabled={idx === 0 || busy}
                    aria-label={`Move ${entry.title} up`}
                    onClick={() => void handleMove(idx, -1)}
                    className="flex size-8 items-center justify-center rounded-lg border border-ink-200 bg-white text-ink-600 transition-colors hover:bg-ink-100 disabled:opacity-35"
                  >
                    <ArrowUp className="size-3.5" aria-hidden />
                  </button>
                  <button
                    type="button"
                    disabled={idx === items.length - 1 || busy}
                    aria-label={`Move ${entry.title} down`}
                    onClick={() => void handleMove(idx, 1)}
                    className="flex size-8 items-center justify-center rounded-lg border border-ink-200 bg-white text-ink-600 transition-colors hover:bg-ink-100 disabled:opacity-35"
                  >
                    <ArrowDown className="size-3.5" aria-hidden />
                  </button>
                  <button
                    type="button"
                    disabled={busy}
                    aria-label={`Edit ${entry.title}`}
                    onClick={() => openEditModal(entry)}
                    className="flex size-8 items-center justify-center rounded-lg border border-ink-200 bg-white text-brand-green-dark transition-colors hover:bg-leaf-50 disabled:opacity-40"
                  >
                    <Pencil className="size-3.5" aria-hidden />
                  </button>
                  {confirmDeleteId === entry.id ? (
                    <div className="flex items-center gap-1 pl-1">
                      <Button
                        size="sm"
                        loading={busy}
                        className="h-8 bg-red-600 px-2.5 text-xs text-white hover:bg-red-700"
                        onClick={() => void handleDelete(entry.id)}
                      >
                        Delete
                      </Button>
                      <Button
                        size="sm"
                        variant="outline"
                        className="h-8 px-2.5 text-xs"
                        onClick={() => setConfirmDeleteId(null)}
                      >
                        Cancel
                      </Button>
                    </div>
                  ) : (
                    <button
                      type="button"
                      disabled={busy}
                      aria-label={`Delete ${entry.title}`}
                      onClick={() => setConfirmDeleteId(entry.id)}
                      className="flex size-8 items-center justify-center rounded-lg border border-ink-200 bg-white text-ink-500 transition-colors hover:bg-red-50 hover:text-red-600 disabled:opacity-40"
                    >
                      <Trash2 className="size-3.5" aria-hidden />
                    </button>
                  )}
                </div>
              </li>
            );
          })}
        </ul>
      )}

      <Modal
        open={modalOpen}
        onClose={closeModal}
        title={editingEntry ? 'Edit Milestone' : 'Add Milestone'}
      >
        <form onSubmit={(e) => void handleSave(e)} className="space-y-4">
          {modalErr && (
            <p role="alert" className="rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-xs font-medium text-red-700">
              {modalErr}
            </p>
          )}

          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Year" required>
              {(p) => (
                <Input
                  {...p}
                  type="number"
                  min={1900}
                  max={2100}
                  required
                  value={form.year}
                  onChange={(e) => setForm((f) => ({ ...f, year: e.target.value }))}
                />
              )}
            </Field>
            <Field label="Date Label" hint="e.g. April 2023">
              {(p) => (
                <Input
                  {...p}
                  maxLength={40}
                  placeholder="April 2023"
                  value={form.date_label}
                  onChange={(e) => setForm((f) => ({ ...f, date_label: e.target.value }))}
                />
              )}
            </Field>
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Category">
              {(p) => (
                <select
                  {...p}
                  value={form.category}
                  onChange={(e) =>
                    setForm((f) => ({ ...f, category: e.target.value as MilestoneCategory | '' }))
                  }
                  className="h-11 w-full rounded-xl border border-ink-200 bg-white px-3 text-sm text-brand-black focus:border-brand-green-dark focus:outline-none"
                >
                  <option value="">None</option>
                  {CATEGORY_OPTIONS.map(([key, meta]) => (
                    <option key={key} value={key}>
                      {meta.label}
                    </option>
                  ))}
                </select>
              )}
            </Field>
            <Field label="Highlight Chip" hint="Short accent, e.g. 7-Hr Cold Drip">
              {(p) => (
                <Input
                  {...p}
                  maxLength={60}
                  placeholder="7-Hr Cold Drip"
                  value={form.highlight}
                  onChange={(e) => setForm((f) => ({ ...f, highlight: e.target.value }))}
                />
              )}
            </Field>
          </div>

          <Field label="Title" required>
            {(p) => (
              <Input
                {...p}
                maxLength={120}
                required
                placeholder="Official Grand Opening in BB2, Bongabong"
                value={form.title}
                onChange={(e) => setForm((f) => ({ ...f, title: e.target.value }))}
              />
            )}
          </Field>

          <Field label="Description" required hint={`${form.description.length}/600`}>
            {(p) => (
              <Textarea
                {...p}
                rows={4}
                maxLength={600}
                required
                placeholder="Tell the story of this chapter..."
                value={form.description}
                onChange={(e) => setForm((f) => ({ ...f, description: e.target.value }))}
              />
            )}
          </Field>

          <div className="space-y-2">
            <p className="text-sm font-medium text-brand-black">Photo (optional)</p>
            <input
              ref={fileInputRef}
              type="file"
              accept="image/jpeg,image/png,image/webp"
              onChange={handleFilePicked}
              className="hidden"
            />
            {previewUrl ? (
              <div className="space-y-2">
                <div className="relative overflow-hidden rounded-2xl border border-ink-200 bg-ink-50">
                  <img
                    src={previewUrl}
                    alt="Milestone preview"
                    className="aspect-16/10 w-full object-cover"
                  />
                  <button
                    type="button"
                    onClick={handleClearImage}
                    aria-label="Remove photo"
                    className="absolute top-2 right-2 flex size-8 items-center justify-center rounded-full bg-brand-black/75 text-white transition-colors hover:bg-brand-black"
                  >
                    <X className="size-4" aria-hidden />
                  </button>
                </div>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={() => fileInputRef.current?.click()}
                >
                  <ImagePlus className="size-4" aria-hidden /> Replace Photo
                </Button>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="flex w-full items-center justify-center gap-2 rounded-2xl border border-dashed border-ink-300 bg-ink-50/60 px-4 py-5 text-sm font-medium text-ink-600 transition-colors hover:border-brand-green hover:bg-leaf-50/50 hover:text-brand-green-dark"
              >
                <ImagePlus className="size-4" aria-hidden /> Upload &amp; Crop Milestone Photo
              </button>
            )}
          </div>

          <div className="flex flex-wrap justify-end gap-2 border-t border-ink-100 pt-4">
            <Button type="button" variant="outline" onClick={closeModal} disabled={saving}>
              Cancel
            </Button>
            <Button type="submit" loading={saving}>
              {editingEntry ? 'Save Changes' : 'Add Milestone'}
            </Button>
          </div>
        </form>
      </Modal>

      <ImageCropModal
        open={cropOpen}
        sourceUrl={cropSourceUrl}
        sourceFileName={cropFileName}
        allowUseOriginal
        onCancel={() => {
          setCropOpen(false);
          if (cropSourceUrl && cropSourceUrl.startsWith('blob:')) URL.revokeObjectURL(cropSourceUrl);
          setCropSourceUrl(null);
          setPendingRawFile(null);
          if (fileInputRef.current) fileInputRef.current.value = '';
        }}
        onApply={(cropped) => applyCroppedFile(cropped)}
        onUseOriginal={handleUseOriginal}
      />
    </section>
  );
}
