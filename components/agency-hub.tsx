"use client";
import { useState } from "react";
import {
  ArrowRight,
  ArrowUpRight,
  CalendarClock,
  Check,
  Eye,
  FolderHeart,
  Gauge,
  History,
  ScanLine,
  Settings2,
  SlidersHorizontal,
  Sparkles,
  Target,
} from "lucide-react";
import { api } from "@/lib/client";
import { bySite, changes, timeline, snapshot } from "@/lib/toolkit";
import type { AgencyProfile, Audit, Snapshot } from "@/lib/types";
import { localDate } from "@/lib/agency";
import { GoalFields } from "./daily";
import ChoiceGroup from "./choice-group";

type HubProps = {
  audits: Audit[];
  open: (id: string) => void;
  start: () => void;
};
function when(date: string) {
  return new Date(date).toLocaleDateString(undefined, {
    month: "short",
    day: "numeric",
    year: "numeric",
  });
}
function score(s: Snapshot) {
  return s.performance == null ? "Unknown" : s.performance + "/100";
}
function paint(s: Snapshot) {
  return s.lcpMs == null ? "Unknown" : (s.lcpMs / 1000).toFixed(1) + " s";
}
function booking(s: Snapshot) {
  return s.booking === "unknown"
    ? "Unknown"
    : s.booking === "detected"
      ? "Detected"
      : "Not detected";
}
function yes(value: boolean | null) {
  return value == null ? "Unknown" : value ? "Yes" : "No";
}

export function Setup({
  profile,
  save,
  skip,
}: {
  profile: AgencyProfile;
  save: (p: AgencyProfile) => void;
  skip: () => void;
}) {
  const [name, setName] = useState(
      profile.name === "Your agency" ? "" : profile.name,
    ),
    [goals, setGoals] = useState(profile),
    [industry, setIndustry] = useState(profile.industry || ""),
    [service, setService] = useState(profile.service),
    [tone, setTone] = useState(profile.tone),
    [busy, setBusy] = useState(false),
    [error, setError] = useState("");
  return (
    <section className="hub-card setup">
      <span className="eyebrow">
        <Sparkles size={15} /> WELCOME TO FOUNDRY
      </span>
      <h2>Make this workspace yours.</h2>
      <p>
        Set the name on your reports and the audience and tone for your
        outreach. Change these anytime in Settings.
      </p>
      <form
        className="stack-form"
        onSubmit={async (e) => {
          e.preventDefault();
          setBusy(true);
          setError("");
          try {
            const { profile: p } = await api<{ profile: AgencyProfile }>(
              "/api/profile",
              { ...goals, name, service, industry, tone },
              "PUT",
            );
            save(p);
          } catch (e) {
            setError((e as Error).message);
          } finally {
            setBusy(false);
          }
        }}
      >
        <div className="setup-fields">
          <label>
            Agency or freelancer name
            <input
              required
              minLength={2}
              maxLength={100}
              placeholder="Studio North"
              value={name}
              onChange={(e) => setName(e.target.value)}
            />
          </label>
          <label>
            Target industry
            <input
              required
              minLength={2}
              maxLength={100}
              value={industry}
              placeholder="Dental clinics"
              onChange={(e) => setIndustry(e.target.value)}
            />
          </label>
          <label>
            Main service
            <input
              required
              minLength={2}
              maxLength={160}
              value={service}
              onChange={(e) => setService(e.target.value)}
            />
          </label>
          <GoalFields value={goals} onChange={setGoals} />
        </div>
        <ChoiceGroup
          label="Outreach tone"
          value={tone}
          onChange={setTone}
          options={[
            { value: "friendly", label: "Friendly" },
            { value: "direct", label: "Direct" },
          ]}
        />
        {error && (
          <div role="alert" className="error">
            {error}
          </div>
        )}
        <div className="button-row">
          <button
            className="btn primary"
            disabled={
              busy ||
              !industry.trim() ||
              name.trim().length < 2 ||
              service.trim().length < 2
            }
          >
            {busy ? "Saving…" : "Save preferences"} <ArrowRight size={16} />
          </button>
          <button
            className="text-link"
            type="button"
            disabled={busy}
            onClick={skip}
          >
            Skip for now
          </button>
        </div>
      </form>
    </section>
  );
}
export function Overview({
  children,
  profile,
  audits,
  open,
  start,
  navigate,
  demo,
}: HubProps & {
  children: React.ReactNode;
  profile: AgencyProfile;
  navigate: (
    view:
      | "matches"
      | "settings"
      | "prospects"
      | "pipeline"
      | "watch"
      | "compare",
  ) => void;
  demo: boolean;
}) {
  const groups = bySite(audits),
    sites = groups.map((g) => g[0]);
  const followups = audits
    .filter((a) => a.followUpDate && a.stage !== "Closed")
    .sort((a, b) => a.followUpDate!.localeCompare(b.followUpDate!));
  const high = sites.filter(
    (a) => (a.scoring.score ?? 0) >= 60 && a.scoring.coverage >= 65,
  );
  const due = followups.filter((a) => a.followUpDate! <= localDate());
  const metrics = [
    {
      title: "Prospects",
      value: sites.length,
      icon: FolderHeart,
      note: "Distinct sites & listings",
      action: () => navigate("prospects"),
    },
    {
      title: "Full audits",
      value: audits.length,
      icon: ScanLine,
      note: "Saved reports",
      action: start,
    },
    {
      title: "High opportunity",
      value: high.length,
      icon: Gauge,
      note: "Score ≥60 · coverage ≥65%",
      action: () => navigate("prospects"),
    },
    {
      title: "Follow-ups",
      value: followups.length,
      icon: CalendarClock,
      note: due.length + " due now",
      action: () => navigate("pipeline"),
    },
  ];
  return (
    <>
      <div className="page-heading discovery-heading">
        <div>
          <span className="eyebrow">
            {demo
              ? "Sample workspace"
              : profile.name === "Your agency"
                ? "Your workspace"
                : profile.name}
          </span>
          <h1>
            Foundry <em>Daily.</em>
          </h1>
          <p>
            {profile.industry
              ? profile.service +
                " for " +
                profile.industry +
                (profile.market ? " · " + profile.market : "")
              : "Your prospects, reports and next conversations."}
          </p>
        </div>
        <div className="button-row">
          <button className="btn" onClick={() => navigate("matches")}>
            <Target size={16} /> Company matches
          </button>
          <button className="btn primary" onClick={start}>
            <ScanLine size={16} /> Audit a website
          </button>
        </div>
      </div>
      {children}
      <div className="hub-metrics">
        {metrics.map((m) => (
          <button key={m.title} onClick={m.action}>
            <span>
              {m.title}
              <m.icon size={18} />
            </span>
            <strong>{m.value}</strong>
            <small>{m.note}</small>
          </button>
        ))}
      </div>
      <div className="hub-grid">
        <section className="hub-card">
          <div className="hub-head">
            <h2>Recent audits</h2>
            <button className="text-link" onClick={() => navigate("prospects")}>
              View all
            </button>
          </div>
          {audits.length ? (
            audits.slice(0, 5).map((a) => (
              <button className="hub-row" key={a.id} onClick={() => open(a.id)}>
                <span>
                  <strong>{a.business.name}</strong>
                  <small>
                    {when(a.createdAt)} · {a.stage}
                  </small>
                </span>
                <b>
                  {a.scoring.score ?? "—"}
                  <small> / 100</small>
                </b>
              </button>
            ))
          ) : (
            <>
              <p>
                Start with a business you know. A website address is enough.
              </p>
              <button className="text-link" onClick={start}>
                Run your first audit →
              </button>
            </>
          )}
        </section>
        <div className="hub-stack">
          <section className="hub-card">
            <div className="hub-head">
              <h2>Next up</h2>
              <CalendarClock size={19} />
            </div>
            {followups.length ? (
              followups.slice(0, 4).map((a) => (
                <button
                  className="hub-row"
                  key={a.id}
                  onClick={() => open(a.id)}
                >
                  <span>
                    <strong>{a.business.name}</strong>
                    <small>
                      {a.followUpDate! <= localDate() ? "Due · " : ""}
                      {a.followUpDate}
                    </small>
                  </span>
                  <ArrowUpRight size={16} />
                </button>
              ))
            ) : (
              <p>No follow-ups scheduled. Add a date in a prospect’s report.</p>
            )}
          </section>
          <section className="hub-card hub-links">
            <button onClick={() => navigate("watch")}>
              <Eye size={18} /> Watchlist{" "}
              <span>{audits.filter((a) => a.watchNext).length} active</span>
            </button>
            <button onClick={() => navigate("compare")}>
              <SlidersHorizontal size={18} /> Compare sites{" "}
              <ArrowRight size={16} />
            </button>
            <button onClick={() => navigate("settings")}>
              <Settings2 size={18} /> Agency settings <ArrowRight size={16} />
            </button>
          </section>
        </div>
      </div>
      {audits.length >= 500 && (
        <p>Overview includes your 500 most recent full audits.</p>
      )}
    </>
  );
}

export function Research({
  audits,
  start,
  open,
  watchMode,
  exhausted,
  toggle,
  busy,
  demo,
}: HubProps & {
  watchMode: boolean;
  exhausted: boolean;
  toggle: (a: Audit) => void;
  busy: boolean;
  demo: boolean;
}) {
  const [query, setQuery] = useState(""),
    [chosen, setChosen] = useState<string[]>([]);
  const groups = bySite(audits.filter((a) => a.business.website));
  const filtered = groups.filter(([a]) =>
    (a.business.name + " " + a.business.website)
      .toLowerCase()
      .includes(query.toLowerCase()),
  );
  const selected = groups.map((g) => g[0]).filter((a) => chosen.includes(a.id));
  return (
    <>
      <div className="page-heading discovery-heading">
        <div>
          <span className="eyebrow">
            {watchMode ? "MONITORING" : "COMPETITOR ANALYSIS"}
          </span>
          <h1>
            {watchMode ? (
              <>
                Watchlist <em>& history.</em>
              </>
            ) : (
              <>
                Compare <em>websites.</em>
              </>
            )}
          </h1>
          <p>
            {watchMode
              ? demo
                ? "Sample history only. Sign in to schedule real checks."
                : "Watch up to three sites. Each weekly check uses one audit credit. Checks pause when your allowance runs out."
              : "Select two or three sites to compare their latest full audits."}
          </p>
        </div>
        <button className="btn primary" onClick={start}>
          <ScanLine size={16} />
          Audit a website
        </button>
      </div>
      {!watchMode && selected.length >= 2 && (
        <section className="hub-card comparison">
          <div className="hub-head">
            <h2>Side by side</h2>
            <button className="text-link" onClick={() => setChosen([])}>
              Clear
            </button>
          </div>
          <div tabIndex={0} className="compare-scroll">
            <table>
              <thead>
                <tr>
                  <th>Measure</th>
                  {selected.map((a) => (
                    <th key={a.id}>
                      <button onClick={() => open(a.id)}>
                        {a.business.name} ↗
                      </button>
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {(
                  [
                    ["Audit date", (a: Audit) => when(a.createdAt)],
                    [
                      "Mobile performance",
                      (a) => score(snapshot(a.metrics, a.createdAt)),
                    ],
                    ["Lab LCP", (a) => paint(snapshot(a.metrics, a.createdAt))],
                    ["HTTPS", (a) => yes(a.metrics.https)],
                    ["Mobile viewport", (a) => yes(a.metrics.mobileViewport)],
                    [
                      "Booking link",
                      (a) => booking(snapshot(a.metrics, a.createdAt)),
                    ],
                    [
                      "Google reviews",
                      (a) => String(a.metrics.reviewCount ?? "Unknown"),
                    ],
                    [
                      "Opportunity",
                      (a) =>
                        a.scoring.score === null
                          ? "Unknown"
                          : a.scoring.score + "/100",
                    ],
                    ["Evidence coverage", (a) => a.scoring.coverage + "%"],
                  ] as [string, (a: Audit) => string][]
                ).map(([label, value]) => (
                  <tr key={label}>
                    <th>{label}</th>
                    {selected.map((a) => (
                      <td key={a.id}>{value(a)}</td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p>
            Higher performance and lower lab LCP are better. A higher
            opportunity score indicates more potential issues. Compare coverage
            before drawing conclusions.
          </p>
        </section>
      )}
      <section className="hub-card">
        <div className="hub-head">
          <h2>
            {watchMode ? "Website history" : selected.length + " of 3 selected"}
          </h2>
          <input
            aria-label="Filter websites"
            placeholder="Find a website"
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
        </div>
        {!filtered.length && (
          <p>
            {groups.length
              ? "No matching websites."
              : "Run an audit to add your first website here."}
          </p>
        )}
        {filtered
          .sort((x, y) =>
            watchMode
              ? Number(y.some((a) => a.watchNext)) -
                Number(x.some((a) => a.watchNext))
              : 0,
          )
          .map((group) => {
            const a = group[0],
              watch = group.find((a) => a.watchNext),
              points = timeline(group),
              on = chosen.includes(a.id);
            if (!watchMode)
              return (
                <button
                  className="hub-row"
                  key={a.id}
                  aria-pressed={on}
                  disabled={!on && selected.length >= 3}
                  onClick={() =>
                    setChosen(
                      on
                        ? chosen.filter((id) => id !== a.id)
                        : [...selected.map((s) => s.id), a.id],
                    )
                  }
                >
                  <span>
                    <strong>{a.business.name}</strong>
                    <small>{a.business.website}</small>
                  </span>
                  <i>{on ? <Check size={16} /> : "+"}</i>
                </button>
              );
            return (
              <article className="watch-row" key={a.id}>
                <div className="hub-head">
                  <div>
                    <button className="text-link" onClick={() => open(a.id)}>
                      {a.business.name} ↗
                    </button>
                    <small>{a.business.website}</small>
                    {watch && (
                      <small>
                        {demo
                          ? "Sample watch"
                          : (watch.watchFailed
                              ? "Last check unavailable · "
                              : "") +
                            "Next check around " +
                            when(watch.watchNext!)}
                      </small>
                    )}
                  </div>
                  <button
                    className="btn small"
                    disabled={busy || (exhausted && !watch)}
                    onClick={() => toggle(watch || a)}
                  >
                    <Eye size={15} />
                    {watch ? "Stop watching" : "Watch weekly"}
                  </button>
                </div>
                <p>{changes(points[0], points[1]).join(" · ")}</p>
                <details>
                  <summary>
                    <History size={15} /> {points.length}{" "}
                    {points.length === 1 ? "measurement" : "measurements"}
                  </summary>
                  {points.map((s, i) => {
                    const full = group.find((a) => a.createdAt === s.at);
                    return (
                      <div className="history-line" key={s.at + i}>
                        <span>
                          {when(s.at)} · Mobile {score(s)} · LCP {paint(s)} ·
                          Booking: {booking(s)} · HTTPS: {yes(s.https)} ·
                          Viewport: {yes(s.mobileViewport)}
                        </span>
                        {full ? (
                          <button
                            className="text-link"
                            onClick={() => open(full.id)}
                          >
                            Report ↗
                          </button>
                        ) : (
                          <small>Weekly</small>
                        )}
                      </div>
                    );
                  })}
                </details>
              </article>
            );
          })}
      </section>
    </>
  );
}
