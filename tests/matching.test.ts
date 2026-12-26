import test from "node:test";
import assert from "node:assert/strict";
import { directory } from "../lib/company-directory";
import { workspaceMatches, directoryMatches, companyKey } from "../lib/matches";
import { demoAudits } from "../lib/demo";
import { templateOutreach } from "../lib/outreach";
import { inspectImport, ImportError } from "../lib/import-prospects";
import { POST as find } from "../app/api/matches/route";
import { POST as introduce } from "../app/api/matches/intro/route";

test("specialties affect rank and outreach without inventing problems", () => {
  const top = (service: string) =>
    directoryMatches(
      directory,
      { service, market: "Abuja, Nigeria" },
      new Set(),
    ).matches[0];
  assert.equal(top("Booking systems").business.industry, "Dental care");
  assert.equal(top("Shopify development").business.industry, "Online retail");
  const a = demoAudits()[0];
  assert.equal(
    templateOutreach(a, "Agency", { service: "Booking systems" }).focus,
    "booking",
  );
  assert.equal(
    templateOutreach(a, "Agency", { service: "Mobile speed" }).focus,
    "speed",
  );
  const noFit = templateOutreach(
    { ...a, business: top("Shopify").business },
    "Agency",
    { service: "Social media" },
  );
  assert.equal(noFit.focus, undefined);
  assert.match(noFit.dm!, /checkout/);
  assert.doesNotMatch(noFit.email, /36\/100|HTTP|lab test|didn’t pick up/);
});

test("a new check or CSV entry can't reintroduce contacted companies", () => {
  const [a, b] = demoAudits();
  a.demo = b.demo = false;
  b.business.website = "https://www.example.com/contact";
  assert.equal(
    workspaceMatches([a, b], [a.business], { service: "Web design" }).length,
    0,
  );
  const unknown = { name: "Other company", website: "https://another.example" };
  const personal = workspaceMatches([a], [a.business, unknown], {
    service: "Local SEO",
  });
  assert.equal(personal.length, 2);
  assert.match(personal[0].reason, /Google reviews/);
  assert.equal(personal[1].measured, false);
});

test("directory search, no-result billing and introductory outreach work without external providers", async (t) => {
  Object.assign(process.env, {
    NEXT_PUBLIC_SUPABASE_URL: "https://test.supabase.co",
    NEXT_PUBLIC_SUPABASE_ANON_KEY: "fixture",
  });
  const credits: string[] = [];
  t.mock.method(
    globalThis,
    "fetch",
    async (input: unknown, init?: RequestInit) => {
      if (String(input).endsWith("/auth/v1/user"))
        return Response.json({ id: "test" });
      if (String(input).endsWith("/rpc/consume_usage")) {
        credits.push(JSON.parse(String(init?.body)).requested_action);
        return Response.json({ allowed: credits.length <= 2 });
      }
      throw Error("Unexpected dependency");
    },
  );
  const req = (data: unknown, auth = true) =>
    new Request("http://localhost/api/matches", {
      method: "POST",
      headers: auth ? { Authorization: "Bearer test" } : {},
      body: JSON.stringify(data),
    });
  const q = {
    service: "Booking systems",
    industry: "dentists",
    market: "Lagos",
    exclude: [],
  };
  assert.equal((await find(req(q, false))).status, 401);
  assert.deepEqual(
    (await (await find(req({ ...q, market: "unknown" }))).json()).matches,
    [],
  );
  const data = await (await find(req(q))).json();
  assert.ok(data.matches.length > 1);
  const b = data.matches[0].business;
  assert.equal(b.address, "Lagos, Nigeria");
  assert.equal(b.industry, "Dental care");
  const exclude = data.matches.map((m: { business: typeof b }) =>
    companyKey(m.business),
  );
  assert.deepEqual(
    (await (await find(req({ ...q, exclude }))).json()).matches,
    [],
  );
  const draft = await (
    await introduce(
      req({
        website: b.website,
        service: q.service,
        name: "Example agency",
        tone: "direct",
      }),
    )
  ).json();
  assert.ok(draft.outreach.email.includes(b.name));
  assert.match(draft.outreach.dm, /appointment/);
  assert.equal((await find(req(q))).status, 429);
  assert.deepEqual(credits, ["search", "outreach", "search"]);
});

test("CSV warnings count duplicates and malformed rows identify the original line", () => {
  const data = inspectImport(
    'name,website\n"A, Co",example.com\nB,https://example.com/#top',
  );
  assert.equal(data.duplicates, 1);
  assert.equal(data.items.length, 1);
  assert.throws(
    () => inspectImport("name,website\nExample,"),
    (e) =>
      e instanceof ImportError &&
      e.reason === "website" &&
      /Row 2/.test(e.message),
  );
});
