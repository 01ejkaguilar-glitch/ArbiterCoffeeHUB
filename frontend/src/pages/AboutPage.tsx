import { Award, Coffee, MapPin, Users } from 'lucide-react';
import { Seo } from '@/components/Seo';
import { PageHero } from '@/components/PageHero';
import { ButtonLink } from '@/components/ui/Button';
import { Badge, SectionHeading, Skeleton, SmartImage } from '@/components/ui/primitives';
import { useCompanyTimeline, useTeamMembers } from '@/lib/queries';
import { assetUrl } from '@/lib/api';

const VALUES = [
  {
    Icon: Coffee,
    title: 'Quality Sourcing',
    text: 'We partner with thoughtful roasters and celebrate both Philippine-grown beans and standout international origins.',
  },
  {
    Icon: Award,
    title: 'Craft & Training',
    text: 'Every shot is weighed, timed, and tasted. We share that discipline through our barista training program.',
  },
  {
    Icon: Users,
    title: 'Community Hub',
    text: 'Built in Bongabong for friends catching up, students studying late, and coffee lovers exploring something new.',
  },
];

export default function AboutPage() {
  const { data: timeline = [], isLoading: loadingTimeline } = useCompanyTimeline();
  const { data: team = [], isLoading: loadingTeam } = useTeamMembers();

  return (
    <>
      <Seo
        title="About Us"
        description="Meet the people and story behind Arbiter Coffee Shop in Bongabong, Oriental Mindoro."
        path="/about"
      />

      <PageHero
        eyebrow="Our Story"
        title="Specialty coffee in Oriental Mindoro"
        description="Arbiter Coffee Shop was founded on a simple promise: thoughtful sourcing, careful brewing, and warm hospitality right here in Bongabong."
      >
        <div className="mt-6 flex flex-wrap gap-2">
          <Badge tone="light">
            <MapPin className="size-3.5" aria-hidden /> Bongabong, Oriental Mindoro
          </Badge>
          <Badge tone="light">Dine-in · Take-out · Delivery</Badge>
          <Badge tone="light">Barista Training & Mobile Bar</Badge>
        </div>
      </PageHero>

      <section className="section">
        <div className="container-page">
          <SectionHeading
            eyebrow="What guides every cup"
            title="Our craft & values"
            align="center"
          />
          <div className="grid gap-3 sm:gap-6 md:grid-cols-3">
            {VALUES.map(({ Icon, title, text }) => (
              <div
                key={title}
                className="group rounded-2xl border border-ink-100 bg-white p-4 shadow-soft transition-all hover:-translate-y-0.5 hover:border-brand-green/30 hover:shadow-lift sm:rounded-3xl sm:p-8"
              >
                <span className="flex size-10 items-center justify-center rounded-xl bg-leaf-50 text-brand-green-dark transition-colors group-hover:bg-brand-green-dark group-hover:text-white sm:size-12 sm:rounded-2xl">
                  <Icon className="size-5 sm:size-6" aria-hidden />
                </span>
                <h3 className="mt-3 font-display text-lg font-bold sm:mt-5 sm:text-2xl">{title}</h3>
                <p className="mt-1.5 text-sm leading-relaxed text-ink-500 sm:mt-2.5 sm:text-base">{text}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {(loadingTimeline || timeline.length > 0) && (
        <section className="section bg-ink-50">
          <div className="container-page">
            <SectionHeading
              eyebrow="Milestones"
              title="Our journey so far"
              description="How Arbiter Coffee Shop grew from a single idea into a thriving coffee shop."
            />

            {loadingTimeline ? (
              <div className="space-y-4">
                {Array.from({ length: 3 }).map((_, i) => (
                  <Skeleton key={i} className="h-44 rounded-3xl" />
                ))}
              </div>
            ) : (
              <ol className="relative space-y-4 border-l-2 border-brand-green/25 pl-4 sm:space-y-8 sm:pl-9">
                {timeline.map((entry) => (
                  <li key={entry.id} className="relative">
                    <span
                      aria-hidden
                      className="absolute top-5 -left-[25px] flex size-4 items-center justify-center rounded-full border-2 border-white bg-brand-green-dark shadow-xs sm:top-6 sm:-left-[45px] sm:size-5"
                    />
                    <article className="grid overflow-hidden rounded-2xl border border-ink-100 bg-white shadow-soft sm:rounded-3xl md:grid-cols-12">
                      <div className="md:col-span-5 lg:col-span-4">
                        <SmartImage
                          src={assetUrl(entry.image_url)}
                          alt={entry.title}
                          label={String(entry.year)}
                          className="aspect-[16/9] h-full w-full md:aspect-auto"
                        />
                      </div>
                      <div className="flex flex-col justify-center p-3.5 sm:p-7 md:col-span-7 lg:col-span-8">
                        <Badge tone="green" className="self-start tabular-nums">
                          {entry.year}
                        </Badge>
                        <h3 className="mt-3 font-display text-xl font-bold sm:text-2xl">{entry.title}</h3>
                        <p className="mt-2 text-sm leading-relaxed text-ink-500 sm:text-base">
                          {entry.description}
                        </p>
                      </div>
                    </article>
                  </li>
                ))}
              </ol>
            )}
          </div>
        </section>
      )}

      {(loadingTeam || team.length > 0) && (
        <section className="section">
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
                        className="aspect-[4/3] w-full transition-transform duration-300 group-hover:scale-105"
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

      <section className="section bg-ink-50">
        <div className="container-page flex flex-col items-center justify-center gap-3 sm:flex-row sm:gap-4">
          <ButtonLink to="/visit" size="lg" className="w-full sm:w-auto">
            Visit Us in Bongabong
          </ButtonLink>
          <ButtonLink to="/inquiries" variant="outline" size="lg" className="w-full sm:w-auto">
            Train or Book Arbiter Express
          </ButtonLink>
        </div>
      </section>
    </>
  );
}
