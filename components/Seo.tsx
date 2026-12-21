import React, { useEffect } from 'react';
import {
  DEFAULT_DESCRIPTION,
  PRODUCTION_ORIGIN,
  RouteMeta,
  SITE_ALTERNATE_NAME,
  SITE_EMAIL,
  SITE_NAME,
  isPreviewHostname,
} from '../seo';

const upsertMeta = (selector: string, attr: 'name' | 'property', key: string, content: string) => {
  let el = document.head.querySelector<HTMLMetaElement>(selector);
  if (!el) {
    el = document.createElement('meta');
    el.setAttribute(attr, key);
    document.head.appendChild(el);
  }
  el.setAttribute('content', content);
};

const upsertLink = (rel: string, href: string) => {
  let el = document.head.querySelector<HTMLLinkElement>(`link[rel="${rel}"]`);
  if (!el) {
    el = document.createElement('link');
    el.setAttribute('rel', rel);
    document.head.appendChild(el);
  }
  el.setAttribute('href', href);
};

const upsertJsonLd = (id: string, data: unknown) => {
  let el = document.head.querySelector<HTMLScriptElement>(`script#${id}`);
  if (!el) {
    el = document.createElement('script');
    el.type = 'application/ld+json';
    el.id = id;
    document.head.appendChild(el);
  }
  el.textContent = JSON.stringify(data);
};

interface SeoProps {
  route: RouteMeta;
}

/**
 * Keeps the document head in sync with the active route.
 *
 * The server renders the same values into the initial HTML (see server.ts), so
 * this is a synchroniser for client-side navigation rather than the only source
 * of metadata — crawlers that never execute JavaScript still get correct tags.
 */
const Seo: React.FC<SeoProps> = ({ route }) => {
  useEffect(() => {
    const origin = PRODUCTION_ORIGIN;
    const canonical = origin + (route.path === '/' ? '/' : route.path);
    const description = route.description || DEFAULT_DESCRIPTION;
    const image = `${origin}/og-image.svg`;
    const deploymentMarker = document.head
      .querySelector<HTMLMetaElement>('meta[name="connect-ms-deployment-noindex"]')
      ?.getAttribute('content');
    const deploymentNoindex =
      isPreviewHostname(window.location.hostname) || deploymentMarker === 'true';
    const shouldNoindex = Boolean(route.noindex) || deploymentNoindex;

    document.title = route.title;

    upsertMeta('meta[name="description"]', 'name', 'description', description);
    upsertMeta(
      'meta[name="robots"]',
      'name',
      'robots',
      shouldNoindex ? 'noindex, nofollow' : 'index, follow, max-image-preview:large, max-snippet:-1',
    );
    upsertLink('canonical', canonical);

    upsertMeta('meta[property="og:title"]', 'property', 'og:title', route.title);
    upsertMeta('meta[property="og:description"]', 'property', 'og:description', description);
    upsertMeta('meta[property="og:url"]', 'property', 'og:url', canonical);
    upsertMeta('meta[property="og:image"]', 'property', 'og:image', image);
    upsertMeta('meta[property="og:site_name"]', 'property', 'og:site_name', SITE_NAME);

    upsertMeta('meta[name="twitter:title"]', 'name', 'twitter:title', route.title);
    upsertMeta('meta[name="twitter:description"]', 'name', 'twitter:description', description);
    upsertMeta('meta[name="twitter:image"]', 'name', 'twitter:image', image);

    upsertJsonLd('ld-json-site', {
      '@context': 'https://schema.org',
      '@graph': [
        {
          '@type': 'WebSite',
          '@id': `${origin}/#website`,
          url: `${origin}/`,
          name: SITE_NAME,
          alternateName: SITE_ALTERNATE_NAME,
          description: DEFAULT_DESCRIPTION,
          inLanguage: 'en-US',
          publisher: { '@id': `${origin}/#organization` },
        },
        {
          '@type': 'Organization',
          '@id': `${origin}/#organization`,
          name: SITE_NAME,
          alternateName: SITE_ALTERNATE_NAME,
          url: `${origin}/`,
          logo: `${origin}/favicon.svg`,
          email: SITE_EMAIL,
          areaServed: 'US',
          description:
            'A free, student-led community initiative connecting people living with MS, their families and caregivers with helpful resources.',
        },
        {
          '@type': 'WebPage',
          '@id': `${canonical}#webpage`,
          url: canonical,
          name: route.title,
          description,
          isPartOf: { '@id': `${origin}/#website` },
          about: { '@type': 'MedicalCondition', name: 'Multiple Sclerosis' },
          primaryImageOfPage: image,
        },
      ],
    });

    upsertJsonLd('ld-json-breadcrumb', {
      '@context': 'https://schema.org',
      '@type': 'BreadcrumbList',
      itemListElement:
        route.path === '/'
          ? [{ '@type': 'ListItem', position: 1, name: 'Home', item: `${origin}/` }]
          : [
              { '@type': 'ListItem', position: 1, name: 'Home', item: `${origin}/` },
              { '@type': 'ListItem', position: 2, name: route.label, item: canonical },
            ],
    });
  }, [route]);

  return null;
};

export default Seo;
