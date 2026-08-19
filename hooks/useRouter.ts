import { useCallback, useEffect, useSyncExternalStore } from 'react';
import { PageKey, RouteMeta, routeByKey, routeByPath } from '../seo';

/**
 * A ~50 line History API router.
 *
 * The app previously kept the current page in component state, which meant every
 * page lived at "/" — unlinkable, unshareable and impossible for a crawler to
 * index separately. Real URLs fix all three.
 */

const listeners = new Set<() => void>();

const emit = () => {
  listeners.forEach((listener) => listener());
};

const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
};

const getSnapshot = () => (typeof window === 'undefined' ? '/' : window.location.pathname);

const getServerSnapshot = () => '/';

let popstateBound = false;
const bindPopstate = () => {
  if (popstateBound || typeof window === 'undefined') return;
  popstateBound = true;
  window.addEventListener('popstate', emit);
};

export interface NavigateOptions {
  replace?: boolean;
  /** Skip the automatic scroll-to-top (used when restoring a browser back/forward). */
  keepScroll?: boolean;
}

export const navigateToPath = (path: string, options: NavigateOptions = {}) => {
  if (typeof window === 'undefined') return;
  const target = path || '/';
  if (window.location.pathname === target) {
    if (!options.keepScroll) window.scrollTo({ top: 0, behavior: 'smooth' });
    return;
  }
  if (options.replace) {
    window.history.replaceState({}, '', target);
  } else {
    window.history.pushState({}, '', target);
  }
  emit();
  if (!options.keepScroll) {
    // 'instant' avoids a long smooth-scroll racing the page transition animation.
    window.scrollTo({ top: 0, behavior: 'instant' as ScrollBehavior });
  }
};

export const navigateToPage = (key: PageKey, options?: NavigateOptions) =>
  navigateToPath(routeByKey(key).path, options);

export interface Router {
  pathname: string;
  route: RouteMeta;
  page: PageKey;
  navigate: (key: PageKey, options?: NavigateOptions) => void;
  navigatePath: (path: string, options?: NavigateOptions) => void;
}

export const useRouter = (): Router => {
  const pathname = useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot);

  useEffect(() => {
    bindPopstate();
    // Browsers restore scroll themselves on back/forward; we handle it per-navigation.
    if ('scrollRestoration' in window.history) {
      window.history.scrollRestoration = 'manual';
    }
  }, []);

  const route = routeByPath(pathname);

  const navigate = useCallback((key: PageKey, options?: NavigateOptions) => navigateToPage(key, options), []);
  const navigatePath = useCallback((path: string, options?: NavigateOptions) => navigateToPath(path, options), []);

  return { pathname, route, page: route.key, navigate, navigatePath };
};
