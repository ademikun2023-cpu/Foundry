# Foundry

Local lead intelligence for agencies: business discovery, evidence-based website audits, transparent opportunity scores, saved prospects and outreach drafts.

The existing rose-and-white landing-page design is retained. The application is now a Next.js / TypeScript project with Supabase authentication and PostgreSQL persistence, ready for a Vercel deployment once provider accounts are connected.

## Run locally

Use Node.js 22 or later. From the **repository root**:

```bash
npm ci
cp .env.example .env.local
npm run dev
```

On Windows PowerShell, use `Copy-Item .env.example .env.local` instead of `cp`.

Open `http://localhost:3000`. No keys are required to explore `/dashboard` with clearly labelled fictional examples. Sample changes are stored only in the browser. Live requests require authentication and configured services; a failed live request never silently becomes sample data.

## Implemented

- Original landing-page visual direction, with working navigation into the workspace. Unsupported marketing statistics and the fake waitlist success message are removed from the served landing page.
- Email/password sign-up, email confirmation, sign-in, reset and sign-out through Supabase Auth.
- Google Places text search by business type and location (up to 10 results per search).
- Foundry Daily prioritises due follow-ups and measured findings. Weekly reports use the last seven local calendar days. Stages, meetings, replies and won deals are recorded by the user. Shared link opens are anonymous and throttled per link (30 seconds), not unique readers.
- Import up to 500 pending leads (50 KB) before choosing audit batches. Saving leads alone does not consume credits. Optional Places discovery runs on opening Daily, once per UTC day per opted-in browser when enabled.
- Individual audits, search-result batches, and persisted background imports of up to 5 website URLs/CSV rows per batch.
- Direct website audit for an existing prospect.
- Lighthouse mobile performance and lab Largest Contentful Paint via PageSpeed Insights.
- Homepage HTTPS, viewport, likely booking links and public social links.
- Review-count comparison against the median of the other returned search results.
- Transparent weighted scoring, evidence coverage, explicit unknowns and limitations.
- Saved reports, pipeline stages, private notes, deletion, search, filtering and CSV export.
- Branded standalone HTML reports, clean print / save-as-PDF, and revocable 30-day report links that exclude private notes and outreach.
- Company matches (`/dashboard?view=matches`) ranks new leads from the inbox and saved audits by service and evidence. Directory searches use a curated set of first-party sites in Lagos, Abuja, London and New York; they are independent of Google billing. Successful batches spend one search credit; empty batches and saves do not. Each introduction uses one outreach allowance. Audit & draft uses an audit plus outreach. Only the audit-backed flow saves drafts to the report; quick intros use tab storage.
- The founder dashboard shows 30-day CSV health counters, grouped by outcome. Preview warnings are separate from saved-row totals. No raw CSV, private lead data or errors go into the counters.
- Editable email, DM and follow-up drafts with service/tone controls; optional Claude generation with a template fallback.
- Persistent agency branding, a first-audit onboarding flow, and dated follow-up reminders.
- Paystack hosted checkout, subscription management and signature-verified payment webhooks (disabled until provider setup and live acceptance checks).
- Free accounts share five credits each UTC calendar month across business searches, individual checks, queued websites and weekly monitoring. A search or one website checked costs one credit. Inbox imports, saved reports and resuming a reserved job do not consume credits. Paid plans retain separate audit and search quotas. Anonymous homepage previews have a separate five-per-month network limit.
- Automated CI, security-focused tests, and a deployable production build.

## Connect services

Follow [docs/DEPLOYMENT.md](docs/DEPLOYMENT.md). `.env.example` contains every required variable. Secrets belong in `.env.local` locally and in the hosting provider's environment settings in production. Never commit them or paste them into a chat.

1. Create or select a Supabase project and apply every SQL file in `supabase/migrations/` once, in filename order. The later migrations restrict Supabase's default function grants.
2. Set the Supabase public URL, publishable key and server-only secret key. The existing `NEXT_PUBLIC_SUPABASE_ANON_KEY` and `SUPABASE_SERVICE_ROLE_KEY` variable names also accept the modern publishable and secret keys.
3. Enable Google Places API (New) and PageSpeed Insights API; set their server-side keys.
4. Optionally enable Claude outreach and configure Paystack subscriptions using [docs/PAYMENTS.md](docs/PAYMENTS.md).
5. Import the repository into Vercel, using the repository root and the Next.js framework.

The provider calls and deployment cannot be live-tested until those accounts and values are connected. Nothing in this repository creates paid provider accounts or purchases a plan.

## Score methodology

| Input | Weight | Opportunity value |
| --- | --- | --- |
| Mobile performance | 40% | `1 - Lighthouse performance / 100` |
| Review gap | 35% | `max(0, 1 - review count / comparison median)` |
| Booking visibility | 25% | Detected = 0; not detected in homepage HTML = 0.6; unknown = excluded |

The score is `100 × weighted opportunity sum / available weight`. Coverage is the sum of weights with available evidence. With no evidence, the score is **unknown**, not zero. No website listed does not automatically receive a high score. Zero/missing review benchmarks are excluded.

Booking visibility is a heuristic. JavaScript widgets and other pages may be missed, and a detected booking link does not prove completion works. A viewport tag does not prove mobile usability. LCP is a lab rendering metric, not a page's complete load time. Social posting activity is not measured. The score does not establish buying intent, willingness to pay, or revenue loss.

## Architecture

- `app/` — pages and authenticated API routes.
- `components/` — workspace, login and report UI.
- `lib/audit.ts` — inspection and evidence assembly.
- `lib/safe-fetch.ts` — bounded, DNS-pinned website requests with redirect validation.
- `lib/scoring.ts` — scoring formula and coverage.
- `lib/search-proof.ts` — short-lived, user-bound signatures over Google search data.
- `supabase/migrations/001_foundry.sql` — tables, row-level security, atomic usage and billing functions.
- `tests/` — scoring, SSRF, ownership, quota, billing and provider-simulated integration tests.

The original `index.html` and `Foundry/` files remain in the repository for reference. Next.js serves the application from `app/`; do not configure Vercel to use the nested `Foundry/` directory. `app/landing-html.ts` contains the served static landing markup and `app/landing.css` its retained styling.

## Validation

```bash
npm run check
npm audit --omit=dev
```

`check` runs TypeScript, automated tests, and a production build. Database tests execute the migration in embedded PostgreSQL (PGlite), including real role and RLS checks. The integration test simulates Google, Supabase HTTP responses and provider persistence; it does not claim a live provider run. A real-browser walkthrough and live account/payment checks remain required before a paid launch.

## Current scope and limits

- A workspace belongs to one signed-in user; team invitations, shared agency workspaces and white-label custom domains are future work.
- The UI currently loads the 500 most recent saved audits. Add cursor pagination before large-volume agency use.
- URL/CSV imports are persisted in PostgreSQL and processed server-side after the response, with two workers and bounded leases. Closing the tab does not cancel a submitted batch. An interrupted worker is recovered when the workspace reopens or the user selects Resume unfinished; there is no always-on cron worker. Search-result batches retain the original sequential browser workflow.
- Searches and attempted audit/draft calls consume quota even when an upstream provider fails. Per-action bursts are limited to five calls per minute.
- Allowances reset by UTC calendar month, independently of the subscription anniversary. USD prices are defined in `lib/plans.ts`. NGN prices require explicit owner configuration in integer kobo. Both currencies require an approval flag and matching Paystack plan, and the database independently validates payments.
- Agency name/logo/service/tone are persisted per user. Shared reports are frozen snapshots; replacing a link updates branding and revokes the old link. Private notes and outreach are excluded.
- No email or DM is sent automatically. Review generated drafts and factual claims before sending.
- Google Analytics, Search Console, Meta Ads, recurring client reports and social activity monitoring are not included.
- Google Maps data is attributed. Review the applicable Google Maps content-storage, export, attribution and customer-facing policy requirements before commercial launch; this implementation does not claim policy/legal certification.
- Live launch requires the business owner's billing/provider eligibility, privacy/terms, and support arrangements. No invented company details or legal guarantees are published.

## Provider references

- [Supabase Auth getUser](https://supabase.com/docs/reference/javascript/auth-getuser)
- [Google Places Text Search](https://developers.google.com/maps/documentation/places/web-service/text-search)
- [PageSpeed Insights API](https://developers.google.com/speed/docs/insights/v5/get-started)
- [Paystack subscriptions](https://paystack.com/docs/payments/subscriptions/)

## Agency workflow release

See [docs/AGENCY-WORKFLOWS.md](docs/AGENCY-WORKFLOWS.md) for the migration, activation requirements, verification and rollback plan. This release requires the new migration before deploying the app to production.
