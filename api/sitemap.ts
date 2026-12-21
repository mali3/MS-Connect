import type { ServerResponse } from 'node:http';
import { type ApiRequest, applySecurityHeaders, ensureMethod, getRequestHost, sendText } from '../server/http.js';
import { renderSitemapXml, resolveCanonicalOrigin, shouldNoindex } from '../server/seoRender.js';

export default function handler(req: ApiRequest, res: ServerResponse): void {
  const host = getRequestHost(req);
  const noindex = shouldNoindex(host);
  applySecurityHeaders(res, { noindex });
  if (!ensureMethod(req, res, 'GET')) return;

  const body = renderSitemapXml({ origin: resolveCanonicalOrigin() });
  sendText(res, 200, 'application/xml; charset=utf-8', body);
}
