import React from 'react';
import { NAV_ROUTES, PageKey, SITE_EMAIL, SITE_NAME, routeByKey } from '../seo';

interface FooterProps {
  onNavigate: (key: PageKey) => void;
}

const Footer: React.FC<FooterProps> = ({ onNavigate }) => {
  const go = (key: PageKey) => (event: React.MouseEvent<HTMLAnchorElement>) => {
    if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey || event.button !== 0) return;
    event.preventDefault();
    onNavigate(key);
  };

  const linkClass = 'text-sm font-semibold text-stone-300 transition-colors hover:text-brand-400';

  return (
    <footer className="mt-auto border-t border-stone-800 bg-stone-950 text-stone-400">
      <div className="mx-auto max-w-7xl px-4 py-12 sm:px-6 lg:px-8">
        <div className="grid grid-cols-1 gap-10 sm:grid-cols-2 lg:grid-cols-4">
          <div className="sm:col-span-2">
            <div className="mb-4 flex items-center gap-2.5">
              <span className="grid h-8 w-8 place-items-center rounded-lg bg-brand-600">
                <svg viewBox="0 0 24 24" className="h-4 w-4 text-white" fill="currentColor" aria-hidden="true">
                  <path d="M12 2C7.9 2 4.6 5.2 4.6 9.1c0 5.1 6.3 11.4 7.1 12.2a.5.5 0 0 0 .7 0c.8-.8 7.1-7.1 7.1-12.2C19.4 5.2 16.1 2 12 2Z" />
                  <circle cx="12" cy="9.1" r="3" fill="#ea580c" />
                </svg>
              </span>
              <span className="text-lg font-extrabold tracking-tight text-white">{SITE_NAME}</span>
            </div>
            <p className="max-w-sm text-sm leading-relaxed text-stone-300">
              A volunteer-driven platform connecting the multiple sclerosis community with high-quality specialized
              care, rehabilitation, support groups and research.
            </p>
            <a
              href={`mailto:${SITE_EMAIL}`}
              className="mt-5 inline-flex items-center gap-2 rounded-full border border-stone-700 px-4 py-2 text-xs font-bold text-stone-200 transition-colors hover:border-brand-500 hover:text-brand-400"
            >
              <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
                <path strokeLinecap="round" strokeLinejoin="round" d="M3 8l9 6 9-6M5 19h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v10a2 2 0 002 2z" />
              </svg>
              {SITE_EMAIL}
            </a>
          </div>

          <nav aria-label="Footer">
            <h2 className="mb-4 text-sm font-bold uppercase tracking-wider text-white">Explore</h2>
            <ul className="space-y-2.5">
              {NAV_ROUTES.map((route) => (
                <li key={route.key}>
                  <a href={route.path} onClick={go(route.key)} className={linkClass}>
                    {route.label}
                  </a>
                </li>
              ))}
            </ul>
          </nav>

          <div>
            <h2 className="mb-4 text-sm font-bold uppercase tracking-wider text-white">Get Involved</h2>
            <ul className="space-y-2.5">
              <li>
                <a href={routeByKey('JOIN').path} onClick={go('JOIN')} className={linkClass}>
                  Register a Resource
                </a>
              </li>
              <li>
                <a href={routeByKey('CONTACT').path} onClick={go('CONTACT')} className={linkClass}>
                  Report an Issue
                </a>
              </li>
              <li>
                <a
                  href={routeByKey('ADMIN').path}
                  onClick={go('ADMIN')}
                  rel="nofollow"
                  className="text-[11px] font-bold uppercase tracking-widest text-stone-500 transition-colors hover:text-brand-400"
                >
                  Staff Portal
                </a>
              </li>
            </ul>
          </div>
        </div>

        <div className="mt-10 space-y-4 border-t border-stone-800 pt-8">
          <p className="text-xs leading-relaxed text-stone-500">
            <strong className="text-stone-400">Medical disclaimer:</strong> {SITE_NAME} is an informational directory.
            Nothing here is medical advice, and a listing is not an endorsement. Always consult a qualified healthcare
            professional about your diagnosis and treatment.
          </p>
          <p className="text-[10px] font-bold uppercase tracking-widest text-stone-500">
            &copy; {new Date().getFullYear()} {SITE_NAME}. Non-profit community resource.
          </p>
        </div>
      </div>
    </footer>
  );
};

export default Footer;
