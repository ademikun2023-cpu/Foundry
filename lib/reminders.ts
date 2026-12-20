import type { SupabaseClient } from "@supabase/supabase-js";
import { directory, directoryEntry } from "./company-directory";
import { companyKey, directoryMatches } from "./matches";
import { conversation } from "./service-fit";
import type { Business } from "./types";

export type Reminder = {
  member: string;
  recipient: string;
  subscription: string;
  today: string;
  service: string | null;
  industry: string | null;
  market: string | null;
  due: { name: string | null; due: string }[];
  opportunity: boolean;
};

export function deliveryReady() {
  const env = process.env;
  return Boolean(
    env.RESEND_API_KEY?.trim() &&
    env.CRON_SECRET &&
    env.SUPABASE_SERVICE_ROLE_KEY &&
    env.NEXT_PUBLIC_SUPABASE_URL &&
    env.NEXT_PUBLIC_SUPABASE_ANON_KEY &&
    env.APP_URL?.startsWith("https://") &&
    /^[^@<>\s]+@[^@<>\s]+\.[^@<>\s]+$/.test(env.REMINDERS_FROM || "") &&
    (!env.VERCEL_ENV || env.VERCEL_ENV === "production"),
  );
}

const clean = (s: string) =>
  s
    .replace(/https?:\S+|www\.\S+/gi, "")
    .replace(/[\r\n<>\t]/g, " ")
    .trim()
    .slice(0, 160);
const escape = (s: string) =>
  s
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");

export function buildReminder(row: Reminder, origin: string, lead?: Business) {
  const due = row.due.length;
  if (!due && (!row.opportunity || !lead || !row.service)) return;
  const stop = origin + "/api/reminders/unsubscribe?token=" + row.subscription;
  const href = origin + "/dashboard?view=" + (due ? "pipeline" : "matches");
  const label = due ? "Review follow-ups" : "Open company matches";
  const subject = due
    ? due === 1
      ? "One follow-up is due"
      : due + " follow-ups are due"
    : "A company to consider this week";
  const lines = due
    ? [
        ...row.due
          .slice(0, 5)
          .map(
            (item) =>
              (clean(item.name || "") || "Saved prospect") +
              " · Due " +
              item.due,
          ),
        ...(due > 5 ? ["Plus " + (due - 5) + " more in your pipeline."] : []),
        "Check for a reply before reaching out again.",
      ]
    : [
        clean(lead!.name) + (lead!.address ? " · " + clean(lead!.address) : ""),
        conversation(lead!, clean(row.service!)).reason,
        "A question to start with: “" +
          conversation(lead!, clean(row.service!)).prompt +
          "”",
      ];
  const footer =
    "You opted in to Foundry reminders. No messages were sent to your prospects.";
  return {
    subject: "Foundry · " + subject,
    text: [
      subject,
      ...lines,
      label + ": " + href,
      footer,
      "Unsubscribe: " + stop,
    ].join("\n\n"),
    html: `<div style="background:#fbf6f8;padding:24px 12px;font:16px/1.55 Arial;color:#291f27">
      <div style="max-width:490px;margin:auto;padding:28px;background:#fff;border:1px solid #f0e2e7;border-radius:22px">
        <strong style="color:#af345b;font-size:20px">Foundry.</strong>
        <h1 style="font:32px/1.15 Georgia">${escape(subject)}</h1>
        ${lines.map((l) => "<p>" + escape(l) + "</p>").join("")}
        <a href="${escape(href)}" style="display:inline-block;color:#fff;background:#321f2c;text-decoration:none;padding:12px 20px;border-radius:25px">${label} →</a>
        <p style="font-size:13px;color:#6c5863;margin-top:28px">${footer}
        <a style="color:#a1375c" href="${escape(stop)}">Unsubscribe</a></p>
      </div></div>`,
    headers: {
      "List-Unsubscribe": "<" + stop + ">",
      "List-Unsubscribe-Post": "List-Unsubscribe=One-Click",
    },
  };
}

async function suggestion(db: SupabaseClient, row: Reminder) {
  if (row.due.length || !row.opportunity || !row.service) return;
  const [audits, inbox] = await Promise.all([
    db
      .from("audits")
      .select("business:payload->business")
      .eq("user_id", row.member)
      .limit(1000),
    db
      .from("lead_inbox")
      .select("name,website")
      .eq("user_id", row.member)
      .order("imported_at")
      .limit(500),
  ]);
  if (audits.error || inbox.error) throw new Error("Prospects unavailable");
  // Do not recommend an already processed site when the history is incomplete.
  if (audits.data.length >= 1000) return;
  const used = new Set<string>();
  for (const a of audits.data) {
    const site = a.business as unknown as Business;
    if (!site || typeof site.name !== "string") return;
    used.add(companyKey(site));
  }
  const leads = inbox.data
    .filter((b) => !used.has(companyKey(b)))
    .map((lead) => directoryEntry(lead.website) ?? lead);
  const week = Math.floor(Date.parse(row.today) / 604800000);
  if (row.market && row.industry) {
    const prefs = {
      service: row.service,
      industry: row.industry,
      market: row.market,
    };
    const saved = directoryMatches(leads, prefs, used).matches;
    if (saved.length) return saved[week % saved.length].business;
    const fresh = directoryMatches(directory, prefs, used).matches;
    if (fresh.length) return fresh[week % fresh.length].business;
  }
  // An imported lead may not have market metadata. Personalise it by service.
  if (leads.length) return leads[week % leads.length];
}

export async function sendReminder(db: SupabaseClient, row: Reminder) {
  if (!deliveryReady()) return false;
  const lead = await suggestion(db, row);
  const mail = buildReminder(row, new URL(process.env.APP_URL!).origin, lead);
  if (!mail) return false;
  // Recheck after selecting a company in case the user disabled reminders.
  const { data: active, error } = await db.rpc("check_reminder", {
    subscription: row.subscription,
    recipient: row.recipient,
  });
  if (error) throw new Error("Cannot confirm subscription");
  if (active !== true) return false;
  const response = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: {
      Authorization: "Bearer " + process.env.RESEND_API_KEY,
      "Content-Type": "application/json",
      "Idempotency-Key": "foundry/" + row.member + "/" + row.today,
    },
    body: JSON.stringify({
      from: "Foundry <" + process.env.REMINDERS_FROM + ">",
      to: [row.recipient],
      ...mail,
    }),
    signal: AbortSignal.timeout(7000),
  });
  if (!response.ok) throw new Error("Email unavailable");
  const done = await db.rpc("finish_reminder", {
    subscription: row.subscription,
    sent_day: row.today,
    follow_up: row.due.length > 0,
    site: lead?.website ?? null,
  });
  if (done.error) throw new Error("Could not mark delivery");
  return true;
}
