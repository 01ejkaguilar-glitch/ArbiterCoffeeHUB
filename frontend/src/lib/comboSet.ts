import type { Product } from '@/types/api';

export interface ComboSetDrinkOption {
  id: number;
  name: string;
  category_id: number;
  category_name?: string | null;
}

export interface ComboSetPublicConfig {
  enabled: boolean;
  addon_price: number;
  included_soup: string;
  drink_size_label: string;
  eligible_category_ids: number[];
  eligible_category_names: string[];
  drink_category_ids: number[];
  drink_category_names: string[];
  drink_options: ComboSetDrinkOption[];
}

export interface ComboDetails {
  isCombo: true;
  price: number;
  soup: string;
  drinkId: number;
  drinkName: string;
  drinkSize: string;
}

export const DEFAULT_COMBO_SET_CONFIG: ComboSetPublicConfig = {
  enabled: true,
  addon_price: 145,
  included_soup: 'Miso Soup',
  drink_size_label: '12oz',
  eligible_category_ids: [],
  eligible_category_names: ['Japanese Rice Bowls', 'Japanese Noodles'],
  drink_category_ids: [],
  drink_category_names: ['Global Signature Beverages', 'Signature Beverages'],
  drink_options: [],
};

export function isStandaloneComboDummy(product: { name?: string | null }): boolean {
  return /^combo\s*set\s*add[-\s]?on$/i.test((product.name ?? '').trim());
}

export function isComboEligibleProduct(
  product: { category_id?: number | null; category?: { id?: number; name?: string } | null; category_name?: string | null },
  cfg: ComboSetPublicConfig,
): boolean {
  if (!cfg.enabled || cfg.drink_options.length === 0) return false;
  if (product.category_id && cfg.eligible_category_ids.includes(Number(product.category_id))) {
    return true;
  }
  const catName = (product.category?.name ?? product.category_name ?? '').trim().toLowerCase();
  if (!catName) return false;
  return cfg.eligible_category_names.some((n) => n.trim().toLowerCase() === catName);
}

export function extractComboDetails(customizations: unknown): ComboDetails | null {
  if (!customizations || typeof customizations !== 'object') return null;
  const raw = customizations as Record<string, unknown>;
  if (!raw.combo_set) return null;
  const drinkName = typeof raw.combo_drink_name === 'string' ? raw.combo_drink_name.trim() : '';
  if (!drinkName) return null;

  return {
    isCombo: true,
    price: Number.isFinite(Number(raw.combo_price)) ? Number(raw.combo_price) : 145,
    soup: typeof raw.combo_soup === 'string' && raw.combo_soup.trim() ? raw.combo_soup.trim() : 'Miso Soup',
    drinkId: Number.isFinite(Number(raw.combo_drink_id)) ? Number(raw.combo_drink_id) : 0,
    drinkName,
    drinkSize: typeof raw.combo_drink_size === 'string' && raw.combo_drink_size.trim() ? raw.combo_drink_size.trim() : '12oz',
  };
}

export function buildComboCustomization(
  cfg: ComboSetPublicConfig,
  drink: ComboSetDrinkOption,
  specialInstructions?: string | null,
): Record<string, unknown> {
  const note = specialInstructions?.trim();
  return {
    combo_set: true,
    combo_price: cfg.addon_price,
    combo_soup: cfg.included_soup,
    combo_drink_id: drink.id,
    combo_drink_name: drink.name,
    combo_drink_size: cfg.drink_size_label,
    ...(note ? { special_instructions: note } : {}),
  };
}

export function comboLineKey(productId: number, customizations?: unknown): string {
  const combo = extractComboDetails(customizations);
  return combo ? `${productId}:combo:${combo.drinkId}` : `${productId}:alacarte`;
}

export function formatComboBadgeText(details: ComboDetails): string {
  return `${details.soup} + ${details.drinkSize} ${details.drinkName}`;
}

export function computeGuestUnitPrice(product: Product, customizations?: unknown): number {
  const base = Number(product.price) || 0;
  const combo = extractComboDetails(customizations);
  return Math.round((base + (combo ? combo.price : 0)) * 100) / 100;
}
