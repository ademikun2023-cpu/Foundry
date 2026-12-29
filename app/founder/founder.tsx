"use client";

import { useEffect, useState } from "react";
import {
  ArrowLeft,
  BadgeCheck,
  Users,
  RefreshCw,
  Repeat2,
  ScanLine,
  LockKeyhole,
  CreditCard,
  FileText,
  Mail,
  Link2,
  Eye,
  ArrowUpRight,
} from "@/components/icons";
import Brand from "@/components/brand";
import { browserDb } from "@/lib/client";
import s from "./founder.module.css";

const failureLabels: Record<string, string> = {
  file: "Couldn’t read file",
  size: "File too large",
  quotes: "Unclosed CSV quotes",
  website: "Missing or invalid lead",
  empty: "No websites",
  limit: "Too many websites",
  validation: "Invalid save request or URL",
  capacity: "Inbox full",
  storage: "Save failed",
};
type Product = {
  returning: number;
  searches: number;
  searchers: number;
  empty: number;
  pitches: number;
  writers: number;
  intros: number;
  optedIn: number;
  onboarding: {
    started: number;
    searched: number;
    matched: number;
    withinMinute: number;
    drafted: number;
    copied: number;
    skipped: number;
  };
};
type Metrics = {
  product?: Product;
  imports?: {
    saved: number;
    added: number;
    skipped: number;
    warnings: number;
    failed: number;
    reasons: Record<string, number>;
  };
  asOf: string;
  includeSelf: boolean;
  registered: number;
  verified: number;
  signedIn: number;
  google: number;
  activated: number;
  returning: number;
  awaitingAudit: number;
  paid: number;
  audits: number;
  drafts: number;
  shares: number;
  opens: number;
  timeline: { day: string; signups: number; audits: number }[];
};

const local = new Intl.DateTimeFormat("en-GB", {
  day: "numeric",
  month: "short",
  timeZone: "Africa/Lagos",
});
const time = new Intl.DateTimeFormat("en-GB", {
  hour: "2-digit",
  minute: "2-digit",
  timeZone: "Africa/Lagos",
});
const pct = (n: number, total: number) =>
  total ? Math.round((n * 100) / total) + "%" : "—";
const number = (n: number) => n.toLocaleString("en-US");

export default function Founder() {
  const [report, setReport] = useState<Metrics | null>(null);
  const [error, setError] = useState("");
  const [include, setInclude] = useState(false);
  const [version, refresh] = useState(0);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const db = browserDb();
    if (!db) {
      setError("Accounts are unavailable.");
      return;
    }
    const controller = new AbortController();
    const { signal } = controller;
    const login = () => location.replace("/login?next=founder");
    let owner: string | undefined;
    setLoading(true);
    setError("");
    const { data: listener } = db.auth.onAuthStateChange((event, session) => {
      if (
        event === "SIGNED_OUT" ||
        (owner && session && owner !== session.user.id)
      ) {
        controller.abort();
        setReport(null);
        if (session) location.replace("/dashboard");
        else login();
      }
    });
    const restore = (event: PageTransitionEvent) => {
      if (event.persisted) location.reload();
    };
    window.addEventListener("pageshow", restore);
    async function load() {
      const session = (await db!.auth.getSession()).data.session;
      if (signal.aborted) return;
      if (!session) return login();
      owner = session.user.id;
      const { data, error, status } = await db!
        .rpc("founder_metrics", {
          include_self: include,
        })
        .abortSignal(signal);
      if (signal.aborted) return;
      if (status === 401) return login();
      if (error?.code === "42501" || status === 403) {
        setReport(null);
        location.replace("/dashboard");
        return;
      }
      if (error || !data) throw new Error();
      setReport(data);
      setLoading(false);
    }
    void load().catch(() => {
      if (signal.aborted) return;
      setReport(null);
      setError(
        "Couldn’t load your numbers. Check your connection and try again.",
      );
      setLoading(false);
    });
    return () => {
      controller.abort();
      listener.subscription.unsubscribe();
      window.removeEventListener("pageshow", restore);
    };
  }, [include, version]);

  return (
    <main className={s.page}>
      <div className={s.wrap}>
        <header className={s.bar}>
          <Brand />
          <a href="/dashboard">
            <ArrowLeft size={16} /> Workspace
          </a>
        </header>
        {!report ? (
          <section className={s.empty} role="status">
            {error || "Checking access…"}
            {error && (
              <button className="btn" onClick={() => refresh((v) => v + 1)}>
                Try again
              </button>
            )}
          </section>
        ) : (
          <>
            <div className={s.heading}>
              <div>
                <span className={s.label}>
                  <LockKeyhole size={13} /> Private · Founder only
                </span>
                <h1>Founder dashboard</h1>
              </div>
              <div className={s.controls}>
                <label>
                  <input
                    type="checkbox"
                    role="switch"
                    checked={include}
                    disabled={loading}
                    onChange={(e) => setInclude(e.target.checked)}
                  />
                  Include my account
                </label>
                <button
                  aria-label="Refresh metrics"
                  disabled={loading}
                  onClick={() => refresh((v) => v + 1)}
                >
                  <RefreshCw size={16} />
                </button>
              </div>
            </div>
            <p className={s.stamp} role="status">
              {loading
                ? "Updating…"
                : "Updated " +
                  local.format(new Date(report.asOf)) +
                  " at " +
                  time.format(new Date(report.asOf)) +
                  " WAT"}
              {" · "}
              {report.includeSelf
                ? "Includes your account"
                : "Excludes your account"}
            </p>
            <Snapshot report={report} />
          </>
        )}
      </div>
    </main>
  );
}

function Snapshot({ report: r }: { report: Metrics }) {
  const cards = [
    {
      icon: Users,
      title: "Registered",
      n: r.registered,
      hint: number(r.verified) + " verified",
    },
    {
      icon: ScanLine,
      title: "First audit",
      n: r.activated,
      hint: r.registered
        ? pct(r.activated, r.registered) + " of signups"
        : "No signups yet",
    },
    {
      icon: Repeat2,
      title: "Returning users",
      n: r.product?.returning ?? r.returning,
      hint: r.product ? "Active on 2+ days · WAT" : "Audits on 2+ days",
    },
    {
      icon: CreditCard,
      title: "Paid accounts",
      n: r.paid,
      hint: "Active plans today",
    },
  ];
  const usage = [
    { icon: FileText, title: "Audits saved", n: r.audits },
    { icon: Mail, title: "Draft saves", n: r.drafts },
    { icon: Link2, title: "Report links", n: r.shares },
    { icon: Eye, title: "Report opens", n: r.opens },
  ];
  const steps = [
    ["Registered", r.registered],
    ["Verified email", r.verified],
    ["Saved an audit", r.activated],
    ["Audited again", r.returning],
  ] as const;
  return (
    <>
      <section className={s.cards} aria-label="Account totals">
        {cards.map(({ icon: Icon, title, n, hint }) => (
          <article key={title}>
            <h2>
              <Icon size={17} /> {title}
            </h2>
            <strong>{number(n)}</strong>
            <span>{hint}</span>
          </article>
        ))}
      </section>
      {r.product && <ProductPanel data={r.product} />}
      <div className={s.split}>
        <Activity report={r} />
        <section className={s.panel}>
          <h2>Activation</h2>
          <p>Share of all registered accounts</p>
          {steps.map(([label, n]) => (
            <div className={s.step} key={label}>
              <div>
                {label}
                <strong>
                  {n} <span>{pct(n, r.registered)}</span>
                </strong>
              </div>
              <div className={s.track}>
                <i
                  style={{
                    width: (r.registered ? (n / r.registered) * 100 : 0) + "%",
                  }}
                />
              </div>
            </div>
          ))}
        </section>
      </div>
      <div className={s.split}>
        <section className={s.panel}>
          <h2>Prospecting activity</h2>
          <p>Saved work and report interactions · All time</p>
          <div className={s.usage}>
            {usage.map(({ icon: Icon, title, n }) => (
              <div key={title}>
                <Icon size={18} />
                <strong>{number(n)}</strong>
                {title}
              </div>
            ))}
          </div>
        </section>
        <section className={s.panel}>
          <h2>Sign-in health</h2>
          <div className={s.row}>
            <BadgeCheck size={16} />
            Signed in at least once<b>{r.signedIn}</b>
          </div>
          <div className={s.row}>
            <ArrowUpRight size={16} />
            Used Google<b>{r.google}</b>
          </div>
          <div className={s.row}>
            <Mail size={16} />
            Still unverified<b>{r.registered - r.verified}</b>
          </div>
        </section>
      </div>
      {r.imports && (
        <div className={s.split}>
          <section className={s.panel}>
            <h2>CSV imports</h2>
            <p>Lead inbox · Last 30 days</p>
            <div className={s.row}>
              Imports saved<b>{number(r.imports.saved)}</b>
            </div>
            <div className={s.row}>
              Rows added<b>{number(r.imports.added)}</b>
            </div>
            <div className={s.row}>
              Duplicate or existing rows skipped
              <b>{number(r.imports.skipped)}</b>
            </div>
            <div className={s.row}>
              Previews with duplicates<b>{number(r.imports.warnings)}</b>
            </div>
          </section>
          <section className={s.panel}>
            <h2>Import failures · {number(r.imports.failed)}</h2>
            <p>Preview and save attempts · Last 30 days</p>
            {r.imports.failed === 0 && <p>No failures recorded.</p>}
            {Object.entries(r.imports.reasons)
              .sort((a, b) => b[1] - a[1])
              .map(([reason, n]) => (
                <div className={s.row} key={reason}>
                  {failureLabels[reason] || "Other"}
                  <b>{number(n)}</b>
                </div>
              ))}
          </section>
        </div>
      )}
      <p className={s.note}>
        {r.awaitingAudit === 1
          ? "1 verified account hasn’t"
          : number(r.awaitingAudit) + " verified accounts haven’t"}{" "}
        saved a first audit.
        {r.awaitingAudit > 0 &&
          " Offer a short walkthrough using a real prospect’s website."}
      </p>
    </>
  );
}

function ProductPanel({ data }: { data: Product }) {
  const f = data.onboarding;
  const steps = [
    ["Saw setup", f.started],
    ["Ran a search", f.searched],
    ["Found companies", f.matched],
    ["Generated a pitch", f.drafted],
    ["Copied a pitch", f.copied],
  ] as const;
  return (
    <div className={s.split}>
      <section className={s.panel}>
        <h2>From setup to first pitch</h2>
        <p>
          People reaching each step in order. Drop-offs count those who haven’t
          reached the next step yet.
        </p>
        {steps.map(([label, count], index) => {
          const previous = steps[index - 1]?.[1] ?? 0;
          return (
            <div className={s.step} key={label}>
              <div>
                {label}
                <strong>
                  {number(count)} <span>{pct(count, f.started)}</span>
                </strong>
              </div>
              <div className={s.track}>
                <i
                  style={{ width: f.started ? pct(count, f.started) : "0%" }}
                />
              </div>
              {index > 0 && previous > count && (
                <p>
                  {number(previous - count)} dropped off before this step
                  {index === 1 && f.skipped > 0
                    ? " · " + number(f.skipped) + " chose to skip"
                    : ""}
                </p>
              )}
            </div>
          );
        })}
        <p className={s.note}>
          {number(f.withinMinute)} of {number(f.started)} found a company within
          60 seconds of opening setup.
        </p>
      </section>
      <section className={s.panel}>
        <h2>Searches and pitches</h2>
        <p>All tracked users, including people who skipped setup.</p>
        {[
          ["Company searches", data.searches],
          ["People searching", data.searchers],
          ["Empty searches", data.empty],
          ["Pitches generated", data.pitches],
          ["People drafting", data.writers],
          ["Intro drafts", data.intros],
          ["Audit pitches", data.pitches - data.intros],
          ["Email opt-ins", data.optedIn],
        ].map(([label, value]) => (
          <div className={s.row} key={label}>
            {label}
            <b>{number(Number(value))}</b>
          </div>
        ))}
        <p className={s.note}>
          Tracking began 20 Dec 2026. Returning users include earlier audit
          days. Copies don’t confirm a message was sent.
        </p>
      </section>
    </div>
  );
}

function Activity({ report }: { report: Metrics }) {
  const [period, setPeriod] = useState(7);
  const [selected, pick] = useState("");
  const days = report.timeline.slice(-period);
  const peak = Math.max(1, ...days.flatMap((d) => [d.signups, d.audits]));
  const current = days.find((d) => d.day === selected) || days[days.length - 1];
  const sum = (key: "audits" | "signups") =>
    number(days.reduce((n, d) => n + d[key], 0));
  const fmt = (date: string) => local.format(new Date(date));
  return (
    <section className={s.panel}>
      <div className={s.period}>
        <h2>Daily activity</h2>
        <div>
          {[7, 30].map((n) => (
            <button
              key={n}
              aria-pressed={period === n}
              onClick={() => {
                setPeriod(n);
                pick("");
              }}
            >
              {n} days
            </button>
          ))}
        </div>
      </div>
      <div className={s.legend}>
        <span>{sum("signups")} signups</span>
        <span>{sum("audits")} audits</span>
      </div>
      <div className={s.plot}>
        {days.map((d) => (
          <button
            key={d.day}
            aria-pressed={current.day === d.day}
            aria-label={
              fmt(d.day) +
              ": " +
              d.signups +
              " signups, " +
              d.audits +
              " audits"
            }
            onFocus={() => pick(d.day)}
            onClick={() => pick(d.day)}
            onMouseEnter={() => pick(d.day)}
          >
            <i style={{ height: (d.signups / peak) * 100 + "%" }} />
            <i style={{ height: (d.audits / peak) * 100 + "%" }} />
          </button>
        ))}
      </div>
      <div className={s.axis}>
        <span>{fmt(days[0].day)}</span>
        <span>Today</span>
      </div>
      <div className={s.readout} aria-live="polite">
        <b>{fmt(current.day)}</b>Signups: {current.signups}
        <span>Audits: {current.audits}</span>
      </div>
    </section>
  );
}
