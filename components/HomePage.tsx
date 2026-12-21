import React, { useMemo } from 'react';
import MapBoard from './MapBoard';
import { Resource, ResourceFilter, ResourceType } from '../types';
import { PageKey } from '../seo';
import { useScrollReveal } from '../hooks/useScrollReveal';

interface HomePageProps {
  resources: Resource[];
  activeTab: ResourceFilter;
  onTabChange: (tab: ResourceFilter) => void;
  isLoading: boolean;
  isSyncing: boolean;
  lastSyncTime: Date | null;
  onNavigate: (key: PageKey) => void;
}

interface TabDef {
  id: ResourceFilter;
  label: string;
  shortLabel: string;
  icon: React.ReactNode;
}

const icon = (path: string, className = 'h-4 w-4') => (
  <svg viewBox="0 0 24 24" className={className} fill="none" stroke="currentColor" strokeWidth="2.2" aria-hidden="true">
    <path strokeLinecap="round" strokeLinejoin="round" d={path} />
  </svg>
);

const TABS: TabDef[] = [
  {
    id: 'ALL',
    label: 'All Resources',
    shortLabel: 'All',
    icon: icon('M4 6h16M4 12h16M4 18h16'),
  },
  {
    id: ResourceType.SPECIALIST,
    label: 'MS Specialists',
    shortLabel: 'Specialists',
    icon: icon('M16 7a4 4 0 11-8 0 4 4 0 018 0zM5 21a7 7 0 0114 0'),
  },
  {
    id: ResourceType.REHAB,
    label: 'Rehab Centers',
    shortLabel: 'Rehab',
    icon: icon('M20.8 5.6a5.4 5.4 0 00-7.6 0L12 6.8l-1.2-1.2a5.4 5.4 0 10-7.6 7.6L12 21.8l8.8-8.6a5.4 5.4 0 000-7.6z'),
  },
  {
    id: ResourceType.SUPPORT,
    label: 'Support Groups',
    shortLabel: 'Support',
    icon: icon('M17 20h5v-2a3 3 0 00-5.4-1.8M17 20H7m10 0v-2c0-.7-.1-1.3-.4-1.8M7 20H2v-2a3 3 0 015.4-1.8M7 20v-2c0-.7.1-1.3.4-1.8m0 0a5 5 0 019.2 0M15 7a3 3 0 11-6 0 3 3 0 016 0zm6 3a2 2 0 11-4 0 2 2 0 014 0zM7 10a2 2 0 11-4 0 2 2 0 014 0z'),
  },
];

const STEPS = [
  {
    id: 'local-resources',
    title: 'Find Local Resources',
    body: 'Find MS specialists, rehabilitation centers and support groups near you.',
    cta: 'Explore the map',
    action: 'map' as const,
    tint: 'bg-brand-500',
    icon: (
      <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="2.2" aria-hidden="true">
        <path
          strokeLinecap="round"
          strokeLinejoin="round"
          d="M17.657 16.657L13.414 20.9a2 2 0 01-2.828 0l-4.243-4.243a8 8 0 1111.314 0z"
        />
        <path strokeLinecap="round" strokeLinejoin="round" d="M15 11a3 3 0 11-6 0 3 3 0 016 0z" />
      </svg>
    ),
  },
  {
    id: 'treatments',
    title: 'Explore Treatments',
    body: 'Learn about treatment options to discuss with your healthcare team.',
    cta: 'View treatments',
    action: 'TREATMENTS' as const,
    tint: 'bg-brand-600',
    icon: (
      <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="2.2" aria-hidden="true">
        <path
          strokeLinecap="round"
          strokeLinejoin="round"
          d="M10.5 20.5l10-10a4.95 4.95 0 10-7-7l-10 10a4.95 4.95 0 107 7zM8.5 8.5l7 7"
        />
      </svg>
    ),
  },
  {
    id: 'clinical-trials',
    title: 'Discover Clinical Trials',
    body: 'Explore MS research studies and review their eligibility information.',
    cta: 'Browse clinical trials',
    action: 'TRIALS' as const,
    tint: 'bg-brand-700',
    icon: icon(
      'M19.428 15.428a2 2 0 00-1.022-.547l-2.387-.477a6 6 0 00-3.86.517l-.318.158a6 6 0 01-3.86.517L6.05 15.21a2 2 0 00-1.806.547M8 4h8l-1 1v5.172a2 2 0 00.586 1.414l5 5c1.26 1.26.367 3.414-1.415 3.414H4.828c-1.782 0-2.674-2.154-1.414-3.414l5-5A2 2 0 009 10.172V5L8 4z',
      'h-5 w-5',
    ),
  },
];

const HomePage: React.FC<HomePageProps> = ({
  resources,
  activeTab,
  onTabChange,
  isLoading,
  isSyncing,
  lastSyncTime,
  onNavigate,
}) => {
  const revealRef = useScrollReveal<HTMLDivElement>([resources.length]);

  const stats = useMemo(() => {
    const count = (type: ResourceType) => resources.filter((r) => r.type === type).length;
    return [
      { label: 'MS specialists', value: count(ResourceType.SPECIALIST) },
      { label: 'Rehab centers', value: count(ResourceType.REHAB) },
      { label: 'Support groups', value: count(ResourceType.SUPPORT) },
    ];
  }, [resources]);

  const scrollToId = (id: string) => {
    document.getElementById(id)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  return (
    <div ref={revealRef}>
      {/* ---------------------------------------------------------------- Hero */}
      <section className="relative overflow-hidden border-b border-brand-200/70 bg-gradient-to-b from-[#fff9f4] via-[#fff4eb] to-[#fff4eb]">
        <div aria-hidden="true" className="pointer-events-none absolute inset-0 overflow-hidden">
          <div className="absolute -right-24 -top-24 h-72 w-72 rounded-full bg-brand-300/40 blur-3xl animate-blob-drift sm:h-96 sm:w-96" />
          <div
            className="absolute -bottom-32 -left-24 h-64 w-64 rounded-full bg-brand-400/25 blur-3xl animate-blob-drift sm:h-80 sm:w-80"
            style={{ animationDelay: '3s' }}
          />
        </div>

        <div className="relative mx-auto max-w-7xl px-4 py-10 sm:px-6 sm:py-16 lg:px-8 lg:py-20">
          <div className="mx-auto max-w-3xl text-center">
            <p className="animate-fade-down inline-flex max-w-full items-center gap-2 rounded-full border border-brand-200 bg-white/80 px-3.5 py-1.5 text-center text-[11px] font-black uppercase tracking-wider text-brand-800 backdrop-blur-sm sm:tracking-widest">
              <span className="relative flex h-2 w-2 shrink-0" aria-hidden="true">
                <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-brand-500 opacity-75" />
                <span className="relative inline-flex h-2 w-2 rounded-full bg-brand-600" />
              </span>
              <span>A free, student-led community initiative</span>
            </p>

            <h1
              className="animate-fade-up mt-5 text-balance text-3xl font-extrabold leading-[1.12] tracking-tight text-stone-900 sm:mt-6 sm:text-5xl lg:text-[3.5rem]"
              style={{ animationDelay: '80ms' }}
            >
              Built by an MS family,{' '}
              <span className="text-brand-700">for families affected by MS.</span>
            </h1>

            <p
              className="animate-fade-up mx-auto mt-5 max-w-2xl text-balance text-base leading-relaxed text-stone-700 sm:mt-6 sm:text-lg"
              style={{ animationDelay: '160ms' }}
            >
              Navigate your MS journey with greater confidence. Discover specialists, rehabilitation centers, support
              groups, treatment information and clinical trials — all in one place.
            </p>

            <div
              className="animate-fade-up mt-7 flex flex-col items-stretch justify-center gap-3 sm:mt-8 sm:flex-row sm:items-center"
              style={{ animationDelay: '240ms' }}
            >
              <button
                type="button"
                onClick={() => scrollToId('resource-map')}
                className="group inline-flex items-center justify-center gap-2 rounded-full bg-stone-900 px-7 py-3.5 text-sm font-bold text-white shadow-lg transition-all duration-200 hover:-translate-y-0.5 hover:bg-brand-600 hover:shadow-glow active:translate-y-0 sm:py-4"
              >
                Find MS Resources
                <svg viewBox="0 0 24 24" className="h-4 w-4 shrink-0 transition-transform duration-200 group-hover:translate-x-0.5" fill="none" stroke="currentColor" strokeWidth="2.5" aria-hidden="true">
                  <path strokeLinecap="round" strokeLinejoin="round" d="M9 5l7 7-7 7" />
                </svg>
              </button>
              <button
                type="button"
                onClick={() => scrollToId('getting-started')}
                className="group inline-flex items-center justify-center gap-2 rounded-full border-2 border-brand-300 bg-white/85 px-7 py-3.5 text-sm font-bold text-brand-900 backdrop-blur-sm transition-all duration-200 hover:-translate-y-0.5 hover:border-brand-500 hover:bg-white active:translate-y-0 sm:py-4"
              >
                Getting Started
                <svg viewBox="0 0 24 24" className="h-4 w-4 shrink-0 transition-transform duration-200 group-hover:translate-y-0.5" fill="none" stroke="currentColor" strokeWidth="2.5" aria-hidden="true">
                  <path strokeLinecap="round" strokeLinejoin="round" d="M19 14l-7 7m0 0l-7-7m7 7V3" />
                </svg>
              </button>
            </div>

            <dl
              className="animate-fade-up mx-auto mt-9 grid max-w-xl grid-cols-3 gap-2.5 sm:mt-10 sm:gap-5"
              style={{ animationDelay: '320ms' }}
            >
              {stats.map((stat) => (
                <div
                  key={stat.label}
                  className="rounded-2xl border border-brand-200/70 bg-white/80 px-2 py-3.5 backdrop-blur-sm transition-transform duration-200 hover:-translate-y-1 sm:px-4 sm:py-4"
                >
                  <dd className="text-2xl font-extrabold tabular-nums text-brand-700 sm:text-3xl">
                    {isLoading ? <span className="inline-block h-7 w-10 animate-pulse rounded bg-brand-100" /> : stat.value}
                  </dd>
                  <dt className="mt-1 text-[11px] font-bold uppercase tracking-wide text-stone-600 sm:text-xs sm:tracking-wider">
                    {stat.label === 'Rehab centers' ? (
                      <>
                        <span className="sm:hidden">Rehab centers</span>
                        <span className="hidden sm:inline">Rehabilitation centers</span>
                      </>
                    ) : (
                      stat.label
                    )}
                  </dt>
                </div>
              ))}
            </dl>

            <nav
              aria-label="Additional MS resources"
              className="animate-fade-up mt-4 flex flex-wrap items-center justify-center gap-x-5 gap-y-2 text-xs font-semibold text-stone-700 sm:text-sm"
              style={{ animationDelay: '360ms' }}
            >
              <span className="text-stone-600">Also explore:</span>
              <button
                type="button"
                onClick={() => onNavigate('TREATMENTS')}
                className="inline-flex items-center gap-1.5 text-brand-800 underline decoration-brand-300 underline-offset-4 transition-colors hover:text-brand-950 hover:decoration-brand-600"
              >
                {icon('M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2m-3 7h3m-3 4h3m-6-4h.01M9 16h.01')}
                <span>Treatment Information</span>
              </button>
              <button
                type="button"
                onClick={() => onNavigate('TRIALS')}
                className="inline-flex items-center gap-1.5 text-brand-800 underline decoration-brand-300 underline-offset-4 transition-colors hover:text-brand-950 hover:decoration-brand-600"
              >
                {icon('M19.428 15.428a2 2 0 00-1.022-.547l-2.387-.477a6 6 0 00-3.86.517l-.318.158a6 6 0 01-3.86.517L6.05 15.21a2 2 0 00-1.806.547M8 4h8l-1 1v5.172a2 2 0 00.586 1.414l5 5c1.26 1.26.367 3.414-1.415 3.414H4.828c-1.782 0-2.674-2.154-1.414-3.414l5-5A2 2 0 009 10.172V5L8 4z')}
                <span>Clinical Trials</span>
              </button>
            </nav>
          </div>
        </div>
      </section>

      {/* ------------------------------------------------------ Getting started */}
      <section
        id="getting-started"
        aria-labelledby="getting-started-heading"
        className="border-b border-brand-200/70 bg-white/50"
      >
        <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 sm:py-10 lg:px-8">
          <div className="reveal mx-auto mb-6 max-w-2xl text-center sm:mb-7">
            <h2 id="getting-started-heading" className="text-2xl font-extrabold tracking-tight text-stone-900 sm:text-3xl">
              Getting Started
            </h2>
            <p className="mt-1.5 text-sm leading-relaxed text-stone-600 sm:text-base">
              What would you like to explore today?
            </p>
          </div>

          <ul className="grid grid-cols-1 gap-4 md:grid-cols-3 md:gap-5">
            {STEPS.map((step, index) => (
              <li
                key={step.id}
                className="reveal group flex h-full flex-col rounded-2xl border border-brand-200/80 bg-white p-5 shadow-sm transition-all duration-300 hover:-translate-y-1 hover:border-brand-300 hover:shadow-md"
                style={{ transitionDelay: `${index * 60}ms` }}
              >
                <div className="flex items-center gap-3">
                  <span
                    className={`grid h-10 w-10 shrink-0 place-items-center rounded-xl text-white transition-transform duration-300 group-hover:scale-105 ${step.tint}`}
                    aria-hidden="true"
                  >
                    {step.icon}
                  </span>
                  <h3 className="text-base font-bold leading-snug text-stone-900 sm:text-lg">{step.title}</h3>
                </div>
                <p className="mt-2.5 flex-1 text-sm leading-relaxed text-stone-600">{step.body}</p>
                <button
                  type="button"
                  aria-label={`${step.cta}: ${step.title}`}
                  onClick={() => (step.action === 'map' ? scrollToId('resource-map') : onNavigate(step.action))}
                  className="mt-4 inline-flex min-h-[44px] w-full items-center justify-center gap-1.5 rounded-xl border border-brand-200/90 bg-brand-50/80 px-4 py-2.5 text-sm font-bold text-brand-800 transition-colors hover:border-brand-500 hover:bg-brand-600 hover:text-white sm:w-auto sm:self-start"
                >
                  <span>{step.cta}</span>
                  <svg
                    viewBox="0 0 24 24"
                    className="h-4 w-4 shrink-0 transition-transform duration-200 group-hover:translate-x-0.5"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2.5"
                    aria-hidden="true"
                  >
                    <path strokeLinecap="round" strokeLinejoin="round" d="M9 5l7 7-7 7" />
                  </svg>
                </button>
              </li>
            ))}
          </ul>
        </div>
      </section>

      {/* ----------------------------------------------------------- Map board */}
      <section id="resource-map" aria-labelledby="resource-map-heading" className="mx-auto max-w-7xl px-4 py-12 sm:px-6 sm:py-16 lg:px-8">
        <div className="reveal mb-6 flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <h2 id="resource-map-heading" className="text-2xl font-extrabold tracking-tight text-stone-900 sm:text-3xl">
              Resource map
            </h2>
            <p className="mt-1.5 max-w-xl text-sm leading-relaxed text-stone-600">
              Filter by category, then narrow by zip code and radius to see what is available near you.
            </p>
          </div>
          <p className="flex items-center gap-2 text-[11px] font-bold uppercase tracking-wider text-stone-400" aria-live="polite">
            <span
              className={`h-1.5 w-1.5 rounded-full ${isSyncing ? 'animate-pulse bg-brand-500' : 'bg-emerald-500'}`}
              aria-hidden="true"
            />
            {isSyncing
              ? 'Syncing latest listings'
              : lastSyncTime
                ? `Updated ${lastSyncTime.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })}`
                : 'Live listings'}
          </p>
        </div>

        {/* Category tabs — a scrollable strip on phones, a centered row on desktop. */}
        <div className="reveal -mx-4 mb-6 overflow-x-auto px-4 pb-2 hide-scrollbar sm:mx-0 sm:px-0 sm:pb-0">
          <div
            role="tablist"
            aria-label="Resource category"
            className="flex w-max min-w-full gap-2 sm:w-auto sm:flex-wrap sm:justify-center sm:gap-2.5"
          >
            {TABS.map((tab) => {
              const selected = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  role="tab"
                  aria-selected={selected}
                  onClick={() => onTabChange(tab.id)}
                  className={`inline-flex shrink-0 items-center gap-2 rounded-full px-5 py-3 text-sm font-bold shadow-sm transition-all duration-200 active:scale-95 ${
                    selected
                      ? 'bg-brand-600 text-white ring-4 ring-brand-200/60'
                      : 'border border-brand-200/80 bg-white/90 text-stone-700 hover:-translate-y-0.5 hover:bg-brand-50'
                  }`}
                >
                  {tab.icon}
                  <span className="sm:hidden">{tab.shortLabel}</span>
                  <span className="hidden sm:inline">{tab.label}</span>
                </button>
              );
            })}
          </div>
        </div>

        <div className="reveal">
          <MapBoard resources={resources} activeTab={activeTab} isLoading={isLoading} />
        </div>
      </section>

      {/* ----------------------------------------------------------------- CTA */}
      <section aria-labelledby="cta-heading" className="mx-auto max-w-7xl px-4 py-14 sm:px-6 sm:py-20 lg:px-8">
        <div className="reveal relative overflow-hidden rounded-3xl bg-stone-950 px-6 py-12 text-center shadow-2xl sm:px-12 sm:py-16">
          <div aria-hidden="true" className="pointer-events-none absolute inset-0">
            <div className="absolute -right-16 -top-16 h-64 w-64 rounded-full bg-brand-600/30 blur-3xl" />
            <div className="absolute -bottom-20 -left-10 h-56 w-56 rounded-full bg-brand-500/20 blur-3xl" />
          </div>
          <div className="relative mx-auto max-w-2xl">
            <h2 id="cta-heading" className="text-balance text-2xl font-extrabold tracking-tight text-white sm:text-3xl">
              Know an MS resource that belongs here?
            </h2>
            <p className="mx-auto mt-4 text-balance text-sm leading-relaxed text-stone-300 sm:text-base">
              Online submissions are temporarily unavailable while we build a secure submission workflow. You can still
              visit these pages to email us about adding a resource or reporting a listing that needs updating.
            </p>
            <div className="mt-8 flex flex-col gap-3 sm:flex-row sm:justify-center">
              <button
                type="button"
                onClick={() => onNavigate('JOIN')}
                className="rounded-full bg-brand-600 px-7 py-4 text-sm font-bold text-white shadow-lg transition-all duration-200 hover:-translate-y-0.5 hover:bg-brand-500 active:translate-y-0"
              >
                Register a resource
              </button>
              <button
                type="button"
                onClick={() => onNavigate('CONTACT')}
                className="rounded-full border-2 border-stone-700 px-7 py-4 text-sm font-bold text-stone-200 transition-all duration-200 hover:-translate-y-0.5 hover:border-brand-500 hover:text-white active:translate-y-0"
              >
                Report an issue
              </button>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
};

export default HomePage;
