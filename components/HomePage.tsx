import React, { useMemo } from 'react';
import MapBoard from './MapBoard';
import { ALL_RESOURCES_ICON_PATH, ResourceCategoryIcon } from './ResourceCategoryIcon';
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
    icon: icon(ALL_RESOURCES_ICON_PATH),
  },
  {
    id: ResourceType.SPECIALIST,
    label: 'MS Specialists',
    shortLabel: 'Specialists',
    icon: <ResourceCategoryIcon type={ResourceType.SPECIALIST} />,
  },
  {
    id: ResourceType.REHAB,
    label: 'Rehab Centers',
    shortLabel: 'Rehab',
    icon: <ResourceCategoryIcon type={ResourceType.REHAB} />,
  },
  {
    id: ResourceType.SUPPORT,
    label: 'Support Groups',
    shortLabel: 'Support',
    icon: <ResourceCategoryIcon type={ResourceType.SUPPORT} />,
  },
];

const STEPS = [
  {
    id: 'local-resources',
    title: 'Find Local Resources',
    body: 'Find MS specialists, rehabilitation centers and support groups near you.',
    cta: 'Explore the map',
    action: 'map' as const,
    icon: (
      <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="2.1" aria-hidden="true">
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
    icon: (
      <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="2.1" aria-hidden="true">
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
      <section className="border-b border-brand-200 bg-mist">
        <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 sm:py-12 lg:px-8 lg:py-16">
          <div className="grid grid-cols-1 items-center gap-8 lg:grid-cols-12 lg:gap-12">
            {/* Messaging column */}
            <div className="min-w-0 text-center lg:col-span-7 lg:text-left">
              <p className="text-xs font-semibold tracking-wide text-brand-600 sm:text-sm">
                A free, student-led community initiative
              </p>

              <h1 className="mt-3 text-balance text-3xl font-extrabold leading-[1.12] tracking-tight text-brand-800 sm:text-5xl lg:text-[3.35rem]">
                Helping families navigate MS,{' '}
                <span className="text-accent-600">together.</span>
              </h1>

              <p className="mx-auto mt-4 max-w-2xl text-balance text-base leading-relaxed text-charcoal sm:mt-5 sm:text-lg lg:mx-0">
                Navigate your MS journey with greater confidence. Discover specialists, rehabilitation centers, support
                groups, treatment information and clinical trials — all in one place.
              </p>

              <div className="mt-6 flex flex-col items-stretch justify-center gap-3 sm:mt-7 sm:flex-row sm:items-center lg:justify-start">
                <button
                  type="button"
                  onClick={() => scrollToId('resource-map')}
                  className="group inline-flex min-h-[48px] items-center justify-center gap-2 whitespace-nowrap rounded-xl bg-brand-600 px-6 py-3 text-sm font-bold text-white shadow-sm transition-colors duration-200 hover:bg-brand-700 active:bg-brand-800"
                >
                  Find MS Resources
                  <svg
                    viewBox="0 0 24 24"
                    className="h-4 w-4 shrink-0 transition-transform duration-200 group-hover:translate-x-0.5"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2.4"
                    aria-hidden="true"
                  >
                    <path strokeLinecap="round" strokeLinejoin="round" d="M9 5l7 7-7 7" />
                  </svg>
                </button>
                <button
                  type="button"
                  onClick={() => scrollToId('getting-started')}
                  className="group inline-flex min-h-[48px] items-center justify-center gap-2 whitespace-nowrap rounded-xl border-2 border-brand-600 bg-white px-6 py-3 text-sm font-bold text-brand-800 transition-colors duration-200 hover:bg-brand-50 active:bg-brand-100"
                >
                  Getting Started
                  <svg
                    viewBox="0 0 24 24"
                    className="h-4 w-4 shrink-0 transition-transform duration-200 group-hover:translate-y-0.5"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2.4"
                    aria-hidden="true"
                  >
                    <path strokeLinecap="round" strokeLinejoin="round" d="M19 14l-7 7m0 0l-7-7m7 7V3" />
                  </svg>
                </button>
              </div>

              <dl className="mx-auto mt-7 grid max-w-xl grid-cols-3 gap-2.5 sm:mt-8 sm:gap-4 lg:mx-0">
                {stats.map((stat) => (
                  <div
                    key={stat.label}
                    className="rounded-xl border border-brand-200 bg-white px-2 py-3 shadow-xs sm:px-4 sm:py-3.5"
                  >
                    <dd className="text-2xl font-extrabold tabular-nums text-accent-600 sm:text-3xl">
                      {isLoading ? (
                        <span className="inline-block h-7 w-10 animate-pulse rounded bg-brand-100" />
                      ) : (
                        stat.value
                      )}
                    </dd>
                    <dt className="mt-1 text-[11px] font-semibold leading-snug text-muted sm:text-xs">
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
                className="mt-4 flex flex-wrap items-center justify-center gap-x-5 gap-y-2 text-xs font-semibold text-charcoal sm:text-sm lg:justify-start"
              >
                <span className="text-muted">Also explore:</span>
                <button
                  type="button"
                  onClick={() => onNavigate('TREATMENTS')}
                  className="inline-flex min-h-[44px] items-center gap-1.5 text-brand-600 underline decoration-brand-300 underline-offset-4 transition-colors hover:text-brand-800 hover:decoration-brand-600 sm:min-h-0"
                >
                  {icon('M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2m-3 7h3m-3 4h3m-6-4h.01M9 16h.01')}
                  <span>Treatment Information</span>
                </button>
                <button
                  type="button"
                  onClick={() => onNavigate('TRIALS')}
                  className="inline-flex min-h-[44px] items-center gap-1.5 text-brand-600 underline decoration-brand-300 underline-offset-4 transition-colors hover:text-brand-800 hover:decoration-brand-600 sm:min-h-0"
                >
                  {icon('M19.428 15.428a2 2 0 00-1.022-.547l-2.387-.477a6 6 0 00-3.86.517l-.318.158a6 6 0 01-3.86.517L6.05 15.21a2 2 0 00-1.806.547M8 4h8l-1 1v5.172a2 2 0 00.586 1.414l5 5c1.26 1.26.367 3.414-1.415 3.414H4.828c-1.782 0-2.674-2.154-1.414-3.414l5-5A2 2 0 009 10.172V5L8 4z')}
                  <span>Clinical Trials</span>
                </button>
              </nav>
            </div>

            {/* Editorial photograph column */}
            <div className="mx-auto w-full max-w-md lg:col-span-5 lg:max-w-none">
              <div className="aspect-[4/3] overflow-hidden rounded-2xl border border-brand-200 bg-white shadow-sm">
                <img
                  src="/images/hero-family-support.webp"
                  alt="Two adult women from different generations smiling warmly while exploring information together on a laptop at a sunlit home table"
                  width={1200}
                  height={900}
                  loading="eager"
                  decoding="async"
                  fetchPriority="high"
                  className="h-full w-full object-cover object-center"
                />
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* ------------------------------------------------------ Getting started */}
      <section
        id="getting-started"
        aria-labelledby="getting-started-heading"
        className="border-b border-brand-200/80 bg-ivory"
      >
        <div className="mx-auto max-w-7xl px-4 py-10 sm:px-6 sm:py-12 lg:px-8">
          <div className="reveal mx-auto mb-7 max-w-2xl text-center">
            <h2 id="getting-started-heading" className="text-2xl font-extrabold tracking-tight text-brand-800 sm:text-3xl">
              Getting Started
            </h2>
            <p className="mt-1.5 text-sm leading-relaxed text-muted sm:text-base">
              What would you like to explore today?
            </p>
          </div>

          <ul className="grid grid-cols-1 gap-4 md:grid-cols-3 md:gap-5">
            {STEPS.map((step, index) => (
              <li
                key={step.id}
                className="reveal group flex h-full flex-col rounded-2xl border border-brand-200 bg-white p-5 shadow-xs transition-all duration-200 hover:-translate-y-0.5 hover:border-brand-300 hover:shadow-sm sm:p-6"
                style={{ transitionDelay: `${index * 60}ms` }}
              >
                <div className="flex items-center gap-3.5">
                  <span
                    className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-brand-100 text-brand-600 transition-colors duration-200 group-hover:bg-brand-600 group-hover:text-white"
                    aria-hidden="true"
                  >
                    {step.icon}
                  </span>
                  <h3 className="text-base font-bold leading-snug text-brand-800 sm:text-lg">{step.title}</h3>
                </div>
                <p className="mt-3 flex-1 text-sm leading-relaxed text-charcoal">{step.body}</p>
                <button
                  type="button"
                  aria-label={`${step.cta}: ${step.title}`}
                  onClick={() => (step.action === 'map' ? scrollToId('resource-map') : onNavigate(step.action))}
                  className="mt-4 inline-flex min-h-[44px] w-full items-center justify-center gap-1.5 rounded-xl border border-brand-200 bg-mist px-4 py-2.5 text-sm font-bold text-brand-800 transition-colors hover:border-brand-600 hover:bg-brand-600 hover:text-white sm:w-auto sm:self-start"
                >
                  <span>{step.cta}</span>
                  <svg
                    viewBox="0 0 24 24"
                    className="h-4 w-4 shrink-0 transition-transform duration-200 group-hover:translate-x-0.5"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2.4"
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
            <h2 id="resource-map-heading" className="text-2xl font-extrabold tracking-tight text-brand-800 sm:text-3xl">
              Resource map
            </h2>
            <p className="mt-1.5 max-w-xl text-sm leading-relaxed text-muted">
              Filter by category, then narrow by zip code and radius to see what is available near you.
            </p>
          </div>
          <p className="flex items-center gap-2 text-xs font-semibold text-muted" aria-live="polite">
            <span
              className={`h-2 w-2 rounded-full ${isSyncing ? 'animate-pulse bg-accent-600' : 'bg-brand-600'}`}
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
                  className={`inline-flex min-h-[44px] shrink-0 items-center gap-2 whitespace-nowrap rounded-xl px-5 py-2.5 text-sm font-bold transition-colors duration-200 ${
                    selected
                      ? 'bg-brand-600 text-white shadow-sm'
                      : 'border border-brand-200 bg-white text-charcoal hover:border-brand-300 hover:bg-mist'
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

      {/* ----------------------------------------------- Founder introduction */}
      <section aria-labelledby="founder-intro-heading" className="border-y border-brand-200/80 bg-mist">
        <div className="mx-auto max-w-4xl px-4 py-10 sm:px-6 sm:py-12 lg:px-8">
          <div className="reveal flex flex-col items-center gap-6 rounded-2xl border border-brand-200 bg-white p-6 text-center shadow-xs sm:flex-row sm:items-center sm:gap-8 sm:p-8 sm:text-left">
            <div className="aspect-[4/5] w-32 shrink-0 overflow-hidden rounded-2xl border border-brand-200 bg-mist sm:w-36">
              <img
                src="/images/zyva-founder.webp"
                alt="Zyva, founder of Connect MS"
                width={360}
                height={450}
                loading="lazy"
                decoding="async"
                className="h-full w-full object-cover object-top"
              />
            </div>

            <div className="min-w-0 flex-1">
              <h2
                id="founder-intro-heading"
                className="text-balance text-xl font-extrabold tracking-tight text-brand-800 sm:text-2xl"
              >
                Meet Zyva, the founder of Connect MS
              </h2>
              <p className="mt-3 max-w-prose text-sm leading-relaxed text-charcoal sm:text-base">
                Inspired by the resilience and experiences of people living with multiple sclerosis,
                Zyva founded and developed Connect MS to make finding information, resources, and
                support a little easier for individuals and families navigating MS.
              </p>
              <button
                type="button"
                onClick={() => onNavigate('ABOUT')}
                className="group mt-5 inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl border-2 border-brand-600 bg-white px-5 py-2.5 text-sm font-bold text-brand-800 transition-colors hover:bg-brand-600 hover:text-white"
              >
                <span>Read my story</span>
                <svg
                  viewBox="0 0 24 24"
                  className="h-4 w-4 shrink-0 transition-transform duration-200 group-hover:translate-x-0.5"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2.4"
                  aria-hidden="true"
                >
                  <path strokeLinecap="round" strokeLinejoin="round" d="M9 5l7 7-7 7" />
                </svg>
              </button>
            </div>
          </div>
        </div>
      </section>

      {/* ----------------------------------------------------------------- CTA */}
      <section aria-labelledby="cta-heading" className="mx-auto max-w-7xl px-4 py-12 sm:px-6 sm:py-16 lg:px-8">
        <div className="reveal rounded-2xl border border-brand-800 bg-brand-900 px-6 py-10 text-center shadow-sm sm:px-12 sm:py-14">
          <div className="mx-auto max-w-2xl">
            <h2 id="cta-heading" className="text-balance text-2xl font-extrabold tracking-tight text-white sm:text-3xl">
              Know an MS resource that belongs here?
            </h2>
            <p className="mx-auto mt-4 text-balance text-sm leading-relaxed text-[#E2EFEC] sm:text-base">
              Online submissions are temporarily unavailable while we build a secure submission workflow. You can still
              visit these pages to email us about adding a resource or reporting a listing that needs updating.
            </p>
            <div className="mt-7 flex flex-col gap-3 sm:flex-row sm:justify-center">
              <button
                type="button"
                onClick={() => onNavigate('JOIN')}
                className="min-h-[48px] rounded-xl bg-accent-600 px-7 py-3 text-sm font-bold text-white shadow-sm transition-colors duration-200 hover:bg-accent-700"
              >
                Register a resource
              </button>
              <button
                type="button"
                onClick={() => onNavigate('CONTACT')}
                className="min-h-[48px] rounded-xl border-2 border-brand-300 px-7 py-3 text-sm font-bold text-white transition-colors duration-200 hover:bg-brand-800"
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
