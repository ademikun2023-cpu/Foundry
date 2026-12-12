# Foundry design refresh and next AI phase

## Shipped UI scope

Preserves the rose/white/ink identity and existing routes, API contracts, auth, billing, and audit storage. New React landing page replaces the injected legacy HTML with an interactive workflow walkthrough, mobile navigation, editorial serif headings, real photography, and explicitly labeled sample metrics. No pricing is shown on the landing page.

The same visual language covers login/signup/recovery, discovery, saved prospects, pipeline, agency settings, billing cards, report dialogs, and outreach editing. Icons use the existing Lucide dependency. Images use Next Image with local files and responsive sizes. Motion respects reduced-motion preferences. The password visibility control never logs or stores credentials. Dashboard view links now respect the requested supported view.

Validation: TypeScript, all 40 existing regression tests, and production build passed. Managed local browser preview could not start because the preview launcher appended Vite flags to Next.js (`--host`, `--strictPort`); no production configuration was weakened to work around it. Deployment browser verification is recorded in the release summary.

## AI foundation already present

`app/api/outreach/route.ts` authenticates the user, loads their saved audit, consumes an outreach quota, and calls Anthropic only when `ANTHROPIC_API_KEY` and `ANTHROPIC_MODEL` are configured. Otherwise it produces an explicitly labeled evidence-based template. It saves subject/email/DM/follow-up, service, tone and source. The editor supports edits, copy and save; nothing is sent automatically.

Production `/api/config` checked during this change: auth=true, audits=true, search=false, ai=false, billing=false. These are availability flags, not a successful live audit or payment test.

## First AI feature: evidence-grounded draft generation

Needed to activate the existing provider path:

- A funded Anthropic API account (a Claude chat subscription does not provide API usage).
- `ANTHROPIC_API_KEY` stored as a server-only Vercel secret, plus an available model ID in `ANTHROPIC_MODEL`.
- A fresh deployment after configuration. Never expose a provider secret through NEXT_PUBLIC variables or browser code.
- One authorized test audit to validate actual provider output, persistence and quota handling.

Next implementation work before treating drafting as complete:

- Send a typed evidence bundle: measured performance/LCP, available review count and comparison sample, booking-detection state, audited URL/time, coverage, sources, warnings, and selected service/tone.
- Require each generated factual claim to reference an evidence ID. Reject invented figures, revenue claims, guaranteed outcomes, and unsupported competitor comparisons.
- Let the user choose email/DM/follow-up, length, tone, and the specific finding to lead with. Show the cited evidence alongside each draft.
- Show provider failures and template fallback clearly; preserve user edits when regeneration fails.
- Add model-output schema validation, groundedness fixtures, quota/concurrency tests, provider timeout handling, and a monthly spend limit in the provider dashboard.
- Keep sending out of scope until email integration and explicit send approval are implemented.

Google Places is not required for website-based drafts. Review-gap/comparison drafts require Places to be enabled and usable; missing data must not be fabricated.

## Suggested next features, in order

1. Audit summary: plain-English explanation of measured findings with citations and limits.
2. Service-fit recommendations: which findings match the agency's actual services and why; keep factual scoring separate from generated advice.
3. Proposal starter: editable scope, deliverables and suggested sequence based on selected findings; agency supplies pricing.
4. Follow-up assistant: a draft based on the previous message, saved stage and notes; user reviews before sending.
5. Audit comparison narrative: summarize differences between two dated audits only after retaining historical snapshots. Do not invent improvements from the current record alone.

UI work does not enable AI credentials, change database permissions, start paid provider usage, or modify subscription prices.
