import test from "node:test";
import assert from "node:assert/strict";
import { GET as cron } from "../app/api/cron/reminders/route";
import {
  GET as confirm,
  POST as unsubscribe,
} from "../app/api/reminders/unsubscribe/route";
import { buildReminder, type Reminder } from "../lib/reminders";

const member: Reminder = {
  member: "11111111-1111-4111-8111-111111111111",
  subscription: "22222222-2222-4222-8222-222222222222",
  recipient: "owner@example.org",
  today: "2026-12-20",
  service: "Booking websites",
  industry: "Hotels",
  market: "Lagos",
  due: [],
  opportunity: true,
};
const origin = "https://foundry.example.org";
const request = () =>
  new Request(origin + "/api/cron/reminders", {
    headers: { authorization: "Bearer fixture" },
  });

test("follow-ups take priority, escape lead names, and empty digests are suppressed", () => {
  const lead = { name: "Hotel", website: null };
  assert.equal(buildReminder(member, origin), undefined);
  assert.equal(
    buildReminder({ ...member, opportunity: false }, origin, lead),
    undefined,
  );
  const mail = buildReminder(
    { ...member, due: [{ name: "<img> A & B", due: member.today }] },
    origin,
    lead,
  )!;
  assert.match(mail.html, /A &amp; B/);
  assert.doesNotMatch(mail.html, /<img|Hotel/);
  assert.match(mail.text, /dashboard\?view=pipeline/);
  assert.match(
    mail.headers["List-Unsubscribe"],
    new RegExp(member.subscription),
  );
});

test("scheduler checks configuration and consent, sends to the member once and handles one-click unsubscribe", async (t) => {
  Object.assign(process.env, {
    CRON_SECRET: "fixture",
    VERCEL_ENV: "production",
    APP_URL: origin,
    NEXT_PUBLIC_SUPABASE_URL: "https://fixture.example.org",
    SUPABASE_SERVICE_ROLE_KEY: "mock",
    NEXT_PUBLIC_SUPABASE_ANON_KEY: "mock",
    REMINDERS_FROM: "hello@example.org",
    RESEND_API_KEY: "",
  });
  let active = false;
  const requests: string[] = [];
  let sent:
    { to: string[]; text: string; headers: Record<string, string> } | undefined;
  let idempotency: string | null = null;
  t.mock.method(
    globalThis,
    "fetch",
    async (url: string | URL | Request, init?: RequestInit) => {
      const path = new URL(url instanceof Request ? url.url : url).pathname;
      requests.push(path.split("/").pop()!);
      if (path.endsWith("/claim_reminders")) return Response.json([member]);
      if (path.endsWith("/check_reminder")) return Response.json(active);
      if (path.endsWith("/audits") || path.endsWith("/lead_inbox"))
        return Response.json([]);
      if (path === "/emails") {
        sent = JSON.parse(String(init?.body));
        idempotency = new Headers(init?.headers).get("Idempotency-Key");
        return Response.json({ id: "sample" });
      }
      if (
        path.endsWith("/finish_reminder") ||
        path.endsWith("/unsubscribe_reminder")
      )
        return new Response(null, { status: 204 });
      throw Error("Unexpected request");
    },
  );
  assert.equal((await cron(new Request(origin))).status, 401);
  assert.deepEqual(await (await cron(request())).json(), {
    paused: true,
    sent: 0,
  });
  assert.equal(requests.length, 0);
  process.env.RESEND_API_KEY = "mock";
  assert.deepEqual(await (await cron(request())).json(), {
    sent: 0,
    failed: 0,
  });
  assert.ok(!requests.includes("emails"));
  active = true;
  assert.deepEqual(await (await cron(request())).json(), {
    sent: 1,
    failed: 0,
  });
  assert.deepEqual(requests.slice(-3), [
    "check_reminder",
    "emails",
    "finish_reminder",
  ]);
  assert.deepEqual(sent?.to, [member.recipient]);
  assert.equal(idempotency, "foundry/" + member.member + "/" + member.today);
  assert.match(sent!.text, /Lagos/);
  assert.match(sent!.text, /dashboard\?view=matches/);
  const link = sent!.headers["List-Unsubscribe"].slice(1, -1);
  assert.match(await confirm().text(), /form method="post"/);
  assert.equal(
    (await unsubscribe(new Request(origin + "?token=bad", { method: "POST" })))
      .status,
    400,
  );
  assert.ok(!requests.includes("unsubscribe_reminder"));
  assert.equal(
    (await unsubscribe(new Request(link, { method: "POST" }))).status,
    200,
  );
  assert.equal(requests.at(-1), "unsubscribe_reminder");
});
