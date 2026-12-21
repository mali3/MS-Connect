import {
  DEFAULT_DESCRIPTION,
  PRODUCTION_ORIGIN,
  ROUTES,
  isPreviewHostname,
  routeByPath,
} from '../seo.js';

export const escapeHtml = (value: string): string =>
  value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');

export const isVercelPreview = (): boolean => process.env.VERCEL_ENV === 'preview';

export const isPreviewHost = (hostHeader: string | undefined): boolean => {
  if (!hostHeader) return false;
  const host = hostHeader.split(',')[0].trim();
  return isPreviewHostname(host);
};

export const shouldNoindex = (hostHeader?: string): boolean =>
  isVercelPreview() || isPreviewHost(hostHeader);

export const resolveCanonicalOrigin = (): string => PRODUCTION_ORIGIN;

export interface InjectSeoOptions {
  /** Force `noindex, nofollow` (e.g., Vercel Preview deployments). */
  noindex?: boolean;
  /** Override canonical origin; defaults to https://www.connect-ms.com. */
  origin?: string;
}

/**
 * Rewrites per-route SEO metadata into an HTML shell so crawlers that do not
 * execute JavaScript still see the correct title, description, canonical URL,
 * robots directive and social tags for every route.
 */
export const injectSeo = (
  html: string,
  pathname: string,
  options: InjectSeoOptions = {},
): string => {
  const route = routeByPath(pathname);
  const origin = (options.origin || resolveCanonicalOrigin()).replace(/\/+$/, '');
  const canonical = origin + route.path;
  const description = escapeHtml(route.description || DEFAULT_DESCRIPTION);
  const title = escapeHtml(route.title);
  const image = `${origin}/og-image.svg`;
  const deploymentNoindex = Boolean(options.noindex);
  const robots =
    deploymentNoindex || route.noindex
      ? 'noindex, nofollow'
      : 'index, follow, max-image-preview:large, max-snippet:-1';
  const deploymentMarker = `<meta name="connect-ms-deployment-noindex" content="${deploymentNoindex ? 'true' : 'false'}" />`;

  let output = html
    .replace(/<title>[\s\S]*?<\/title>/, `<title>${title}</title>`)
    .replace(/(<meta name="description" content=")[\s\S]*?(")/, `$1${description}$2`)
    .replace(/(<meta name="robots" content=")[\s\S]*?(")/, `$1${robots}$2`)
    .replace(/(<link rel="canonical" href=")[\s\S]*?(")/, `$1${canonical}$2`)
    .replace(/(<meta property="og:title" content=")[\s\S]*?(")/, `$1${title}$2`)
    .replace(/(<meta property="og:description" content=")[\s\S]*?(")/, `$1${description}$2`)
    .replace(/(<meta property="og:url" content=")[\s\S]*?(")/, `$1${canonical}$2`)
    .replace(/(<meta property="og:image" content=")[\s\S]*?(")/, `$1${image}$2`)
    .replace(/(<meta name="twitter:title" content=")[\s\S]*?(")/, `$1${title}$2`)
    .replace(/(<meta name="twitter:description" content=")[\s\S]*?(")/, `$1${description}$2`)
    .replace(/(<meta name="twitter:image" content=")[\s\S]*?(")/, `$1${image}$2`);

  if (/<meta name="connect-ms-deployment-noindex" content="[^"]*"\s*\/?>/.test(output)) {
    output = output.replace(
      /<meta name="connect-ms-deployment-noindex" content="[^"]*"\s*\/?>/,
      deploymentMarker,
    );
  } else {
    output = output.replace('</head>', `    ${deploymentMarker}\n  </head>`);
  }

  return output;
};

export interface RobotsOptions {
  disallowAll?: boolean;
  origin?: string;
}

export const renderRobotsTxt = (options: RobotsOptions = {}): string => {
  if (options.disallowAll) {
    return ['User-agent: *', 'Disallow: /', ''].join('\n');
  }

  const origin = (options.origin || resolveCanonicalOrigin()).replace(/\/+$/, '');
  return [
    'User-agent: *',
    'Allow: /',
    'Disallow: /admin',
    '',
    `Sitemap: ${origin}/sitemap.xml`,
    '',
  ].join('\n');
};

export interface SitemapOptions {
  origin?: string;
  lastmod?: string;
}

export const renderSitemapXml = (options: SitemapOptions = {}): string => {
  const origin = (options.origin || resolveCanonicalOrigin()).replace(/\/+$/, '');
  const lastmod = options.lastmod || new Date().toISOString().slice(0, 10);

  const urls = ROUTES.filter((route) => !route.noindex)
    .map((route) =>
      [
        '  <url>',
        `    <loc>${origin}${route.path}</loc>`,
        `    <lastmod>${lastmod}</lastmod>`,
        `    <changefreq>${route.key === 'HOME' ? 'daily' : 'weekly'}</changefreq>`,
        `    <priority>${(route.priority ?? 0.5).toFixed(1)}</priority>`,
        '  </url>',
      ].join('\n'),
    )
    .join('\n');

  return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls}\n</urlset>\n`;
};
