import type { ServerResponse } from 'node:http';
import { RATE_LIMITS, checkRateLimit, handleAiGeocodeZip } from '../../server/backend.js';
import {
  type ApiRequest,
  applySecurityHeaders,
  ensureMethod,
  getClientIp,
  readJsonBody,
  sendJson,
} from '../../server/http.js';

export default async function handler(req: ApiRequest, res: ServerResponse): Promise<void> {
  applySecurityHeaders(res, { noindex: true, noStore: true });
  if (!ensureMethod(req, res, 'POST')) return;

  const limit = checkRateLimit('ai', getClientIp(req));
  res.setHeader('RateLimit-Limit', String(limit.limit));
  res.setHeader('RateLimit-Remaining', String(limit.remaining));
  if (!limit.allowed) {
    res.setHeader('Retry-After', String(limit.retryAfterSeconds));
    sendJson(res, 429, RATE_LIMITS.ai.message);
    return;
  }

  const parsed = await readJsonBody(req);
  if (parsed.ok === false) {
    sendJson(res, parsed.status, { error: parsed.error });
    return;
  }

  const result = await handleAiGeocodeZip(parsed.body);
  sendJson(res, result.status, result.body);
}
