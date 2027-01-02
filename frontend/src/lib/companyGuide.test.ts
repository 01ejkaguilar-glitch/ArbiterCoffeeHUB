import { describe, expect, it } from 'vitest';
import { DEFAULT_COMPANY_GUIDE, filterCompanyGuide } from './companyGuide';

describe('filterCompanyGuide', () => {
  it('returns the full guide when query is blank', () => {
    const result = filterCompanyGuide(DEFAULT_COMPANY_GUIDE, '   ');
    expect(result.hasQuery).toBe(false);
    expect(result.quick_reminders).toHaveLength(DEFAULT_COMPANY_GUIDE.quick_reminders.length);
    expect(result.sop_rules).toHaveLength(DEFAULT_COMPANY_GUIDE.sop_rules.length);
    expect(result.totalMatches).toBeGreaterThan(0);
  });

  it('filters reminders and SOP bullet points case-insensitively', () => {
    const result = filterCompanyGuide(DEFAULT_COMPANY_GUIDE, 'milk');
    expect(result.hasQuery).toBe(true);
    expect(result.quick_reminders.some((r) => r.label === 'Homemade Milk')).toBe(true);
    expect(result.sop_rules).toHaveLength(1);
    expect(result.sop_rules[0].num).toBe(8);
    expect(result.sop_rules[0].points.every((pt) => pt.toLowerCase().includes('milk'))).toBe(true);
  });

  it('keeps all points when the SOP rule title matches', () => {
    const result = filterCompanyGuide(DEFAULT_COMPANY_GUIDE, 'confidentiality');
    expect(result.sop_rules).toHaveLength(1);
    expect(result.sop_rules[0].title).toBe('Confidentiality');
    expect(result.sop_rules[0].points).toHaveLength(1);
  });

  it('returns zero matches for an unknown keyword', () => {
    const result = filterCompanyGuide(DEFAULT_COMPANY_GUIDE, 'zzzznotarule999');
    expect(result.hasQuery).toBe(true);
    expect(result.totalMatches).toBe(0);
    expect(result.quick_reminders).toHaveLength(0);
    expect(result.sop_rules).toHaveLength(0);
    expect(result.responsibilities).toHaveLength(0);
    expect(result.requirements).toHaveLength(0);
  });
});
