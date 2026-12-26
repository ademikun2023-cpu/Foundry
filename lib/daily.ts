import { isFollowUpDue, localDate } from "./agency";
import { draftEvidence, suggestFocus } from "./outreach";
import { category, serviceFit } from "./service-fit";
import { bySite, changes, siteKey, timeline } from "./toolkit";
import type { Audit, Activity, AgencyProfile, Business } from "./types";

export type DailyData = { events: Activity[]; inbox: Business[] };
export function money(value: number, currency = "USD") {
  return new Intl.NumberFormat(currency === "NGN" ? "en-NG" : "en-US", {
    style: "currency",
    currency,
    minimumFractionDigits: 0,
    maximumFractionDigits: 2,
  }).format(value);
}
export function revenue(rows: Audit[]) {
  const totals = new Map<string, number>();
  for (const a of rows) {
    if (a.deal_amount == null) continue;
    const key = a.currency || "USD";
    totals.set(key, (totals.get(key) || 0) + Math.round(a.deal_amount * 100));
  }
  return (
    [...totals].map(([code, n]) => money(n / 100, code)).join(" · ") || "—"
  );
}
export function shortlist(
  audits: Audit[],
  service: string,
  today = localDate(),
) {
  return bySite(audits)
    .flatMap((group) => {
      if (group.some((a) => a.won)) return [];
      const due = group
        .filter((a) => isFollowUpDue(a, today))
        .sort((a, b) => a.followUpDate!.localeCompare(b.followUpDate!))[0];
      if (due)
        return [
          { a: due, rank: 1000, reason: "Follow up · " + due.followUpDate },
        ];
      const a = group[0];
      if (group.some((r) => r.stage !== "New lead" || r.followUpDate))
        return [];
      const e = suggestFocus(draftEvidence(a), service);
      if (!e) return [];
      const industry = category(a.business);
      const bonus =
        industry && serviceFit(service).clients.includes(industry) ? 20 : 0;
      return [
        {
          a,
          reason: e.fact,
          rank: bonus + ((a.scoring.score ?? 0) * a.scoring.coverage) / 100,
        },
      ];
    })
    .sort(
      (x, y) =>
        y.rank - x.rank ||
        (x.a.followUpDate || "").localeCompare(y.a.followUpDate || ""),
    )
    .slice(0, 3);
}
export function dailySummary(
  audits: Audit[],
  events: Activity[],
  profile: AgencyProfile,
  now = new Date(),
) {
  const today = localDate(now),
    month = today.slice(0, 7);
  const index = new Map(audits.map((a) => [a.id, a]));
  const day = (s: string) => localDate(new Date(s));
  const start = new Date(now);
  start.setDate(start.getDate() - 6);
  const week = localDate(start);
  const feed = [
    ...events,
    ...audits.map((a) => ({
      audit_id: a.id,
      kind: "Audit saved",
      at: a.createdAt,
    })),
  ]
    .filter((e) => index.has(e.audit_id))
    .sort((a, b) => Date.parse(b.at) - Date.parse(a.at));
  const recent = feed.filter((e) => day(e.at) >= week && day(e.at) <= today);
  const tally = (kind: string, from = week) =>
    new Set(
      recent
        .filter((e) => e.kind === kind && day(e.at) >= from)
        .map((e) => siteKey(index.get(e.audit_id)!)),
    ).size;
  const wins = audits.filter(
    (a) => a.won && a.won_at && day(a.won_at).startsWith(month),
  );
  const weeklyWins = winsThisWeek(audits, week, today);
  const alerts = audits
    .filter((a) => isFollowUpDue(a, today))
    .map((a) => ({
      audit_id: a.id,
      at: a.followUpDate! + "T00:00:00",
      kind: "Follow-up due",
    }));
  for (const group of bySite(audits)) {
    const [last, previous] = timeline(group);
    if (!previous || day(last.at) < week) continue;
    const diffs = changes(last, previous).filter(
      (d) => !/^No material|^Partial/.test(d),
    );
    if (diffs.length)
      alerts.push({
        audit_id: group[0].id,
        at: last.at,
        kind: diffs.join(" · "),
      });
  }
  const opens = recent.filter((e) => e.kind === "Report opened");
  alerts.push(
    ...Array.from(
      new Map([...opens].reverse().map((e) => [e.audit_id, e])).values(),
    ),
  );
  return {
    index,
    today,
    week,
    alerts,
    feed,
    tally,
    opens: opens.length,
    wins,
    weeklyWins,
    targets: shortlist(audits, profile.service, today),
  };
}
function winsThisWeek(audits: Audit[], start: string, end: string) {
  return audits.filter((a) => {
    if (!a.won || !a.won_at) return false;
    const d = localDate(new Date(a.won_at));
    return d >= start && d <= end;
  });
}
