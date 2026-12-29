import test from "node:test";
import assert from "node:assert/strict";
import { dailySummary, revenue } from "../lib/daily";
import { defaultProfile } from "../lib/types";
import { demoAudits } from "../lib/demo";
import { importProspects } from "../lib/import-prospects";
test("priority, activity and mixed currencies stay meaningful across dates", () => {
  const [a, b, c] = demoAudits();
  a.stage = "New lead";
  b.stage = "Contacted";
  b.followUpDate = "2026-12-10";
  c.stage = "Closed";
  c.won = true;
  c.won_at = "2026-12-09T12:00:00Z";
  const event = {
    kind: "Contacted",
    at: "2026-12-12T12:00:00Z",
    audit_id: b.id,
  };
  const s = dailySummary(
    [a, b, c],
    [event, event, { ...event, audit_id: a.id, at: "2026-12-05T12:00:00Z" }],
    defaultProfile,
    new Date("2026-12-12T14:00:00Z"),
  );
  assert.equal(s.targets[0].a.id, b.id);
  assert.equal(s.tally("Contacted"), 1);
  assert.equal(s.weeklyWins.length, 1);
  assert.equal(s.alerts[0].audit_id, b.id);
  assert.match(
    revenue([
      { ...a, deal_amount: 100 },
      { ...b, deal_amount: 20, currency: "NGN" },
    ]),
    /100.*₦20/,
  );
});
test("large CSV inbox is separate from the five-site audit queue", () => {
  const csv = Array.from(
    { length: 500 },
    (_, i) => "https://site" + i + ".example",
  ).join("\n");
  assert.equal(importProspects(csv, 500).length, 500);
  assert.throws(
    () => importProspects(csv + "\nhttps://more.example", 500),
    /500/,
  );
});
