import { Award, Coffee, Users } from 'lucide-react';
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
      />

      <section className="section">
        <div className="container-page">
          <SectionHeading
            eyebrow="What guides every cup"
            title="Our craft & values"
            align="center"
          />
          <div className="grid gap-6 md:grid-cols-3">
            {VALUES.map(({ Icon, title, text }) => (
              <div key={title} className="rounded-3xl border border-ink-100 bg-white p-8 shadow-soft">
                <span className="flex size-12 items-center justify-center rounded-2xl bg-leaf-50 text-brand-green-dark">
                  <Icon className="size-6" aria-hidden />
                </span>
                <h3 className="mt-5 font-display text-2xl font-bold">{title}</h3>
                <p className="mt-3 text-ink-500">{text}</p>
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
              <div className="grid gap-6 md:grid-cols-2 lg:grid-cols-3">
                {Array.from({ length: 3 }).map((_, i) => <Skeleton key={i} className="h-72 rounded-3xl" />)}
              </div>
            ) : (
              <div className="grid gap-6 md:grid-cols-2 lg:grid-cols-3">
                {timeline.map((entry) => (
                  <article key={entry.id} className="flex flex-col overflow-hidden rounded-3xl bg-white shadow-soft ring-1 ring-ink-100">
                    <SmartImage
                      src={assetUrl(entry.image_url)}
                      alt={entry.title}
                      label={String(entry.year)}
                      className="aspect-[16/9] w-full"
                    />
                    <div className="flex flex-1 flex-col p-6">
                      <Badge tone="green" className="self-start">{entry.year}</Badge>
                      <h3 className="mt-3 font-display text-xl font-bold">{entry.title}</h3>
                      <p className="mt-2 text-sm leading-relaxed text-ink-500">{entry.description}</p>
                    </div>
                  </article>
                ))}
              </div>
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
              <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
                {Array.from({ length: 3 }).map((_, i) => <Skeleton key={i} className="h-96 rounded-3xl" />)}
              </div>
            ) : (
              <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
                {team.map((member) => (
                  <article key={member.id} className="flex flex-col overflow-hidden rounded-3xl border border-ink-100 bg-white shadow-soft">
                    <SmartImage
                      src={assetUrl(member.photo_url)}
                      alt={member.name}
                      label={member.position}
                      className="aspect-[4/3] w-full"
                    />
                    <div className="flex flex-1 flex-col p-6">
                      <p className="eyebrow text-[11px]">{member.position}</p>
                      <h3 className="mt-1.5 font-display text-2xl font-bold">{member.name}</h3>
                      {member.bio && <p className="mt-3 text-sm text-ink-500">{member.bio}</p>}
                      {member.specialties && member.specialties.length > 0 && (
                        <div className="mt-auto flex flex-wrap gap-2 pt-5">
                          {member.specialties.map((spec) => (
                            <Badge key={spec} tone="green">{spec}</Badge>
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
        <div className="container-page flex flex-wrap items-center justify-center gap-4">
          <ButtonLink to="/visit" size="lg">Visit Us in Bongabong</ButtonLink>
          <ButtonLink to="/inquiries" variant="outline" size="lg">Train or Book Arbiter Express</ButtonLink>
        </div>
      </section>
    </>
  );
}
