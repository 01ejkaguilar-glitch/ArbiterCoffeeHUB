/**
 * Normalizes a scanned QR / barcode payload into a loyalty lookup value
 * (card number or email) expected by `/barista/pos/loyalty/lookup`.
 *
 * Arbiter's Loyalty QR Pass encodes the plain `card_number`, and this helper
 * also handles accidental whitespace, JSON wrappers, URL query params, or
 * simple prefixes (e.g. `arbiter:ARB-...`, `loyalty:ARB-...`).
 */
export function extractLoyaltyScanValue(raw: string): string {
  const cleaned = raw.replace(/[\u200B-\u200D\uFEFF\u0000-\u001F\u007F]/g, '').trim();
  if (!cleaned) return '';

  // JSON payload wrapper
  if (cleaned.startsWith('{') && cleaned.endsWith('}')) {
    try {
      const parsed = JSON.parse(cleaned) as Record<string, unknown>;
      for (const key of ['card_number', 'cardNumber', 'card', 'code', 'email']) {
        const value = parsed[key];
        if (typeof value === 'string' && value.trim()) {
          return value.trim();
        }
      }
    } catch {
      // Fall through to plain string handling
    }
  }

  // URL payload with query param
  if (/^https?:\/\//i.test(cleaned)) {
    try {
      const url = new URL(cleaned);
      for (const param of ['card', 'card_number', 'code', 'q']) {
        const value = url.searchParams.get(param);
        if (value && value.trim()) {
          return value.trim();
        }
      }
    } catch {
      // Fall through
    }
  }

  // Simple scheme-like prefix (e.g. arbiter:ARB-..., loyalty:ARB-...)
  const prefixMatch = cleaned.match(/^(?:arbiter|loyalty):(.+)$/i);
  if (prefixMatch?.[1]) {
    return prefixMatch[1].trim();
  }

  return cleaned;
}
