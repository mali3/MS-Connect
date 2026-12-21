import React, { useCallback, useEffect, useState } from 'react';
import { StorageService } from './services/storage';
import { CSVService } from './services/csvService';
import HomePage from './components/HomePage';
import Header from './components/Header';
import Footer from './components/Footer';
import Seo from './components/Seo';
import SubmissionForm from './components/SubmissionForm';
import AdminPanel from './components/AdminPanel';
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
  const [adminAuth, setAdminAuth] = useState(false);

  const [passwordInput, setPasswordInput] = useState('');
  const [loginError, setLoginError] = useState<string | null>(null);
  const [loginPending, setLoginPending] = useState(false);

  const [isSyncing, setIsSyncing] = useState(false);
  const [isInitialLoading, setIsInitialLoading] = useState(true);
  const [lastSyncTime, setLastSyncTime] = useState<Date | null>(null);

  const [contactForm, setContactForm] = useState({ name: '', email: '', message: '' });
  const [contactState, setContactState] = useState<'idle' | 'sending' | 'sent' | 'error'>('idle');

  // Page transition: re-key the main element so content fades in on each route.
  const [transitionKey, setTransitionKey] = useState(0);
  useEffect(() => {
    setTransitionKey((k) => k + 1);
  }, [page]);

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

  const handleAdminLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoginError(null);
    setLoginPending(true);
    try {
      const res = await fetch('/api/admin/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ password: passwordInput }),
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok && data?.success) {
        setAdminAuth(true);
        setPasswordInput('');
      } else {
        setLoginError(data?.error || 'Invalid password.');
      }
    } catch {
      setLoginError('Could not reach the server. Please try again.');
    } finally {
      setLoginPending(false);
    }
  };

  const handleContactSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setContactState('sending');

    StorageService.saveMessage({
      id: `${Date.now()}_${Math.random().toString(36).slice(2, 8)}`,
      name: contactForm.name,
      email: contactForm.email,
      message: contactForm.message,
      date: new Date().toISOString(),
    });

    const subject = `${SITE_NAME} feedback from ${contactForm.name}`;
    const text = `Name: ${contactForm.name}\nSender Email: ${contactForm.email}\n\nMessage:\n${contactForm.message}`;

    try {
      // Previously a mailto: navigation fired at the same time as this request,
      // which cancelled it before it ever reached the server.
      const res = await fetch('/api/send-email', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ replyTo: contactForm.email, subject, text }),
      });
      const data = await res.json().catch(() => null);
      if (!res.ok || !data || data.success !== true || data.delivered !== true) {
        throw new Error(`Request failed with ${res.status}`);
      }
      setContactState('sent');
      setContactForm({ name: '', email: '', message: '' });
    } catch (err) {
      console.error('[App] Contact submission failed:', err);
      setContactState('error');
    }
  };

  const inputClass =
    'w-full rounded-lg border-2 border-brand-100 bg-brand-50/40 px-4 py-3 outline-none transition focus:border-brand-500 focus:bg-white';
  const labelClass = 'mb-2 block text-xs font-black uppercase tracking-widest text-stone-500';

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
      <div className="mb-10 text-center">
        <h1 className="text-3xl font-extrabold tracking-tight text-stone-900 sm:text-4xl">
          MS treatments &amp; disease-modifying therapies
        </h1>
        <p className="mx-auto mt-4 max-w-2xl text-balance text-base text-stone-600 sm:text-lg">
          A directory of FDA-approved disease-modifying therapies for multiple sclerosis. Compare administration
          methods, dosing frequency and clinical indications.
        </p>
      </div>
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
          When I was 10 years old, my mom was diagnosed with multiple sclerosis (MS). Her diagnosis had a profound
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
        Share feedback, report an out-of-date listing, or ask for help finding a resource.
      </p>

      {contactState === 'sent' ? (
        <div className="animate-scale-in rounded-2xl border border-brand-200 bg-brand-50 p-10 text-center shadow-lg">
          <span className="mx-auto mb-4 grid h-14 w-14 place-items-center rounded-full bg-brand-100">
            <svg viewBox="0 0 24 24" className="h-7 w-7 text-brand-600" fill="none" stroke="currentColor" strokeWidth="2.5" aria-hidden="true">
              <path strokeLinecap="round" strokeLinejoin="round" d="M5 13l4 4L19 7" />
            </svg>
          </span>
          <h2 className="mb-2 text-2xl font-bold text-brand-950">Message received</h2>
          <p className="text-brand-900">Thank you &mdash; we appreciate your feedback and will read every word.</p>
          <button
            type="button"
            onClick={() => setContactState('idle')}
            className="mt-6 rounded-lg bg-brand-600 px-6 py-2.5 font-bold text-white transition hover:bg-brand-700"
          >
            Submit another request
          </button>
        </div>
      ) : (
        <form onSubmit={handleContactSubmit} className="rounded-2xl border border-brand-200/80 bg-white/90 p-6 shadow-xl sm:p-10" noValidate={false}>
          <div className="mb-6">
            <label htmlFor="contact-name" className={labelClass}>
              Full name
            </label>
            <input
              id="contact-name"
              name="name"
              required
              type="text"
              autoComplete="name"
              className={inputClass}
              value={contactForm.name}
              onChange={(e) => setContactForm({ ...contactForm, name: e.target.value })}
            />
          </div>

          <div className="mb-6">
            <label htmlFor="contact-email" className={labelClass}>
              Email
            </label>
            <input
              id="contact-email"
              name="email"
              required
              type="email"
              autoComplete="email"
              className={inputClass}
              value={contactForm.email}
              onChange={(e) => setContactForm({ ...contactForm, email: e.target.value })}
            />
          </div>

          <div className="mb-6">
            <label htmlFor="contact-message" className={labelClass}>
              Message
            </label>
            <textarea
              id="contact-message"
              name="message"
              required
              rows={5}
              className={inputClass}
              value={contactForm.message}
              onChange={(e) => setContactForm({ ...contactForm, message: e.target.value })}
            />
          </div>

          {contactState === 'error' && (
            <p role="alert" className="mb-6 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm font-semibold text-red-800">
              We could not send that message. Please try again, or email us directly at{' '}
              <a href={`mailto:${SITE_EMAIL}`} className="underline">
                {SITE_EMAIL}
              </a>
              .
            </p>
          )}

          <button
            type="submit"
            disabled={contactState === 'sending'}
            className="w-full rounded-xl bg-stone-900 py-4 text-xs font-black uppercase tracking-widest text-white shadow-lg transition hover:bg-brand-600 disabled:cursor-not-allowed disabled:opacity-60"
          >
            {contactState === 'sending' ? 'Sending…' : 'Submit feedback'}
          </button>
        </form>
      )}
    </div>
  );

  const renderJoin = () => (
    <div className="mx-auto max-w-4xl px-4 py-12 sm:px-6 lg:px-8">
      <div className="mb-10 text-center">
        <h1 className="text-3xl font-extrabold tracking-tight text-stone-900 sm:text-4xl">Register a resource</h1>
        <p className="mx-auto mt-4 max-w-2xl text-balance text-base text-stone-600">
          Add your MS clinic, rehabilitation center or support group so people in your area can find you. Submissions
          are reviewed before they appear on the map.
        </p>
      </div>
      <SubmissionForm />
    </div>
  );

  const renderAdminLogin = () => (
    <div className="flex min-h-[70vh] items-center justify-center px-4 py-12">
      <div className="w-full max-w-md rounded-2xl border border-brand-200/80 bg-white p-8 shadow-2xl sm:p-10">
        <h1 className="mb-6 text-center text-2xl font-extrabold uppercase tracking-tight text-stone-900 sm:text-3xl">
          Moderator portal
        </h1>
        <form onSubmit={handleAdminLogin}>
          <div className="mb-6">
            <label htmlFor="admin-password" className="mb-2 block text-xs font-black uppercase tracking-widest text-stone-400">
              System password
            </label>
            <input
              id="admin-password"
              name="password"
              type="password"
              autoComplete="current-password"
              className="w-full rounded-xl border-2 border-brand-200 px-4 py-4 text-center text-xl font-bold tracking-[0.4em] outline-none transition focus:border-brand-500"
              placeholder="••••••••"
              value={passwordInput}
              onChange={(e) => setPasswordInput(e.target.value)}
            />
          </div>
          {loginError && (
            <p role="alert" className="mb-6 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm font-semibold text-red-800">
              {loginError}
            </p>
          )}
          <button
            type="submit"
            disabled={loginPending}
            className="w-full rounded-xl bg-stone-900 py-4 text-xs font-black uppercase tracking-widest text-white shadow-lg transition hover:bg-brand-600 disabled:opacity-60"
          >
            {loginPending ? 'Checking…' : 'Authenticate'}
          </button>
        </form>
        <button
          type="button"
          onClick={() => navigate('HOME')}
          className="mt-6 w-full text-center text-[10px] font-bold uppercase tracking-widest text-stone-400 transition hover:text-stone-700"
        >
          Back to public site
        </button>
      </div>
    </div>
  );

  const renderContent = () => {
    switch (page) {
      case 'ADMIN':
        return adminAuth ? <AdminPanel onSignOut={() => setAdminAuth(false)} /> : renderAdminLogin();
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

  const isAdminDashboard = page === 'ADMIN' && adminAuth;

  return (
    <div className="flex min-h-screen flex-col bg-[#fff4eb] font-sans text-stone-900">
      <Seo route={route} />
      <a href="#main-content" className="skip-link">
        Skip to main content
      </a>

      {!isAdminDashboard && <Header currentPage={page} onNavigate={navigate} />}

      <main id="main-content" className="flex-grow">
        <div key={transitionKey} className="animate-fade-in">
          {renderContent()}
        </div>
      </main>

      {!isAdminDashboard && <Footer onNavigate={navigate} />}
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
