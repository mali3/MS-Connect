import React, { useCallback, useEffect, useState } from 'react';
import { NAV_ROUTES, PageKey, RouteMeta, SITE_NAME, routeByKey } from '../seo';
import Logo from './Logo';

interface HeaderProps {
  currentPage: PageKey;
  onNavigate: (key: PageKey) => void;
}

const Header: React.FC<HeaderProps> = ({ currentPage, onNavigate }) => {
  const [scrolled, setScrolled] = useState(false);

  const go = useCallback(
    (key: PageKey) => (event: React.MouseEvent<HTMLAnchorElement>) => {
      // Let modified clicks (new tab, middle click) behave natively.
      if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey || event.button !== 0) return;
      event.preventDefault();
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

  const navLinkClass = (route: RouteMeta) =>
    `relative inline-flex min-h-[44px] items-center whitespace-nowrap text-sm font-semibold transition-colors duration-200 ${
      currentPage === route.key ? 'text-brand-600' : 'text-charcoal hover:text-brand-600'
    }`;

  return (
    <header
      className={`sticky top-0 z-[1200] border-b transition-all duration-200 ${
        scrolled ? 'border-brand-200 bg-ivory/95 shadow-sm backdrop-blur-md' : 'border-brand-200/80 bg-ivory'
      }`}
    >
      <div className="mx-auto flex h-14 max-w-7xl items-center justify-between gap-4 px-4 sm:px-6 md:h-16 lg:px-8">
        <a
          href="/"
          onClick={go('HOME')}
          className="group flex min-h-[44px] shrink-0 items-center gap-2.5 rounded-lg"
          aria-label={SITE_NAME + ' home'}
        >
          <Logo className="h-8 w-8 rounded-xl shadow-xs transition-transform duration-200 group-hover:scale-105 group-active:scale-95 md:h-9 md:w-9" />
          <span className="whitespace-nowrap text-lg font-extrabold tracking-tight text-brand-800 sm:text-xl">
            {SITE_NAME}
          </span>
        </a>

        {/* Desktop navigation */}
        <nav aria-label="Primary" className="hidden items-center gap-6 md:flex lg:gap-7">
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
                className={`absolute bottom-1.5 left-0 h-0.5 rounded-full bg-brand-600 transition-all duration-200 ${
                  currentPage === route.key ? 'w-full' : 'w-0'
                }`}
              />
            </a>
          ))}
          <a
            href={routeByKey('JOIN').path}
            onClick={go('JOIN')}
            className="inline-flex min-h-[44px] items-center whitespace-nowrap rounded-xl bg-brand-600 px-5 py-2 text-sm font-bold text-white shadow-xs transition-colors duration-200 hover:bg-brand-700 active:bg-brand-800"
          >
            Register
          </a>
        </nav>
      </div>
    </header>
  );
};

export default Header;
