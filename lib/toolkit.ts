import type { Audit, Metrics, Snapshot } from "./types";
export function snapshot(m: Metrics, at: string): Snapshot {
  const { performance, lcpMs, booking, https, mobileViewport } = m;
  return { at, performance, lcpMs, booking, https, mobileViewport };
}
export function siteKey(a: Audit) {
  if (a.demo || !a.business.website) return a.business.placeId || a.id;
  try {
    const u = new URL(a.business.website);
    return (
      u.hostname.replace(/^www\./, "") +
      u.pathname.replace(/\/$/, "") +
      u.search
    );
  } catch {
    return a.id;
  }
}
export function bySite(audits: Audit[]) {
  const groups = new Map<string, Audit[]>();
  for (const a of audits) {
    const key = siteKey(a);
    const group = groups.get(key) ?? [];
    group.push(a);
    groups.set(key, group);
  }
  return Array.from(groups.values(), (group) =>
    group.sort((a, b) => b.createdAt.localeCompare(a.createdAt)),
  );
}
export function timeline(group: Audit[]) {
  return group
    .flatMap((a) => [snapshot(a.metrics, a.createdAt), ...(a.history || [])])
    .sort((a, b) => b.at.localeCompare(a.at));
}
export function changes(now: Snapshot, previous?: Snapshot) {
  if (!previous) return ["First measurement"];
  const list: string[] = [];
  if (
    now.performance !== null &&
    previous.performance !== null &&
    now.performance !== previous.performance
  )
    list.push("Mobile score " + previous.performance + " → " + now.performance);
  if (
    now.lcpMs !== null &&
    previous.lcpMs !== null &&
    Math.abs(now.lcpMs - previous.lcpMs) >= 100
  )
    list.push(
      "Lab LCP " +
        (previous.lcpMs / 1000).toFixed(1) +
        "s → " +
        (now.lcpMs / 1000).toFixed(1) +
        "s",
    );
  if (
    now.booking !== "unknown" &&
    previous.booking !== "unknown" &&
    now.booking !== previous.booking
  )
    list.push(
      now.booking === "detected"
        ? "Booking link detected"
        : "Booking link no longer detected",
    );
  for (const [key, name] of [
    ["https", "HTTPS"],
    ["mobileViewport", "Mobile viewport"],
  ] as const) {
    if (
      now[key] !== null &&
      previous[key] !== null &&
      now[key] !== previous[key]
    )
      list.push(name + (now[key] ? " detected" : " no longer detected"));
  }
  if (!list.length)
    list.push(
      now.performance === null ||
        previous.performance === null ||
        now.booking === "unknown" ||
        previous.booking === "unknown"
        ? "Partial data · no confirmed change"
        : "No material change",
    );
  return list;
}
