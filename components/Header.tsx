import React, { useCallback, useEffect, useRef, useState } from 'react';
import { NAV_ROUTES, PageKey, RouteMeta, SITE_NAME, routeByKey } from '../seo';

interface HeaderProps {
  currentPage: PageKey;
  onNavigate: (key: PageKey) => void;
}

const Logo: React.FC<{ className?: string }> = ({ className = '' }) => (
  <span className={`grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-brand-600 shadow-glow ${className}`}>
    <svg viewBox="0 0 24 24" className="h-5 w-5 text-white" fill="currentColor" aria-hidden="true">
      <path d="M12 2C7.9 2 4.6 5.2 4.6 9.1c0 5.1 6.3 11.4 7.1 12.2a.5.5 0 0 0 .7 0c.8-.8 7.1-7.1 7.1-12.2C19.4 5.2 16.1 2 12 2Z" />
      <circle cx="12" cy="9.1" r="3" fill="#ea580c" />
    </svg>
  </span>
);

const Header: React.FC<HeaderProps> = ({ currentPage, onNavigate }) => {
  const [menuOpen, setMenuOpen] = useState(false);
  const [scrolled, setScrolled] = useState(false);
  const panelRef = useRef<HTMLDivElement | null>(null);
  const toggleRef = useRef<HTMLButtonElement | null>(null);

  const go = useCallback(
    (key: PageKey) => (event: React.MouseEvent<HTMLAnchorElement>) => {
      // Let modified clicks (new tab, middle click) behave natively.
      if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey || event.button !== 0) return;
      event.preventDefault();
      setMenuOpen(false);
      onNavigate(key);
    },
    [onNavigate],
  );

  // Elevate the header once the page scrolls, so it stays readable over the map.
  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 8);
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  // Close the drawer whenever the route changes.
  useEffect(() => {
    setMenuOpen(false);
  }, [currentPage]);

  // Close on Escape, lock body scroll, and trap focus inside the drawer.
  useEffect(() => {
    if (!menuOpen) return;

    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    const focusables = () =>
      Array.from(panelRef.current?.querySelectorAll<HTMLElement>('a[href], button:not([disabled])') ?? []).filter(
        (el) => el.offsetParent !== null,
      );

    focusables()[0]?.focus();

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        setMenuOpen(false);
        toggleRef.current?.focus();
        return;
      }
      if (event.key !== 'Tab') return;
      const items = focusables();
      if (items.length === 0) return;
      const first = items[0];
      const last = items[items.length - 1];
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    };

    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('keydown', onKeyDown);
      document.body.style.overflow = previousOverflow;
    };
  }, [menuOpen]);

  const navLinkClass = (route: RouteMeta) =>
    `relative py-2 text-sm font-bold transition-colors duration-200 ${
      currentPage === route.key ? 'text-brand-600' : 'text-stone-600 hover:text-stone-950'
    }`;

  return (
    <header
      className={`sticky top-0 z-[1200] border-b transition-all duration-300 ${
        scrolled ? 'border-brand-200/80 bg-[#fff9f4]/90 shadow-md backdrop-blur-md' : 'border-brand-200/60 bg-[#fff9f4]'
      }`}
    >
      <div className="mx-auto flex h-16 max-w-7xl items-center justify-between gap-4 px-4 sm:px-6 lg:px-8">
        <a
          href="/"
          onClick={go('HOME')}
          className="group flex shrink-0 items-center gap-2.5 rounded-lg"
          aria-label={SITE_NAME + ' home'}
        >
          <Logo className="transition-transform duration-300 group-hover:scale-105 group-active:scale-95" />
          <span className="text-lg font-extrabold tracking-tight text-stone-900 sm:text-xl">{SITE_NAME}</span>
        </a>

        {/* Desktop navigation */}
        <nav aria-label="Primary" className="hidden items-center gap-7 md:flex">
          {NAV_ROUTES.map((route) => (
            <a
              key={route.key}
              href={route.path}
              onClick={go(route.key)}
              aria-current={currentPage === route.key ? 'page' : undefined}
              className={navLinkClass(route)}
            >
              {route.label}
              <span
                aria-hidden="true"
                className={`absolute -bottom-0.5 left-0 h-0.5 rounded-full bg-brand-600 transition-all duration-300 ${
                  currentPage === route.key ? 'w-full' : 'w-0'
                }`}
              />
            </a>
          ))}
          <a
            href={routeByKey('JOIN').path}
            onClick={go('JOIN')}
            className="rounded-full bg-stone-900 px-5 py-2.5 text-xs font-black uppercase tracking-widest text-white shadow-md transition-all duration-200 hover:-translate-y-0.5 hover:bg-brand-600 hover:shadow-glow active:translate-y-0"
          >
            Register
          </a>
        </nav>

        {/* Mobile hamburger */}
        <button
          ref={toggleRef}
          type="button"
          onClick={() => setMenuOpen((open) => !open)}
          aria-expanded={menuOpen}
          aria-controls="mobile-nav"
          aria-label={menuOpen ? 'Close menu' : 'Open menu'}
          className="grid h-11 w-11 place-items-center rounded-xl border border-brand-200 bg-white/70 text-stone-800 transition-colors hover:bg-brand-50 md:hidden"
        >
          <span aria-hidden="true" className="relative block h-4 w-6">
            <span
              className={`absolute left-0 block h-0.5 w-6 rounded-full bg-current transition-all duration-300 ${
                menuOpen ? 'top-1/2 -translate-y-1/2 rotate-45' : 'top-0'
              }`}
            />
            <span
              className={`absolute left-0 top-1/2 block h-0.5 w-6 -translate-y-1/2 rounded-full bg-current transition-all duration-200 ${
                menuOpen ? 'opacity-0' : 'opacity-100'
              }`}
            />
            <span
              className={`absolute left-0 block h-0.5 w-6 rounded-full bg-current transition-all duration-300 ${
                menuOpen ? 'top-1/2 -translate-y-1/2 -rotate-45' : 'bottom-0'
              }`}
            />
          </span>
        </button>
      </div>

      {/* Mobile drawer */}
      <div className={`fixed inset-0 z-[1300] md:hidden ${menuOpen ? '' : 'pointer-events-none'}`} aria-hidden={!menuOpen}>
        <div
          onClick={() => setMenuOpen(false)}
          className={`absolute inset-0 bg-stone-950/50 backdrop-blur-sm transition-opacity duration-300 ${
            menuOpen ? 'opacity-100' : 'opacity-0'
          }`}
        />
        <div
          ref={panelRef}
          id="mobile-nav"
          role="dialog"
          aria-modal="true"
          aria-label="Site menu"
          className={`absolute right-0 top-0 flex h-full w-[82%] max-w-xs flex-col border-l border-brand-200 bg-[#fff9f4] shadow-2xl transition-transform duration-300 ease-out ${
            menuOpen ? 'translate-x-0' : 'translate-x-full'
          }`}
        >
          <div className="flex h-16 shrink-0 items-center justify-between border-b border-brand-200/70 px-5">
            <span className="flex items-center gap-2.5">
              <Logo />
              <span className="text-base font-extrabold tracking-tight text-stone-900">{SITE_NAME}</span>
            </span>
            <button
              type="button"
              onClick={() => {
                setMenuOpen(false);
                toggleRef.current?.focus();
              }}
              aria-label="Close menu"
              className="grid h-10 w-10 place-items-center rounded-lg text-stone-500 transition-colors hover:bg-brand-100 hover:text-stone-900"
            >
              <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="2.5" aria-hidden="true">
                <path strokeLinecap="round" d="M6 6l12 12M18 6L6 18" />
              </svg>
            </button>
          </div>

          <nav aria-label="Mobile" className="flex-1 overflow-y-auto px-3 py-4">
            <ul className="space-y-1">
              {[routeByKey('HOME'), ...NAV_ROUTES].map((route, index) => (
                <li key={route.key}>
                  <a
                    href={route.path}
                    onClick={go(route.key)}
                    aria-current={currentPage === route.key ? 'page' : undefined}
                    style={{ transitionDelay: menuOpen ? `${60 + index * 40}ms` : '0ms' }}
                    className={`flex items-center justify-between rounded-xl px-4 py-3.5 text-base font-bold transition-all duration-300 ${
                      menuOpen ? 'translate-x-0 opacity-100' : 'translate-x-4 opacity-0'
                    } ${
                      currentPage === route.key
                        ? 'bg-brand-100 text-brand-700'
                        : 'text-stone-700 hover:bg-brand-50 hover:text-stone-950'
                    }`}
                  >
                    {route.label}
                    <svg viewBox="0 0 24 24" className="h-4 w-4 opacity-50" fill="none" stroke="currentColor" strokeWidth="2.5" aria-hidden="true">
                      <path strokeLinecap="round" strokeLinejoin="round" d="M9 5l7 7-7 7" />
                    </svg>
                  </a>
                </li>
              ))}
            </ul>
          </nav>

          <div className="shrink-0 border-t border-brand-200/70 p-4">
            <a
              href={routeByKey('JOIN').path}
              onClick={go('JOIN')}
              className="block rounded-xl bg-stone-900 px-5 py-4 text-center text-xs font-black uppercase tracking-widest text-white shadow-lg transition-colors hover:bg-brand-600"
            >
              Register a Resource
            </a>
          </div>
        </div>
      </div>
    </header>
  );
};

export default Header;
