import { BARISTA_CAREER, COMPANY_GUIDE_RULES, QUICK_SHIFT_REMINDERS } from '@/data/brandStory';
import type { CompanyGuideData } from '@/types/api';

export const DEFAULT_COMPANY_GUIDE: CompanyGuideData = {
  quick_reminders: QUICK_SHIFT_REMINDERS.map((r) => ({ label: r.label, text: r.text })),
  sop_rules: COMPANY_GUIDE_RULES.map((rule) => ({
    num: rule.num,
    title: rule.title,
    points: [...rule.points],
  })),
  role_handbook: {
    title: BARISTA_CAREER.title,
    location: BARISTA_CAREER.location,
    summary: BARISTA_CAREER.summary,
    responsibilities: [...BARISTA_CAREER.responsibilities],
    requirements: [...BARISTA_CAREER.requirements],
  },
  updated_at: null,
};

export interface FilteredCompanyGuide {
  quick_reminders: CompanyGuideData['quick_reminders'];
  sop_rules: CompanyGuideData['sop_rules'];
  responsibilities: string[];
  requirements: string[];
  totalMatches: number;
  hasQuery: boolean;
}

export function filterCompanyGuide(
  guide: CompanyGuideData,
  rawQuery: string,
): FilteredCompanyGuide {
  const q = rawQuery.trim().toLowerCase();

  if (!q) {
    return {
      quick_reminders: guide.quick_reminders,
      sop_rules: guide.sop_rules,
      responsibilities: guide.role_handbook.responsibilities,
      requirements: guide.role_handbook.requirements,
      totalMatches:
        guide.quick_reminders.length +
        guide.sop_rules.length +
        guide.role_handbook.responsibilities.length +
        guide.role_handbook.requirements.length,
      hasQuery: false,
    };
  }

  const quick_reminders = guide.quick_reminders.filter(
    (r) => r.label.toLowerCase().includes(q) || r.text.toLowerCase().includes(q),
  );

  const sop_rules = guide.sop_rules.reduce<CompanyGuideData['sop_rules']>((acc, rule) => {
    const titleMatches = rule.title.toLowerCase().includes(q) || `rule ${rule.num}`.includes(q);
    if (titleMatches) {
      acc.push(rule);
      return acc;
    }
    const matchingPoints = rule.points.filter((pt) => pt.toLowerCase().includes(q));
    if (matchingPoints.length > 0) {
      acc.push({ ...rule, points: matchingPoints });
    }
    return acc;
  }, []);

  const responsibilities = guide.role_handbook.responsibilities.filter((item) =>
    item.toLowerCase().includes(q),
  );
  const requirements = guide.role_handbook.requirements.filter((item) =>
    item.toLowerCase().includes(q),
  );

  return {
    quick_reminders,
    sop_rules,
    responsibilities,
    requirements,
    totalMatches:
      quick_reminders.length +
      sop_rules.length +
      responsibilities.length +
      requirements.length,
    hasQuery: true,
  };
}
