import { draftEvidence, suggestFocus } from "./outreach";
import { category, conversation, sector, serviceFit } from "./service-fit";
import type { AgencyProfile, Audit, Business } from "./types";

export type Preferences = Pick<
  AgencyProfile,
  "service" | "industry" | "market"
>;
export type Match = {
  business: Business;
  audit?: Audit;
  source: "Directory" | "Inbox" | "Saved audit";
  reason: string;
  measured: boolean;
  rank: number;
};
export const markets = ["Lagos", "Abuja", "London", "New York"];

export function companyKey(b: Business) {
  try {
    return new URL(b.website!).hostname.replace(/^www\./, "");
  } catch {
    return b.placeId || b.name.toLowerCase();
  }
}

function norm(s: string) {
  return s
    .toLowerCase()
    .replace(/\bunited kingdom\b/g, "uk")
    .replace(/\bunited states( of america)?\b|\bus\b/g, "usa")
    .replace(/\bnyc\b|new york city/g, "new york")
    .replace(/\b(ng|nigeria)\b/g, "nigeria")
    .replace(/\b(state|city|fct|ny)\b/g, "")
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}
function marketFits(b: Business, market: string) {
  const address = " " + norm(b.address || "") + " ";
  const wanted = norm(market);
  return (
    !market.trim() ||
    ["any", "worldwide", "global", "all", "remote"].includes(wanted) ||
    (!!wanted && address.includes(" " + wanted + " "))
  );
}
function industryFits(b: Business, industry: string) {
  const wanted = sector(industry);
  return (
    !industry.trim() ||
    /^(all|any|all industries|local businesses|small businesses|businesses)$/i.test(
      industry.trim(),
    ) ||
    (wanted
      ? wanted === category(b)
      : !!norm(industry) && norm(b.name).includes(norm(industry)))
  );
}
function rank(
  b: Business,
  p: Preferences,
  source: Match["source"],
  audit?: Audit,
): Match {
  const fit = serviceFit(p.service);
  const client = category(b);
  const preferred = client ? fit.clients.indexOf(client) : -1;
  const industry = sector(p.service);
  const measured = audit && suggestFocus(draftEvidence(audit), p.service);
  const reason = measured?.fact ?? conversation(b, p.service).reason;
  return {
    business: b,
    audit,
    source,
    reason,
    measured: !!measured,
    rank:
      (measured ? 1000 + (audit?.scoring.score ?? 0) : 0) +
      (industry && industry === client ? 200 : 0) +
      (preferred < 0 ? 0 : 60 - preferred * 7) +
      (p.industry && industryFits(b, p.industry) ? 80 : 0) +
      (p.market && marketFits(b, p.market) ? 80 : 0),
  };
}
function bestFirst(a: Match, b: Match) {
  return b.rank - a.rank;
}

export function directoryMatches(
  sites: Business[],
  p: Preferences,
  exclude: Set<string>,
  size = 10,
) {
  const candidates = sites
    .filter(
      (b) =>
        !exclude.has(companyKey(b)) &&
        marketFits(b, p.market || "") &&
        industryFits(b, p.industry || ""),
    )
    .map((b) => rank(b, p, "Directory"))
    .sort(bestFirst);
  // Interleave industries so a broad search isn't ten versions of the same lead.
  const counts = new Map<string, number>();
  for (const m of candidates) {
    const group = category(m.business) ?? "";
    const count = counts.get(group) || 0;
    m.rank -= count * 12;
    counts.set(group, count + 1);
  }
  return {
    matches: candidates.sort(bestFirst).slice(0, size),
    more: candidates.length > size,
  };
}

export function workspaceMatches(
  audits: Audit[],
  inbox: Business[],
  p: Preferences,
) {
  const groups = new Map<string, Audit[]>();
  for (const a of audits) {
    const key = a.demo ? a.id : companyKey(a.business);
    const rows = groups.get(key) ?? [];
    rows.push(a);
    groups.set(key, rows);
  }
  const matches: Match[] = [];
  for (const rows of groups.values()) {
    if (
      rows.some(
        (a) =>
          a.stage !== "New lead" ||
          a.won ||
          a.replied ||
          a.meeting ||
          a.followUpDate,
      )
    )
      continue;
    const latest = rows.sort((a, b) =>
      b.createdAt.localeCompare(a.createdAt),
    )[0];
    matches.push(rank(latest.business, p, "Saved audit", latest));
  }
  const used = new Set(groups.keys());
  for (const b of inbox) {
    const key = companyKey(b);
    if (used.has(key)) continue;
    used.add(key);
    matches.push(rank(b, p, "Inbox"));
  }
  return matches.sort(bestFirst);
}
