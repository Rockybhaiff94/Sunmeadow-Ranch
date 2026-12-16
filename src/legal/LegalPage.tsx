import React, { useEffect, useMemo, useState } from 'react';
import { LEGAL_ARTWORK } from './artwork';
import {
  DATA_RECORD_ROWS,
  EFFECTIVE_DATE,
  GLANCE_ROWS,
  PRIVACY_SECTIONS,
  TERMS_SECTIONS,
  type LegalPageKind,
  type PolicySection,
} from './content';

interface LegalPageProps {
  kind: LegalPageKind;
}

const PAGE_META: Record<LegalPageKind, { title: string; lead: string }> = {
  combined: {
    title: 'Terms & Privacy',
    lead: 'Clear rules for playing Sunmeadow Ranch solo or with visiting friends, plus an exact record of the save data the game keeps and the tokens it never touches.',
  },
  terms: {
    title: 'Terms & Conditions',
    lead: 'Rules for casual solo farming, temporary friend ranch visits, virtual game items with zero cash value, and fair play across the web client and Discord.',
  },
  privacy: {
    title: 'Privacy Policy',
    lead: 'How Sunmeadow Ranch stores browser and Discord saves without collecting crypto tokens, payment credentials, or stored Discord OAuth tokens.',
  },
};

const NAV_LINKS: { kind: LegalPageKind; label: string; shortLabel: string; href: string }[] = [
  { kind: 'combined', label: 'All policies', shortLabel: 'All', href: '/legal' },
  { kind: 'terms', label: 'Terms & Conditions', shortLabel: 'Terms', href: '/terms' },
  { kind: 'privacy', label: 'Privacy Policy', shortLabel: 'Privacy', href: '/privacy' },
];

const BarnMark: React.FC = () => (
  <svg
    width="20"
    height="20"
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="1.6"
    strokeLinecap="round"
    strokeLinejoin="round"
    aria-hidden="true"
    className="text-[var(--accent)] shrink-0"
  >
    <path d="M3 12 12 4l9 8" />
    <path d="M5 10v10h14V10" />
    <path d="M9.5 20v-6h5v6" />
  </svg>
);

const SectionBlock: React.FC<{ section: PolicySection; first?: boolean }> = ({ section, first }) => (
  <section
    id={section.id}
    aria-labelledby={`${section.id}-title`}
    className={first ? 'scroll-mt-8 pt-2' : 'scroll-mt-8 border-t border-[var(--border)] pt-7 mt-7'}
  >
    <div className="flex items-baseline gap-4">
      <span className="w-10 shrink-0 tabular-nums text-[14px] font-medium text-[var(--ink-muted)]">
        {section.number}
      </span>
      <div className="min-w-0 flex-1">
        <h3
          id={`${section.id}-title`}
          className="text-[19px] font-medium leading-[1.3] text-[var(--ink)]"
        >
          {section.title}
        </h3>
        <div className="mt-3 space-y-3 text-[16px] leading-[1.68] text-[var(--ink-2)]">
          {section.paragraphs.map((paragraph, index) => (
            <p key={index}>{paragraph}</p>
          ))}
        </div>

        {section.id === 'privacy-storage' && (
          <div className="mt-6 overflow-x-auto rounded-xl border border-[var(--border)] bg-[var(--paper-raised)]">
            <table className="w-full border-collapse text-left text-[14px]">
              <thead>
                <tr className="border-b border-[var(--border)] bg-[var(--paper-well)]/65 text-[13px] font-semibold text-[var(--ink)]">
                  <th className="py-3 px-4 w-[160px]">Storage item</th>
                  <th className="py-3 px-4">How Sunmeadow Ranch uses it</th>
                  <th className="py-3 px-4 w-[180px]">Retention</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border)] text-[var(--ink-2)]">
                {DATA_RECORD_ROWS.map((row) => (
                  <tr key={row.store} className="align-top">
                    <td className="py-3 px-4 font-semibold text-[var(--ink)]">{row.store}</td>
                    <td className="py-3 px-4 leading-[1.55]">{row.purpose}</td>
                    <td className="py-3 px-4 leading-[1.55] text-[var(--ink-muted)]">{row.retention}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  </section>
);

export const LegalPage: React.FC<LegalPageProps> = ({ kind }) => {
  const showTerms = kind === 'combined' || kind === 'terms';
  const showPrivacy = kind === 'combined' || kind === 'privacy';
  const meta = PAGE_META[kind];

  const allSections = useMemo(
    () => [
      ...(showTerms ? TERMS_SECTIONS : []),
      ...(showPrivacy ? PRIVACY_SECTIONS : []),
    ],
    [showTerms, showPrivacy]
  );

  const [activeId, setActiveId] = useState<string>(allSections[0]?.id ?? '');

  useEffect(() => {
    setActiveId(allSections[0]?.id ?? '');
    if (typeof IntersectionObserver === 'undefined') return;
    const observer = new IntersectionObserver(
      (entries) => {
        const visible = entries
          .filter((entry) => entry.isIntersecting)
          .sort((a, b) => a.boundingClientRect.top - b.boundingClientRect.top);
        if (visible[0]?.target.id) {
          setActiveId(visible[0].target.id);
        }
      },
      { rootMargin: '-12% 0px -70% 0px', threshold: 0 }
    );

    for (const section of allSections) {
      const node = document.getElementById(section.id);
      if (node) observer.observe(node);
    }
    return () => observer.disconnect();
  }, [allSections]);

  return (
    <div className="min-h-screen bg-[var(--paper)] text-[var(--ink)]">
      {/* Header */}
      <header className="border-b border-[var(--border)] bg-[var(--paper)]">
        <div className="mx-auto flex max-w-[1120px] flex-wrap items-center justify-between gap-4 px-6 py-3 sm:h-16 sm:px-8 sm:py-0">
          <a
            href="/"
            className="legal-focus inline-flex items-center gap-2.5 text-[17px] font-semibold tracking-[-0.01em] text-[var(--ink)]"
          >
            <BarnMark />
            <span>Sunmeadow Ranch</span>
          </a>

          <nav aria-label="Policy pages" className="flex flex-wrap items-center gap-1 sm:gap-2">
            {NAV_LINKS.map((item) => {
              const active = item.kind === kind;
              return (
                <a
                  key={item.kind}
                  href={item.href}
                  aria-current={active ? 'page' : undefined}
                  className={
                    'legal-focus legal-nav-link rounded-lg px-2.5 py-1.5 text-[13.5px] sm:px-3 sm:text-[14px] font-medium ' +
                    (active
                      ? 'bg-[var(--paper-well)] text-[var(--ink)]'
                      : 'text-[var(--ink-2)] hover:bg-[var(--paper-well)]/50 hover:text-[var(--ink)]')
                  }
                >
                  <span className="sm:hidden">{item.shortLabel}</span>
                  <span className="hidden sm:inline">{item.label}</span>
                </a>
              );
            })}
          </nav>
        </div>
      </header>

      <main className="mx-auto max-w-[1120px] px-6 pb-20 sm:px-8">
        {/* Asymmetric Hero */}
        <section className="grid items-center gap-8 pt-10 pb-12 sm:pt-14 sm:pb-14 lg:grid-cols-[1.15fr_0.85fr] lg:gap-12">
          <div>
            <h1 className="font-legal-display text-[36px] font-medium leading-[1.06] tracking-[-0.02em] text-[var(--ink)] sm:text-[52px]">
              {meta.title}
            </h1>
            <p className="mt-4 max-w-[34rem] text-[17px] leading-[1.6] text-[var(--ink-2)] sm:text-[18px]">
              {meta.lead}
            </p>
            <div className="mt-6 flex flex-wrap gap-x-8 gap-y-2 border-t border-[var(--border)] pt-4 text-[14px] text-[var(--ink-muted)] tabular-nums">
              <span>Effective {EFFECTIVE_DATE}</span>
              <span>Covers browser web play and Discord Activities</span>
            </div>
          </div>

          <figure className="relative mx-auto flex w-full max-w-[440px] items-end justify-center pt-2 lg:mx-0">
            <img
              src={LEGAL_ARTWORK.heroCottage.src}
              width={LEGAL_ARTWORK.heroCottage.width}
              height={LEGAL_ARTWORK.heroCottage.height}
              alt={LEGAL_ARTWORK.heroCottage.alt}
              loading="eager"
              decoding="async"
              className="h-auto w-[78%] select-none object-contain"
            />
            <img
              src={LEGAL_ARTWORK.heroWheelbarrow.src}
              width={LEGAL_ARTWORK.heroWheelbarrow.width}
              height={LEGAL_ARTWORK.heroWheelbarrow.height}
              alt={LEGAL_ARTWORK.heroWheelbarrow.alt}
              loading="eager"
              decoding="async"
              className="-ml-[22%] mb-1 h-auto w-[42%] select-none object-contain"
            />
          </figure>
        </section>

        {/* Summary Ledger */}
        <section aria-labelledby="summary-heading" className="mb-14">
          <div className="rounded-2xl border border-[var(--border)] bg-[var(--paper-raised)]">
                <div className="border-b border-[var(--border)] px-5 py-4 sm:px-6">
              <h2 id="summary-heading" className="text-[15px] font-medium text-[var(--ink)]">
                Summary of commitments
              </h2>
            </div>
            <dl className="divide-y divide-[var(--border)]">
              {GLANCE_ROWS.map((row) => (
                <div
                  key={row.topic}
                  className="grid gap-1.5 px-5 py-4 sm:grid-cols-[200px_1fr] sm:gap-6 sm:px-6"
                >
                  <dt className="text-[14px] font-medium text-[var(--ink)]">{row.topic}</dt>
                  <dd className="text-[15px] leading-[1.6] text-[var(--ink-2)]">{row.summary}</dd>
                </div>
              ))}
            </dl>
          </div>
        </section>

        {/* Sticky TOC + Reading Column */}
        <div className="grid items-start gap-10 lg:grid-cols-[248px_minmax(0,1fr)] lg:gap-14">
          <aside className="hidden lg:sticky lg:top-8 lg:block">
            <nav aria-label="On this page" className="text-[14px]">
              {showTerms && (
                <div>
                  <div className="mb-2 pl-3 text-[13px] font-medium text-[var(--ink-muted)]">
                    Terms & Conditions
                  </div>
                  <ul className="space-y-1 border-l border-[var(--border)]">
                    {TERMS_SECTIONS.map((s) => {
                      const active = activeId === s.id;
                      return (
                        <li key={s.id}>
                          <a
                            href={`#${s.id}`}
                            className={
                              'legal-focus -ml-px flex min-h-8 items-baseline border-l-2 py-1 pl-3 pr-1 text-[13.5px] leading-[1.35] transition-colors ' +
                              (active
                                ? 'border-[var(--accent)] font-medium text-[var(--ink)]'
                                : 'border-transparent text-[var(--ink-2)] hover:text-[var(--ink)]')
                            }
                          >
                            <span className="w-7 shrink-0 tabular-nums text-[var(--ink-muted)]">
                              {s.number}
                            </span>
                            <span>{s.title}</span>
                          </a>
                        </li>
                      );
                    })}
                  </ul>
                </div>
              )}

              {showPrivacy && (
                <div className={showTerms ? 'mt-6' : ''}>
                  <div className="mb-2 pl-3 text-[13px] font-medium text-[var(--ink-muted)]">
                    Privacy Policy
                  </div>
                  <ul className="space-y-1 border-l border-[var(--border)]">
                    {PRIVACY_SECTIONS.map((s) => {
                      const active = activeId === s.id;
                      return (
                        <li key={s.id}>
                          <a
                            href={`#${s.id}`}
                            className={
                              'legal-focus -ml-px flex min-h-8 items-baseline border-l-2 py-1 pl-3 pr-1 text-[13.5px] leading-[1.35] transition-colors ' +
                              (active
                                ? 'border-[var(--accent)] font-medium text-[var(--ink)]'
                                : 'border-transparent text-[var(--ink-2)] hover:text-[var(--ink)]')
                            }
                          >
                            <span className="w-7 shrink-0 tabular-nums text-[var(--ink-muted)]">
                              {s.number}
                            </span>
                            <span>{s.title}</span>
                          </a>
                        </li>
                      );
                    })}
                  </ul>
                </div>
              )}
            </nav>
          </aside>

          {/* Main Legal Content */}
          <div className="min-w-0 max-w-[64ch]">
            {/* Mobile anchor strip */}
            <nav aria-label="Jump to section" className="mb-8 border-b border-[var(--border)] pb-5 lg:hidden">
              <div className="mb-2 text-[13px] font-semibold text-[var(--ink-muted)]">Sections</div>
              <div className="flex flex-wrap gap-2">
                {allSections.map((s) => (
                  <a
                    key={s.id}
                    href={`#${s.id}`}
                    className="legal-focus inline-flex min-h-9 items-center gap-1.5 rounded-lg border border-[var(--border)] bg-[var(--paper-raised)] px-3 py-1 text-[13px] font-medium text-[var(--ink-2)] hover:text-[var(--ink)]"
                  >
                    <span className="tabular-nums text-[var(--ink-muted)]">{s.number}</span>
                    <span>{s.title}</span>
                  </a>
                ))}
              </div>
            </nav>

            {showTerms && (
              <article aria-labelledby="terms-heading">
                <div className="mb-6 flex flex-col gap-6 sm:flex-row sm:items-end sm:justify-between">
                  <div>
                    <h2
                      id="terms-heading"
                      className="font-legal-display text-[28px] font-medium leading-[1.15] tracking-[-0.015em] text-[var(--ink)] sm:text-[32px]"
                    >
                      Terms & Conditions
                    </h2>
                    <p className="mt-2 text-[15px] text-[var(--ink-muted)]">
                      Rules covering solo play, temporary visits, virtual items, and service limits
                    </p>
                  </div>
                  <img
                    src={LEGAL_ARTWORK.termsBarn.src}
                    width={LEGAL_ARTWORK.termsBarn.width}
                    height={LEGAL_ARTWORK.termsBarn.height}
                    alt={LEGAL_ARTWORK.termsBarn.alt}
                    loading="lazy"
                    decoding="async"
                    className="h-auto w-[156px] shrink-0 select-none self-start sm:self-end"
                  />
                </div>

                {TERMS_SECTIONS.map((section, idx) => (
                  <SectionBlock key={section.id} section={section} first={idx === 0} />
                ))}
              </article>
            )}

            {showPrivacy && (
              <article
                aria-labelledby="privacy-heading"
                className={showTerms ? 'mt-16 border-t border-[var(--border)] pt-14' : ''}
              >
                <div className="mb-6 flex flex-col gap-6 sm:flex-row sm:items-end sm:justify-between">
                  <div>
                    <h2
                      id="privacy-heading"
                      className="font-legal-display text-[28px] font-medium leading-[1.15] tracking-[-0.015em] text-[var(--ink)] sm:text-[32px]"
                    >
                      Privacy Policy
                    </h2>
                    <p className="mt-2 text-[15px] text-[var(--ink-muted)]">
                      Exactly what Sunmeadow Ranch stores and how Discord sessions stay token-free
                    </p>
                  </div>
                  <img
                    src={LEGAL_ARTWORK.privacyGreenhouse.src}
                    width={LEGAL_ARTWORK.privacyGreenhouse.width}
                    height={LEGAL_ARTWORK.privacyGreenhouse.height}
                    alt={LEGAL_ARTWORK.privacyGreenhouse.alt}
                    loading="lazy"
                    decoding="async"
                    className="h-auto w-[156px] shrink-0 select-none self-start sm:self-end"
                  />
                </div>

                {PRIVACY_SECTIONS.map((section, idx) => (
                  <SectionBlock key={section.id} section={section} first={idx === 0} />
                ))}
              </article>
            )}

            {/* Single-page cross-navigation */}
            {kind !== 'combined' && (
              <div className="mt-12 flex flex-wrap items-center justify-between gap-4 rounded-xl border border-[var(--border)] bg-[var(--paper-raised)] px-5 py-4">
                <span className="text-[15px] font-medium text-[var(--ink-2)]">
                  {kind === 'terms'
                    ? 'Looking for save and Discord data details'
                    : 'Looking for gameplay and virtual item rules'}
                </span>
                <div className="flex flex-wrap gap-4 text-[14px] font-semibold">
                  <a href={kind === 'terms' ? '/privacy' : '/terms'} className="legal-focus legal-link">
                    {kind === 'terms' ? 'Read Privacy Policy' : 'Read Terms & Conditions'}
                  </a>
                  <a href="/legal" className="legal-focus legal-link">
                    Combined view
                  </a>
                </div>
              </div>
            )}
          </div>
        </div>
      </main>

      <footer className="border-t border-[var(--border)] bg-[var(--paper)]">
        <div className="mx-auto flex max-w-[1120px] flex-col gap-3 px-6 py-8 text-[14px] text-[var(--ink-muted)] sm:flex-row sm:items-center sm:justify-between sm:px-8">
          <div className="flex flex-wrap items-center gap-x-6 gap-y-2">
            <span className="font-semibold text-[var(--ink)]">Sunmeadow Ranch</span>
            <span>Updated {EFFECTIVE_DATE}</span>
          </div>
          <div className="flex flex-wrap items-center gap-5">
            <a href="/terms" className="legal-focus hover:text-[var(--ink)]">
              Terms & Conditions
            </a>
            <a href="/privacy" className="legal-focus hover:text-[var(--ink)]">
              Privacy Policy
            </a>
            <a href="/legal" className="legal-focus hover:text-[var(--ink)]">
              All policies
            </a>
          </div>
        </div>
      </footer>
    </div>
  );
};
