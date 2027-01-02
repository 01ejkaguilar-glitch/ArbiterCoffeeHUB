import { describe, expect, it } from 'vitest';
import {
  formatPassExpiryMmYyyy,
  getArbiterPassRenderKey,
  splitMemberName,
} from '@/lib/arbiterPassPrint';

describe('splitMemberName', () => {
  it('handles empty strings with MEMBER fallback', () => {
    expect(splitMemberName('')).toEqual({ firstLine: 'MEMBER', lastLine: null });
    expect(splitMemberName('   ')).toEqual({ firstLine: 'MEMBER', lastLine: null });
  });

  it('keeps single-word names on one line', () => {
    expect(splitMemberName('madonna')).toEqual({ firstLine: 'MADONNA', lastLine: null });
  });

  it('splits standard two-word names across two lines', () => {
    expect(splitMemberName('Juan Cruz')).toEqual({ firstLine: 'JUAN', lastLine: 'CRUZ' });
  });

  it('keeps multi-word first names together and puts last name on bottom line', () => {
    expect(splitMemberName('Eil John Kerby Aguilar')).toEqual({
      firstLine: 'EIL JOHN KERBY',
      lastLine: 'AGUILAR',
    });
  });

  it('keeps common suffixes together with the last name', () => {
    expect(splitMemberName('Juan Dela Cruz Jr.')).toEqual({
      firstLine: 'JUAN DELA',
      lastLine: 'CRUZ JR.',
    });
    expect(splitMemberName('Jose Rizal III')).toEqual({
      firstLine: 'JOSE',
      lastLine: 'RIZAL III',
    });
  });
});

describe('formatPassExpiryMmYyyy', () => {
  it('formats a valid ISO date as MM/YYYY in Asia/Manila', () => {
    // 2027-12-31T16:30:00Z is 2028-01-01 00:30 in Asia/Manila
    expect(formatPassExpiryMmYyyy('2027-12-31T16:30:00Z')).toBe('01/2028');
    expect(formatPassExpiryMmYyyy('2028-06-15T00:00:00Z')).toBe('06/2028');
  });

  it('falls back to a valid MM/YYYY string for null or invalid input', () => {
    expect(formatPassExpiryMmYyyy(null)).toMatch(/^\d{2}\/\d{4}$/);
    expect(formatPassExpiryMmYyyy('not-a-date')).toMatch(/^\d{2}\/\d{4}$/);
  });
});

describe('getArbiterPassRenderKey', () => {
  const basePass = {
    pass_number: 'ARB-PASS-CN9VFKWZ',
    card_number: 'ARB 2026 1231 0001',
    member_name: 'Eil John Kerby Aguilar',
    expires_at: '2028-12-15T00:00:00Z',
  };

  it('normalizes whitespace and casing for equivalent inputs', () => {
    const k1 = getArbiterPassRenderKey(basePass, 'back');
    const k2 = getArbiterPassRenderKey(
      {
        pass_number: '  arb-pass-cn9vfkwz ',
        card_number: ' arb 2026 1231 0001 ',
        member_name: '  eil   john kerby aguilar ',
        expires_at: '2028-12-01T12:00:00Z',
      },
      'back',
    );
    expect(k1).toBe(k2);
  });

  it('changes when side, pass_number, card_number, member_name, or formatted expiry changes', () => {
    const base = getArbiterPassRenderKey(basePass, 'front');
    expect(getArbiterPassRenderKey(basePass, 'back')).not.toBe(base);
    expect(getArbiterPassRenderKey({ ...basePass, pass_number: 'ARB-PASS-OTHER' }, 'front')).not.toBe(base);
    expect(getArbiterPassRenderKey({ ...basePass, card_number: 'ARB 2026 1231 0002' }, 'front')).not.toBe(base);
    expect(getArbiterPassRenderKey({ ...basePass, card_number: null }, 'front')).not.toBe(base);
    expect(getArbiterPassRenderKey({ ...basePass, member_name: 'Maria Clara' }, 'front')).not.toBe(base);
    expect(getArbiterPassRenderKey({ ...basePass, expires_at: '2029-01-15T00:00:00Z' }, 'front')).not.toBe(base);
  });
});
