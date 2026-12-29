"use client";
import { useState, useEffect } from "react";
import {
  ArrowUpRight,
  BookmarkPlus,
  Check,
  Copy,
  FileUp,
  LoaderCircle,
  Mail,
  ScanLine,
  Search,
  Target,
} from "@/components/icons";
import { api, logActivity } from "@/lib/client";
import type { AgencyProfile, Audit, Business, Outreach } from "@/lib/types";
import {
  companyKey,
  markets,
  workspaceMatches,
  type Match,
} from "@/lib/matches";
import { conversation, industries } from "@/lib/service-fit";
import ChoiceGroup from "./choice-group";
import Reminders from "./reminders";
import s from "./company-matches.module.css";

type Props = {
  user?: string;
  initial?: Results;
  profile: AgencyProfile;
  audits: Audit[];
  inbox: Business[];
  busy: string;
  exhausted: boolean;
  searchPaused: boolean;
  perform: (key: string, fn: () => Promise<void>) => Promise<void>;
  saveProfile: (profile: AgencyProfile) => Promise<void>;
  openDraft: (b: Business, a?: Audit) => Promise<void>;
  saveLead: (website: string) => Promise<void>;
  importLeads: () => void;
};
export type Results = {
  query: string;
  matches: Match[];
  more: boolean;
  time: number;
};
export const prefs = (p: AgencyProfile) => ({
  service: p.service.trim(),
  industry: p.industry?.trim() || "",
  market: p.market?.trim() || "",
});

export default function CompanyMatches({
  user,
  initial,
  profile,
  audits,
  inbox,
  busy,
  exhausted,
  searchPaused,
  perform,
  saveProfile,
  openDraft,
  saveLead,
  importLeads,
}: Props) {
  const [fields, setFields] = useState(prefs(profile));
  const [result, setResult] = useState<Results | undefined>(initial);
  type Weekly = { website: string | null; entry: Business | null };
  const [weekly, setWeekly] = useState<Weekly>();
  useEffect(() => {
    if (!user || initial) return;
    let current = true;
    api<Weekly>("/api/reminders?suggestion=1")
      .then((data) => {
        if (current) setWeekly(data);
      })
      .catch(() => {});
    return () => {
      current = false;
    };
  }, [user, initial]);
  const [count, setCount] = useState(5);
  const [selection, setSelection] = useState("");
  const [intros, setIntros] = useState<Record<string, Outreach>>({});
  const cacheKey = "foundry.matches." + user;
  const introKey = cacheKey + ".drafts";
  const [restored, setRestored] = useState(false);
  useEffect(() => {
    if (!user) return;
    try {
      const saved = JSON.parse(sessionStorage.getItem(introKey) || "null");
      if (saved && saved.time > Date.now() - 86400000) setIntros(saved.drafts);
    } catch {}
    setRestored(true);
  }, [introKey, user]);
  useEffect(() => {
    if (!restored || !user || !Object.keys(intros).length) return;
    try {
      sessionStorage.setItem(
        introKey,
        JSON.stringify({ drafts: intros, time: Date.now() }),
      );
    } catch {}
  }, [restored, introKey, intros, user]);
  useEffect(() => {
    if (!user) return;
    try {
      if (initial) {
        sessionStorage.setItem(cacheKey, JSON.stringify(initial));
        return;
      }
      const saved = JSON.parse(sessionStorage.getItem(cacheKey) || "null");
      if (saved && saved.time > Date.now() - 86400000) setResult(saved);
    } catch {}
  }, [cacheKey, user, initial]);
  useEffect(() => {
    if (initial)
      document
        .getElementById("new-matches")
        ?.scrollIntoView({ block: "start" });
  }, [initial]);
  const params = prefs({ ...profile, ...fields });
  const query = JSON.stringify(params);
  const dirty = query !== JSON.stringify(prefs(profile));
  const ready = !busy && params.service.length >= 2;
  const current = result?.query === query ? result : undefined;
  const used = new Set(
    [...audits.map((a) => a.business), ...inbox].map(companyKey),
  );
  const directoryRows =
    current?.matches.filter((m) => !used.has(companyKey(m.business))) ?? [];
  const workspaceRows = workspaceMatches(audits, inbox, params);
  // Keep the latest emailed company available without running another search.
  const weeklyEntry = weekly?.entry;
  const suggestion: Match | undefined =
    dirty || !weekly?.website
      ? undefined
      : weeklyEntry && !used.has(companyKey(weeklyEntry))
        ? {
            source: "Directory",
            business: weeklyEntry,
            measured: false,
            rank: 0,
            reason: conversation(weeklyEntry, profile.service).reason,
          }
        : workspaceRows.find(
            (m) => !m.audit && m.business.website === weekly.website,
          );
  const fresh = directoryRows.filter(
    (m) => !suggestion || m.business.website !== suggestion.business.website,
  );
  const personal = workspaceRows.filter((m) => m !== suggestion);
  const draftReady = !dirty && !busy;
  const save = async () => {
    if (dirty) {
      await saveProfile({ ...profile, ...params });
      setFields(params);
      setSelection("");
      setCount(5);
    }
  };
  const find = () =>
    perform("find", async () => {
      await save();
      const previous = current?.matches ?? [];
      previous.forEach((m) => used.add(companyKey(m.business)));
      const data = await api<Pick<Results, "matches" | "more">>(
        "/api/matches",
        { ...params, exclude: [...used].filter((k) => k.length <= 256) },
      );
      const next = {
        query,
        matches: [...previous, ...data.matches],
        more: data.more,
        time: Date.now(),
      };
      setResult(next);
      try {
        sessionStorage.setItem(cacheKey, JSON.stringify(next));
      } catch {}
      requestAnimationFrame(() =>
        document
          .getElementById("new-matches")
          ?.scrollIntoView({ block: "start" }),
      );
    });
  const picker = (field: "market" | "industry", choices: readonly string[]) => (
    <div className={s.chips}>
      {choices.map((item) => (
        <button
          type="button"
          key={item}
          aria-pressed={fields[field] === item}
          onClick={() =>
            setFields({
              ...fields,
              [field]: fields[field] === item ? "" : item,
            })
          }
        >
          {item}
        </button>
      ))}
    </div>
  );
  function row(m: Match) {
    const { business: b, audit: a } = m;
    const key = a?.id ?? companyKey(b);
    const cache = JSON.stringify([
      key,
      profile.service,
      profile.tone,
      profile.name,
    ]);
    const active = selection === cache;
    const hasIntro = !!intros[cache];
    const scanKey = "scan:" + key;
    const introAction = "intro:" + key;
    const intro = () =>
      perform(introAction, async () => {
        if (!hasIntro) {
          const { outreach } = await api<{ outreach: Outreach }>(
            "/api/matches/intro",
            {
              website: b.website,
              name: profile.name,
              service: profile.service,
              tone: profile.tone,
            },
          );
          setIntros((current) => ({ ...current, [cache]: outreach }));
        }
        setSelection(active ? "" : cache);
      });
    return (
      <article className={s.item} key={key}>
        <div className={s.row}>
          <div className={s.detail}>
            <small className={s.source}>
              {m.measured ? (
                <>
                  <Check size={14} />
                  Audit finding
                </>
              ) : (
                m.source
              )}
              {b.industry && " · " + b.industry}
              {b.address && " · " + b.address}
            </small>
            <h3>
              {b.website && !a?.demo ? (
                <a href={b.website} target="_blank" rel="noopener noreferrer">
                  {b.name}
                  <ArrowUpRight size={15} />
                </a>
              ) : (
                b.name
              )}
            </h3>
            <p>{m.reason}</p>
            {m.source === "Directory" && b.website && (
              <button
                className={"text-link " + s.save}
                disabled={!!busy}
                onClick={() =>
                  perform("save:" + key, () => saveLead(b.website!))
                }
              >
                <BookmarkPlus size={14} />
                Save to inbox
              </button>
            )}
          </div>
          <div className={s.actions}>
            {!a && (
              <button
                className="btn small primary"
                disabled={!draftReady}
                aria-expanded={active}
                onClick={intro}
              >
                {busy === introAction ? (
                  <LoaderCircle className="spin" size={15} />
                ) : (
                  <Mail size={15} />
                )}
                {active
                  ? "Hide intro"
                  : hasIntro
                    ? "View intro"
                    : "Draft intro"}
              </button>
            )}
            <button
              className={a ? "btn small primary" : "btn small"}
              disabled={!draftReady || (!a && exhausted)}
              onClick={() => perform(scanKey, () => openDraft(b, a))}
            >
              {busy === scanKey ? (
                <>
                  <LoaderCircle className="spin" size={15} />
                  Preparing…
                </>
              ) : a ? (
                <>
                  <Mail size={15} />
                  {a.outreach ? "View draft" : "Draft outreach"}
                </>
              ) : (
                <>
                  <ScanLine size={15} />
                  Audit & draft · 1 credit
                </>
              )}
            </button>
          </div>
        </div>
        {active && hasIntro && !a && (
          <Intro
            value={intros[cache]}
            change={(next) =>
              setIntros((current) => ({ ...current, [cache]: next }))
            }
          />
        )}
      </article>
    );
  }
  return (
    <>
      <div className="page-heading discovery-heading">
        <div>
          <span className="eyebrow">PROSPECTING</span>
          <h1>
            Company <em>matches.</em>
          </h1>
          <p>Find businesses for your service and write a first message.</p>
        </div>
        <button className="btn" onClick={importLeads}>
          <FileUp size={16} />
          Import websites
        </button>
      </div>
      {suggestion && (
        <section className={s.list}>
          <h2>This week’s email suggestion</h2>
          {row(suggestion)}
        </section>
      )}
      <form
        className={"hub-card " + s.setup}
        onSubmit={(e) => {
          e.preventDefault();
          if (ready && dirty) void perform("prefs", save);
        }}
      >
        <fieldset disabled={!!busy}>
          <div className={s.fields}>
            <label>
              What do you offer?
              <input
                name="service"
                required
                minLength={2}
                maxLength={160}
                placeholder="e.g. Booking systems"
                value={fields.service}
                onChange={(e) =>
                  setFields({ ...fields, service: e.target.value })
                }
              />
            </label>
            <label>
              Target industry
              <input
                name="industry"
                maxLength={100}
                placeholder="Any industry"
                value={fields.industry}
                onChange={(e) =>
                  setFields({ ...fields, industry: e.target.value })
                }
              />
            </label>
            <label>
              City or country
              <input
                name="market"
                maxLength={100}
                placeholder="All markets"
                value={fields.market}
                onChange={(e) =>
                  setFields({ ...fields, market: e.target.value })
                }
              />
            </label>
          </div>
          {user && (
            <details className={s.options}>
              <summary>Browse directory coverage</summary>
              {picker("market", markets)}
              {picker("industry", industries)}
            </details>
          )}
          <div className={s.bottom}>
            <p>
              {user
                ? "Starter directory · Lagos, Abuja, London and New York. Empty searches use no credits."
                : "Sample matches use saved reports. Sign in to search real companies."}
            </p>
            <div className={s.actions}>
              {dirty && (
                <button className="btn" disabled={!ready} type="submit">
                  Save preferences
                </button>
              )}
              {user && (!current || current.more) && (
                <button
                  type="button"
                  className="btn primary"
                  disabled={!ready || searchPaused}
                  onClick={find}
                >
                  {busy === "find" ? (
                    <LoaderCircle size={16} className="spin" />
                  ) : (
                    <Search size={16} />
                  )}
                  {current ? "Find more" : "Find companies"} · 1 credit
                </button>
              )}
              {!user && (
                <a className="btn primary" href="/login">
                  Sign in to find companies
                </a>
              )}
            </div>
          </div>
        </fieldset>
      </form>
      {dirty && (
        <p role="status" className={s.note}>
          Save your preferences to draft outreach. Searching also saves them.
        </p>
      )}
      {current && (!suggestion || fresh.length > 0) && (
        <section className={s.list} id="new-matches">
          <h2>
            Directory suggestions <span>{fresh.length}</span>
          </h2>
          <p className={s.note}>
            {fresh.length
              ? "These are potential fits, not confirmed issues. Check the site or draft a question."
              : "No new companies for those filters. Clear a filter, choose another city or import your own list."}
          </p>
          {fresh.map(row)}
          {user && initial && fresh.length > 0 && <Reminders />}
        </section>
      )}
      <section className={s.list}>
        <h2>
          <Target size={18} />
          From your workspace <span>{personal.length}</span>
        </h2>
        <p className={s.note}>
          {personal.length
            ? "Your uncontacted leads, ranked by service, target market and audit findings."
            : "New leads from saved audits and imported websites will appear here. Already contacted companies stay in your pipeline."}
        </p>
        {personal.slice(0, count).map(row)}
        {count < personal.length && (
          <button className="text-link" onClick={() => setCount(count + 10)}>
            Show more leads
          </button>
        )}
      </section>
    </>
  );
}

function Intro({
  value,
  change,
}: {
  value: Outreach;
  change: (value: Outreach) => void;
}) {
  const [tab, setTab] = useState<"email" | "dm" | "followUp">("email");
  const [status, setStatus] = useState("");
  return (
    <div className={s.intro}>
      <ChoiceGroup
        label="First contact"
        value={tab}
        onChange={(v) => {
          setTab(v);
          setStatus("");
        }}
        options={[
          { value: "email", label: "Email" },
          { value: "dm", label: "DM" },
          { value: "followUp", label: "Follow-up" },
        ]}
      />
      {tab === "email" && (
        <label>
          Subject
          <input
            value={value.subject}
            onChange={(e) => {
              change({ ...value, subject: e.target.value });
              setStatus("");
            }}
          />
        </label>
      )}
      <label>
        Message
        <textarea
          rows={tab === "email" ? 8 : 4}
          value={value[tab] || ""}
          onChange={(e) => {
            change({ ...value, [tab]: e.target.value });
            setStatus("");
          }}
        />
      </label>
      <div className={s.bottom}>
        <p role="status">
          {status || "Review before copying. Nothing is sent automatically."}
        </p>
        <button
          className="btn small"
          onClick={async () => {
            try {
              await navigator.clipboard.writeText(
                (tab === "email" ? value.subject + "\n\n" : "") +
                  (value[tab] || ""),
              );
              logActivity("copy");
              setStatus("Copied.");
            } catch {
              setStatus("Select and copy the text above.");
            }
          }}
        >
          <Copy size={14} /> Copy{" "}
          {tab === "email" ? "email" : tab === "dm" ? "DM" : "follow-up"}
        </button>
      </div>
    </div>
  );
}
