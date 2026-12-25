import React from 'react';
import { NAV_ROUTES, PageKey, SITE_EMAIL, SITE_NAME, routeByKey } from '../seo';
import Logo from './Logo';

interface FooterProps {
  onNavigate: (key: PageKey) => void;
}

const Footer: React.FC<FooterProps> = ({ onNavigate }) => {
  const go = (key: PageKey) => (event: React.MouseEvent<HTMLAnchorElement>) => {
    if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey || event.button !== 0) return;
    event.preventDefault();
    onNavigate(key);
  };

  const linkClass = 'inline-flex min-h-[36px] items-center text-sm font-semibold text-[#E2EFEC] transition-colors hover:text-accent-300';

  return (
    <footer className="mt-auto border-t border-brand-800 bg-brand-900 pb-[calc(var(--mobile-nav-height)+env(safe-area-inset-bottom))] text-[#C6D9D5] md:pb-0">
      <div className="mx-auto max-w-7xl px-4 py-12 sm:px-6 lg:px-8">
        <div className="grid grid-cols-1 gap-10 sm:grid-cols-2 lg:grid-cols-4">
          <div className="sm:col-span-2">
            <div className="mb-4 flex items-center gap-2.5">
              <Logo className="h-8 w-8 rounded-lg" />
              <span className="text-lg font-extrabold tracking-tight text-white">{SITE_NAME}</span>
            </div>
            <p className="max-w-sm text-sm leading-relaxed text-[#E2EFEC]">
              A free, student-led community initiative connecting people living with MS, their families and caregivers
              with helpful resources.
            </p>
            <a
              href={`mailto:${SITE_EMAIL}`}
              className="mt-5 inline-flex min-h-[44px] items-center gap-2 rounded-xl border border-brand-400/50 bg-brand-800/50 px-4 py-2 text-xs font-bold text-white transition-colors hover:border-accent-300 hover:text-accent-300"
            >
              <svg viewBox="0 0 24 24" className="h-4 w-4 shrink-0" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
                <path strokeLinecap="round" strokeLinejoin="round" d="M3 8l9 6 9-6M5 19h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v10a2 2 0 002 2z" />
              </svg>
              <span className="break-all">{SITE_EMAIL}</span>
            </a>
          </div>

          <nav aria-label="Footer">
            <h2 className="mb-3 text-sm font-bold uppercase tracking-wider text-white">Explore</h2>
            <ul className="space-y-1.5">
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
            <h2 className="mb-3 text-sm font-bold uppercase tracking-wider text-white">Get Involved</h2>
            <ul className="space-y-1.5">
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
              <li className="pt-1">
                <a
                  href={routeByKey('ADMIN').path}
                  onClick={go('ADMIN')}
                  rel="nofollow"
                  className="inline-flex min-h-[36px] items-center text-xs font-semibold uppercase tracking-wider text-[#C6D9D5] transition-colors hover:text-accent-300"
                >
                  Staff Portal
                </a>
              </li>
            </ul>
          </div>
        </div>

        <div className="mt-10 space-y-3 border-t border-brand-800 pt-8">
          <p className="text-xs leading-relaxed text-[#C6D9D5]">
            <strong className="text-white">Medical disclaimer:</strong> {SITE_NAME} is an informational directory.
            Nothing here is medical advice, and a listing is not an endorsement. Always consult a qualified healthcare
            professional about your diagnosis and treatment.
          </p>
          <p className="text-xs font-medium text-[#C6D9D5]">
            &copy; {new Date().getFullYear()} {SITE_NAME}. Free, student-led community initiative.
          </p>
        </div>
      </div>
    </footer>
  );
};

export default Footer;
