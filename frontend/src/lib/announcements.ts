import type { Announcement } from '@/types/api';

export type AnnouncementCategory = Announcement['category'];
export type AnnouncementLifecycleStatus = 'published' | 'draft' | 'expired';

export interface AnnouncementCategoryMeta {
  label: string;
  badgeClass: string;
  accentBarClass: string;
  iconBgClass: string;
}

export const ANNOUNCEMENT_CATEGORY_META: Record<AnnouncementCategory, AnnouncementCategoryMeta> = {
  promo: {
    label: 'Promo',
    badgeClass: 'bg-amber-50 text-amber-800 ring-amber-200',
    accentBarClass: 'bg-amber-400',
    iconBgClass: 'bg-amber-50 text-amber-700 ring-1 ring-amber-200/80',
  },
  event: {
    label: 'Event',
    badgeClass: 'bg-sky-50 text-sky-800 ring-sky-200',
    accentBarClass: 'bg-sky-500',
    iconBgClass: 'bg-sky-50 text-sky-700 ring-1 ring-sky-200/80',
  },
  news: {
    label: 'News',
    badgeClass: 'bg-leaf-50 text-brand-green-dark ring-brand-green/25',
    accentBarClass: 'bg-brand-green',
    iconBgClass: 'bg-leaf-50 text-brand-green-dark ring-1 ring-brand-green/20',
  },
  update: {
    label: 'Update',
    badgeClass: 'bg-ink-100 text-ink-700 ring-ink-200',
    accentBarClass: 'bg-ink-300',
    iconBgClass: 'bg-ink-100 text-ink-600 ring-1 ring-ink-200/80',
  },
};

export function isAnnouncementExpired(item: Pick<Announcement, 'expires_at'>): boolean {
  if (!item.expires_at) return false;
  const ts = Date.parse(item.expires_at);
  return Number.isFinite(ts) && ts <= Date.now();
}

export function getAnnouncementStatus(
  item: Pick<Announcement, 'is_published' | 'expires_at'>,
): AnnouncementLifecycleStatus {
  if (item.is_published === false) return 'draft';
  if (isAnnouncementExpired(item)) return 'expired';
  return 'published';
}

export function toDateTimeLocalInput(iso?: string | null): string {
  if (!iso) return '';
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '';
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

export function announcementPermalink(id: number): string {
  return `/news?post=${id}`;
}
