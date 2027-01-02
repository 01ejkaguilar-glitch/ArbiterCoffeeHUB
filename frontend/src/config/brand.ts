/**
 * Arbiter Coffee Shop brand constants.
 *
 * These are fallbacks: the live values come from the API
 * (`/settings/contact-info`, `/settings/operating-hours`) so admins can edit
 * them in System Settings without a redeploy.
 */

import { DEFAULT_COMBO_SET_CONFIG, type ComboSetPublicConfig } from '@/lib/comboSet';

export const BRAND_COLORS = {
  black: '#1A1A1A',
  greenDark: '#006837',
  green: '#009245',
  white: '#FFFFFF',
} as const;

export const SITE = {
  name: 'Arbiter Coffee Shop',
  shortName: 'Arbiter Coffee',
  tagline: 'Be an Arbiter of Coffee.',
  established: 2023,
  url: (import.meta.env.VITE_SITE_URL || 'https://arbitercoffeeshop.com').replace(/\/$/, ''),
  timezone: 'Asia/Manila',
} as const;

export type DayKey =
  | 'monday'
  | 'tuesday'
  | 'wednesday'
  | 'thursday'
  | 'friday'
  | 'saturday'
  | 'sunday';

export interface DayHours {
  open: string; // "HH:mm" 24h
  close: string; // "HH:mm" 24h
  is_open: boolean;
}

export interface TemporaryScheduleOverride {
  id: string;
  label: string;
  start_date: string; // "YYYY-MM-DD" in Asia/Manila
  end_date: string; // "YYYY-MM-DD" in Asia/Manila
  is_open: boolean;
  open: string; // "HH:mm"
  close: string; // "HH:mm"
  note?: string | null;
}

export type OperatingHours = Record<DayKey, DayHours> & {
  temporary_schedules?: TemporaryScheduleOverride[];
};

export interface ContactInfo {
  phone: string;
  email: string;
  address: {
    street: string;
    city: string;
    province: string;
    postal_code: string;
    country: string;
  };
  social_media: {
    facebook?: string;
    instagram?: string;
    tiktok?: string;
    [key: string]: string | undefined;
  };
  map_coordinates: { latitude: number; longitude: number };
  delivery_fee?: number;
  gcash_number?: string;
  gcash_account_name?: string;
  arbiter_pass?: {
    spend_threshold: number;
    membership_fee?: number;
    renewal_fee?: number;
    reissue_fee?: number;
    discount_percent: number;
    validity_months: number;
    apply_discount_on_delivery?: boolean;
  };
  combo_set?: ComboSetPublicConfig;
}

const OPEN: DayHours = { open: '09:00', close: '21:00', is_open: true };

export const DEFAULT_HOURS: OperatingHours = {
  monday: { open: '00:00', close: '00:00', is_open: false },
  tuesday: OPEN,
  wednesday: OPEN,
  thursday: OPEN,
  friday: OPEN,
  saturday: OPEN,
  sunday: OPEN,
};

export const DEFAULT_CONTACT: ContactInfo = {
  phone: '0977 278 8903',
  email: 'arbitercoffee.ph@gmail.com',
  address: {
    street: 'Behind House, 146 Bagong Bayan 2',
    city: 'Bongabong',
    province: 'Oriental Mindoro',
    postal_code: '5211',
    country: 'Philippines',
  },
  social_media: {
    facebook: 'https://www.facebook.com/profile.php?id=100085413528378',
    instagram: 'https://instagram.com/arbitercoffee.ph',
    tiktok: 'https://tiktok.com/@arbitercoffee.ph',
  },
  map_coordinates: { latitude: 12.751724280270828, longitude: 121.48253475276138 },
  delivery_fee: 50,
  gcash_number: '0977 278 8903',
  gcash_account_name: 'Cyril Fregian Eson',
  arbiter_pass: {
    spend_threshold: 5000,
    membership_fee: 300,
    renewal_fee: 300,
    reissue_fee: 0,
    discount_percent: 5,
    validity_months: 12,
    apply_discount_on_delivery: true,
  },
  combo_set: DEFAULT_COMBO_SET_CONFIG,
};

export const GCASH_ACCOUNT_NAME = 'Cyril Fregian Eson';

export const DAY_ORDER: DayKey[] = [
  'monday',
  'tuesday',
  'wednesday',
  'thursday',
  'friday',
  'saturday',
  'sunday',
];

/** "0977 278 8903" -> "+639772788903" */
export function toTelHref(phone: string): string {
  const digits = phone.replace(/\D/g, '');
  const intl = digits.startsWith('0') ? `63${digits.slice(1)}` : digits;
  return `tel:+${intl}`;
}

export function formatAddress(a: ContactInfo['address']): string {
  return `${a.street}, ${a.city}, ${a.postal_code} ${a.province}`;
}

export function mapsDirectionsUrl({ latitude, longitude }: ContactInfo['map_coordinates']): string {
  return `https://www.google.com/maps/dir/?api=1&destination=${latitude},${longitude}`;
}

export function mapsEmbedUrl({ latitude, longitude }: ContactInfo['map_coordinates']): string {
  return `https://maps.google.com/maps?q=${latitude},${longitude}&z=17&output=embed`;
}

/** Normalises "instagram.com/x" to "https://instagram.com/x". */
export function ensureUrl(url?: string): string | undefined {
  if (!url) return undefined;
  return /^https?:\/\//i.test(url) ? url : `https://${url}`;
}
