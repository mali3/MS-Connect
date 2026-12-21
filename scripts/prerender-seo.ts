import fs from 'node:fs/promises';
import path from 'node:path';
import { ROUTES } from '../seo.js';
import { injectSeo, isVercelPreview, resolveCanonicalOrigin } from '../server/seoRender.js';

const distDir = path.resolve(process.cwd(), 'dist');
const indexHtmlPath = path.join(distDir, 'index.html');
const verificationFile = path.join(distDir, 'googlef5dc2fbb2d37619e.html');

async function main(): Promise<void> {
  const template = await fs.readFile(indexHtmlPath, 'utf-8');
  const noindex = isVercelPreview();
  const origin = resolveCanonicalOrigin();

  for (const route of ROUTES) {
    const html = injectSeo(template, route.path, { noindex, origin });
    if (route.path === '/') {
      await fs.writeFile(indexHtmlPath, html, 'utf-8');
      continue;
    }

    const relativeDir = route.path.replace(/^\/+|\/+$/g, '');
    const routeDir = path.join(distDir, relativeDir);
    await fs.mkdir(routeDir, { recursive: true });
    await fs.writeFile(path.join(routeDir, 'index.html'), html, 'utf-8');
  }

  // Fail the build loudly if the Google Search Console verification file was lost.
  await fs.access(verificationFile);

  console.log(
    `[prerender-seo] Generated ${ROUTES.length} route HTML files in dist/ (origin: ${origin}, preview-noindex: ${noindex}).`,
  );
}

main().catch((error) => {
  console.error('[prerender-seo] Failed:', error);
  process.exit(1);
});
