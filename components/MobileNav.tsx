import React, { useCallback, useEffect, useRef, useState } from 'react';
import { PageKey, routeByKey } from '../seo';

interface MobileNavProps {
  currentPage: PageKey;
  onNavigate: (key: PageKey) => void;
  onNavigateToResources: () => void;
}

const MORE_KEYS: PageKey[] = ['ABOUT', 'CONTACT', 'JOIN'];

const MORE_DESCRIPTIONS: Record<'ABOUT' | 'CONTACT' | 'JOIN', string> = {
  ABOUT: 'Our mission and story',
  CONTACT: 'Email us feedback or corrections',
  JOIN: 'Add an MS clinic, rehab center or group',
};

const iconClass = 'h-5 w-5 shrink-0';

const MobileNav: React.FC<MobileNavProps> = ({
  currentPage,
  onNavigate,
  onNavigateToResources,
}) => {
  const [moreOpen, setMoreOpen] = useState(false);
  const moreButtonRef = useRef<HTMLButtonElement | null>(null);
  const panelRef = useRef<HTMLDivElement | null>(null);
  const shouldRestoreFocusRef = useRef(true);

  const isHomeActive = currentPage === 'HOME';
  const isTreatmentsActive = currentPage === 'TREATMENTS';
  const isTrialsActive = currentPage === 'TRIALS';
  const isMoreRouteActive = MORE_KEYS.includes(currentPage);

  const closeMenu = useCallback((restoreFocus = true) => {
    shouldRestoreFocusRef.current = restoreFocus;
    setMoreOpen(false);
  }, []);

  const handlePageLink = useCallback(
    (key: PageKey, fromMoreMenu = false) =>
      (event: React.MouseEvent<HTMLAnchorElement>) => {
        if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey || event.button !== 0) {
          return;
        }
        event.preventDefault();
        if (fromMoreMenu) {
          const isSamePage = currentPage === key;
          closeMenu(isSamePage);
          onNavigate(key);
          if (!isSamePage) {
            requestAnimationFrame(() => {
              document.getElementById('main-content')?.focus({ preventScroll: true });
            });
          }
          return;
        }
        if (moreOpen) closeMenu(false);
        onNavigate(key);
      },
    [closeMenu, currentPage, moreOpen, onNavigate],
  );

  const handleResourcesClick = useCallback(() => {
    if (moreOpen) closeMenu(false);
    onNavigateToResources();
  }, [closeMenu, moreOpen, onNavigateToResources]);

  // Close the menu automatically if the viewport crosses into the desktop layout.
  useEffect(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return;
    const mql = window.matchMedia('(min-width: 768px)');
    const onChange = (event: MediaQueryListEvent) => {
      if (event.matches) setMoreOpen(false);
    };
    mql.addEventListener('change', onChange);
    return () => mql.removeEventListener('change', onChange);
  }, []);

  // Close on route changes triggered elsewhere (e.g. browser back/forward).
  useEffect(() => {
    setMoreOpen(false);
  }, [currentPage]);

  // Manage body scroll lock, focus entry/trap/arrows, Escape dismissal, and focus restoration.
  useEffect(() => {
    if (!moreOpen) return;

    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    shouldRestoreFocusRef.current = true;

    const getFocusables = () =>
      Array.from(
        panelRef.current?.querySelectorAll<HTMLElement>(
          'a[href], button:not([disabled]), [tabindex]:not([tabindex="-1"])',
        ) ?? [],
      ).filter((el) => el.offsetParent !== null);

    // Focus the first menu destination on open for immediate keyboard navigation.
    const rafId = requestAnimationFrame(() => {
      const items = getFocusables();
      const firstLink = items.find((el) => el.tagName === 'A');
      (firstLink ?? items[0])?.focus();
    });

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        closeMenu(true);
        return;
      }

      const items = getFocusables();
      if (items.length === 0) return;

      const currentIndex = items.indexOf(document.activeElement as HTMLElement);

      if (event.key === 'ArrowDown') {
        event.preventDefault();
        const nextIndex = currentIndex === -1 ? 0 : (currentIndex + 1) % items.length;
        items[nextIndex].focus();
        return;
      }
      if (event.key === 'ArrowUp') {
        event.preventDefault();
        const prevIndex = currentIndex <= 0 ? items.length - 1 : currentIndex - 1;
        items[prevIndex].focus();
        return;
      }
      if (event.key === 'Home') {
        event.preventDefault();
        items[0].focus();
        return;
      }
      if (event.key === 'End') {
        event.preventDefault();
        items[items.length - 1].focus();
        return;
      }
      if (event.key === 'Tab') {
        const first = items[0];
        const last = items[items.length - 1];
        if (event.shiftKey && (document.activeElement === first || currentIndex === -1)) {
          event.preventDefault();
          last.focus();
        } else if (!event.shiftKey && (document.activeElement === last || currentIndex === -1)) {
          event.preventDefault();
          first.focus();
        }
      }
    };

    document.addEventListener('keydown', onKeyDown);

    return () => {
      cancelAnimationFrame(rafId);
      document.removeEventListener('keydown', onKeyDown);
      document.body.style.overflow = previousOverflow;
      if (shouldRestoreFocusRef.current) {
        requestAnimationFrame(() => {
          moreButtonRef.current?.focus();
        });
      }
    };
  }, [closeMenu, moreOpen]);

  const itemBase =
    'relative flex min-h-[56px] min-w-[44px] flex-col items-center justify-center gap-0.5 rounded-xl px-1 py-1.5 text-[11px] leading-tight transition-colors duration-200 focus-visible:ring-inset sm:text-xs';

  const stateClass = (active: boolean) =>
    active
      ? 'bg-brand-100/90 font-extrabold text-brand-700'
      : 'font-semibold text-stone-700 hover:bg-brand-50 hover:text-stone-950 active:bg-brand-100/70';

  const activeBar = (active: boolean) =>
    active ? (
      <span
        aria-hidden="true"
        className="absolute inset-x-2.5 top-0 h-[3px] rounded-b-full bg-brand-600"
      />
    ) : null;

  const moreAriaLabel = isMoreRouteActive
    ? `More — ${routeByKey(currentPage).label} is current page`
    : 'More';

  return (
    <>
      <nav
        aria-label="Mobile primary"
        className="fixed inset-x-0 bottom-0 z-[1200] border-t border-brand-200/90 bg-[#fff9f4]/95 pb-[env(safe-area-inset-bottom)] shadow-[0_-4px_20px_-6px_rgb(28_25_23_/_0.14)] backdrop-blur-md md:hidden"
      >
        <div className="mx-auto grid max-w-lg grid-cols-[minmax(0,0.9fr)_minmax(0,1.08fr)_minmax(0,1.28fr)_minmax(0,0.87fr)_minmax(0,0.87fr)] items-stretch gap-0.5 px-1 py-1 sm:grid-cols-5 sm:gap-1 sm:px-2">
          {/* Home */}
          <a
            href={routeByKey('HOME').path}
            onClick={handlePageLink('HOME')}
            aria-current={isHomeActive ? 'page' : undefined}
            className={`${itemBase} ${stateClass(isHomeActive)}`}
          >
            {activeBar(isHomeActive)}
            <svg
              viewBox="0 0 24 24"
              className={iconClass}
              fill="none"
              stroke="currentColor"
              strokeWidth={isHomeActive ? '2.4' : '2'}
              aria-hidden="true"
            >
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                d="M3 10.5L12 3l9 7.5V20a1 1 0 01-1 1h-5.5v-6.5h-5V21H4a1 1 0 01-1-1v-9.5z"
              />
            </svg>
            <span className="whitespace-nowrap">Home</span>
          </a>

          {/* Resources (section-navigation action to #resource-map, not a second active page) */}
          <button
            type="button"
            onClick={handleResourcesClick}
            aria-label="Resources — go to resource map"
            className={`${itemBase} ${stateClass(false)}`}
          >
            <svg
              viewBox="0 0 24 24"
              className={iconClass}
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              aria-hidden="true"
            >
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                d="M17.657 16.657L13.414 20.9a2 2 0 01-2.828 0l-4.243-4.243a8 8 0 1111.314 0z"
              />
              <path strokeLinecap="round" strokeLinejoin="round" d="M15 11a3 3 0 11-6 0 3 3 0 016 0z" />
            </svg>
            <span className="whitespace-nowrap">Resources</span>
          </button>

          {/* Treatments */}
          <a
            href={routeByKey('TREATMENTS').path}
            onClick={handlePageLink('TREATMENTS')}
            aria-current={isTreatmentsActive ? 'page' : undefined}
            className={`${itemBase} ${stateClass(isTreatmentsActive)}`}
          >
            {activeBar(isTreatmentsActive)}
            <svg
              viewBox="0 0 24 24"
              className={iconClass}
              fill="none"
              stroke="currentColor"
              strokeWidth={isTreatmentsActive ? '2.4' : '2'}
              aria-hidden="true"
            >
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                d="M10.5 20.5l10-10a4.95 4.95 0 10-7-7l-10 10a4.95 4.95 0 107 7zM8.5 8.5l7 7"
              />
            </svg>
            <span className="whitespace-nowrap">Treatments</span>
          </a>

          {/* Trials */}
          <a
            href={routeByKey('TRIALS').path}
            onClick={handlePageLink('TRIALS')}
            aria-label="Trials — Clinical Trials"
            aria-current={isTrialsActive ? 'page' : undefined}
            className={`${itemBase} ${stateClass(isTrialsActive)}`}
          >
            {activeBar(isTrialsActive)}
            <svg
              viewBox="0 0 24 24"
              className={iconClass}
              fill="none"
              stroke="currentColor"
              strokeWidth={isTrialsActive ? '2.4' : '2'}
              aria-hidden="true"
            >
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                d="M19.428 15.428a2 2 0 00-1.022-.547l-2.387-.477a6 6 0 00-3.86.517l-.318.158a6 6 0 01-3.86.517L6.05 15.21a2 2 0 00-1.806.547M8 4h8l-1 1v5.172a2 2 0 00.586 1.414l5 5c1.26 1.26.367 3.414-1.415 3.414H4.828c-1.782 0-2.674-2.154-1.414-3.414l5-5A2 2 0 009 10.172V5L8 4z"
              />
            </svg>
            <span className="whitespace-nowrap">Trials</span>
          </a>

          {/* More */}
          <button
            ref={moreButtonRef}
            type="button"
            onClick={() => (moreOpen ? closeMenu(true) : setMoreOpen(true))}
            aria-expanded={moreOpen}
            aria-haspopup="dialog"
            aria-controls={moreOpen ? 'mobile-more-menu' : undefined}
            aria-label={moreAriaLabel}
            className={`${itemBase} ${stateClass(moreOpen || isMoreRouteActive)}`}
          >
            {activeBar(isMoreRouteActive)}
            <svg
              viewBox="0 0 24 24"
              className={iconClass}
              fill="none"
              stroke="currentColor"
              strokeWidth={moreOpen || isMoreRouteActive ? '2.4' : '2'}
              aria-hidden="true"
            >
              <path strokeLinecap="round" strokeLinejoin="round" d="M4 6h16M4 12h16M4 18h16" />
            </svg>
            <span className="whitespace-nowrap">More</span>
          </button>
        </div>
      </nav>

      {/* Accessible More sheet menu — rendered only when open so no hidden tab stops linger */}
      {moreOpen && (
        <div className="fixed inset-0 z-[1400] flex items-end justify-center md:hidden">
          <div
            aria-hidden="true"
            onClick={() => closeMenu(true)}
            className="animate-fade-in absolute inset-0 bg-stone-950/55 backdrop-blur-sm"
          />

          <div
            ref={panelRef}
            id="mobile-more-menu"
            role="dialog"
            aria-modal="true"
            aria-labelledby="mobile-more-heading"
            className="animate-fade-up relative flex max-h-[calc(100dvh-1.5rem)] w-full max-w-lg flex-col overflow-y-auto overscroll-contain rounded-t-3xl border-x border-t border-brand-200 bg-[#fff9f4] px-4 pb-[calc(1rem+env(safe-area-inset-bottom))] pt-4 shadow-2xl"
          >
            <div className="mb-3 flex items-center justify-between border-b border-brand-200/80 pb-3 pl-1">
              <h2 id="mobile-more-heading" className="text-lg font-extrabold tracking-tight text-stone-900">
                More pages
              </h2>
              <button
                type="button"
                onClick={() => closeMenu(true)}
                aria-label="Close more menu"
                className="grid h-11 w-11 place-items-center rounded-xl border border-brand-200 bg-white text-stone-700 transition-colors hover:bg-brand-100 hover:text-stone-950"
              >
                <svg
                  viewBox="0 0 24 24"
                  className="h-5 w-5"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2.5"
                  aria-hidden="true"
                >
                  <path strokeLinecap="round" d="M6 6l12 12M18 6L6 18" />
                </svg>
              </button>
            </div>

            <nav aria-label="Additional pages">
              <ul className="space-y-2">
                {MORE_KEYS.map((key) => {
                  const route = routeByKey(key);
                  const active = currentPage === key;
                  const desc = MORE_DESCRIPTIONS[key as 'ABOUT' | 'CONTACT' | 'JOIN'];

                  return (
                    <li key={key}>
                      <a
                        href={route.path}
                        onClick={handlePageLink(key, true)}
                        aria-current={active ? 'page' : undefined}
                        className={`flex min-h-[56px] items-center justify-between gap-3 rounded-2xl border px-4 py-3 transition-colors ${
                          active
                            ? 'border-brand-400 bg-brand-100/90 text-brand-800'
                            : 'border-brand-200/70 bg-white text-stone-900 hover:border-brand-300 hover:bg-brand-50'
                        }`}
                      >
                        <span className="min-w-0">
                          <span className="block text-base font-extrabold leading-snug">
                            {route.label}
                            {active && (
                              <span className="ml-2 text-xs font-bold text-brand-700">(Current page)</span>
                            )}
                          </span>
                          <span
                            className={`mt-0.5 block text-xs leading-snug ${
                              active ? 'text-brand-800/90' : 'text-stone-600'
                            }`}
                          >
                            {desc}
                          </span>
                        </span>
                        <svg
                          viewBox="0 0 24 24"
                          className={`h-5 w-5 shrink-0 ${active ? 'text-brand-700' : 'text-stone-500'}`}
                          fill="none"
                          stroke="currentColor"
                          strokeWidth="2.4"
                          aria-hidden="true"
                        >
                          <path strokeLinecap="round" strokeLinejoin="round" d="M9 5l7 7-7 7" />
                        </svg>
                      </a>
                    </li>
                  );
                })}
              </ul>
            </nav>
          </div>
        </div>
      )}
    </>
  );
};

export default MobileNav;
