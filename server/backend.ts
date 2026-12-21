import crypto from 'node:crypto';
import nodemailer from 'nodemailer';
import { SITE_EMAIL, SITE_NAME } from '../seo.js';

/** Official ConnectMS contact inbox; clients cannot override the recipient. */
export const DEFAULT_CONTACT_INBOX = SITE_EMAIL;

export const MAX_SUBJECT_LENGTH = 200;
export const MAX_BODY_LENGTH = 5000;
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

export const getContactInbox = (): string =>
  process.env.CONTACT_INBOX?.trim() || DEFAULT_CONTACT_INBOX;

export const RATE_LIMITS = {
  form: {
    windowMs: 15 * 60 * 1000,
    limit: 10,
    message: { success: false, error: 'Too many submissions. Please try again later.' },
  },
  login: {
    windowMs: 15 * 60 * 1000,
    limit: 8,
    message: { success: false, error: 'Too many login attempts. Please try again later.' },
  },
  ai: {
    windowMs: 60 * 1000,
    limit: 20,
    message: { error: 'Rate limit exceeded.' },
  },
} as const;

export interface RateLimitDecision {
  allowed: boolean;
  limit: number;
  remaining: number;
  retryAfterSeconds: number;
}

interface RateLimitEntry {
  count: number;
  resetAt: number;
}

/**
 * In-memory fixed-window limiter used by Vercel Node.js Functions.
 * Note: state is local to each warm serverless instance and resets on cold
 * starts; it does not enforce a global limit across concurrent instances.
 */
const rateLimitStores = new Map<string, Map<string, RateLimitEntry>>();
const MAX_ENTRIES_PER_BUCKET = 5000;

export const checkRateLimit = (
  bucket: keyof typeof RATE_LIMITS,
  clientKey: string,
  now = Date.now(),
): RateLimitDecision => {
  const { windowMs, limit } = RATE_LIMITS[bucket];
  let store = rateLimitStores.get(bucket);
  if (!store) {
    store = new Map<string, RateLimitEntry>();
    rateLimitStores.set(bucket, store);
  }

  // Opportunistically prune expired entries to keep memory bounded on warm instances.
  if (store.size > MAX_ENTRIES_PER_BUCKET) {
    for (const [key, entry] of store.entries()) {
      if (entry.resetAt <= now) store.delete(key);
    }
  }

  const existing = store.get(clientKey);
  if (!existing || existing.resetAt <= now) {
    store.set(clientKey, { count: 1, resetAt: now + windowMs });
    return {
      allowed: true,
      limit,
      remaining: Math.max(0, limit - 1),
      retryAfterSeconds: Math.ceil(windowMs / 1000),
    };
  }

  existing.count += 1;
  const retryAfterSeconds = Math.max(1, Math.ceil((existing.resetAt - now) / 1000));
  if (existing.count > limit) {
    return { allowed: false, limit, remaining: 0, retryAfterSeconds };
  }

  return {
    allowed: true,
    limit,
    remaining: Math.max(0, limit - existing.count),
    retryAfterSeconds,
  };
};

/** Strips CR/LF so user input can never inject extra SMTP headers. */
export const sanitizeHeader = (value: unknown, maxLength: number): string =>
  typeof value === 'string' ? value.replace(/[\r\n]+/g, ' ').trim().slice(0, maxLength) : '';

/** Constant-time comparison so the admin password cannot be guessed by timing. */
export const safeEqual = (a: string, b: string): boolean => {
  const bufA = Buffer.from(a, 'utf8');
  const bufB = Buffer.from(b, 'utf8');
  if (bufA.length !== bufB.length) {
    crypto.timingSafeEqual(bufA, bufA);
    return false;
  }
  return crypto.timingSafeEqual(bufA, bufB);
};

/** Extracts only non-sensitive diagnostic fields so logs never leak payloads, emails, or secrets. */
const getSafeErrorMeta = (error: unknown): string => {
  if (!error || typeof error !== 'object') return 'UnknownError';
  const err = error as { name?: unknown; code?: unknown; status?: unknown };
  const name =
    typeof err.name === 'string' && /^[A-Za-z0-9_.-]{1,40}$/.test(err.name) ? err.name : 'Error';
  const code =
    typeof err.code === 'string' && /^[A-Za-z0-9_.-]{1,40}$/.test(err.code)
      ? ` code=${err.code}`
      : typeof err.code === 'number' && Number.isFinite(err.code)
        ? ` code=${err.code}`
        : '';
  const status =
    typeof err.status === 'number' && Number.isFinite(err.status) ? ` status=${err.status}` : '';
  return `${name}${code}${status}`;
};

export interface HandlerResult<T = Record<string, unknown>> {
  status: number;
  body: T;
}

export const getHealthStatus = (): { status: 'ok' } => ({ status: 'ok' });

export const isPublicSubmissionsEnabled = (): boolean =>
  process.env.ENABLE_PUBLIC_SUBMISSIONS === 'true';

export const isAiFeaturesEnabled = (): boolean =>
  process.env.ENABLE_AI_FEATURES === 'true';

export const handleSendEmail = async (
  payload: Record<string, unknown>,
): Promise<HandlerResult<{ success: boolean; delivered: boolean; message?: string; error?: string }>> => {
  // Fail closed while public online submissions are disabled, even if SMTP credentials exist.
  if (!isPublicSubmissionsEnabled()) {
    return {
      status: 503,
      body: {
        success: false,
        delivered: false,
        error: 'Online submissions are temporarily unavailable.',
      },
    };
  }

  const subject =
    sanitizeHeader(payload.subject, MAX_SUBJECT_LENGTH) || `${SITE_NAME} form submission`;
  const replyToRaw = sanitizeHeader(payload.replyTo ?? payload.senderEmail, 254);
  const replyTo = EMAIL_PATTERN.test(replyToRaw) ? replyToRaw : undefined;
  const text = typeof payload.text === 'string' ? payload.text.slice(0, MAX_BODY_LENGTH) : '';

  if (!text.trim()) {
    return {
      status: 400,
      body: { success: false, delivered: false, error: 'Message body is required.' },
    };
  }

  const smtpUser = process.env.SMTP_USER?.trim();
  const smtpPass = (process.env.SMTP_PASS || '').replace(/\s+/g, '');

  // Fail explicitly and honestly when SMTP is not configured; never log submission contents.
  if (!smtpUser || !smtpPass) {
    console.warn('[send-email] Email delivery is not configured (SMTP_USER/SMTP_PASS missing).');
    return {
      status: 503,
      body: {
        success: false,
        delivered: false,
        error: 'Email delivery is not configured on this server.',
      },
    };
  }

  const inbox = getContactInbox();
  const smtpPort = Number(process.env.SMTP_PORT) || 465;

  try {
    const transporter = nodemailer.createTransport({
      host: process.env.SMTP_HOST?.trim() || 'smtp.gmail.com',
      port: smtpPort,
      secure: smtpPort === 465,
      auth: { user: smtpUser, pass: smtpPass },
    });

    await transporter.sendMail({
      // Keep `from` as the authenticated mailbox; submitter goes in Reply-To.
      from: `"${SITE_NAME} Platform" <${smtpUser}>`,
      to: inbox,
      replyTo,
      subject,
      text,
    });

    console.log('[send-email] Message delivered.');
    return {
      status: 200,
      body: { success: true, delivered: true, message: 'Message sent.' },
    };
  } catch (error) {
    console.error('[send-email] Delivery failed:', getSafeErrorMeta(error));
    return {
      status: 502,
      body: { success: false, delivered: false, error: 'Failed to send message.' },
    };
  }
};

export const handleAdminLogin = (
  _payload: Record<string, unknown>,
): HandlerResult<{ success: boolean; error?: string }> => {
  // Fail closed unconditionally until full staff authentication and authorization are implemented.
  return {
    status: 503,
    body: {
      success: false,
      error: 'The staff portal is not yet available.',
    },
  };
};

const getGeminiModel = (): string => process.env.GEMINI_MODEL?.trim() || 'gemini-3-flash-preview';

const getGeminiClient = async () => {
  if (!isAiFeaturesEnabled()) return null;
  const apiKey = process.env.GEMINI_API_KEY || process.env.API_KEY;
  if (!apiKey) return null;
  const { GoogleGenAI } = await import('@google/genai');
  return new GoogleGenAI({ apiKey });
};

export const handleAiSummarize = async (
  payload: Record<string, unknown>,
): Promise<HandlerResult<{ summary?: string; error?: string }>> => {
  const message =
    typeof payload.message === 'string' ? payload.message.slice(0, MAX_BODY_LENGTH) : '';
  if (!message.trim()) {
    return { status: 400, body: { error: 'A message is required.' } };
  }

  const ai = await getGeminiClient();
  if (!ai) {
    return {
      status: 503,
      body: { error: 'AI features are not configured on this server.' },
    };
  }

  try {
    const response = await ai.models.generateContent({
      model: getGeminiModel(),
      contents:
        'Summarize the following contact-form message for an MS resource website in one short sentence, and name the core intent (e.g. Requesting Info, Complaint, Suggestion).\n\nMessage: ' +
        JSON.stringify(message),
    });
    return { status: 200, body: { summary: response.text || '' } };
  } catch (error) {
    console.error('[ai/summarize] Failed:', getSafeErrorMeta(error));
    return { status: 502, body: { error: 'The AI service could not be reached.' } };
  }
};

export const handleAiGeocodeZip = async (
  payload: Record<string, unknown>,
): Promise<HandlerResult<{ lat?: number; lng?: number; error?: string }>> => {
  const zip = typeof payload.zip === 'string' ? payload.zip.replace(/\D/g, '').slice(0, 5) : '';
  if (zip.length !== 5) {
    return { status: 400, body: { error: 'A 5-digit zip code is required.' } };
  }

  const ai = await getGeminiClient();
  if (!ai) {
    return {
      status: 503,
      body: { error: 'AI features are not configured on this server.' },
    };
  }

  try {
    const { Type } = await import('@google/genai');
    const response = await ai.models.generateContent({
      model: getGeminiModel(),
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
    const parsed = JSON.parse(response.text || '{}') as { lat?: unknown; lng?: unknown };
    if (typeof parsed.lat !== 'number' || typeof parsed.lng !== 'number') {
      return { status: 502, body: { error: 'The AI service returned an unusable result.' } };
    }
    return { status: 200, body: { lat: parsed.lat, lng: parsed.lng } };
  } catch (error) {
    console.error('[ai/geocode-zip] Failed:', getSafeErrorMeta(error));
    return { status: 502, body: { error: 'The AI service could not be reached.' } };
  }
};
