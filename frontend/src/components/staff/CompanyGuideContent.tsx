import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  AlertTriangle,
  ArrowRight,
  BookOpen,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Search,
  Settings,
  X,
} from 'lucide-react';
import { BaristaSensoryReference } from '@/components/flavor-wheel/BaristaSensoryReference';
import { ScrollStrip } from '@/components/ui/ScrollStrip';
import { useAuth } from '@/context/AuthContext';
import { ADMIN_ROLES, canAccessFeature } from '@/lib/auth';
import { DEFAULT_COMPANY_GUIDE, filterCompanyGuide } from '@/lib/companyGuide';
import { useCompanyGuide } from '@/lib/staffQueries';
import { cn, formatDate } from '@/lib/utils';

type GuideSection = 'all' | 'reminders' | 'sops' | 'sensory' | 'role';

export function CompanyGuideContent({
  variant = 'page',
  onNavigateAway,
}: {
  variant?: 'page' | 'drawer';
  onNavigateAway?: () => void;
}) {
  const { user } = useAuth();
  const { data: guide = DEFAULT_COMPANY_GUIDE } = useCompanyGuide();
  const canEditGuide = canAccessFeature(user, ['manage settings'], ADMIN_ROLES);

  const [query, setQuery] = useState('');
  const [section, setSection] = useState<GuideSection>('all');
  const [remindersOpen, setRemindersOpen] = useState(true);
  const [roleOpen, setRoleOpen] = useState(false);

  const filtered = useMemo(() => filterCompanyGuide(guide, query), [guide, query]);

  const showReminders = (section === 'all' || section === 'reminders') && (!filtered.hasQuery || filtered.quick_reminders.length > 0);
  const showSops = (section === 'all' || section === 'sops') && (!filtered.hasQuery || filtered.sop_rules.length > 0);
  const showSensory = (section === 'all' || section === 'sensory') && !filtered.hasQuery;
  const showRole =
    (section === 'all' || section === 'role') &&
    (!filtered.hasQuery || filtered.responsibilities.length > 0 || filtered.requirements.length > 0);

  const effectiveRoleOpen = filtered.hasQuery || section === 'role' || roleOpen;

  return (
    <div className="space-y-4">
      {/* Search & Jump Controls */}
      <div className="space-y-2.5">
        <div className="relative">
          <Search className="pointer-events-none absolute top-1/2 left-3.5 size-4 -translate-y-1/2 text-white/45" aria-hidden />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search reminders, SOPs, milk, water, billing, cleaning..."
            aria-label="Search company guide"
            className="h-10 w-full rounded-full border border-white/15 bg-white/8 pr-10 pl-10 text-sm text-white placeholder:text-white/45 focus:border-brand-green focus:bg-white/10 focus:outline-none"
          />
          {query && (
            <button
              type="button"
              onClick={() => setQuery('')}
              aria-label="Clear search"
              className="absolute top-1/2 right-2.5 flex size-7 -translate-y-1/2 items-center justify-center rounded-full text-white/60 hover:bg-white/10 hover:text-white"
            >
              <X className="size-3.5" aria-hidden />
            </button>
          )}
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2">
          <ScrollStrip fadeFrom="dark" aria-label="Guide sections" contentClassName="gap-1.5 py-0.5">
            {(
              [
                { id: 'all', label: 'All', count: null },
                { id: 'reminders', label: 'Reminders', count: filtered.quick_reminders.length },
                { id: 'sops', label: 'Bar SOPs', count: filtered.sop_rules.length },
                { id: 'sensory', label: 'Sensory', count: null },
                { id: 'role', label: 'Role', count: null },
              ] as const
            ).map((item) => {
              const active = section === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setSection(item.id)}
                  className={cn(
                    'inline-flex h-8 shrink-0 items-center gap-1.5 rounded-full border px-3 text-xs font-semibold transition-colors',
                    active
                      ? 'border-brand-green bg-brand-green text-white'
                      : 'border-white/15 bg-white/5 text-white/75 hover:bg-white/10 hover:text-white',
                  )}
                >
                  <span>{item.label}</span>
                  {item.count !== null && (
                    <span
                      className={cn(
                        'rounded-full px-1.5 py-0.5 text-[10px] font-bold tabular-nums',
                        active ? 'bg-white/20 text-white' : 'bg-white/10 text-white/70',
                      )}
                    >
                      {item.count}
                    </span>
                  )}
                </button>
              );
            })}
          </ScrollStrip>

          <div className="flex items-center gap-2 text-[11px] text-white/50">
            {filtered.hasQuery && (
              <span className="font-semibold text-emerald-300 tabular-nums">
                {filtered.totalMatches} match{filtered.totalMatches === 1 ? '' : 'es'}
              </span>
            )}
            {guide.updated_at && !filtered.hasQuery && (
              <span>Updated {formatDate(guide.updated_at)}</span>
            )}
            {canEditGuide && (
              <Link
                to="/manage/admin/settings?tab=guide"
                onClick={onNavigateAway}
                className="inline-flex items-center gap-1 rounded-full border border-emerald-400/30 bg-emerald-500/10 px-2.5 py-1 font-semibold text-emerald-300 transition-colors hover:bg-emerald-500/20"
              >
                <Settings className="size-3" aria-hidden />
                Edit SOPs
              </Link>
            )}
          </div>
        </div>
      </div>

      {/* Empty Search State */}
      {filtered.hasQuery && filtered.totalMatches === 0 && (
        <div className="rounded-2xl border border-dashed border-white/15 bg-white/4 px-4 py-10 text-center">
          <p className="text-sm font-semibold text-white">No guide entries match &ldquo;{query.trim()}&rdquo;</p>
          <p className="mt-1 text-xs text-white/55">Try a broader keyword like &ldquo;milk&rdquo;, &ldquo;discount&rdquo;, or &ldquo;cleaning&rdquo;.</p>
          <button
            type="button"
            onClick={() => setQuery('')}
            className="mt-3 inline-flex items-center gap-1 rounded-full bg-white/10 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-white/15"
          >
            Clear search
          </button>
        </div>
      )}

      {/* Daily Shift Quick Reminders */}
      {showReminders && filtered.quick_reminders.length > 0 && (
        <section className="rounded-2xl border border-amber-400/30 bg-amber-500/10 p-3.5 sm:rounded-3xl sm:p-5">
          <button
            type="button"
            onClick={() => setRemindersOpen((v) => !v)}
            aria-expanded={remindersOpen || filtered.hasQuery}
            className="flex w-full items-center justify-between gap-2 text-left"
          >
            <h2 className="flex items-center gap-2 font-display text-base font-bold text-amber-200 sm:text-xl">
              <AlertTriangle className="size-4.5 shrink-0 text-amber-400" aria-hidden />
              Daily Shift Quick Reminders
            </h2>
            {!filtered.hasQuery && (
              remindersOpen ? <ChevronUp className="size-4 text-amber-200" /> : <ChevronDown className="size-4 text-amber-200" />
            )}
          </button>
          {(remindersOpen || filtered.hasQuery) && (
            <div className={cn('mt-3 grid gap-2', variant === 'page' ? 'sm:grid-cols-2 lg:grid-cols-3' : 'grid-cols-1')}>
              {filtered.quick_reminders.map((r, idx) => (
                <div key={`${r.label}-${idx}`} className="rounded-2xl border border-amber-300/20 bg-brand-black/50 p-3">
                  <p className="text-[11px] font-bold uppercase tracking-wider text-amber-300">{r.label}</p>
                  <p className="mt-1 text-xs leading-snug text-white/80">{r.text}</p>
                </div>
              ))}
            </div>
          )}
        </section>
      )}

      {/* Bar SOP Rules */}
      {showSops && filtered.sop_rules.length > 0 && (
        <section className="rounded-2xl border border-white/10 bg-white/5 p-3.5 sm:rounded-3xl sm:p-6">
          <div className="flex items-center gap-2.5 border-b border-white/10 pb-3">
            <span className="flex size-9 shrink-0 items-center justify-center rounded-xl bg-brand-green/20 text-brand-green">
              <BookOpen className="size-4.5" aria-hidden />
            </span>
            <div>
              <h2 className="font-display text-base font-bold text-white sm:text-2xl">Company Guide &amp; Bar SOP</h2>
              <p className="text-xs text-white/60">
                {guide.sop_rules.length} operational standards for all Arbiter Coffee Shop team members.
              </p>
            </div>
          </div>

          <div className={cn('mt-4 grid gap-3', variant === 'page' ? 'md:grid-cols-2' : 'grid-cols-1')}>
            {filtered.sop_rules.map((rule) => (
              <article key={`${rule.num}-${rule.title}`} className="rounded-2xl border border-white/10 bg-brand-black/60 p-3.5 sm:p-4">
                <div className="flex items-center gap-2.5">
                  <span className="flex size-7 shrink-0 items-center justify-center rounded-full bg-brand-green-dark text-xs font-bold text-white tabular-nums">
                    {rule.num}
                  </span>
                  <h3 className="font-display text-sm font-bold text-white sm:text-base">{rule.title}</h3>
                </div>
                <ul className="mt-2.5 space-y-1.5 pl-1 text-xs leading-relaxed text-white/75">
                  {rule.points.map((pt, idx) => (
                    <li key={`${rule.num}-${idx}`} className="flex items-start gap-2">
                      <span className="mt-1.5 size-1 shrink-0 rounded-full bg-brand-green" aria-hidden />
                      <span className="wrap-break-word">{pt}</span>
                    </li>
                  ))}
                </ul>
              </article>
            ))}
          </div>
        </section>
      )}

      {/* Barista Sensory Reference */}
      {showSensory && <BaristaSensoryReference />}

      {/* Barista Role & Responsibilities */}
      {showRole && (
        <section className="rounded-2xl border border-white/10 bg-white/5 p-3.5 sm:rounded-3xl sm:p-5">
          <button
            type="button"
            onClick={() => setRoleOpen((v) => !v)}
            aria-expanded={effectiveRoleOpen}
            className="flex w-full items-center justify-between gap-2 text-left"
          >
            <div>
              <p className="font-display text-base font-bold text-white sm:text-lg">{guide.role_handbook.title}</p>
              <p className="text-xs text-white/55">
                {guide.role_handbook.location || 'Official Barista Role & Responsibilities handbook.'}
              </p>
            </div>
            {effectiveRoleOpen ? <ChevronUp className="size-4 text-white/70" /> : <ChevronDown className="size-4 text-white/70" />}
          </button>
          {effectiveRoleOpen && (
            <div className="mt-4 space-y-4 border-t border-white/10 pt-4">
              {guide.role_handbook.summary && !filtered.hasQuery && (
                <p className="text-xs leading-relaxed text-white/75">{guide.role_handbook.summary}</p>
              )}
              <div className={cn('grid gap-4', variant === 'page' ? 'md:grid-cols-2' : 'grid-cols-1')}>
                {filtered.responsibilities.length > 0 && (
                  <div>
                    <p className="text-xs font-bold uppercase tracking-wider text-emerald-300">Responsibilities</p>
                    <ul className="mt-2 space-y-1.5 text-xs text-white/75">
                      {filtered.responsibilities.map((item, idx) => (
                        <li key={`resp-${idx}`} className="flex items-start gap-2">
                          <CheckCircle2 className="mt-0.5 size-3.5 shrink-0 text-emerald-400" aria-hidden />
                          <span>{item}</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                )}
                {filtered.requirements.length > 0 && (
                  <div>
                    <p className="text-xs font-bold uppercase tracking-wider text-emerald-300">Requirements</p>
                    <ul className="mt-2 space-y-1.5 text-xs text-white/75">
                      {filtered.requirements.map((item, idx) => (
                        <li key={`req-${idx}`} className="flex items-start gap-2">
                          <span className="mt-1.5 size-1.5 shrink-0 rounded-full bg-emerald-400" aria-hidden />
                          <span>{item}</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                )}
              </div>
            </div>
          )}
        </section>
      )}

      {variant === 'drawer' && (
        <div className="pt-1 text-center">
          <Link
            to="/staff/guide"
            onClick={onNavigateAway}
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-300 hover:text-emerald-200"
          >
            Open Full Guide Page <ArrowRight className="size-3.5" aria-hidden />
          </Link>
        </div>
      )}
    </div>
  );
}
