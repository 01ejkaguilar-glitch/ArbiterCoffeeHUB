import { describe, expect, it } from 'vitest';
import { extractLoyaltyScanValue } from './qrScanner';

describe('extractLoyaltyScanValue', () => {
  it('returns plain loyalty card numbers unchanged', () => {
    expect(extractLoyaltyScanValue('ARB-2026-000123')).toBe('ARB-2026-000123');
  });

  it('trims whitespace, newlines, and zero-width characters', () => {
    expect(extractLoyaltyScanValue(' \u200B ARB-2026-000123 \r\n\t ')).toBe('ARB-2026-000123');
  });

  it('extracts card number or email from JSON QR payloads', () => {
    expect(extractLoyaltyScanValue('{"card_number":"ARB-100"}')).toBe('ARB-100');
    expect(extractLoyaltyScanValue('{"cardNumber":"ARB-101"}')).toBe('ARB-101');
    expect(extractLoyaltyScanValue('{"email":"guest@example.com"}')).toBe('guest@example.com');
  });

  it('extracts value from URL query parameters', () => {
    expect(extractLoyaltyScanValue('https://arbitercoffeeshop.com/rewards?card=ARB-200')).toBe('ARB-200');
    expect(extractLoyaltyScanValue('https://arbitercoffeeshop.com/lookup?card_number=ARB-201')).toBe('ARB-201');
  });

  it('strips arbiter: and loyalty: prefixes', () => {
    expect(extractLoyaltyScanValue('arbiter:ARB-300')).toBe('ARB-300');
    expect(extractLoyaltyScanValue('loyalty:ARB-301')).toBe('ARB-301');
  });

  it('returns empty string for blank or control-only input', () => {
    expect(extractLoyaltyScanValue('')).toBe('');
    expect(extractLoyaltyScanValue('   \uFEFF\n  ')).toBe('');
  });
});
