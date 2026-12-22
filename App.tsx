import React, { useCallback, useEffect, useRef, useState } from 'react';
import { StorageService } from './services/storage';
import { CSVService } from './services/csvService';
import HomePage from './components/HomePage';
import Header from './components/Header';
import Footer from './components/Footer';
import MobileNav from './components/MobileNav';
import Seo from './components/Seo';
import SubmissionForm from './components/SubmissionForm';
import TrialsBoard from './components/TrialsBoard';
import TreatmentsBoard from './components/TreatmentsBoard';
import { ClinicalTrial, Resource, ResourceFilter, ResourceType, Treatment } from './types';
import {
  REHAB_CSV_DATA,
  REHAB_LIVE_CSV_URL,
  SPECIALISTS_LIVE_CSV_URL,
  SUPPORT_GROUPS_CSV_DATA,
  SUPPORT_GROUPS_LIVE_CSV_URL,
  TREATMENTS_CSV_DATA,
  TREATMENTS_LIVE_CSV_URL,
  TRIALS_CSV_DATA,
  TRIALS_LIVE_CSV_URL,
} from './constants';
import { SITE_EMAIL, SITE_NAME } from './seo';
import { useRouter } from './hooks/useRouter';

/** Background refresh cadence for the published Google Sheets. */
const SYNC_INTERVAL_MS = 5 * 60 * 1000;

const dedupeResources = (items: Resource[]): Resource[] => {
  const seen = new Set<string>();
  return items.filter((r) => {
    if (!r || !r.id || seen.has(r.id)) return false;
    seen.add(r.id);
    return true;
  });
};

const App: React.FC = () => {
  const { route, page, navigate } = useRouter();

  const [activeTab, setActiveTab] = useState<ResourceFilter>('ALL');
  const [resources, setResources] = useState<Resource[]>([]);
  const [trials, setTrials] = useState<ClinicalTrial[]>([]);
  const [treatments, setTreatments] = useState<Treatment[]>([]);

  const [isSyncing, setIsSyncing] = useState(false);
  const [isInitialLoading, setIsInitialLoading] = useState(true);
  const [lastSyncTime, setLastSyncTime] = useState<Date | null>(null);

  // Page transition: re-key the main element so content fades in on each route.
  const [transitionKey, setTransitionKey] = useState(0);
  const pendingSectionRef = useRef<string | null>(null);

  useEffect(() => {
    setTransitionKey((k) => k + 1);
  }, [page]);

  const scrollToSection = useCallback((id: string) => {
    const target = document.getElementById(id);
    if (!target) return false;
    const prefersReducedMotion =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    target.scrollIntoView({ behavior: prefersReducedMotion ? 'auto' : 'smooth', block: 'start' });
    return true;
  }, []);

  const navigateToResources = useCallback(() => {
    if (page === 'HOME') {
      pendingSectionRef.current = null;
      scrollToSection('resource-map');
      return;
    }
    pendingSectionRef.current = 'resource-map';
    navigate('HOME', { keepScroll: true });
  }, [navigate, page, scrollToSection]);

  useEffect(() => {
    if (page !== 'HOME') return;
    const sectionId = pendingSectionRef.current;
    if (!sectionId) return;

    let rafInner = 0;
    const rafOuter = requestAnimationFrame(() => {
      rafInner = requestAnimationFrame(() => {
        if (scrollToSection(sectionId)) {
          pendingSectionRef.current = null;
        }
      });
    });

    return () => {
      cancelAnimationFrame(rafOuter);
      cancelAnimationFrame(rafInner);
    };
  }, [page, transitionKey, scrollToSection]);

  const syncLiveResources = useCallback(async (isInitial = false) => {
    setIsSyncing(true);
    if (isInitial) setIsInitialLoading(true);

    try {
      const [liveSpecialists, liveRehabs, liveSupportGroups, liveTreatments, liveTrials] = await Promise.all([
        CSVService.fetchExternalData(SPECIALISTS_LIVE_CSV_URL, ResourceType.SPECIALIST),
        CSVService.fetchExternalData(REHAB_LIVE_CSV_URL, ResourceType.REHAB),
        CSVService.fetchExternalData(SUPPORT_GROUPS_LIVE_CSV_URL, ResourceType.SUPPORT),
        CSVService.fetchExternalTreatments(TREATMENTS_LIVE_CSV_URL),
        CSVService.fetchExternalTrials(TRIALS_LIVE_CSV_URL),
      ]);

      setResources((prev) => {
        const isLiveCategory = (t: ResourceType) =>
          t === ResourceType.SPECIALIST || t === ResourceType.REHAB || t === ResourceType.SUPPORT;
        const others = prev.filter((r) => !isLiveCategory(r.type));
        // An empty result means the fetch failed or the sheet is empty; keep what we already show.
        const keep = (live: Resource[], type: ResourceType) =>
          live.length > 0 ? live : prev.filter((r) => r.type === type);

        const next = dedupeResources([
          ...others,
          ...keep(liveSpecialists, ResourceType.SPECIALIST),
          ...keep(liveRehabs, ResourceType.REHAB),
          ...keep(liveSupportGroups, ResourceType.SUPPORT),
        ]);

        // Returning `prev` when nothing changed keeps the map from re-fitting its view.
        return sameResourceIds(prev, next) ? prev : next;
      });

      if (liveTreatments.length > 0) setTreatments(liveTreatments);
      if (liveTrials.length > 0) setTrials(liveTrials);
      setLastSyncTime(new Date());
    } catch (err) {
      console.warn('[App] Live resource sync failed:', err);
    } finally {
      setIsSyncing(false);
      if (isInitial) setIsInitialLoading(false);
    }
  }, []);

  useEffect(() => {
    // 1. Seed from local storage plus the bundled static fallback data.
    const localData = StorageService.getResources();
    const staticRehab = CSVService.parseCSV(REHAB_CSV_DATA, ResourceType.REHAB);
    const staticSupport = CSVService.parseCSV(SUPPORT_GROUPS_CSV_DATA, ResourceType.SUPPORT);
    setResources(dedupeResources([...localData, ...staticRehab, ...staticSupport]));
    setTrials(CSVService.parseTrialsCSV(TRIALS_CSV_DATA));
    setTreatments(CSVService.parseTreatmentsCSV(TREATMENTS_CSV_DATA));

    // 2. Pull the live published sheets.
    void syncLiveResources(true);

    // 3. Refresh periodically, but only while the tab is actually visible.
    const interval = setInterval(() => {
      if (document.visibilityState === 'visible') void syncLiveResources(false);
    }, SYNC_INTERVAL_MS);

    return () => clearInterval(interval);
  }, [syncLiveResources]);

  const renderTrialsPage = () => (
    <div className="mx-auto max-w-7xl px-4 py-12 sm:px-6 lg:px-8">
      <div className="mb-10 text-center">
        <h1 className="text-3xl font-extrabold tracking-tight text-stone-900 sm:text-4xl">
          Multiple sclerosis clinical trials
        </h1>
        <p className="mx-auto mt-4 max-w-2xl text-balance text-base text-stone-600 sm:text-lg">
          Active clinical trials and observational studies curated for the MS community. Filter by status, condition,
          intervention, age range or location.
        </p>
      </div>
      <TrialsBoard trials={trials} />
    </div>
  );

  const renderTreatmentsPage = () => (
    <div className="mx-auto max-w-7xl px-4 py-12 sm:px-6 lg:px-8">
      <div className="mb-8 text-center">
        <h1 className="text-3xl font-extrabold tracking-tight text-stone-900 sm:text-4xl">
          MS treatments &amp; disease-modifying therapies
        </h1>
        <p className="mx-auto mt-4 max-w-2xl text-balance text-base text-stone-600 sm:text-lg">
          Educational reference information on FDA-approved disease-modifying therapies for multiple sclerosis. Compare
          administration methods, dosing schedules and source links, and review any treatment decision with your
          healthcare professional.
        </p>
      </div>

      <aside
        role="note"
        aria-labelledby="treatments-medical-notice-heading"
        className="mb-8 rounded-2xl border border-amber-300/90 bg-amber-50/90 p-5 text-left text-sm leading-relaxed text-stone-800 shadow-sm sm:p-6"
      >
        <div className="flex items-start gap-3">
          <span
            aria-hidden="true"
            className="mt-0.5 inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-amber-200/80 text-amber-900"
          >
            <svg className="h-4 w-4" fill="none" stroke="currentColor" viewBox="0 0 24 24" strokeWidth="2.2">
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                d="M12 9v4m0 4h.01M10.29 3.86L1.82 18a2 2 0 001.71 3h16.94a2 2 0 001.71-3L13.71 3.86a2 2 0 00-3.42 0z"
              />
            </svg>
          </span>
          <div className="min-w-0 flex-1 space-y-3">
            <h2 id="treatments-medical-notice-heading" className="text-base font-bold text-stone-900">
              Important medical information
            </h2>
            <p>
              This treatment directory is provided for educational and informational purposes. Information has been
              compiled from publicly available resources, including the National Multiple Sclerosis Society.
            </p>
            <p>
              Treatment options, indications, administration guidelines and safety information may change over time.
              This information is not intended to provide medical advice, diagnosis, treatment recommendations or an
              endorsement of any medication.
            </p>
            <p>
              Always consult your healthcare professional and the current FDA-approved prescribing information before
              making treatment decisions.
            </p>
            <ul
              aria-label="Treatment reference resources"
              className="flex flex-col gap-2 border-t border-amber-200/90 pt-3 sm:flex-row sm:flex-wrap sm:items-center sm:gap-x-6 sm:gap-y-2"
            >
              <li>
                <a
                  href="https://www.nationalmssociety.org/managing-ms/treating-ms/disease-modifying-therapies"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 font-semibold text-brand-800 underline decoration-brand-400 underline-offset-2 transition hover:text-brand-950"
                >
                  National Multiple Sclerosis Society
                  <svg className="h-3.5 w-3.5 shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
                    <path
                      d="M10 6H6a2 2 0 00-2 2v10a2 2 0 002 2h10a2 2 0 002-2v-4M14 4h6m0 0v6m0-6L10 14"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      strokeWidth="2"
                    />
                  </svg>
                </a>
              </li>
              <li>
                <a
                  href="https://www.accessdata.fda.gov/scripts/cder/daf/"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 font-semibold text-brand-800 underline decoration-brand-400 underline-offset-2 transition hover:text-brand-950"
                >
                  FDA Drugs@FDA
                  <svg className="h-3.5 w-3.5 shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
                    <path
                      d="M10 6H6a2 2 0 00-2 2v10a2 2 0 002 2h10a2 2 0 002-2v-4M14 4h6m0 0v6m0-6L10 14"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      strokeWidth="2"
                    />
                  </svg>
                </a>
              </li>
            </ul>
          </div>
        </div>
      </aside>

      <TreatmentsBoard treatments={treatments} />
    </div>
  );

  const renderAbout = () => (
    <div className="mx-auto max-w-3xl px-4 py-12 sm:px-6 lg:px-8">
      <h1 className="mb-8 text-center text-3xl font-extrabold tracking-tight text-stone-900 sm:text-4xl">
        About {SITE_NAME}
      </h1>
      <article className="space-y-5 rounded-2xl border border-brand-200/80 bg-white/90 p-6 text-base leading-relaxed text-stone-800 shadow-xl sm:p-10 sm:text-lg">
        <p>
          When I was in first grade, my mom was diagnosed with multiple sclerosis (MS). Her diagnosis had a profound
          impact on my family. Suddenly, the dynamic within our family changed. My mom, who had always been the person
          caring for me, was now someone my dad and I had to help care for. No one in my family had heard of MS before
          and had no history of the disease. We quickly realized how difficult it could be to find clear, accessible
          information and resources. It took months of doctor&rsquo;s appointments and countless hours of research to
          begin understanding what MS meant for my mom and our family.
        </p>
        <p>
          As her disease progressed, I became increasingly aware of another challenge: finding the right resources.
          While there are many organizations dedicated to supporting people with MS, information about specialists,
          support groups, rehabilitation centers, treatment options, and clinical trials is often spread across
          different websites and platforms. Finding what you need can take time, especially when you are already
          navigating the challenges of living with a chronic illness.
        </p>
        <p>
          I created this website to make that process easier. My hope is to provide people living with MS, along with
          their families, caregivers, and friends, with an accessible place to find useful information and resources in
          one place. Whether you have recently received a diagnosis or have been living with MS for years, I hope this
          website helps make it easier to find the support and resources you need.
        </p>
      </article>
    </div>
  );

  const renderContact = () => (
    <div className="mx-auto max-w-xl px-4 py-12 sm:px-6 lg:px-8">
      <h1 className="mb-2 text-center text-3xl font-extrabold tracking-tight text-stone-900 sm:text-4xl">
        Connect with us
      </h1>
      <p className="mb-10 text-center leading-relaxed text-stone-600">
        Share feedback, report an out-of-date listing, or ask a general question about the directory.
      </p>

      <div className="rounded-2xl border border-brand-200/80 bg-white/90 p-6 text-center shadow-xl sm:p-10">
        <span className="mx-auto mb-4 inline-flex h-14 w-14 items-center justify-center rounded-full bg-brand-100 text-brand-700">
          <svg className="h-7 w-7" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
            <path
              strokeLinecap="round"
              strokeLinejoin="round"
              strokeWidth="2"
              d="M3 8l9 6 9-6M5 19h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v10a2 2 0 002 2z"
            />
          </svg>
        </span>
        <h2 className="mb-3 text-xl font-bold text-stone-900 sm:text-2xl">
          Online submissions are temporarily unavailable
        </h2>
        <p className="leading-relaxed text-stone-700">
          Our online contact form is not active yet while we prepare a secure submission workflow. For general
          inquiries, feedback, or corrections to a listing, please email us at{' '}
          <a href={`mailto:${SITE_EMAIL}`} className="font-bold text-brand-700 underline hover:text-brand-800">
            {SITE_EMAIL}
          </a>
          .
        </p>
        <p className="mt-6 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm leading-relaxed text-amber-950">
          <strong>Privacy notice:</strong> Please do not send personal medical information, diagnoses, test results, or
          other sensitive health details by email.
        </p>
      </div>
    </div>
  );

  const renderJoin = () => (
    <div className="mx-auto max-w-4xl px-4 py-12 sm:px-6 lg:px-8">
      <div className="mb-10 text-center">
        <h1 className="text-3xl font-extrabold tracking-tight text-stone-900 sm:text-4xl">Register a resource</h1>
        <p className="mx-auto mt-4 max-w-2xl text-balance text-base text-stone-600">
          Help people with MS find clinics, rehabilitation centers and support groups in their area.
        </p>
      </div>
      <SubmissionForm />
    </div>
  );

  const renderAdminUnavailable = () => (
    <div className="flex min-h-[70vh] items-center justify-center px-4 py-12">
      <div className="w-full max-w-md rounded-2xl border border-brand-200/80 bg-white p-8 text-center shadow-2xl sm:p-10">
        <h1 className="mb-4 text-2xl font-extrabold tracking-tight text-stone-900 sm:text-3xl">
          Staff portal unavailable
        </h1>
        <p className="leading-relaxed text-stone-600">
          The staff portal is not yet available. Access is currently disabled while secure authentication and
          authorization are being implemented.
        </p>
        <button
          type="button"
          onClick={() => navigate('HOME')}
          className="mt-8 w-full rounded-xl bg-stone-900 py-4 text-xs font-black uppercase tracking-widest text-white shadow-lg transition hover:bg-brand-600"
        >
          Back to public site
        </button>
      </div>
    </div>
  );

  const renderContent = () => {
    switch (page) {
      case 'ADMIN':
        return renderAdminUnavailable();
      case 'ABOUT':
        return renderAbout();
      case 'CONTACT':
        return renderContact();
      case 'JOIN':
        return renderJoin();
      case 'TRIALS':
        return renderTrialsPage();
      case 'TREATMENTS':
        return renderTreatmentsPage();
      default:
        return (
          <HomePage
            resources={resources}
            activeTab={activeTab}
            onTabChange={setActiveTab}
            isLoading={isInitialLoading}
            isSyncing={isSyncing}
            lastSyncTime={lastSyncTime}
            onNavigate={navigate}
          />
        );
    }
  };

  return (
    <div className="flex min-h-screen flex-col bg-[#fff4eb] font-sans text-stone-900">
      <Seo route={route} />
      <a href="#main-content" className="skip-link">
        Skip to main content
      </a>

      <Header currentPage={page} onNavigate={navigate} />

      <main id="main-content" tabIndex={-1} className="flex-grow focus:outline-none">
        <div key={transitionKey} className="animate-fade-in">
          {renderContent()}
        </div>
      </main>

      <Footer onNavigate={navigate} />

      <MobileNav
        currentPage={page}
        onNavigate={navigate}
        onNavigateToResources={navigateToResources}
      />
    </div>
  );
};

/** Cheap identity check so a no-op background sync does not remount the map. */
function sameResourceIds(a: Resource[], b: Resource[]): boolean {
  if (a.length !== b.length) return false;
  for (let i = 0; i < a.length; i++) {
    if (a[i].id !== b[i].id) return false;
  }
  return true;
}

export default App;
