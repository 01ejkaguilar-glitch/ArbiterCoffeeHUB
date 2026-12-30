import { Award, BookOpen, Compass, Flag, MapPin, Sparkles, Target, Trophy } from 'lucide-react';
import { Seo } from '@/components/Seo';
import { PageHero } from '@/components/PageHero';
import { ButtonLink } from '@/components/ui/Button';
import { Badge, SectionHeading, Skeleton, SmartImage } from '@/components/ui/primitives';
import {
  BRAND_PILLARS,
  OFFICIAL_AWARDS,
  OFFICIAL_TIMELINE,
  ORIGIN_STORY_PARAGRAPHS,
  WHAT_IS_SPECIALTY_COFFEE,
  WHY_ARBITER,
} from '@/data/brandStory';
import { useCompanyTimeline, useTeamMembers } from '@/lib/queries';
import { assetUrl } from '@/lib/api';

const PILLAR_ICONS = {
  objectives: Compass,
  mission: Target,
  vision: Sparkles,
  goal: Flag,
} as const;

export default function AboutPage() {
  const { data: apiTimeline = [], isLoading: loadingTimeline } = useCompanyTimeline();
  const { data: team = [], isLoading: loadingTeam } = useTeamMembers();

  const timeline = apiTimeline.length > 0 ? apiTimeline : OFFICIAL_TIMELINE;

  return (
    <>
      <Seo
        title="About Us"
        description="The Birth of Arbiter Coffee Shop — from Café Molecules (2022) to Oriental Mindoro's specialty coffee destination (est. 2023). Zero artificial syrups, SCA 80+ origins, and Japanese-inspired fare."
        path="/about"
      />

      <PageHero
        eyebrow="Our Story · Est. 2023"
        title="The Birth of Arbiter Coffee Shop"
        description="From a post-pandemic home cold-drip venture called Café Molecules in 2022 to Bongabong's specialty coffee destination — built on honest extraction, zero artificial syrups, and warm hospitality."
      >
        <div className="mt-6 flex flex-wrap gap-2">
          <Badge tone="light">
            <MapPin className="size-3.5" aria-hidden /> BB2, Bongabong, Oriental Mindoro
          </Badge>
          <Badge tone="light">Est. April 2023</Badge>
          <Badge tone="light">Zero Artificial Syrups</Badge>
          <Badge tone="light">SCA 80+ Specialty Coffee</Badge>
        </div>
      </PageHero>

      {/* Awards & Recognition */}
      <section className="relative z-10 -mt-6 px-4 sm:-mt-8 sm:px-0">
        <div className="container-page">
          <div className="grid gap-2.5 sm:grid-cols-2 sm:gap-4">
            {OFFICIAL_AWARDS.map((award) => (
              <div
                key={award.id}
                className="flex items-center gap-3.5 rounded-2xl border border-amber-200/80 bg-white p-3.5 shadow-lift sm:rounded-3xl sm:p-5"
              >
                <span className="flex size-11 shrink-0 items-center justify-center rounded-2xl bg-amber-100 text-amber-700 sm:size-13">
                  <Trophy className="size-5 sm:size-6" aria-hidden />
                </span>
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <p className="font-display text-sm font-bold text-brand-black sm:text-base">{award.title}</p>
                    <Badge tone="muted" className="bg-amber-50 text-amber-800 ring-amber-200 tabular-nums">
                      {award.year}
                    </Badge>
                  </div>
                  <p className="mt-0.5 text-xs text-ink-500">{award.subtitle}</p>
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Origin Story + Why Arbiter / SCA Explainer */}
      <section className="section">
        <div className="container-page grid gap-6 lg:grid-cols-12 lg:gap-10">
          <div className="space-y-4 lg:col-span-7">
            <SectionHeading
              eyebrow="From Café Molecules to Arbiter"
              title="A journey brewed with purpose"
            />
            {ORIGIN_STORY_PARAGRAPHS.map((paragraph, idx) => (
              <p key={idx} className="text-sm leading-relaxed text-ink-600 sm:text-base">
                {paragraph}
              </p>
            ))}
          </div>

          <div className="space-y-3 sm:space-y-4 lg:col-span-5">
            <article className="rounded-2xl border border-brand-green/20 bg-brand-black p-4 text-white shadow-lift sm:rounded-3xl sm:p-6">
              <div className="flex items-center gap-2 text-emerald-300">
                <BookOpen className="size-4.5" aria-hidden />
                <p className="text-[11px] font-semibold uppercase tracking-[0.16em]">The Name</p>
              </div>
              <h3 className="mt-2 font-display text-xl font-bold sm:text-2xl">{WHY_ARBITER.title}</h3>
              <p className="mt-2 text-xs leading-relaxed text-white/80 sm:text-sm">{WHY_ARBITER.definition}</p>
              <p className="mt-2 text-xs leading-relaxed text-emerald-200 sm:text-sm">{WHY_ARBITER.detail}</p>
            </article>

            <article className="rounded-2xl border border-brand-green/25 bg-leaf-50 p-4 shadow-soft sm:rounded-3xl sm:p-6">
              <div className="flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-[0.16em] text-brand-green-dark">
                  <Award className="size-4" aria-hidden /> Third-Wave Standard
                </span>
                <Badge tone="green" className="tabular-nums">{WHAT_IS_SPECIALTY_COFFEE.scale}</Badge>
              </div>
              <h3 className="mt-2 font-display text-xl font-bold text-brand-black sm:text-2xl">
                {WHAT_IS_SPECIALTY_COFFEE.title}
              </h3>
              <p className="mt-2 text-xs leading-relaxed text-ink-700 sm:text-sm">
                {WHAT_IS_SPECIALTY_COFFEE.detail}
              </p>
            </article>
          </div>
        </div>
      </section>

      {/* Objectives, Mission, Vision, Goal */}
      <section className="section bg-ink-50">
        <div className="container-page">
          <SectionHeading
            eyebrow="What guides every cup"
            title="Objectives, Mission, Vision & Goal"
            align="center"
          />
          <div className="grid gap-3 sm:grid-cols-2 sm:gap-5 lg:grid-cols-4">
            {BRAND_PILLARS.map((pillar) => {
              const Icon = PILLAR_ICONS[pillar.key];
              return (
                <div
                  key={pillar.key}
                  className="group rounded-2xl border border-ink-100 bg-white p-4 shadow-soft transition-all hover:-translate-y-0.5 hover:border-brand-green/30 hover:shadow-lift sm:rounded-3xl sm:p-6"
                >
                  <span className="flex size-10 items-center justify-center rounded-xl bg-leaf-50 text-brand-green-dark transition-colors group-hover:bg-brand-green-dark group-hover:text-white sm:size-12 sm:rounded-2xl">
                    <Icon className="size-5 sm:size-6" aria-hidden />
                  </span>
                  <h3 className="mt-3 font-display text-lg font-bold sm:mt-4 sm:text-xl">{pillar.title}</h3>
                  <p className="mt-1.5 text-xs leading-relaxed text-ink-600 sm:text-sm">{pillar.text}</p>
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {/* Milestones Timeline (API with official PDF fallback) */}
      <section className="section">
        <div className="container-page">
          <SectionHeading
            eyebrow="Milestones"
            title="Our journey so far"
            description="How Arbiter Coffee Shop grew from Café Molecules in July 2022 into Bongabong's specialty coffee institution."
          />

          {loadingTimeline && apiTimeline.length === 0 ? (
            <div className="space-y-4">
              {Array.from({ length: 3 }).map((_, i) => (
                <Skeleton key={i} className="h-36 rounded-3xl" />
              ))}
            </div>
          ) : (
            <ol className="relative space-y-4 border-l-2 border-brand-green/25 pl-4 sm:space-y-6 sm:pl-9">
              {timeline.map((entry) => {
                const dateBadge = 'dateLabel' in entry && entry.dateLabel ? String(entry.dateLabel) : String(entry.year);
                const hasImage = Boolean(assetUrl(entry.image_url));
                return (
                  <li key={entry.id} className="relative">
                    <span
                      aria-hidden
                      className="absolute top-5 -left-[25px] flex size-4 items-center justify-center rounded-full border-2 border-white bg-brand-green-dark shadow-xs sm:top-6 sm:-left-[45px] sm:size-5"
                    />
                    <article
                      className={
                        hasImage
                          ? 'grid overflow-hidden rounded-2xl border border-ink-100 bg-white shadow-soft sm:rounded-3xl md:grid-cols-12'
                          : 'rounded-2xl border border-ink-100 bg-white p-4 shadow-soft sm:rounded-3xl sm:p-6'
                      }
                    >
                      {hasImage && (
                        <div className="md:col-span-5 lg:col-span-4">
                          <SmartImage
                            src={assetUrl(entry.image_url)}
                            alt={entry.title}
                            label={dateBadge}
                            className="aspect-video h-full w-full md:aspect-auto"
                          />
                        </div>
                      )}
                      <div
                        className={
                          hasImage
                            ? 'flex flex-col justify-center p-3.5 sm:p-7 md:col-span-7 lg:col-span-8'
                            : 'flex flex-col justify-center'
                        }
                      >
                        <Badge tone="green" className="self-start tabular-nums">
                          {dateBadge}
                        </Badge>
                        <h3 className="mt-2.5 font-display text-lg font-bold sm:text-2xl">{entry.title}</h3>
                        <p className="mt-1.5 text-sm leading-relaxed text-ink-600 sm:text-base">
                          {entry.description}
                        </p>
                      </div>
                    </article>
                  </li>
                );
              })}
            </ol>
          )}
        </div>
      </section>

      {(loadingTeam || team.length > 0) && (
        <section className="section bg-ink-50">
          <div className="container-page">
            <SectionHeading
              eyebrow="The people behind the bar"
              title="Meet our team"
              description="Roasters, baristas, and hosts committed to making every visit memorable."
            />

            {loadingTeam ? (
              <div className="grid gap-4 sm:grid-cols-2 sm:gap-6 lg:grid-cols-3">
                {Array.from({ length: 3 }).map((_, i) => (
                  <Skeleton key={i} className="h-96 rounded-3xl" />
                ))}
              </div>
            ) : (
              <div className="grid gap-4 sm:grid-cols-2 sm:gap-6 lg:grid-cols-3">
                {team.map((member) => (
                  <article
                    key={member.id}
                    className="group flex flex-col overflow-hidden rounded-2xl border border-ink-100 bg-white shadow-soft transition-all hover:-translate-y-0.5 hover:shadow-lift sm:rounded-3xl"
                  >
                    <div className="overflow-hidden">
                      <SmartImage
                        src={assetUrl(member.photo_url)}
                        alt={member.name}
                        label={member.position}
                        className="aspect-4/3 w-full transition-transform duration-300 group-hover:scale-105"
                      />
                    </div>
                    <div className="flex flex-1 flex-col p-3 sm:p-6">
                      <p className="eyebrow text-[10px] sm:text-[11px]">{member.position}</p>
                      <h3 className="mt-1 font-display text-lg font-bold sm:mt-1.5 sm:text-2xl">{member.name}</h3>
                      {member.bio && <p className="mt-1.5 text-xs leading-relaxed text-ink-500 sm:mt-2.5 sm:text-sm">{member.bio}</p>}
                      {member.specialties && member.specialties.length > 0 && (
                        <div className="mt-auto flex flex-wrap gap-1.5 pt-3 sm:pt-5">
                          {member.specialties.map((spec) => (
                            <Badge key={spec} tone="green">
                              {spec}
                            </Badge>
                          ))}
                        </div>
                      )}
                    </div>
                  </article>
                ))}
              </div>
            )}
          </div>
        </section>
      )}

      <section className="section">
        <div className="container-page flex flex-col items-center justify-center gap-3 sm:flex-row sm:gap-4">
          <ButtonLink to="/visit" size="lg" className="w-full sm:w-auto">
            Visit Us in Bongabong
          </ButtonLink>
          <ButtonLink to="/inquiries?tab=careers" variant="outline" size="lg" className="w-full sm:w-auto">
            Join Our Team
          </ButtonLink>
          <ButtonLink to="/inquiries" variant="ghost" size="lg" className="w-full sm:w-auto">
            Train or Book Arbiter Express
          </ButtonLink>
        </div>
      </section>
    </>
  );
}
