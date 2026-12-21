import type { IncomingMessage, ServerResponse } from 'node:http';

export const MAX_JSON_BODY_BYTES = 64 * 1024;

export interface ApiRequest extends IncomingMessage {
  body?: unknown;
}

export const firstHeaderValue = (value: string | string[] | undefined): string => {
  const raw = Array.isArray(value) ? value[0] : value;
  return typeof raw === 'string' ? raw.split(',')[0].trim() : '';
};

export const getRequestHost = (req: IncomingMessage): string =>
  firstHeaderValue(req.headers['x-forwarded-host']) || firstHeaderValue(req.headers.host);

export const getClientIp = (req: IncomingMessage): string =>
  firstHeaderValue(req.headers['x-forwarded-for']) ||
  firstHeaderValue(req.headers['x-real-ip']) ||
  req.socket?.remoteAddress ||
  'unknown';

export interface SecurityHeaderOptions {
  noindex?: boolean;
  noStore?: boolean;
}

export const applySecurityHeaders = (
  res: ServerResponse,
  options: SecurityHeaderOptions = {},
): void => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Frame-Options', 'SAMEORIGIN');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  res.setHeader('Permissions-Policy', 'geolocation=(self), camera=(), microphone=(), payment=()');

  if (process.env.NODE_ENV === 'production' || process.env.VERCEL_ENV === 'production') {
    res.setHeader('Strict-Transport-Security', 'max-age=31536000; includeSubDomains');
  }
  if (options.noindex) {
    res.setHeader('X-Robots-Tag', 'noindex, nofollow');
  }
  if (options.noStore) {
    res.setHeader('Cache-Control', 'no-store');
  }
};

export const sendJson = (res: ServerResponse, status: number, payload: unknown): void => {
  const body = JSON.stringify(payload);
  res.statusCode = status;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.end(body);
};

export const sendText = (
  res: ServerResponse,
  status: number,
  contentType: string,
  body: string,
): void => {
  res.statusCode = status;
  res.setHeader('Content-Type', contentType);
  res.end(body);
};

export const ensureMethod = (
  req: IncomingMessage,
  res: ServerResponse,
  allowedMethod: 'GET' | 'POST',
): boolean => {
  const method = (req.method || '').toUpperCase();
  if (method === allowedMethod) return true;

  res.setHeader('Allow', allowedMethod);
  sendJson(res, 405, { error: 'Method not allowed.' });
  return false;
};

export type ParsedJsonResult =
  | { ok: true; body: Record<string, unknown> }
  | { ok: false; status: number; error: string };

const isPlainObject = (value: unknown): value is Record<string, unknown> =>
  Boolean(value) && typeof value === 'object' && !Array.isArray(value);

const parseJsonObjectString = (raw: string): ParsedJsonResult => {
  if (!raw.trim()) return { ok: true, body: {} };
  try {
    const parsed: unknown = JSON.parse(raw);
    if (!isPlainObject(parsed)) {
      return { ok: false, status: 400, error: 'JSON body must be an object.' };
    }
    return { ok: true, body: parsed };
  } catch {
    return { ok: false, status: 400, error: 'Invalid JSON body.' };
  }
};

/**
 * Safely reads a JSON request body in Vercel Node.js Functions (handling both
 * pre-parsed `req.body` values — string, Buffer, or object — and raw streams)
 * with an explicit byte limit enforced on all paths.
 */
export const readJsonBody = async (
  req: ApiRequest,
  maxBytes = MAX_JSON_BODY_BYTES,
): Promise<ParsedJsonResult> => {
  if (req.body !== undefined) {
    if (req.body === null) {
      return { ok: true, body: {} };
    }
    if (typeof req.body === 'string') {
      if (Buffer.byteLength(req.body, 'utf8') > maxBytes) {
        return { ok: false, status: 413, error: 'Request payload too large.' };
      }
      return parseJsonObjectString(req.body);
    }
    if (Buffer.isBuffer(req.body)) {
      if (req.body.byteLength > maxBytes) {
        return { ok: false, status: 413, error: 'Request payload too large.' };
      }
      return parseJsonObjectString(req.body.toString('utf8'));
    }
    if (!isPlainObject(req.body)) {
      return { ok: false, status: 400, error: 'JSON body must be an object.' };
    }
    let serialized: string;
    try {
      serialized = JSON.stringify(req.body);
    } catch {
      return { ok: false, status: 400, error: 'Invalid JSON body.' };
    }
    if (Buffer.byteLength(serialized, 'utf8') > maxBytes) {
      return { ok: false, status: 413, error: 'Request payload too large.' };
    }
    return { ok: true, body: req.body };
  }

  const chunks: Buffer[] = [];
  let totalBytes = 0;

  try {
    for await (const chunk of req) {
      const buf = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk);
      totalBytes += buf.length;
      if (totalBytes > maxBytes) {
        return { ok: false, status: 413, error: 'Request payload too large.' };
      }
      chunks.push(buf);
    }
  } catch {
    return { ok: false, status: 400, error: 'Could not read request body.' };
  }

  if (totalBytes === 0) return { ok: true, body: {} };

  return parseJsonObjectString(Buffer.concat(chunks).toString('utf8'));
};
