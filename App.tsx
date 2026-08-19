import React, { useState, useEffect } from 'react';
import { StorageService } from './services/storage';
import { GeminiService } from './services/geminiService';
import { CSVService } from './services/csvService';
import MapBoard from './components/MapBoard';
import SubmissionForm from './components/SubmissionForm';
import AdminPanel from './components/AdminPanel';
import TrialsBoard from './components/TrialsBoard';
import TreatmentsBoard from './components/TreatmentsBoard';
import { Resource, ResourceType, ClinicalTrial, Treatment } from './types';
import { TRIALS_CSV_DATA, TREATMENTS_CSV_DATA, REHAB_CSV_DATA, SUPPORT_GROUPS_CSV_DATA, SPECIALISTS_LIVE_CSV_URL, REHAB_LIVE_CSV_URL, SUPPORT_GROUPS_LIVE_CSV_URL, TREATMENTS_LIVE_CSV_URL, TRIALS_LIVE_CSV_URL } from './constants';

const PAGES = {
  HOME: 'HOME',
  ABOUT: 'ABOUT',
  CONTACT: 'CONTACT',
  TRIALS: 'TRIALS',
  TREATMENTS: 'TREATMENTS',
  JOIN: 'JOIN', 
  ADMIN: 'ADMIN',
  ADMIN_LOGIN: 'ADMIN_LOGIN'
};

const App: React.FC = () => {
  const [currentPage, setCurrentPage] = useState(PAGES.HOME);
  const [activeTab, setActiveTab] = useState<ResourceType>(ResourceType.SPECIALIST);
  const [resources, setResources] = useState<Resource[]>([]);
  const [trials, setTrials] = useState<ClinicalTrial[]>([]);
  const [treatments, setTreatments] = useState<Treatment[]>([]);
  const [adminAuth, setAdminAuth] = useState(false);
  const [passwordInput, setPasswordInput] = useState('');
  const [aboutText, setAboutText] = useState('');
  
  const [isSyncingResources, setIsSyncingResources] = useState(false);
  const [isInitialLoading, setIsInitialLoading] = useState(true);
  const [lastSyncTime, setLastSyncTime] = useState<Date | null>(null);
  const [syncError, setSyncError] = useState<string | null>(null);

  const [contactForm, setContactForm] = useState({ name: '', email: '', message: '' });
  const [contactSent, setContactSent] = useState(false);

  const dedupeResources = (items: Resource[]): Resource[] => {
    const seen = new Set<string>();
    return items.filter(r => {
      if (!r || !r.id || seen.has(r.id)) return false;
      seen.add(r.id);
      return true;
    });
  };

  const syncLiveResources = async (isInitial: boolean = false) => {
    setIsSyncingResources(true);
    if (isInitial) {
      setIsInitialLoading(true);
    }
    setSyncError(null);
    try {
      const [liveSpecialists, liveRehabs, liveSupportGroups, liveTreatments, liveTrials] = await Promise.all([
        CSVService.fetchExternalData(SPECIALISTS_LIVE_CSV_URL, ResourceType.SPECIALIST).catch(err => {
          console.warn("Error syncing live specialists:", err);
          return [];
        }),
        CSVService.fetchExternalData(REHAB_LIVE_CSV_URL, ResourceType.REHAB).catch(err => {
          console.warn("Error syncing live rehab centers:", err);
          return [];
        }),
        CSVService.fetchExternalData(SUPPORT_GROUPS_LIVE_CSV_URL, ResourceType.SUPPORT).catch(err => {
          console.warn("Error syncing live support groups:", err);
          return [];
        }),
        CSVService.fetchExternalTreatments(TREATMENTS_LIVE_CSV_URL).catch(err => {
          console.warn("Error syncing live treatments:", err);
          return [];
        }),
        CSVService.fetchExternalTrials(TRIALS_LIVE_CSV_URL).catch(err => {
          console.warn("Error syncing live trials:", err);
          return [];
        })
      ]);

      setResources(prev => {
        const otherResources = prev.filter(r => r.type !== ResourceType.SPECIALIST && r.type !== ResourceType.REHAB && r.type !== ResourceType.SUPPORT);
        const updatedSpecialists = liveSpecialists.length > 0 ? liveSpecialists : prev.filter(r => r.type === ResourceType.SPECIALIST);
        const updatedRehabs = liveRehabs.length > 0 ? liveRehabs : prev.filter(r => r.type === ResourceType.REHAB);
        const updatedSupport = liveSupportGroups.length > 0 ? liveSupportGroups : prev.filter(r => r.type === ResourceType.SUPPORT);

        return dedupeResources([...otherResources, ...updatedSpecialists, ...updatedRehabs, ...updatedSupport]);
      });

      if (liveTreatments && liveTreatments.length > 0) {
        setTreatments(liveTreatments);
      }
      if (liveTrials && liveTrials.length > 0) {
        setTrials(liveTrials);
      }
      setLastSyncTime(new Date());
    } catch (err) {
      console.warn("Auto-sync error fetching live resources:", err);
      setSyncError("Sync pending");
    } finally {
      setIsSyncingResources(false);
      if (isInitial) {
        setIsInitialLoading(false);
      }
    }
  };

  useEffect(() => {
    // 1. Load static fallback rehab, support & local entries
    const localData = StorageService.getResources();
    const staticRehab = CSVService.parseCSV(REHAB_CSV_DATA, ResourceType.REHAB);
    const staticSupport = CSVService.parseCSV(SUPPORT_GROUPS_CSV_DATA, ResourceType.SUPPORT);
    
    setResources(dedupeResources([...localData, ...staticRehab, ...staticSupport]));

    // 2. Fetch live MS Specialists, Rehab Centers, and Support Groups directly from published Google Sheets for initial view
    syncLiveResources(true);

    // 3. Automatically re-fetch every 60 seconds for seamless background updates without triggering map loading popup
    const interval = setInterval(() => {
      syncLiveResources(false);
    }, 60000);

    // 4. Automatically re-fetch when user returns focus to the browser window
    const handleFocus = () => {
      syncLiveResources(false);
    };
    window.addEventListener('focus', handleFocus);

    if (!aboutText) {
        setAboutText("Loading community mission statement...");
        GeminiService.generateAboutSection().then(text => {
            if (text) setAboutText(text);
            else setAboutText("MS Connect is a platform built to help the Multiple Sclerosis community navigate specialist care, rehabilitation, and support groups.");
        });
    }

    // Load Trials & Treatments
    setTrials(CSVService.parseTrialsCSV(TRIALS_CSV_DATA));
    setTreatments(CSVService.parseTreatmentsCSV(TREATMENTS_CSV_DATA));

    return () => {
      clearInterval(interval);
      window.removeEventListener('focus', handleFocus);
    };
  }, []);

  const loadAllData = async () => {
    const localData = StorageService.getResources();
    
    setResources(prev => {
      const liveItems = prev.filter(r => r.isExternal);
      return dedupeResources([...localData, ...liveItems]);
    });

    await syncLiveResources();
  };

  const handleAdminLogin = (e: React.FormEvent) => {
    e.preventDefault();
    if (passwordInput === 'admin123') { 
      setAdminAuth(true);
      setCurrentPage(PAGES.ADMIN);
      setPasswordInput('');
    } else {
      alert('Invalid Password');
    }
  };

  const handleContactSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    
    // Save message to storage service
    StorageService.saveMessage({
      id: Date.now().toString(),
      name: contactForm.name,
      email: contactForm.email,
      message: contactForm.message,
      date: new Date().toISOString()
    });

    // Send email via server API
    const emailSubjectText = `MS Connect Feedback/Issue from ${contactForm.name}`;
    const emailBodyText = `Name: ${contactForm.name}\nSender Email: ${contactForm.email}\n\nMessage:\n${contactForm.message}`;

    fetch('/api/send-email', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        to: 'msorangeconnect@gmail.com',
        cc: contactForm.email,
        senderEmail: contactForm.email,
        subject: emailSubjectText,
        text: emailBodyText,
      }),
    }).catch(err => console.error('API send error:', err));

    // Also trigger mailto pre-filled to BOTH msorangeconnect@gmail.com and sender email
    const emailSubject = encodeURIComponent(emailSubjectText);
    const emailBody = encodeURIComponent(emailBodyText);
    const recipientList = `msorangeconnect@gmail.com,${encodeURIComponent(contactForm.email)}`;
    window.location.href = `mailto:${recipientList}?cc=${encodeURIComponent(contactForm.email)}&subject=${emailSubject}&body=${emailBody}`;

    setContactSent(true);
    setContactForm({ name: '', email: '', message: '' });
  };

  const renderNav = () => (
    <nav className="bg-[#fff9f4] border-b border-orange-200/80 sticky top-0 z-50 shadow-sm">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="flex justify-between h-16">
          <div className="flex items-center">
            <div 
              className="flex-shrink-0 flex items-center cursor-pointer gap-2"
              onClick={() => setCurrentPage(PAGES.HOME)}
            >
              <div className="w-8 h-8 bg-orange-600 rounded-lg flex items-center justify-center">
                <span className="text-white font-bold text-lg">M</span>
              </div>
              <span className="font-bold text-xl text-stone-900 tracking-tight">MS Connect</span>
            </div>
          </div>
          <div className="hidden md:flex items-center space-x-6">
            <button onClick={() => { setCurrentPage(PAGES.HOME); loadAllData(); }} className={`text-sm font-bold transition ${currentPage === PAGES.HOME ? 'text-orange-600 border-b-2 border-orange-600 py-5' : 'text-stone-600 hover:text-black py-5'}`}>Home</button>
            <button onClick={() => setCurrentPage(PAGES.TREATMENTS)} className={`text-sm font-bold transition ${currentPage === PAGES.TREATMENTS ? 'text-orange-600 border-b-2 border-orange-600 py-5' : 'text-stone-600 hover:text-black py-5'}`}>Treatments</button>
            <button onClick={() => setCurrentPage(PAGES.TRIALS)} className={`text-sm font-bold transition ${currentPage === PAGES.TRIALS ? 'text-orange-600 border-b-2 border-orange-600 py-5' : 'text-stone-600 hover:text-black py-5'}`}>Clinical Trials</button>
            <button onClick={() => setCurrentPage(PAGES.ABOUT)} className={`text-sm font-bold transition ${currentPage === PAGES.ABOUT ? 'text-orange-600 border-b-2 border-orange-600 py-5' : 'text-stone-600 hover:text-black py-5'}`}>About</button>
            <button onClick={() => setCurrentPage(PAGES.CONTACT)} className={`text-sm font-bold transition ${currentPage === PAGES.CONTACT ? 'text-orange-600 border-b-2 border-orange-600 py-5' : 'text-stone-600 hover:text-black py-5'}`}>Contact</button>
            <button 
                onClick={() => setCurrentPage(PAGES.JOIN)} 
                className="bg-stone-900 text-white px-4 py-2 rounded-full text-xs font-black uppercase tracking-widest shadow-md hover:bg-orange-600 transition"
            >
                Register
            </button>
          </div>
        </div>
      </div>
    </nav>
  );

  const renderFooter = () => (
      <footer className="bg-stone-950 text-stone-400 py-10 mt-auto border-t border-stone-800">
          <div className="max-w-7xl mx-auto px-4">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-8 mb-8">
                <div>
                  <h3 className="text-orange-400 font-bold mb-4">MS Connect</h3>
                  <p className="text-sm leading-relaxed max-w-sm text-stone-300">A volunteer-driven platform connecting the Multiple Sclerosis community with high-quality specialized care and support.</p>
                </div>
                <div className="md:text-right">
                  <h3 className="text-white font-bold mb-4">Quick Links</h3>
                  <ul className="text-sm space-y-2 font-bold">
                    <li><button onClick={() => setCurrentPage(PAGES.TREATMENTS)} className="hover:text-orange-400 transition">Treatments Guide</button></li>
                    <li><button onClick={() => setCurrentPage(PAGES.TRIALS)} className="hover:text-orange-400 transition">Research & Trials</button></li>
                    <li><button onClick={() => setCurrentPage(PAGES.ABOUT)} className="hover:text-orange-400 transition">Mission Statement</button></li>
                    <li><button onClick={() => setCurrentPage(PAGES.ADMIN_LOGIN)} className="hover:text-orange-400 transition uppercase text-[10px] tracking-widest">Staff Portal</button></li>
                  </ul>
                </div>
              </div>
              <div className="border-t border-stone-800 pt-8 text-center text-[10px] uppercase font-bold tracking-widest text-stone-500">
                <p>&copy; 2024 MS Connect. Non-profit community resource.</p>
              </div>
          </div>
      </footer>
  );

  const scrollToGettingStarted = () => {
    const el = document.getElementById('getting-started-section');
    if (el) {
      el.scrollIntoView({ behavior: 'smooth' });
    }
  };

  const renderHome = () => (
    <div className="max-w-7xl mx-auto px-4 py-8">
      <div className="text-center mb-10">
        <h1 className="text-3xl md:text-5xl font-extrabold text-stone-900 mb-4 tracking-tight">Navigate Your MS Journey</h1>
        <p className="text-lg text-stone-700 max-w-2xl mx-auto leading-relaxed font-medium">Find specialists, rehab centers, and support networks across the nation.</p>
      </div>

      <div className="flex flex-wrap justify-center items-center gap-2.5 mb-8">
        {/* Getting Started Button with noticeable spacing to the right */}
        <button
          id="getting-started-nav-btn"
          onClick={scrollToGettingStarted}
          className="px-6 py-3 rounded-full font-bold text-sm bg-orange-100/90 text-orange-950 hover:bg-orange-200/90 border-2 border-orange-400 shadow-sm transition-all transform active:scale-95 flex items-center gap-2 mr-6 sm:mr-10 group"
          title="Scroll down to Getting Started guide"
        >
          <span>Getting Started</span>
          <svg className="w-4 h-4 text-orange-700 transition-transform group-hover:translate-y-0.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2.5" d="M19 14l-7 7m0 0l-7-7m7 7V3" />
          </svg>
        </button>

        {[
          { id: 'ALL', label: 'All Resources', color: 'bg-stone-900' },
          { id: ResourceType.SPECIALIST, label: 'MS Specialists', color: 'bg-orange-600' },
          { id: ResourceType.REHAB, label: 'Rehab Centers', color: 'bg-orange-500' },
          { id: ResourceType.SUPPORT, label: 'Support Groups', color: 'bg-orange-700' },
        ].map((tab) => (
          <button
            key={tab.id}
            onClick={() => setActiveTab(tab.id as ResourceType)}
            className={`px-6 py-3 rounded-full font-bold text-sm transition-all transform active:scale-95 shadow-sm
              ${activeTab === tab.id ? `${tab.color} text-white ring-4 ring-orange-200/50` : 'bg-white/90 text-stone-700 hover:bg-orange-100/50 border border-orange-200/80'}
            `}
          >
            {tab.label}
          </button>
        ))}
      </div>

      <MapBoard resources={resources} activeTab={activeTab} isLoading={isInitialLoading} />

      {/* Getting Started Section */}
      <div id="getting-started-section" className="mt-20 pt-10 border-t border-orange-200/80">
        <div className="text-center mb-10">
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-orange-100 text-orange-800 text-xs font-bold uppercase tracking-wider mb-3">
            Guide & Navigation
          </div>
          <h2 className="text-3xl font-extrabold text-stone-900 tracking-tight mb-3">Getting Started</h2>
          <p className="text-stone-600 max-w-2xl mx-auto text-base">
            Whether you are newly diagnosed or managing long-term care, here is how you can use this platform to quickly find the resources and information you need.
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-6 mb-10">
          {/* Step 1 */}
          <div className="bg-white/90 p-6 rounded-2xl border border-orange-200/80 shadow-sm hover:shadow-md transition">
            <div className="w-10 h-10 rounded-xl bg-orange-500 text-white flex items-center justify-center font-black text-base mb-4">
              1
            </div>
            <h3 className="font-bold text-stone-900 text-lg mb-2">Find Local Resources</h3>
            <p className="text-stone-600 text-sm leading-relaxed mb-4">
              Use the map above to locate certified MS specialists, specialized rehabilitation clinics, and support groups near your zip code. Adjust your search radius to broaden your search.
            </p>
            <button
              onClick={() => {
                window.scrollTo({ top: 0, behavior: 'smooth' });
              }}
              className="text-orange-600 text-sm font-bold hover:text-orange-700 flex items-center gap-1.5"
            >
              <span>Explore Resource Map</span>
              <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2.5" d="M5 10l7-7m0 0l7 7m-7-7v18" />
              </svg>
            </button>
          </div>

          {/* Step 2 */}
          <div className="bg-white/90 p-6 rounded-2xl border border-orange-200/80 shadow-sm hover:shadow-md transition">
            <div className="w-10 h-10 rounded-xl bg-orange-600 text-white flex items-center justify-center font-black text-base mb-4">
              2
            </div>
            <h3 className="font-bold text-stone-900 text-lg mb-2">Explore Treatments</h3>
            <p className="text-stone-600 text-sm leading-relaxed mb-4">
              Learn about FDA-approved Disease Modifying Therapies (DMTs), routes of administration, and treatment indications to prepare for informed conversations with your care team.
            </p>
            <button
              onClick={() => {
                setCurrentPage(PAGES.TREATMENTS);
                window.scrollTo({ top: 0, behavior: 'smooth' });
              }}
              className="text-orange-600 text-sm font-bold hover:text-orange-700 flex items-center gap-1.5"
            >
              <span>View Treatments Guide</span>
              <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2.5" d="M9 5l7 7-7 7" />
              </svg>
            </button>
          </div>

          {/* Step 3 */}
          <div className="bg-white/90 p-6 rounded-2xl border border-orange-200/80 shadow-sm hover:shadow-md transition">
            <div className="w-10 h-10 rounded-xl bg-orange-700 text-white flex items-center justify-center font-black text-base mb-4">
              3
            </div>
            <h3 className="font-bold text-stone-900 text-lg mb-2">Discover Clinical Trials</h3>
            <p className="text-stone-600 text-sm leading-relaxed mb-4">
              Search active clinical research studies and observational trials actively recruiting participants with MS to discover emerging therapies and research opportunities.
            </p>
            <button
              onClick={() => {
                setCurrentPage(PAGES.TRIALS);
                window.scrollTo({ top: 0, behavior: 'smooth' });
              }}
              className="text-orange-600 text-sm font-bold hover:text-orange-700 flex items-center gap-1.5"
            >
              <span>Browse Clinical Trials</span>
              <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2.5" d="M9 5l7 7-7 7" />
              </svg>
            </button>
          </div>
        </div>
      </div>
    </div>
  );

  const renderTrialsPage = () => (
    <div className="max-w-7xl mx-auto px-4 py-12">
      <div className="text-center mb-12">
        <h1 className="text-4xl font-extrabold text-stone-900 mb-4 tracking-tight">Advanced Research Hub</h1>
        <p className="text-lg text-stone-600 max-w-2xl mx-auto font-medium">Access active clinical trials and observational studies specifically curated for the MS community. Filter by location, condition, or age range below.</p>
      </div>
      <TrialsBoard trials={trials} />
    </div>
  );

  const renderTreatmentsPage = () => (
    <div className="max-w-7xl mx-auto px-4 py-12">
      <div className="text-center mb-12">
        <h1 className="text-4xl font-extrabold text-stone-900 mb-4 tracking-tight">Disease Management Guide</h1>
        <p className="text-lg text-stone-600 max-w-2xl mx-auto font-medium">A comprehensive directory of FDA-approved disease-modifying therapies (DMTs) for MS. Compare administration methods and clinical indications.</p>
      </div>
      <TreatmentsBoard treatments={treatments} />
    </div>
  );

  const renderContent = () => {
    switch(currentPage) {
      case PAGES.ADMIN:
        return adminAuth ? <AdminPanel /> : renderAdminLogin();
      case PAGES.ADMIN_LOGIN:
        return renderAdminLogin();
      case PAGES.ABOUT:
        return renderAbout();
      case PAGES.CONTACT:
        return renderContact();
      case PAGES.JOIN:
        return renderJoin();
      case PAGES.TRIALS:
        return renderTrialsPage();
      case PAGES.TREATMENTS:
        return renderTreatmentsPage();
      default:
        return renderHome();
    }
  };

  const renderAbout = () => (
    <div className="max-w-3xl mx-auto px-4 py-12">
      <h1 className="text-4xl font-extrabold text-stone-900 mb-8 text-center tracking-tight">About</h1>

      <div className="bg-white/90 p-8 sm:p-10 rounded-2xl shadow-xl border border-orange-200/80 text-stone-800 leading-relaxed space-y-4 text-base sm:text-lg">
        <p>
          When I was 10 years old, my mom was diagnosed with multiple sclerosis (MS). Her diagnosis had a profound impact on my family. Suddenly, the dynamic within our family changed. My mom, who had always been the person caring for me, was now someone my dad and I had to help care for. No one in my family had heard of MS before and had no history of the disease. We quickly realized how difficult it could be to find clear, accessible information and resources. It took months of doctor’s appointments and countless hours of research to begin understanding what MS meant for my mom and our family.
        </p>
        <p>
          As her disease progressed, I became increasingly aware of another challenge: finding the right resources. While there are many organizations dedicated to supporting people with MS, information about specialists, support groups, rehabilitation centers, treatment options, and clinical trials is often spread across different websites and platforms. Finding what you need can take time, especially when you are already navigating the challenges of living with a chronic illness.
        </p>
        <p>
          I created this website to make that process easier. My hope is to provide people living with MS, along with their families, caregivers, and friends, with an accessible place to find useful information and resources in one place. Whether you have recently received a diagnosis or have been living with MS for years, I hope this website helps make it easier to find the support and resources you need.
        </p>
      </div>
    </div>
  );

  const renderContact = () => {
    return (
      <div className="max-w-xl mx-auto px-4 py-12">
        <h1 className="text-4xl font-extrabold text-stone-900 mb-2 text-center tracking-tight">Connect With Us</h1>
        <p className="text-center text-stone-600 mb-10 leading-relaxed">Reach out to provide feedback or report an issue.</p>
        
        {contactSent ? (
          <div className="bg-orange-50 border border-orange-200 p-10 rounded-2xl text-center shadow-lg">
            <h3 className="text-2xl font-bold text-orange-950 mb-2">Message Received</h3>
            <p className="text-orange-900">We appreciate your feedback.</p>
            <button 
              onClick={() => setContactSent(false)} 
              className="mt-6 bg-orange-600 text-white px-6 py-2 rounded-lg font-bold hover:bg-orange-700 transition"
            >
              Submit Another Request
            </button>
          </div>
        ) : (
          <form onSubmit={handleContactSubmit} className="bg-white/90 p-8 md:p-10 rounded-2xl shadow-xl border border-orange-200/80">
            <div className="mb-6">
              <label className="block text-xs font-black uppercase tracking-widest text-stone-500 mb-2">Full Name</label>
              <input required type="text" className="w-full border-2 border-orange-100 rounded-lg px-4 py-3 bg-orange-50/40 outline-none transition focus:bg-white focus:border-orange-500" value={contactForm.name} onChange={e => setContactForm({...contactForm, name: e.target.value})} />
            </div>

            <div className="mb-6">
              <label className="block text-xs font-black uppercase tracking-widest text-stone-500 mb-2">Email</label>
              <input required type="email" className="w-full border-2 border-orange-100 rounded-lg px-4 py-3 bg-orange-50/40 outline-none transition focus:bg-white focus:border-orange-500" value={contactForm.email} onChange={e => setContactForm({...contactForm, email: e.target.value})} />
            </div>

            <div className="mb-8">
              <label className="block text-xs font-black uppercase tracking-widest text-stone-500 mb-2">Message</label>
              <textarea required rows={5} className="w-full border-2 border-orange-100 rounded-lg px-4 py-3 bg-orange-50/40 outline-none transition focus:bg-white focus:border-orange-500" value={contactForm.message} onChange={e => setContactForm({...contactForm, message: e.target.value})} />
            </div>

            <button type="submit" className="w-full bg-stone-900 text-white font-black uppercase tracking-widest py-4 rounded-xl hover:bg-orange-600 transition shadow-lg">Submit Feedback</button>
          </form>
        )}
      </div>
    );
  };

  const renderJoin = () => <div className="max-w-4xl mx-auto px-4 py-12"><SubmissionForm /></div>;

  const renderAdminLogin = () => (
    <div className="min-h-[70vh] flex items-center justify-center px-4">
      <div className="bg-white p-10 rounded-2xl shadow-2xl border border-orange-200/80 w-full max-w-md">
        <h2 className="text-3xl font-extrabold text-stone-900 mb-2 text-center uppercase tracking-tighter">Moderator Portal</h2>
        <form onSubmit={handleAdminLogin}>
          <div className="mb-8 mt-6">
            <label className="block text-xs font-black text-stone-400 uppercase tracking-widest mb-2">System Password</label>
            <input 
              type="password" 
              className="w-full border-2 border-orange-200 rounded-xl px-4 py-4 focus:border-orange-500 outline-none transition text-center text-xl font-bold tracking-[0.5em]" 
              placeholder="••••••••"
              value={passwordInput}
              onChange={e => setPasswordInput(e.target.value)}
            />
          </div>
          <button type="submit" className="w-full bg-stone-900 text-white font-black uppercase tracking-widest py-4 rounded-xl hover:bg-orange-600 transition shadow-lg">Authenticate</button>
        </form>
        <button onClick={() => setCurrentPage(PAGES.HOME)} className="w-full text-center mt-6 text-[10px] font-bold text-stone-400 hover:text-stone-700 uppercase tracking-widest">Back to public site</button>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen bg-[#fff4eb] text-stone-900 flex flex-col font-sans">
      {currentPage !== PAGES.ADMIN && renderNav()}
      <main className="flex-grow">
        {renderContent()}
      </main>
      {currentPage !== PAGES.ADMIN && renderFooter()}
    </div>
  );
};

export default App;