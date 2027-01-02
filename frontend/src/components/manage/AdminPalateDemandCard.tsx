import { Sparkles } from 'lucide-react';
import { Skeleton } from '@/components/ui/primitives';
import { useAdminPalateInsights } from '@/lib/manageQueries';
import { getFlavorFamily, type FlavorFamilyId } from '@/lib/flavorWheel';
import type { PalateBucket } from '@/types/api';

function MiniBucketList({ title, items }: { title: string; items: PalateBucket[] }) {
  return (
    <div className="rounded-2xl border border-ink-100 bg-ink-50/70 p-3">
      <p className="mb-2 text-[11px] font-bold uppercase tracking-wider text-ink-500">{title}</p>
      {items.length === 0 ? (
        <p className="text-[11px] text-ink-400">No data yet</p>
      ) : (
        <ul className="space-y-1.5">
          {items.slice(0, 4).map((item) => (
            <li key={item.id} className="space-y-0.5 text-xs">
              <div className="flex items-center justify-between gap-2">
                <span className="truncate font-medium text-brand-black">{item.label}</span>
                <span className="shrink-0 font-semibold text-ink-600 tabular-nums">
                  {item.count} ({item.percent}%)
                </span>
              </div>
              <div className="h-1.5 w-full overflow-hidden rounded-full bg-white">
                <div
                  className="h-full rounded-full bg-brand-green-dark"
                  style={{ width: `${Math.min(100, Math.max(4, item.percent))}%` }}
                />
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

export function AdminPalateDemandCard() {
  const { data, isLoading } = useAdminPalateInsights();

  return (
    <section className="min-w-0 rounded-2xl border border-ink-100 bg-white p-3.5 shadow-soft sm:rounded-3xl sm:p-6">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="flex items-center gap-2.5">
          <span className="flex size-9 shrink-0 items-center justify-center rounded-xl bg-leaf-50 text-brand-green-dark">
            <Sparkles className="size-4.5" aria-hidden />
          </span>
          <div>
            <h2 className="font-display text-base font-bold text-brand-black sm:text-lg">
              Customer Palate Demand
            </h2>
            <p className="text-xs text-ink-500">
              Aggregated specialty preferences from customer Taste Profiles — guides origin &amp; milk stock planning.
            </p>
          </div>
        </div>
        {data && (
          <span className="rounded-full bg-leaf-50 px-3 py-1 text-xs font-semibold text-brand-green-dark tabular-nums">
            {data.total_profiles} profile{data.total_profiles === 1 ? '' : 's'}
          </span>
        )}
      </div>

      {isLoading ? (
        <Skeleton className="mt-4 h-36 rounded-2xl" />
      ) : !data || data.total_profiles === 0 ? (
        <div className="mt-4 rounded-2xl border border-dashed border-ink-200 bg-ink-50/50 px-4 py-8 text-center text-xs text-ink-500">
          No customer Taste Profiles saved yet. As guests pick their SCA flavor families and brew style in their profile, demand trends will appear here.
        </div>
      ) : (
        <div className="mt-4 space-y-4">
          {/* SCA Flavor Families */}
          <div>
            <p className="mb-2 text-[11px] font-bold uppercase tracking-wider text-ink-500">
              SCA Flavor Families
            </p>
            <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
              {data.flavor_families.map((fam) => {
                const meta = getFlavorFamily(fam.id as FlavorFamilyId);
                return (
                  <div key={fam.id} className="rounded-xl border border-ink-100 bg-ink-50/50 px-3 py-2">
                    <div className="flex items-center justify-between gap-2 text-xs">
                      <span className="inline-flex min-w-0 items-center gap-1.5 font-semibold text-brand-black">
                        <span
                          className="size-2.5 shrink-0 rounded-full"
                          style={{ backgroundColor: meta?.color ?? '#006837' }}
                          aria-hidden
                        />
                        <span className="truncate">{fam.label}</span>
                      </span>
                      <span className="shrink-0 font-semibold text-ink-600 tabular-nums">
                        {fam.count} ({fam.percent}%)
                      </span>
                    </div>
                    <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-white">
                      <div
                        className="h-full rounded-full"
                        style={{
                          width: `${Math.min(100, Math.max(4, fam.percent))}%`,
                          backgroundColor: meta?.color ?? '#006837',
                        }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Specialty Cup & Brew Dimensions */}
          <div className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-5">
            <MiniBucketList title="Processing" items={data.processing_styles} />
            <MiniBucketList title="Brew Method" items={data.brew_styles} />
            <MiniBucketList title="Hot vs Iced" items={data.serving_temps} />
            <MiniBucketList title="Acidity" items={data.acidity_levels} />
            <MiniBucketList title="Milk Note" items={data.milk_preferences} />
          </div>

          {/* Top Specific Tasting Notes */}
          {data.top_notes.length > 0 && (
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="mr-1 text-[11px] font-bold uppercase tracking-wider text-ink-500">
                Top Notes:
              </span>
              {data.top_notes.map((entry) => (
                <span
                  key={entry.note}
                  className="inline-flex items-center gap-1 rounded-full border border-ink-200 bg-white px-2.5 py-0.5 text-[11px] font-semibold text-ink-700"
                >
                  {entry.note}
                  <span className="text-ink-400 tabular-nums">· {entry.count}</span>
                </span>
              ))}
            </div>
          )}
        </div>
      )}
    </section>
  );
}
