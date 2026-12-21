import type { ServerResponse } from 'node:http';
import { getHealthStatus } from '../server/backend.js';
import { type ApiRequest, applySecurityHeaders, ensureMethod, sendJson } from '../server/http.js';

export default function handler(req: ApiRequest, res: ServerResponse): void {
  applySecurityHeaders(res, { noindex: true, noStore: true });
  if (!ensureMethod(req, res, 'GET')) return;
  sendJson(res, 200, getHealthStatus());
}
