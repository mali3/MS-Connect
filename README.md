# Connect MS

A free, non-profit directory that maps multiple sclerosis specialists, rehabilitation centers and support groups,
alongside FDA-approved treatments and active clinical trials — so people living with MS, their families and their
caregivers can find all of it in one place instead of across a dozen sites.

Listings are read live from published Google Sheets, so the directory can be maintained by non-developers without a
deploy.

---

## Table of contents

- [Quick start](#quick-start)
- [Environment variables](#environment-variables)
- [Scripts](#scripts)
- [How it works](#how-it-works)
- [Project structure](#project-structure)
- [Managing the data](#managing-the-data)
- [Routes](#routes)
- [API](#api)
- [SEO](#seo)
- [Deployment](#deployment)
- [Security notes](#security-notes)
- [Known limitations](#known-limitations)

---

## Quick start

Requires **Node 20 or newer**.

```bash
npm install
```

```bash
cp .env.example .env
```

```bash
npm run dev
```

The app runs at <http://localhost:3000>. Express serves the API and, in development, proxies everything else through
Vite middleware with hot reload.

`.env` is optional for local work. Without it the site is fully browsable; form submissions are logged to the server
console instead of emailed, the staff portal is disabled, and the optional AI features return a graceful "not
configured" message.

---

## Environment variables

Copy `.env.example` to `.env` and fill in what you need. **`.env` is git-ignored — never commit real secrets.**

| Variable | Required | Default | Purpose |
| --- | --- | --- | --- |
| `PORT` | No | `3000` | Port the Express server binds to. Most hosts inject this automatically. |
| `SMTP_HOST` | No | `smtp.gmail.com` | SMTP server for outgoing mail. |
| `SMTP_PORT` | No | `465` | SMTP port. `465` implies TLS. |
| `SMTP_USER` | For email | — | Authenticated mailbox. Also used as the `From` address. |
| `SMTP_PASS` | For email | — | SMTP password. For Gmail this must be an [App Password](https://myaccount.google.com/apppasswords), not the account password. |
| `CONTACT_INBOX` | No | `msorangeconnect@gmail.com` | Where contact and registration submissions are delivered. |
| `ADMIN_PASSWORD` | For `/admin` | — | Password for the staff portal. **If unset, the portal is disabled entirely.** |
| `GEMINI_API_KEY` | No | — | Enables AI message summaries and zip-code geocoding. Server-side only — never sent to the browser. |
| `GEMINI_MODEL` | No | `gemini-3-flash-preview` | Model used for the AI features. |

If `SMTP_USER` or `SMTP_PASS` is missing, submissions are written to the server log in full rather than silently
dropped, so nothing is lost while email is being configured.

---

## Scripts

| Command | What it does |
| --- | --- |
| `npm run dev` | Start the Express server with Vite middleware and hot reload on port 3000. |
| `npm run typecheck` | Run `tsc --noEmit`. Should always exit 0. |
| `npm run build` | Typecheck, build the client into `dist/`, and bundle the server to `dist/server.cjs`. |
| `npm start` | Run the production build. Set `NODE_ENV=production`. |

---

## How it works

```
Published Google Sheets (CSV)
        │
        ▼
  services/csvService.ts  ── parses, geocodes by zip, assigns stable ids
        │
        ▼
      App.tsx  ── merges live rows with locally submitted ones, refreshes
        │          every 5 minutes while the tab is visible
        ▼
  components/MapBoard.tsx  ── Leaflet map + filterable directory
```

- **Live data** comes from five published Google Sheets read directly in the browser. If a fetch fails, the previously
  loaded rows stay on screen rather than the list emptying out.
- **Static fallback data** is bundled in `constants.ts` so the map is never blank on first paint.
- **Locally submitted resources** (from `/register`) are held in `localStorage` with `PENDING` status until a moderator
  reviews them at `/admin`.
- **Coordinates** come from a `lat`/`lng` column when present, otherwise from a zip-code lookup table, otherwise from a
  city-name fallback. Markers that land on identical coordinates are fanned out by roughly 0.15 mi so each stays
  clickable; the popup says so when a marker has been nudged.

---

## Project structure

```
├── App.tsx                  Root component: routing, data loading, page shells
├── index.tsx                Entry point, mounts inside the error boundary
├── index.html               HTML shell with default SEO tags
├── index.css                Tailwind layers, Leaflet CSS, animations, reduced-motion
├── seo.ts                   Route table + per-route metadata (shared client/server)
├── server.ts                Express: API, SEO injection, robots/sitemap, static serving
├── types.ts                 Shared domain types
├── constants.ts             Sheet URLs, colors, zip lookup, static fallback CSV data
├── components/
│   ├── Header.tsx           Sticky nav + accessible mobile drawer
│   ├── Footer.tsx
│   ├── HomePage.tsx         Hero, stats, category tabs, Getting Started, CTA
│   ├── MapBoard.tsx         Leaflet map, filters, directory list, CSV export
│   ├── TrialsBoard.tsx      Clinical trials table (desktop) / cards (mobile)
│   ├── TreatmentsBoard.tsx  Treatments table (desktop) / cards (mobile)
│   ├── SubmissionForm.tsx   Public resource registration
│   ├── AdminPanel.tsx       Moderation dashboard
│   ├── Seo.tsx              Keeps document head in sync on client navigation
│   └── ErrorBoundary.tsx
├── hooks/
│   ├── useRouter.ts         History API router
│   └── useScrollReveal.ts   IntersectionObserver reveal-on-scroll
├── services/
│   ├── csvService.ts        CSV fetching, tokenizing, parsing
│   ├── storage.ts           Safe localStorage wrapper
│   └── geminiService.ts     Client for the server's AI endpoints
└── public/                  favicon, OG image, web manifest, site verification
```

---

## Managing the data

Each category is backed by its own Google Sheet, published to the web as CSV. The URLs live at the top of
`constants.ts`. To publish a sheet: **File → Share → Publish to web → Comma-separated values (.csv)**.

Column headers are matched loosely and case-insensitively, so `Zip Code`, `zip` and `Postal Code` all work.

| Field | Header keywords matched |
| --- | --- |
| Name | `specialist name`, `clinic name`, `facility`, `organization`, `center name`, `group name` |
| Address | `address`, `street`, `location` |
| City | `city`, `town` |
| State | `state`, `province` |
| Zip | `zip`, `postal`, `post` |
| Coordinates | `lat` / `lng`, `longitude` — optional, derived from zip when absent |
| Type | `type`, `category`, `specialty` — Specialist, Rehab, Support or Nutrition |
| Contact | `contact`, `phone` |
| Website | `url`, `link`, `website` |
| Description | `desc`, `info`, `about`, `details` |

Rows with no usable name are skipped. Edits appear on the site within five minutes, or immediately on reload.

---

## Routes

| Path | Page |
| --- | --- |
| `/` | Home — hero, resource map, directory, getting started |
| `/treatments` | FDA-approved disease-modifying therapies |
| `/clinical-trials` | Clinical trials and observational studies |
| `/about` | Mission statement |
| `/contact` | Feedback form |
| `/register` | Submit a clinic, rehab center or support group |
| `/admin` | Staff portal (`noindex`, requires `ADMIN_PASSWORD`) |

---

## API

| Endpoint | Method | Notes |
| --- | --- | --- |
| `/api/health` | GET | Liveness check. |
| `/api/send-email` | POST | Contact and registration submissions. Recipient is fixed server-side. Rate limited to 10 per 15 min. |
| `/api/admin/login` | POST | Constant-time password check. Rate limited to 8 per 15 min. |
| `/api/ai/summarize` | POST | One-line summary of a contact message. |
| `/api/ai/geocode-zip` | POST | Resolves a zip code the static table does not cover. |
| `/robots.txt` | GET | Generated from the request host. |
| `/sitemap.xml` | GET | Generated from the route table in `seo.ts`. |

---

## SEO

Because this is a single-page app, crawlers that do not execute JavaScript would otherwise see one page. Two mechanisms
prevent that:

1. **Server-side injection** — `server.ts` rewrites `<title>`, description, canonical, Open Graph and Twitter tags into
   the HTML shell before it is sent, based on the requested path.
2. **Client-side sync** — `components/Seo.tsx` updates the same tags plus JSON-LD (`WebSite`, `NGO`, `WebPage`,
   `BreadcrumbList`) during in-app navigation.

Both read from the same route table in `seo.ts`, so **adding a page means adding one entry there** and it is picked up
by the header, footer, sitemap and metadata automatically.

`robots.txt` and `sitemap.xml` derive absolute URLs from the incoming request host, so no domain is hardcoded and
staging environments do not advertise production URLs.

Verify locally:

```bash
curl -s http://localhost:3000/clinical-trials | grep -E '<title>|canonical|og:url'
```

---

## Deployment

```bash
npm run build
```

```bash
NODE_ENV=production npm start
```

`npm run build` produces `dist/` (hashed client assets, served with a one-year immutable cache) and `dist/server.cjs`
(the bundled Express server). `index.html` is always served `no-cache` so deploys take effect immediately.

Set every environment variable your host needs before starting. The server listens on `0.0.0.0:$PORT`.

---

## Security notes

- **Never commit `.env`.** It is git-ignored; keep it that way.
- Gmail requires an **App Password**, and a leaked one must be revoked at
  [myaccount.google.com/apppasswords](https://myaccount.google.com/apppasswords). Rotating is the only remedy — deleting
  a secret from the working tree leaves it readable in git history.
- `GEMINI_API_KEY` is read only in `server.ts`. Do not reference it from client code or re-add it to `vite.config.ts`'s
  `define` block, which would inline it into the public bundle.
- `/api/send-email` fixes the recipient server-side and strips CR/LF from user input so submissions cannot be used to
  send mail to arbitrary addresses or inject SMTP headers.
- The staff portal is a lightweight shared-password gate, not per-user authentication. Treat it as a speed bump and use
  a strong `ADMIN_PASSWORD`.

---

## Known limitations

Worth knowing before building on this:

- **Moderation state is per-browser.** Approvals, rejections and submitted resources live in `localStorage`, so a
  submission made on one device is only visible to a moderator on that same device. Email remains the reliable
  delivery path. Moving this to a real database is the single biggest upgrade available.
- **Sheets are fetched from the browser.** When Google's CORS headers are unavailable, `csvService.ts` falls back to
  public proxies (`corsproxy.io`, `allorigins.win`), which means a third party sees the sheet URLs. Fetching
  server-side would remove that dependency.
- **Page content is not server-rendered** — only the metadata is. Search engines index the pages correctly, but the
  body arrives via JavaScript.
- **Geocoding is approximate.** Resources without explicit coordinates are placed by zip code, or by city name as a
  last resort, so a marker may be off by a few blocks.
- **Nothing here is medical advice.** A listing is not an endorsement, and the treatment and trial data is
  informational only.

  ## CMS-00 Baseline Validation

The refactored ConnectMS application is undergoing technical baseline
validation in a separate Vercel preview environment before production
deployment. Existing Google Sheets integrations and Google Search Console
verification must be preserved.
