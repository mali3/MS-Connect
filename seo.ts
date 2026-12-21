/**
 * Single source of truth for routing + per-route SEO metadata.
 *
 * This file is imported by both the browser bundle (components/Seo.tsx) and the
 * Express server (server.ts), so crawlers that never run JavaScript still receive
 * the correct <title>, description and canonical URL for every route.
 */

export const SITE_NAME = 'Connect MS';
export const SITE_ALTERNATE_NAME = 'MS Connect';
export const SITE_EMAIL = 'navigating.ms.together@gmail.com';
export const PRODUCTION_ORIGIN = 'https://www.connect-ms.com';

/** Matches Vercel preview/deployment domains so they are never indexed. */
export const isPreviewHostname = (hostname: string): boolean => {
  const normalized = hostname.trim().toLowerCase().replace(/:\d+$/, '');
  return normalized.endsWith('.vercel.app');
};

export const DEFAULT_DESCRIPTION =
  'Connect MS maps multiple sclerosis specialists, rehabilitation centers, support groups, FDA-approved treatments and active clinical trials in one free, searchable directory.';

export type PageKey = 'HOME' | 'TREATMENTS' | 'TRIALS' | 'ABOUT' | 'CONTACT' | 'JOIN' | 'ADMIN';

export interface RouteMeta {
  key: PageKey;
  path: string;
  /** Short label used by the header, footer and breadcrumbs. */
  label: string;
  title: string;
  description: string;
  /** Excluded from sitemap.xml and marked noindex. */
  noindex?: boolean;
  /** Relative priority used when generating sitemap.xml. */
  priority?: number;
}

export const ROUTES: RouteMeta[] = [
  {
    key: 'HOME',
    path: '/',
    label: 'Home',
    title: `${SITE_NAME} | Find MS Specialists, Rehab Centers & Support Groups`,
    description: DEFAULT_DESCRIPTION,
    priority: 1.0,
  },
  {
    key: 'TREATMENTS',
    path: '/treatments',
    label: 'Treatments',
    title: `MS Treatments & Disease-Modifying Therapies (DMTs) | ${SITE_NAME}`,
    description:
      'Compare FDA-approved disease-modifying therapies for multiple sclerosis by administration route, dosing frequency and clinical indication.',
    priority: 0.9,
  },
  {
    key: 'TRIALS',
    path: '/clinical-trials',
    label: 'Clinical Trials',
    title: `Multiple Sclerosis Clinical Trials & Research Studies | ${SITE_NAME}`,
    description:
      'Search active multiple sclerosis clinical trials and observational studies by status, condition, intervention, age range and location.',
    priority: 0.9,
  },
  {
    key: 'ABOUT',
    path: '/about',
    label: 'About',
    title: `About ${SITE_NAME} | Our Mission for the MS Community`,
    description:
      'Why Connect MS exists: one accessible place for people living with multiple sclerosis, their families and caregivers to find trustworthy care and support.',
    priority: 0.6,
  },
  {
    key: 'CONTACT',
    path: '/contact',
    label: 'Contact',
    title: `Contact ${SITE_NAME} | Feedback & Support`,
    description:
      'Get in touch with the Connect MS team to share feedback, report an out-of-date listing or ask for help finding multiple sclerosis resources.',
    priority: 0.5,
  },
  {
    key: 'JOIN',
    path: '/register',
    label: 'Register a Resource',
    title: `Register an MS Resource | ${SITE_NAME}`,
    description:
      'Add your MS clinic, rehabilitation center or support group to the Connect MS directory so patients in your area can find you.',
    priority: 0.7,
  },
  {
    key: 'ADMIN',
    path: '/admin',
    label: 'Staff Portal',
    title: `Staff Portal | ${SITE_NAME}`,
    description: 'Moderator area for Connect MS staff.',
    noindex: true,
  },
];

/** Pages shown in the primary header/footer navigation, in order. */
export const NAV_ROUTES = ROUTES.filter((r) => !r.noindex && r.key !== 'JOIN' && r.key !== 'HOME');

const HOME_ROUTE = ROUTES[0];

export const routeByKey = (key: PageKey): RouteMeta => ROUTES.find((r) => r.key === key) ?? HOME_ROUTE;

/** Resolves a URL pathname to a route, tolerating trailing slashes and casing. */
export const routeByPath = (pathname: string): RouteMeta => {
  const normalized = ('/' + (pathname || '').trim().replace(/^\/+|\/+$/g, '')).toLowerCase();
  return ROUTES.find((r) => r.path === normalized) ?? HOME_ROUTE;
};

/** True when the pathname does not correspond to a known route. */
export const isUnknownPath = (pathname: string): boolean => {
  const normalized = ('/' + (pathname || '').trim().replace(/^\/+|\/+$/g, '')).toLowerCase();
  return !ROUTES.some((r) => r.path === normalized);
};
