import { Fragment } from 'react';
import { Link, NavLink } from 'react-router-dom';
import { motion } from 'motion/react';
import {
  ArrowRight,
  Award,
  CalendarDays,
  FileText,
  Mail,
  MapPin,
  Phone,
  QrCode,
  ShieldCheck,
} from 'lucide-react';
import { PageHero } from '@/components/PageHero';
import { ScrollStrip } from '@/components/ui/ScrollStrip';
import { Seo } from '@/components/Seo';
import {
  LEGAL_CONTACT,
  LEGAL_DOCS,
  LEGAL_DOC_LIST,
  type LegalRichText,
  type LegalTabId,
} from '@/data/legalDocs';
import { cn } from '@/lib/utils';

const TAB_ICONS: Record<LegalTabId, typeof Award> = {
  loyalty: Award,
  privacy: ShieldCheck,
  terms: FileText,
};

function RichText({ parts }: { parts: LegalRichText }) {
  return (
    <>
      {parts.map((part, idx) => {
        if (typeof part === 'string') {
          return <Fragment key={idx}>{part}</Fragment>;
        }
        if ('strong' in part) {
          return (
            <strong key={idx} className="font-semibold text-brand-black">
              {part.strong}
            </strong>
          );
        }
        if ('em' in part) {
          return (
            <em key={idx} className="italic text-ink-800">
              {part.em}
            </em>
          );
        }
        if ('code' in part) {
          return (
            <code
              key={idx}
              className="rounded-md bg-ink-100 px-1.5 py-0.5 font-mono text-[0.85em] font-medium text-brand-green-dark break-all"
            >
              {part.code}
            </code>
          );
        }
        if (part.link.external || part.link.href.startsWith('mailto:') || part.link.href.startsWith('tel:')) {
          const isWebUrl = part.link.href.startsWith('http');
          return (
            <a
              key={idx}
              href={part.link.href}
              {...(isWebUrl ? { target: '_blank', rel: 'noopener noreferrer' } : {})}
              className="font-semibold text-brand-green-dark underline decoration-brand-green/40 underline-offset-2 transition-colors hover:text-brand-green hover:decoration-brand-green break-words"
            >
              {part.link.label}
            </a>
          );
        }
        return (
          <Link
            key={idx}
            to={part.link.href}
            className="font-semibold text-brand-green-dark underline decoration-brand-green/40 underline-offset-2 transition-colors hover:text-brand-green hover:decoration-brand-green"
          >
            {part.link.label}
          </Link>
        );
      })}
    </>
  );
}

export default function LegalPage({ tab = 'privacy' }: { tab?: LegalTabId }) {
  const doc = LEGAL_DOCS[tab] ?? LEGAL_DOCS.privacy;
  const otherDocs = LEGAL_DOC_LIST.filter((d) => d.id !== doc.id);

  return (
    <div className="min-w-0 bg-ink-50">
      <Seo title={doc.title} description={doc.description} path={doc.path} />

      <PageHero
        eyebrow={doc.eyebrow}
        title={doc.title}
        description={doc.heroSubtitle}
        className="pb-10 sm:pb-14"
      >
        <div className="mt-4 flex flex-col gap-2 sm:mt-8 sm:flex-row sm:items-center sm:justify-between sm:gap-3">
          {/* Unified 3-Tab Segmented Switcher */}
          <nav
            aria-label="Legal documents"
            className="no-scrollbar flex max-w-full items-center gap-1 overflow-x-auto rounded-full border border-white/20 bg-white/10 p-1 backdrop-blur-md"
          >
            {LEGAL_DOC_LIST.map((item) => {
              const Icon = TAB_ICONS[item.id];
              const isActive = item.id === doc.id;
              return (
                <NavLink
                  key={item.id}
                  to={item.path}
                  className={cn(
                    'inline-flex h-9 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full px-3.5 text-xs font-semibold transition-all sm:h-10 sm:px-4 sm:text-sm',
                    isActive
                      ? 'bg-white text-brand-green-dark shadow-soft'
                      : 'text-white/85 hover:bg-white/10 hover:text-white',
                  )}
                >
                  <Icon className="size-3.5 shrink-0 sm:size-4" aria-hidden />
                  {item.tabLabel}
                </NavLink>
              );
            })}
          </nav>

          <span className="inline-flex w-fit items-center gap-1.5 rounded-full bg-black/20 px-3.5 py-1.5 text-xs font-medium text-white/90">
            <CalendarDays className="size-3.5 shrink-0 text-emerald-200" aria-hidden />
            Updated {doc.lastUpdated}
          </span>
        </div>
      </PageHero>

      <div className="container-page min-w-0 py-5 sm:py-12">
        {/* Mobile Section Quick-Jump Strip */}
        <ScrollStrip
          as="nav"
          aria-label="Jump to section"
          fadeFrom="white"
          className="mb-3.5 lg:hidden"
          contentClassName="pb-1"
        >
          {doc.sections.map((section) => (
            <a
              key={section.id}
              href={`#${section.id}`}
              className="inline-flex h-8 shrink-0 items-center whitespace-nowrap rounded-full border border-ink-200 bg-white px-3 text-xs font-medium text-ink-700 transition-colors hover:border-brand-green hover:text-brand-green-dark"
            >
              {section.title}
            </a>
          ))}
        </ScrollStrip>

        <div className="grid gap-6 lg:grid-cols-12 lg:gap-8">
          {/* Desktop Sticky Table of Contents Sidebar */}
          <aside className="hidden lg:col-span-4 lg:block xl:col-span-3">
            <div className="sticky top-[calc(7rem+var(--maintenance-banner-height,0px))] space-y-4">
              <nav
                aria-label="On this page"
                className="rounded-3xl border border-ink-100 bg-white p-5 shadow-soft"
              >
                <p className="mb-3 text-[11px] font-bold uppercase tracking-[0.18em] text-brand-green-dark">
                  On this page
                </p>
                <ul className="space-y-1">
                  {doc.sections.map((section) => (
                    <li key={section.id}>
                      <a
                        href={`#${section.id}`}
                        className="block rounded-xl px-3 py-1.5 text-xs font-medium leading-snug text-ink-600 transition-colors hover:bg-leaf-50 hover:text-brand-green-dark"
                      >
                        {section.title}
                      </a>
                    </li>
                  ))}
                </ul>
              </nav>

              {doc.id === 'loyalty' ? (
                <Link
                  to="/account/rewards"
                  className="flex items-center justify-between gap-3 rounded-3xl bg-brand-green-dark p-5 text-white shadow-soft transition-colors hover:bg-brand-green"
                >
                  <div className="min-w-0">
                    <p className="text-[10px] font-semibold uppercase tracking-[0.18em] text-emerald-200">
                      Rewards
                    </p>
                    <p className="mt-0.5 font-display text-base font-bold">
                      Open Digital Card
                    </p>
                  </div>
                  <span className="flex size-9 shrink-0 items-center justify-center rounded-full bg-white/15">
                    <QrCode className="size-4" aria-hidden />
                  </span>
                </Link>
              ) : (
                <div className="rounded-3xl border border-ink-100 bg-white p-5 shadow-soft">
                  <p className="text-[11px] font-bold uppercase tracking-[0.18em] text-brand-green-dark">
                    Questions?
                  </p>
                  <p className="mt-2 text-xs text-ink-600">
                    Reach our team for privacy requests, orders, or policy clarifications.
                  </p>
                  <a
                    href={`mailto:${LEGAL_CONTACT.email}`}
                    className="mt-3 inline-flex items-center gap-1.5 text-xs font-semibold text-brand-green-dark hover:underline break-all"
                  >
                    <Mail className="size-3.5 shrink-0" aria-hidden />
                    {LEGAL_CONTACT.email}
                  </a>
                </div>
              )}
            </div>
          </aside>

          {/* Main Legal Document Article */}
          <motion.article
            key={doc.id}
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.22 }}
            className="min-w-0 space-y-4 sm:space-y-6 lg:col-span-8 xl:col-span-9"
          >
            <div className="rounded-2xl border border-ink-100 bg-white p-3.5 shadow-soft sm:rounded-3xl sm:p-8 lg:p-10">
              {/* Loyalty Highlights Bento */}
              {doc.highlights && doc.highlights.length > 0 && (
                <div className="mb-5 grid grid-cols-2 gap-2 sm:mb-8 sm:grid-cols-4 sm:gap-3">
                  {doc.highlights.map((h) => (
                    <div
                      key={h.value}
                      className="rounded-2xl border border-brand-green/20 bg-leaf-50 p-3.5 text-center sm:p-4 sm:text-left"
                    >
                      <p className="font-display text-base font-bold text-brand-green-dark sm:text-lg">
                        {h.value}
                      </p>
                      <p className="mt-0.5 text-[11px] leading-snug text-ink-600 sm:text-xs">
                        {h.label}
                      </p>
                    </div>
                  ))}
                </div>
              )}

              <div className="mb-6 flex flex-wrap items-center gap-x-4 gap-y-1 border-b border-ink-100 pb-4 text-xs text-ink-500">
                <span>
                  <strong className="text-ink-700">Effective Date:</strong> {doc.effectiveDate}
                </span>
                <span aria-hidden>·</span>
                <span>
                  <strong className="text-ink-700">Last Updated:</strong> {doc.lastUpdated}
                </span>
              </div>

              <div className="space-y-8">
                {doc.sections.map((section) => (
                  <section key={section.id} id={section.id} className="scroll-mt-28">
                    <h2 className="font-display text-xl font-bold text-brand-green-dark sm:text-2xl">
                      {section.title}
                    </h2>

                    {section.callout && (
                      <div className="mt-3 rounded-2xl border-l-4 border-brand-green bg-leaf-50 px-4 py-3 text-sm leading-relaxed text-ink-800">
                        <RichText parts={section.callout} />
                      </div>
                    )}

                    {section.paragraphs?.map((para, pIdx) => (
                      <p
                        key={pIdx}
                        className="mt-3 text-sm leading-relaxed text-ink-700 sm:text-[15px]"
                      >
                        <RichText parts={para} />
                      </p>
                    ))}

                    {section.bullets && (
                      <ul className="mt-3 space-y-2.5 text-sm leading-relaxed text-ink-700 sm:text-[15px]">
                        {section.bullets.map((item, bIdx) => (
                          <li key={bIdx} className="flex items-start gap-2.5">
                            <span
                              className="mt-2 size-1.5 shrink-0 rounded-full bg-brand-green"
                              aria-hidden
                            />
                            <span className="min-w-0">
                              <RichText parts={item} />
                            </span>
                          </li>
                        ))}
                      </ul>
                    )}

                    {section.showContactBox && (
                      <div className="mt-4 rounded-2xl border border-ink-200 bg-ink-50 p-4 sm:p-5">
                        <p className="font-display text-base font-bold text-brand-black">
                          {LEGAL_CONTACT.businessName}
                        </p>
                        <ul className="mt-2.5 space-y-2 text-xs text-ink-700 sm:text-sm">
                          <li className="flex items-start gap-2">
                            <MapPin className="mt-0.5 size-4 shrink-0 text-brand-green" aria-hidden />
                            <span>{LEGAL_CONTACT.address}</span>
                          </li>
                          <li className="flex items-start gap-2">
                            <Mail className="mt-0.5 size-4 shrink-0 text-brand-green" aria-hidden />
                            <a
                              href={`mailto:${LEGAL_CONTACT.email}`}
                              className="font-medium text-brand-green-dark hover:underline break-all"
                            >
                              {LEGAL_CONTACT.email}
                            </a>
                          </li>
                          <li className="flex items-start gap-2">
                            <Phone className="mt-0.5 size-4 shrink-0 text-brand-green" aria-hidden />
                            <a
                              href={LEGAL_CONTACT.phoneHref}
                              className="font-medium text-brand-green-dark hover:underline"
                            >
                              {LEGAL_CONTACT.phoneDisplay}
                            </a>
                          </li>
                        </ul>
                      </div>
                    )}
                  </section>
                ))}
              </div>
            </div>

            {/* Cross-Document Navigation Cards */}
            <div className="grid gap-3 sm:grid-cols-2">
              {otherDocs.map((other) => {
                const Icon = TAB_ICONS[other.id];
                return (
                  <Link
                    key={other.id}
                    to={other.path}
                    className="group flex min-w-0 items-center justify-between gap-3 rounded-2xl border border-ink-100 bg-white p-4 shadow-soft transition-all hover:-translate-y-0.5 hover:border-brand-green/40 hover:shadow-lift sm:rounded-3xl sm:p-5"
                  >
                    <div className="flex min-w-0 items-center gap-3">
                      <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-leaf-50 text-brand-green-dark">
                        <Icon className="size-5" aria-hidden />
                      </span>
                      <div className="min-w-0">
                        <p className="text-[10px] font-semibold uppercase tracking-[0.16em] text-ink-400">
                          Read also
                        </p>
                        <p className="truncate font-display text-base font-bold text-brand-black">
                          {other.tabLabel}
                        </p>
                      </div>
                    </div>
                    <ArrowRight
                      className="size-4 shrink-0 text-ink-400 transition-transform group-hover:translate-x-0.5 group-hover:text-brand-green-dark"
                      aria-hidden
                    />
                  </Link>
                );
              })}
            </div>
          </motion.article>
        </div>
      </div>
    </div>
  );
}
