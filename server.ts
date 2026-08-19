import crypto from 'crypto';
import path from 'path';
import fs from 'fs/promises';
import 'dotenv/config';
import express, { type Request, type Response } from 'express';
import rateLimit from 'express-rate-limit';
import nodemailer from 'nodemailer';
import { DEFAULT_DESCRIPTION, ROUTES, SITE_NAME, routeByPath } from './seo';

const PORT = Number(process.env.PORT) || 3000;
const IS_PRODUCTION = process.env.NODE_ENV === 'production';

/** Every form submission is delivered here; clients cannot choose the recipient. */
const INBOX = process.env.CONTACT_INBOX || 'msorangeconnect@gmail.com';

const MAX_SUBJECT_LENGTH = 200;
const MAX_BODY_LENGTH = 5000;
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

const escapeHtml = (value: string) =>
  value.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

/** Strips CR/LF so user input can never inject extra SMTP headers. */
const sanitizeHeader = (value: unknown, maxLength: number): string =>
  typeof value === 'string' ? value.replace(/[\r\n]+/g, ' ').trim().slice(0, maxLength) : '';

/** Constant-time comparison so the admin password cannot be guessed by timing. */
const safeEqual = (a: string, b: string): boolean => {
  const bufA = Buffer.from(a, 'utf8');
  const bufB = Buffer.from(b, 'utf8');
  if (bufA.length !== bufB.length) {
    // Still burn a comparison to keep the timing profile flat.
    crypto.timingSafeEqual(bufA, bufA);
    return false;
  }
  return crypto.timingSafeEqual(bufA, bufB);
};

const requestOrigin = (req: Request): string => {
  const forwardedProto = String(req.headers['x-forwarded-proto'] || '').split(',')[0].trim();
  const protocol = forwardedProto || req.protocol || 'http';
  const host = String(req.headers['x-forwarded-host'] || req.headers.host || `localhost:${PORT}`)
    .split(',')[0]
    .trim();
  return `${protocol}://${host}`;
};

async function startServer() {
  const app = express();
  app.set('trust proxy', 1);
  app.disable('x-powered-by');

  app.use(express.json({ limit: '64kb' }));

  // ------------------------------------------------------------ security headers
  app.use((_req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('X-Frame-Options', 'SAMEORIGIN');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    res.setHeader('Permissions-Policy', 'geolocation=(self), camera=(), microphone=(), payment=()');
    if (IS_PRODUCTION) {
      res.setHeader('Strict-Transport-Security', 'max-age=31536000; includeSubDomains');
    }
    next();
  });

  const formLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    limit: 10,
    standardHeaders: 'draft-7',
    legacyHeaders: false,
    message: { success: false, error: 'Too many submissions. Please try again later.' },
  });

  const loginLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    limit: 8,
    standardHeaders: 'draft-7',
    legacyHeaders: false,
    message: { success: false, error: 'Too many login attempts. Please try again later.' },
  });

  const aiLimiter = rateLimit({
    windowMs: 60 * 1000,
    limit: 20,
    standardHeaders: 'draft-7',
    legacyHeaders: false,
    message: { error: 'Rate limit exceeded.' },
  });

  // ------------------------------------------------------------------ send email
  app.post('/api/send-email', formLimiter, async (req: Request, res: Response) => {
    try {
      const subject = sanitizeHeader(req.body?.subject, MAX_SUBJECT_LENGTH) || `${SITE_NAME} form submission`;
      const replyToRaw = sanitizeHeader(req.body?.replyTo ?? req.body?.senderEmail, 254);
      const replyTo = EMAIL_PATTERN.test(replyToRaw) ? replyToRaw : undefined;
      const text = typeof req.body?.text === 'string' ? req.body.text.slice(0, MAX_BODY_LENGTH) : '';

      if (!text.trim()) {
        return res.status(400).json({ success: false, error: 'Message body is required.' });
      }

      const smtpUser = process.env.SMTP_USER;
      const smtpPass = (process.env.SMTP_PASS || '').replace(/\s+/g, '');

      // No credentials configured: log the submission rather than silently dropping it.
      if (!smtpUser || !smtpPass) {
        console.warn(
          '[send-email] SMTP_USER/SMTP_PASS are not set — logging submission instead of sending.\n' +
            `  To: ${INBOX}\n  Reply-To: ${replyTo ?? 'n/a'}\n  Subject: ${subject}\n  Body:\n${text}`,
        );
        return res.json({
          success: true,
          delivered: false,
          message: 'Submission recorded on the server. Email delivery is not configured.',
        });
      }

      const transporter = nodemailer.createTransport({
        host: process.env.SMTP_HOST || 'smtp.gmail.com',
        port: Number(process.env.SMTP_PORT) || 465,
        secure: (Number(process.env.SMTP_PORT) || 465) === 465,
        auth: { user: smtpUser, pass: smtpPass },
      });

      await transporter.sendMail({
        // `from` must stay the authenticated mailbox; the submitter goes in Reply-To
        // so replies reach them without letting anyone spoof the sender.
        from: `"${SITE_NAME} Platform" <${smtpUser}>`,
        to: INBOX,
        replyTo,
        subject,
        text,
      });

      console.log(`[send-email] Delivered to ${INBOX} (reply-to: ${replyTo ?? 'n/a'})`);
      res.json({ success: true, delivered: true, message: 'Message sent.' });
    } catch (error) {
      console.error('[send-email] Failed:', error);
      res.status(500).json({ success: false, error: 'Failed to send message.' });
    }
  });

  // ----------------------------------------------------------------- admin login
  app.post('/api/admin/login', loginLimiter, (req: Request, res: Response) => {
    const expected = process.env.ADMIN_PASSWORD;
    if (!expected) {
      console.warn('[admin] ADMIN_PASSWORD is not set — the staff portal is disabled.');
      return res.status(503).json({ success: false, error: 'The staff portal is not configured on this server.' });
    }
    const supplied = typeof req.body?.password === 'string' ? req.body.password : '';
    if (!supplied || !safeEqual(supplied, expected)) {
      return res.status(401).json({ success: false, error: 'Invalid password.' });
    }
    res.json({ success: true });
  });

  // --------------------------------------------------------------- AI (Gemini)
  // These proxy Gemini so GEMINI_API_KEY stays on the server. It used to be
  // inlined into the browser bundle by vite's `define`, i.e. publicly readable.
  const geminiModel = process.env.GEMINI_MODEL || 'gemini-3-flash-preview';

  const getGeminiClient = async () => {
    const apiKey = process.env.GEMINI_API_KEY || process.env.API_KEY;
    if (!apiKey) return null;
    const { GoogleGenAI } = await import('@google/genai');
    return new GoogleGenAI({ apiKey });
  };

  app.post('/api/ai/summarize', aiLimiter, async (req: Request, res: Response) => {
    const message = typeof req.body?.message === 'string' ? req.body.message.slice(0, MAX_BODY_LENGTH) : '';
    if (!message.trim()) return res.status(400).json({ error: 'A message is required.' });

    const ai = await getGeminiClient();
    if (!ai) return res.status(503).json({ error: 'AI features are not configured on this server.' });

    try {
      const response = await ai.models.generateContent({
        model: geminiModel,
        contents:
          'Summarize the following contact-form message for an MS resource website in one short sentence, and name the core intent (e.g. Requesting Info, Complaint, Suggestion).\n\nMessage: ' +
          JSON.stringify(message),
      });
      res.json({ summary: response.text || '' });
    } catch (error) {
      console.error('[ai/summarize] Failed:', error);
      res.status(502).json({ error: 'The AI service could not be reached.' });
    }
  });

  app.post('/api/ai/geocode-zip', aiLimiter, async (req: Request, res: Response) => {
    const zip = typeof req.body?.zip === 'string' ? req.body.zip.replace(/\D/g, '').slice(0, 5) : '';
    if (zip.length !== 5) return res.status(400).json({ error: 'A 5-digit zip code is required.' });

    const ai = await getGeminiClient();
    if (!ai) return res.status(503).json({ error: 'AI features are not configured on this server.' });

    try {
      const { Type } = await import('@google/genai');
      const response = await ai.models.generateContent({
        model: geminiModel,
        contents: `Return the latitude and longitude of the geographic center of United States ZIP code ${zip}. Return only JSON.`,
        config: {
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              lat: { type: Type.NUMBER, description: 'Latitude coordinate' },
              lng: { type: Type.NUMBER, description: 'Longitude coordinate' },
            },
            required: ['lat', 'lng'],
          },
        },
      });
      const parsed = JSON.parse(response.text || '{}');
      if (typeof parsed.lat !== 'number' || typeof parsed.lng !== 'number') {
        return res.status(502).json({ error: 'The AI service returned an unusable result.' });
      }
      res.json({ lat: parsed.lat, lng: parsed.lng });
    } catch (error) {
      console.error('[ai/geocode-zip] Failed:', error);
      res.status(502).json({ error: 'The AI service could not be reached.' });
    }
  });

  app.get('/api/health', (_req, res) => res.json({ status: 'ok' }));

  // ------------------------------------------------------------------- SEO files
  app.get('/robots.txt', (req, res) => {
    const origin = requestOrigin(req);
    res.type('text/plain').send(
      ['User-agent: *', 'Allow: /', 'Disallow: /admin', '', `Sitemap: ${origin}/sitemap.xml`, ''].join('\n'),
    );
  });

  app.get('/sitemap.xml', (req, res) => {
    const origin = requestOrigin(req);
    const today = new Date().toISOString().slice(0, 10);
    const urls = ROUTES.filter((route) => !route.noindex)
      .map((route) =>
        [
          '  <url>',
          `    <loc>${origin}${route.path}</loc>`,
          `    <lastmod>${today}</lastmod>`,
          `    <changefreq>${route.key === 'HOME' ? 'daily' : 'weekly'}</changefreq>`,
          `    <priority>${(route.priority ?? 0.5).toFixed(1)}</priority>`,
          '  </url>',
        ].join('\n'),
      )
      .join('\n');
    res
      .type('application/xml')
      .send(`<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls}\n</urlset>\n`);
  });

  app.get('/googlef5dc2fbb2d37619e.html', (_req, res) => {
    res.type('text/html').send('google-site-verification: googlef5dc2fbb2d37619e.html');
  });

  /**
   * Rewrites the per-route SEO tags into the HTML shell before it reaches the
   * browser, so crawlers that do not execute JavaScript still see the correct
   * title, description and canonical URL for each page.
   */
  const injectSeo = (html: string, req: Request): string => {
    const route = routeByPath(req.path);
    const origin = requestOrigin(req);
    const canonical = origin + route.path;
    const description = escapeHtml(route.description || DEFAULT_DESCRIPTION);
    const title = escapeHtml(route.title);
    const image = `${origin}/og-image.svg`;
    const robots = route.noindex ? 'noindex, nofollow' : 'index, follow, max-image-preview:large, max-snippet:-1';

    return html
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
  };

  // ------------------------------------------------------------ app / static
  if (!IS_PRODUCTION) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({ server: { middlewareMode: true }, appType: 'custom' });
    app.use(vite.middlewares);

    app.use(async (req, res, next) => {
      try {
        const template = await fs.readFile(path.resolve(process.cwd(), 'index.html'), 'utf-8');
        const transformed = await vite.transformIndexHtml(req.originalUrl, template);
        res.status(200).type('text/html').end(injectSeo(transformed, req));
      } catch (error) {
        vite.ssrFixStacktrace(error as Error);
        next(error);
      }
    });
  } else {
    const distPath = path.join(process.cwd(), 'dist');
    // Hashed build assets are immutable; index.html must never be cached.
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
      res.status(200).type('text/html').end(injectSeo(template, req));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`${SITE_NAME} server running on http://0.0.0.0:${PORT}`);
    if (!process.env.SMTP_PASS) console.warn('  ! SMTP_PASS is not set — form submissions will be logged, not emailed.');
    if (!process.env.ADMIN_PASSWORD) console.warn('  ! ADMIN_PASSWORD is not set — the staff portal is disabled.');
  });
}

startServer().catch((error) => {
  console.error('Failed to start server:', error);
  process.exit(1);
});
