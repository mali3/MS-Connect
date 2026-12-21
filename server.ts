import path from 'node:path';
import fs from 'node:fs/promises';
import 'dotenv/config';
import express, { type Request, type Response } from 'express';
import rateLimit from 'express-rate-limit';
import { SITE_NAME } from './seo.js';
import {
  RATE_LIMITS,
  getHealthStatus,
  handleAdminLogin,
  handleAiGeocodeZip,
  handleAiSummarize,
  handleSendEmail,
} from './server/backend.js';
import { applySecurityHeaders, getRequestHost } from './server/http.js';
import {
  injectSeo,
  renderRobotsTxt,
  renderSitemapXml,
  resolveCanonicalOrigin,
  shouldNoindex,
} from './server/seoRender.js';

const PORT = Number(process.env.PORT) || 3000;
const IS_PRODUCTION = process.env.NODE_ENV === 'production';

async function startServer() {
  const app = express();
  app.set('trust proxy', 1);
  app.disable('x-powered-by');

  app.use(express.json({ limit: '64kb' }));

  // ------------------------------------------------------------ security headers
  app.use((req, res, next) => {
    const noindex = shouldNoindex(getRequestHost(req));
    applySecurityHeaders(res, { noindex });
    next();
  });

  const formLimiter = rateLimit({
    windowMs: RATE_LIMITS.form.windowMs,
    limit: RATE_LIMITS.form.limit,
    standardHeaders: 'draft-7',
    legacyHeaders: false,
    message: RATE_LIMITS.form.message,
  });

  const loginLimiter = rateLimit({
    windowMs: RATE_LIMITS.login.windowMs,
    limit: RATE_LIMITS.login.limit,
    standardHeaders: 'draft-7',
    legacyHeaders: false,
    message: RATE_LIMITS.login.message,
  });

  const aiLimiter = rateLimit({
    windowMs: RATE_LIMITS.ai.windowMs,
    limit: RATE_LIMITS.ai.limit,
    standardHeaders: 'draft-7',
    legacyHeaders: false,
    message: RATE_LIMITS.ai.message,
  });

  // ------------------------------------------------------------------------- API
  app.use('/api', (_req, res, next) => {
    res.setHeader('Cache-Control', 'no-store');
    res.setHeader('X-Robots-Tag', 'noindex, nofollow');
    next();
  });

  app.get('/api/health', (_req: Request, res: Response) => {
    res.json(getHealthStatus());
  });

  app.post('/api/send-email', formLimiter, async (req: Request, res: Response) => {
    const body = req.body && typeof req.body === 'object' && !Array.isArray(req.body) ? req.body : {};
    const result = await handleSendEmail(body as Record<string, unknown>);
    res.status(result.status).json(result.body);
  });

  app.post('/api/admin/login', loginLimiter, (req: Request, res: Response) => {
    const body = req.body && typeof req.body === 'object' && !Array.isArray(req.body) ? req.body : {};
    const result = handleAdminLogin(body as Record<string, unknown>);
    res.status(result.status).json(result.body);
  });

  app.post('/api/ai/summarize', aiLimiter, async (req: Request, res: Response) => {
    const body = req.body && typeof req.body === 'object' && !Array.isArray(req.body) ? req.body : {};
    const result = await handleAiSummarize(body as Record<string, unknown>);
    res.status(result.status).json(result.body);
  });

  app.post('/api/ai/geocode-zip', aiLimiter, async (req: Request, res: Response) => {
    const body = req.body && typeof req.body === 'object' && !Array.isArray(req.body) ? req.body : {};
    const result = await handleAiGeocodeZip(body as Record<string, unknown>);
    res.status(result.status).json(result.body);
  });

  // Never fall through to frontend HTML for unknown API routes.
  app.use('/api', (_req: Request, res: Response) => {
    res.status(404).json({ error: 'Not found.' });
  });

  // ------------------------------------------------------------------- SEO files
  app.get('/robots.txt', (req: Request, res: Response) => {
    const noindex = shouldNoindex(getRequestHost(req));
    res
      .type('text/plain; charset=utf-8')
      .send(renderRobotsTxt({ disallowAll: noindex, origin: resolveCanonicalOrigin() }));
  });

  app.get('/sitemap.xml', (_req: Request, res: Response) => {
    res
      .type('application/xml; charset=utf-8')
      .send(renderSitemapXml({ origin: resolveCanonicalOrigin() }));
  });

  app.get('/googlef5dc2fbb2d37619e.html', (_req: Request, res: Response) => {
    res.type('text/html').send('google-site-verification: googlef5dc2fbb2d37619e.html');
  });

  // ------------------------------------------------------------ app / static
  if (!IS_PRODUCTION) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({ server: { middlewareMode: true }, appType: 'custom' });
    app.use(vite.middlewares);

    app.use(async (req, res, next) => {
      try {
        const template = await fs.readFile(path.resolve(process.cwd(), 'index.html'), 'utf-8');
        const transformed = await vite.transformIndexHtml(req.originalUrl, template);
        const html = injectSeo(transformed, req.path, {
          noindex: shouldNoindex(getRequestHost(req)),
          origin: resolveCanonicalOrigin(),
        });
        res.status(200).type('text/html').end(html);
      } catch (error) {
        vite.ssrFixStacktrace(error as Error);
        next(error);
      }
    });
  } else {
    const distPath = path.join(process.cwd(), 'dist');
    // Hashed build assets are immutable; HTML is never cached aggressively.
    app.use(
      express.static(distPath, {
        index: false,
        setHeaders: (res, filePath) => {
          if (filePath.includes(`${path.sep}assets${path.sep}`)) {
            res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
          }
        },
      }),
    );

    const template = await fs.readFile(path.join(distPath, 'index.html'), 'utf-8');
    app.use((req, res) => {
      res.setHeader('Cache-Control', 'no-cache');
      const html = injectSeo(template, req.path, {
        noindex: shouldNoindex(getRequestHost(req)),
        origin: resolveCanonicalOrigin(),
      });
      res.status(200).type('text/html').end(html);
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`${SITE_NAME} server running on http://0.0.0.0:${PORT}`);
    if (process.env.ENABLE_PUBLIC_SUBMISSIONS !== 'true') {
      console.warn('  ! Public submissions are disabled (ENABLE_PUBLIC_SUBMISSIONS is not "true").');
    } else if (!process.env.SMTP_USER || !process.env.SMTP_PASS) {
      console.warn('  ! SMTP_USER/SMTP_PASS are not set — email submissions will return HTTP 503.');
    }
    console.warn('  ! The staff portal is currently disabled pending full authentication.');
  });
}

startServer().catch((error) => {
  console.error('Failed to start server:', error);
  process.exit(1);
});
