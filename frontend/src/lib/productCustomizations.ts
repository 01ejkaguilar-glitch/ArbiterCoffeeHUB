import { extractComboDetails } from '@/lib/comboSet';

export interface ProductSizeOption {
  label: string;
  price: number;
}

export interface ProductAddOnOption {
  label: string;
  price_delta: number;
}

export interface ParsedProductOptions {
  size: ProductSizeOption[];
  add_ons: ProductAddOnOption[];
  temperature: string[];
  style: string[];
}

export interface SelectedProductModifiers {
  size: string | null;
  size_price: number | null;
  add_ons: ProductAddOnOption[];
  temperature: string | null;
  style: string | null;
}

export function parseProductOptions(raw: unknown): ParsedProductOptions {
  let obj: unknown = raw;
  if (typeof obj === 'string') {
    const trimmed = obj.trim();
    if (!trimmed) {
      return { size: [], add_ons: [], temperature: [], style: [] };
    }
    try {
      obj = JSON.parse(trimmed);
    } catch {
      return { size: [], add_ons: [], temperature: [], style: [] };
    }
  }

  if (!obj || typeof obj !== 'object' || Array.isArray(obj)) {
    return { size: [], add_ons: [], temperature: [], style: [] };
  }

  const record = obj as Record<string, unknown>;

  const size: ProductSizeOption[] = Array.isArray(record.size)
    ? record.size
        .filter((item): item is Record<string, unknown> => Boolean(item && typeof item === 'object'))
        .map((item) => ({
          label: String(item.label ?? '').trim(),
          price: Number(item.price),
        }))
        .filter((item) => item.label !== '' && Number.isFinite(item.price) && item.price >= 0)
    : [];

  const add_ons: ProductAddOnOption[] = Array.isArray(record.add_ons)
    ? record.add_ons
        .filter((item): item is Record<string, unknown> => Boolean(item && typeof item === 'object'))
        .map((item) => ({
          label: String(item.label ?? '').trim(),
          price_delta: Number(item.price_delta ?? item.price),
        }))
        .filter((item) => item.label !== '' && Number.isFinite(item.price_delta) && item.price_delta >= 0)
    : [];

  const cleanList = (val: unknown): string[] => {
    if (!Array.isArray(val)) return [];
    const seen = new Set<string>();
    const out: string[] = [];
    for (const entry of val) {
      if (typeof entry !== 'string') continue;
      const trimmed = entry.trim();
      const lower = trimmed.toLowerCase();
      if (!trimmed || seen.has(lower)) continue;
      seen.add(lower);
      out.push(trimmed);
    }
    return out;
  };

  return {
    size,
    add_ons,
    temperature: cleanList(record.temperature),
    style: cleanList(record.style),
  };
}

export function hasProductOptions(product?: { customization_options?: unknown } | null): boolean {
  if (!product) return false;
  const parsed = parseProductOptions(product.customization_options);
  return (
    parsed.size.length > 0 ||
    parsed.add_ons.length > 0 ||
    parsed.temperature.length > 0 ||
    parsed.style.length > 0
  );
}

export function summarizeProductOptionsConfig(raw: unknown): string | null {
  const parsed = parseProductOptions(raw);
  const parts: string[] = [];
  if (parsed.size.length > 0) parts.push(`${parsed.size.length} size${parsed.size.length === 1 ? '' : 's'}`);
  if (parsed.add_ons.length > 0) parts.push(`${parsed.add_ons.length} add-on${parsed.add_ons.length === 1 ? '' : 's'}`);
  if (parsed.temperature.length > 0) parts.push(`${parsed.temperature.length} temp`);
  if (parsed.style.length > 0) parts.push(`${parsed.style.length} style${parsed.style.length === 1 ? '' : 's'}`);
  return parts.length > 0 ? parts.join(' · ') : null;
}

export function pickDefaultSizeOption(
  sizes: ProductSizeOption[],
  basePrice: number | string,
): ProductSizeOption | null {
  if (sizes.length === 0) return null;
  const target = Number(basePrice) || 0;
  return sizes.find((s) => Math.abs(s.price - target) < 0.01) ?? sizes[0];
}

export function extractSelectedModifiers(customizations: unknown): SelectedProductModifiers {
  if (!customizations || typeof customizations !== 'object' || Array.isArray(customizations)) {
    return { size: null, size_price: null, add_ons: [], temperature: null, style: null };
  }
  const raw = customizations as Record<string, unknown>;
  const addOns: ProductAddOnOption[] = Array.isArray(raw.add_ons)
    ? raw.add_ons
        .map((entry) => {
          if (typeof entry === 'string') {
            return { label: entry.trim(), price_delta: 0 };
          }
          if (entry && typeof entry === 'object') {
            const obj = entry as Record<string, unknown>;
            return {
              label: String(obj.label ?? '').trim(),
              price_delta: Number.isFinite(Number(obj.price_delta)) ? Number(obj.price_delta) : 0,
            };
          }
          return null;
        })
        .filter((x): x is ProductAddOnOption => Boolean(x && x.label !== ''))
    : [];

  return {
    size: typeof raw.size === 'string' && raw.size.trim() ? raw.size.trim() : null,
    size_price: Number.isFinite(Number(raw.size_price)) ? Number(raw.size_price) : null,
    add_ons: addOns,
    temperature: typeof raw.temperature === 'string' && raw.temperature.trim() ? raw.temperature.trim() : null,
    style: typeof raw.style === 'string' && raw.style.trim() ? raw.style.trim() : null,
  };
}

/**
 * Returns compact pill strings for non-combo modifiers (size, temp, style, add-ons).
 */
export function formatModifierChips(customizations: unknown): string[] {
  const mods = extractSelectedModifiers(customizations);
  const chips: string[] = [];
  if (mods.size) chips.push(mods.size);
  if (mods.temperature) chips.push(mods.temperature);
  if (mods.style) chips.push(mods.style);
  for (const addon of mods.add_ons) {
    chips.push(`+ ${addon.label}`);
  }
  return chips;
}

export function stripComboKeys(customizations: unknown): Record<string, unknown> {
  if (!customizations || typeof customizations !== 'object' || Array.isArray(customizations)) {
    return {};
  }
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(customizations as Record<string, unknown>)) {
    if (!k.startsWith('combo_')) {
      out[k] = v;
    }
  }
  return out;
}

export function computeCustomizedUnitPrice(
  product: { price: number | string },
  customizations?: unknown,
): number {
  const mods = extractSelectedModifiers(customizations);
  const base = mods.size && mods.size_price !== null ? mods.size_price : Number(product.price) || 0;
  const addOnSum = mods.add_ons.reduce((sum, a) => sum + (Number.isFinite(a.price_delta) ? a.price_delta : 0), 0);
  const combo = extractComboDetails(customizations);
  return Math.round((base + addOnSum + (combo ? combo.price : 0)) * 100) / 100;
}

export function buildItemLineKey(productId: number, customizations?: unknown): string {
  const mods = extractSelectedModifiers(customizations);
  const combo = extractComboDetails(customizations);
  const parts: string[] = [String(productId)];

  if (mods.size) parts.push(`sz:${mods.size.toLowerCase()}`);
  if (mods.temperature) parts.push(`tmp:${mods.temperature.toLowerCase()}`);
  if (mods.style) parts.push(`sty:${mods.style.toLowerCase()}`);
  if (mods.add_ons.length > 0) {
    const labels = mods.add_ons.map((a) => a.label.toLowerCase()).sort();
    parts.push(`ao:${labels.join(',')}`);
  }
  if (combo) parts.push(`combo:${combo.drinkId}`);

  return parts.length === 1 ? `${productId}:plain` : parts.join('|');
}

export interface ComplimentaryItemDetails {
  isComplimentary: boolean;
  source: 'arbiter_pass_perk' | 'birthday_drink' | string;
  label: string;
  claimCode: string | null;
  originalPrice: number;
}

export function extractComplimentaryDetails(customizations: unknown): ComplimentaryItemDetails | null {
  if (!customizations || typeof customizations !== 'object' || Array.isArray(customizations)) {
    return null;
  }
  const raw = customizations as Record<string, unknown>;
  if (!raw.is_complimentary) return null;

  return {
    isComplimentary: true,
    source: typeof raw.comp_source === 'string' ? raw.comp_source : 'arbiter_pass_perk',
    label: typeof raw.comp_label === 'string' && raw.comp_label.trim() ? raw.comp_label.trim() : 'Complimentary Perk',
    claimCode: typeof raw.comp_claim_code === 'string' && raw.comp_claim_code.trim() ? raw.comp_claim_code.trim() : null,
    originalPrice: Number.isFinite(Number(raw.comp_original_price)) ? Number(raw.comp_original_price) : 0,
  };
}
