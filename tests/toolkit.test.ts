import test from "node:test";
import assert from "node:assert/strict";
import { inspectHtml } from "../lib/audit";
import { demoAudits } from "../lib/demo";
import { bySite, changes, timeline } from "../lib/toolkit";
import { publicAudit } from "../lib/report";
import { GET as cron } from "../app/api/cron/watch/route";
import { POST as preview } from "../app/api/public-audit/route";
test("contacts stay in the agency workspace, not public reports", () => {
  const metrics = inspectHtml(
    '<a href="mailto:Info%40example.com?subject=Test"></a><a href="mailto:info@example.com"></a><a href="tel:+1 (555) 123-4567"></a><a href="mailto:invalid%ZZ"></a><a href="https://instagram.com/store?ref=123"></a><footer>hello@example.com · Phone: +1 555 987 6543<script>ignore@example.com</script></footer>',
    "https://example.com",
  );
  assert.deepEqual(metrics.emails, ["info@example.com", "hello@example.com"]);
  assert.deepEqual(metrics.phones, ["+15551234567", "+15559876543"]);
  assert.deepEqual(metrics.socialLinks, ["https://instagram.com/store"]);
  const a = demoAudits()[0];
  Object.assign(a.metrics, metrics);
  assert.doesNotMatch(
    JSON.stringify(publicAudit(a)),
    /info@example|155512|watchNext|history/,
  );
});
test("site history groups repeat audits and doesn't report missing checks as regressions", () => {
  const [a, b] = demoAudits();
  a.demo = b.demo = false;
  b.business.website = "https://www.example.com/";
  b.createdAt = "2026-11-01T00:00:00Z";
  const groups = bySite([a, b]);
  assert.equal(groups.length, 1);
  const [now, older, first] = timeline(groups[0]);
  assert.equal(now.at, b.createdAt);
  assert.match(changes(older, first).join(), /36 → 48/);
  assert.doesNotMatch(
    changes(
      { ...now, booking: "unknown", performance: null },
      { ...older, booking: "detected" },
    ).join(),
    /booking|Mobile score/i,
  );
});
test("public checks reject nonpublic destinations and cron rejects anonymous runs", async () => {
  const r = await preview(
    new Request("https://example.com/api/public-audit", {
      method: "POST",
      body: JSON.stringify({ website: "http://127.0.0.1/" }),
    }),
  );
  assert.equal(r.status, 400);
  assert.equal(
    (await cron(new Request("https://example.com/api/cron/watch"))).status,
    401,
  );
});
