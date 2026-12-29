import type { Audit } from "./types";
export function escapeHtml(value: unknown) {
  return String(value ?? "").replace(
    /[&<>"']/g,
    (c) =>
      ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[
        c
      ]!,
  );
}
export function publicAudit(a: Audit): Audit {
  const {
    business,
    createdAt,
    metrics,
    scoring,
    findings,
    warnings,
    demo,
    id,
  } = a;
  const { sourceToken: _proof, ...publicBusiness } = business;
  const {
    emails: _emails,
    phones: _phones,
    contactSource: _source,
    ...sharedMetrics
  } = metrics;
  return {
    id,
    business: publicBusiness,
    createdAt,
    metrics: sharedMetrics,
    scoring,
    findings,
    warnings,
    demo,
    stage: "New lead",
    notes: "",
  };
}
export function reportHtml(a: Audit, agency: string, logo = "") {
  const e = escapeHtml;
  return `<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>${e(a.business.name)} — Foundry audit</title><style>
*{box-sizing:border-box}
body{font:16px/1.6 system-ui,sans-serif;color:#251d22;max-width:850px;margin:auto;padding:clamp(22px,5vw,54px) clamp(18px,5vw,52px);overflow-wrap:anywhere}
img{max-width:160px;max-height:72px;object-fit:contain;margin-bottom:20px}
nav{display:flex;justify-content:space-between;align-items:center;gap:12px;padding-bottom:19px;margin-bottom:38px;border-bottom:1px solid #eadfe4}
nav a{font-weight:650;font-size:14px;color:#a3375a;text-decoration:none}
nav a:first-child{font-size:22px;font-weight:800;letter-spacing:-1px;color:#251d22}
nav a:hover{text-decoration:underline}
.tag{color:#a03153;font-weight:650;font-size:12px;letter-spacing:.07em}
h1,h2,h3{line-height:1.18;letter-spacing:-.038em}
h1{font-size:clamp(32px,6vw,50px);margin:12px 0}
h2{font-size:clamp(24px,4vw,30px);margin:42px 0 18px}
h3{margin:0 0 14px;font-size:21px}
p{color:#534b51;margin:10px 0}
article{border-top:1px solid #ece7e9;padding:24px 0}
small{color:#6b6168;font-size:13px}
.score{background:#fdf0f4;color:#743048;padding:22px 24px;border-radius:18px;margin-top:28px;font-size:14px}
.score strong{font-size:clamp(17px,3vw,21px);letter-spacing:-.025em}
footer{margin-top:48px;border-top:1px solid #eadfe4;padding-top:20px;color:#655d63;font-size:14px}
@media print{body{margin:0;padding:0}nav{display:none}article{break-inside:avoid}h2{break-after:avoid}}
</style><body>${/^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/=]+$/.test(logo) ? `<img src="${e(logo)}" alt="${e(agency)} logo">` : ""}<div class="tag">${a.demo ? "FICTIONAL SAMPLE · " : ""}${e(agency)} / WEBSITE AUDIT</div><h1>${e(a.business.name)}</h1><p>${e(a.business.website)}<br>Checked ${e(new Date(a.createdAt).toLocaleString("en-GB", { dateStyle: "medium", timeStyle: "short", timeZone: "UTC" }))} UTC</p><div class="score"><strong>Opportunity score: ${a.scoring.score ?? "Unknown"} / 100</strong><br>Evidence coverage: ${a.scoring.coverage}%</div><h2>Findings and next steps</h2>${a.findings.map((f) => `<article><h3>${e(f.title)}</h3><p>${e(f.evidence)}</p><p><strong>Next step:</strong> ${e(f.action)}</p><small>Source: ${e(f.source)}</small></article>`).join("")}<h2>How the score works</h2><p>Weighted average over available checks, rescaled to 100. Missing evidence is excluded. Scores indicate research priority, not buying intent.</p>${a.scoring.parts.map((p) => `<p><strong>${e(p.label)} (${p.weight}% weight)</strong><br>${e(p.detail)}</p>`).join("")}<h2>Limitations</h2>${a.warnings.map((w) => `<p>${e(w)}</p>`).join("")}${a.business.mapsUrl ? `<p>Listing source: ${e(a.business.mapsUrl)}</p>` : ""}${a.business.attribution?.map((p) => `<p>${e(p)}</p>`).join("") || ""}<footer>Prepared with Foundry. Private prospect notes and outreach drafts are excluded.</footer></body></html>`;
}
