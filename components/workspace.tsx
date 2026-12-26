"use client";
import { useEffect, useRef, useState } from "react";
import { useSearchParams } from "next/navigation";
import Image from "next/image";
import type { Session } from "@supabase/supabase-js";
import {
  House,
  Columns2,
  Eye,
  ArrowDownToLine,
  ArrowRight,
  ArrowUpRight,
  ChartNoAxesCombined,
  Check,
  ChevronRight,
  Compass,
  FileText,
  FolderHeart,
  Globe,
  LayoutGrid,
  Layers3 as Layers3Icon,
  LoaderCircle,
  LogOut,
  Menu,
  Plus,
  Search,
  Settings2,
  Store,
  Telescope,
  Target,
  ScanLine,
  ShieldCheck,
  Sparkles,
  X,
} from "lucide-react";
import { authReturn } from "@/lib/auth-return";
import { auditWebsite, websiteLabel } from "@/lib/website";
import { api, logActivity, browserDb, csvCell, downloadFile } from "@/lib/client";
import { demoAudits } from "@/lib/demo";
import { templateOutreach } from "@/lib/outreach";
import type {
  Account,
  AppConfig,
  Audit,
  Business,
  Outreach,
  Stage,
} from "@/lib/types";
import { STAGES } from "@/lib/types";
import FirstMatch from "./first-match";
import Reminders from "./reminders";
import { companyKey } from "@/lib/matches";
import { Overview, Research } from "./agency-hub";
import Brand, { Wordmark } from "./brand";
import AgencySettings from "./agency-settings";
import AuditQueue from "./audit-queue";
import {
  defaultProfile,
  type AgencyProfile,
  type DraftOptions,
  type AuditChanges,
} from "@/lib/types";
import { isFollowUpDue } from "@/lib/agency";
import Discovery from "./daily-discovery";
import { Daily, PipelineValue } from "./daily";
import { money, type DailyData } from "@/lib/daily";
import CompanyMatches, { type Results } from "./company-matches";
import Report from "./report";
import { PricingCards } from "./pricing";
import ChoiceGroup from "./choice-group";
import type { BillingInterval, PaidPlan } from "@/lib/plans";

type View =
  | "overview"
  | "matches"
  | "watch"
  | "compare"
  | "discover"
  | "prospects"
  | "pipeline"
  | "settings";
const emptyConfig: AppConfig = {
  auth: false,
  search: false,
  audits: false,
  ai: false,
  billing: false,
};
const demoKey = "foundry.sample.v1";
export default function Workspace() {
  const params = useSearchParams();
  const [view, setView] = useState<View>(
    [
      "overview",
      "matches",
      "compare",
      "watch",
      "discover",
      "prospects",
      "pipeline",
      "settings",
    ].includes(params.get("view") || "")
      ? (params.get("view") as View)
      : params.get("q")
        ? "discover"
        : "overview",
  );
  const [draftId, setDraftId] = useState<string | null>(null);
  const [firstResults, setFirstResults] = useState<Results>();
  const [profileReady, setProfileReady] = useState(false);
  const [setupFor, setSetupFor] = useState<string | null>(null);
  const [session, setSession] = useState<Session | null>(null),
    [loading, setLoading] = useState(true),
    [config, setConfig] = useState(emptyConfig),
    [audits, setAudits] = useState<Audit[]>([]),
    [account, setAccount] = useState<Account | null>(null);
  const [niche, setNiche] = useState("Plumber"),
    [city, setCity] = useState("Miami, Florida"),
    [businesses, setBusinesses] = useState<Business[]>([]),
    [searched, setSearched] = useState(false);
  const [busy, setBusy] = useState(""),
    [error, setError] = useState(""),
    [notice, setNotice] = useState(""),
    [selected, setSelected] = useState<string | null>(null),
    [query, setQuery] = useState(""),
    [stageFilter, setStageFilter] = useState("all"),
    [sort, setSort] = useState("score");
  const [direct, setDirect] = useState(true),
    [website, setWebsite] = useState(""),
    [businessName, setBusinessName] = useState(""),
    [profile, setProfile] = useState<AgencyProfile>(defaultProfile),
    [mobile, setMobile] = useState(false);
  const [billingInterval, setBillingInterval] = useState<BillingInterval>(
    params.get("interval") === "yearly" ? "yearly" : "monthly",
  );
  const navigationRef = useRef<HTMLElement>(null);
  const paymentReference = params.get("reference") || params.get("trxref");
  useEffect(() => {
    if (!mobile) return;
    const before = document.body.style.overflow;
    const previousFocus = document.activeElement as HTMLElement | null;
    document.body.style.overflow = "hidden";
    const focusables = () =>
      Array.from(
        navigationRef.current?.querySelectorAll<HTMLElement>(
          "a[href],button:not([disabled]),input,select",
        ) || [],
      ).filter((el) => el.getClientRects().length > 0);
    focusables()[0]?.focus();
    const close = (event: KeyboardEvent) => {
      if (event.key === "Escape") setMobile(false);
      if (event.key === "Tab") {
        const items = focusables(),
          first = items[0],
          last = items.at(-1);
        if (event.shiftKey && document.activeElement === first) {
          event.preventDefault();
          last?.focus();
        } else if (!event.shiftKey && document.activeElement === last) {
          event.preventDefault();
          first?.focus();
        }
      }
    };
    document.addEventListener("keydown", close);
    const desktop = matchMedia("(min-width: 851px)");
    const resize = () => {
      if (desktop.matches) setMobile(false);
    };
    desktop.addEventListener("change", resize);
    return () => {
      document.body.style.overflow = before;
      document.removeEventListener("keydown", close);
      desktop.removeEventListener("change", resize);
      previousFocus?.focus();
    };
  }, [mobile]);
  const demo = !session;
  const auditUsage = account?.usage.find((u) => u.action === "audit");
  const remaining = auditUsage
    ? Math.max(0, auditUsage.allowance - auditUsage.used)
    : Infinity;
  const exhausted = remaining === 0;
  const free = account?.plan === "free";
  const searchPaused = free ? exhausted : account?.usage.some(
    (u) => u.action === "search" && u.used >= u.allowance,
  ) ?? false;
  const nextBatch = businesses
    .filter((b) => !audits.some((a) => a.business.placeId === b.placeId))
    .slice(0, Math.min(3, remaining));
  const [daily, setDaily] = useState<DailyData>({ events: [], inbox: [] });
  const [dailyError, setDailyError] = useState("");
  const [tick, setTick] = useState(0);
  const reloadDaily = () => setTick((n) => n + 1);
  useEffect(() => {
    if (loading || demo || selected) return;
    let active = true;
    function refresh() {
      if (document.hidden) return;
      api<DailyData>("/api/daily")
        .then((d) => {
          if (active) {
            setDaily(d);
            setDailyError("");
          }
        })
        .catch(() => {
          if (active)
            setDailyError("Activity and lead inbox could not refresh.");
        });
    }
    refresh();
    function sync() {
      refresh();
      if (!document.hidden) void refreshAccount();
    }
    const timer = setInterval(sync, 120000);
    document.addEventListener("visibilitychange", sync);
    return () => {
      active = false;
      clearInterval(timer);
      document.removeEventListener("visibilitychange", sync);
    };
  }, [session?.user.id, loading, selected, view, tick]);
  const agency = profile.name;
  const due = audits
    .filter((a) => isFollowUpDue(a))
    .sort((a, b) => (a.followUpDate || "").localeCompare(b.followUpDate || ""));
  const selectedAudit = audits.find((a) => a.id === selected);
  useEffect(() => {
    if (!session || !paymentReference || params.get("checkout") !== "return")
      return;
    let active = true;
    setNotice("Checking your payment with Paystack…");
    api("/api/billing", { action: "verify", reference: paymentReference })
      .then(() => api<Account>("/api/account"))
      .then((value) => {
        if (active) {
          setAccount(value);
          setNotice("Payment verified. Your subscription is ready.");
        }
      })
      .catch((error) => {
        if (active) {
          setNotice("");
          setError(error.message);
        }
      });
    return () => {
      active = false;
    };
  }, [session?.user.id, paymentReference, params]);
  useEffect(() => {
    const q = params.get("q");
    if (q) {
      const parts = q.split(/·|\s+in\s+/i);
      setNiche(parts[0]?.trim() || "Plumber");
      if (parts[1]) setCity(parts[1].trim());
    }
    fetch("/api/config")
      .then((r) => r.json())
      .then(setConfig)
      .catch(() =>
        setError("Could not check service availability. Please refresh."),
      );
  }, [params]);
  useEffect(() => {
    const url = new URL(window.location.href);
    const result = authReturn(url);
    // A session failure must never be interpreted as permission to show a demo.
    const preview = !result.callback && url.searchParams.get("sample") === "1";
    const login = (issue?: string) => {
      const next = url.searchParams.get("view");
      const back = next === "pipeline" || next === "matches" ? "?next=" + next : "";
      location.replace(issue ? "/login?issue=" + issue : "/login" + back);
    };
    if (result.error) {
      login(result.error);
      return;
    }
    const db = browserDb();
    if (!db) {
      if (result.callback) login("session");
      else setLoading(false);
      return;
    }
    let active = true;
    let unsubscribe: (() => void) | undefined;
    async function restore() {
      if (!db) return;
      const init = await db.auth.initialize();
      if (!active) return;
      if (init.error) return login(result.callback ? "callback" : "session");
      const { data, error } = await db.auth.getSession();
      if (!active) return;
      if (error) return login("session");
      if (!data.session && !preview)
        return login(result.callback ? "callback" : undefined);
      if (data.session && result.callback) {
        window.history.replaceState(window.history.state, "", "/dashboard");
      }
      setSession(data.session);
      setLoading(false);
      const { data: listener } = db.auth.onAuthStateChange((event, next) => {
        if (!active) return;
        if (next) setSession(next);
        else if (event === "SIGNED_OUT" || !preview) {
          setLoading(true);
          login();
        }
      });
      unsubscribe = () => listener.subscription.unsubscribe();
    }
    void restore().catch(() => { if (active) login("session"); });
    return () => { active = false; unsubscribe?.(); };
  }, []);

  useEffect(() => {
    if (loading) return;
    let active = true;
    setSelected(null);
    setBusinesses([]);
    setSearched(false);
    setDailyError("");
    setDaily({ events: [], inbox: [] });
    setAccount(null);
    setProfile(defaultProfile);
    setProfileReady(false);
    setFirstResults(undefined);
    setDraftId(null);
    setSetupFor(null);
    setError("");
    if (session) {
      logActivity("visit");
      setAudits([]);
      api<{ profile: AgencyProfile; configured: boolean }>("/api/profile")
        .then((r) => {
          if (!active) return;
          setProfile(r.profile);
          setProfileReady(true);
          if (r.profile.market && !params.get("q")) setCity(r.profile.market);
          if (r.profile.industry && !params.get("q"))
            setNiche(r.profile.industry);
          if (!r.configured) {
            try {
              if (localStorage.getItem("foundry.skip." + session.user.id))
                return;
            } catch {}
            setSetupFor(session.user.id);
          }
        })
        .catch(() => {
          if (active)
            setError("Unable to load your agency profile. Please refresh.");
        });
      Promise.all([
        api<{ audits: Audit[] }>("/api/audits"),
        api<Account>("/api/account"),
      ])
        .then(([a, b]) => {
          if (active) {
            setAudits(a.audits);
            setAccount(b);
          }
        })
        .catch((e) => {
          if (active) setError(e.message);
        });
    } else {
      try {
        const branding = JSON.parse(
          localStorage.getItem("foundry.sample.profile") || "null",
        );
        if (branding?.name) setProfile(branding);
        const saved = JSON.parse(localStorage.getItem(demoKey) || "null");
        setAudits(
          Array.isArray(saved) &&
            saved.every((a) => a.demo && a.id?.startsWith("sample-"))
            ? saved.map((item: Audit) => {
                const fixture = demoAudits().find((row) => row.id === item.id);
                return fixture
                  ? {
                      ...item,
                      metrics: { ...fixture.metrics, ...item.metrics },
                      history: item.history ?? fixture.history,
                    }
                  : item;
              })
            : demoAudits(),
        );
      } catch {
        setAudits(demoAudits());
      }
    }
    return () => {
      active = false;
    };
  }, [session?.user.id, loading]);
  useEffect(() => {
    if (!session) return;
    try {
      const pending = JSON.parse(
        localStorage.getItem("foundry.first-website") || "null",
      );
      if (pending?.website && Date.now() - pending.createdAt < 86400000) {
        setWebsite(websiteLabel(pending.website));
        setBusinessName(pending.name || "");
        setDirect(true);
        setView("discover");
        localStorage.removeItem("foundry.first-website");
      }
    } catch {}
  }, [session?.user.id]);
  async function refreshAccount() {
    if (!demo)
      try {
        setAccount(await api<Account>("/api/account"));
      } catch {}
  }
  function saveAudits(next: Audit[]) {
    setAudits(next);
    if (demo)
      try {
        localStorage.setItem(demoKey, JSON.stringify(next));
      } catch {
        setNotice("Sample changes could not be stored in this browser.");
      }
  }
  async function perform(key: string, fn: () => Promise<void>) {
    if (busy) return;
    setBusy(key);
    setError("");
    setNotice("");
    try {
      await fn();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Something went wrong.");
    } finally {
      setBusy("");
      await refreshAccount();
    }
  }
  async function search(e: React.FormEvent) {
    e.preventDefault();
    await perform("search", async () => {
      if (demo) {
        setNotice(
          "This is a sample workspace. Sign in to search real businesses.",
        );
        return;
      }
      const result = await api<{ businesses: Business[] }>("/api/search", {
        niche,
        city,
      });
      setBusinesses(result.businesses);
      setSearched(true);
    });
  }
  async function scan(b: Business) {
    const { audit } = await api<{ audit: Audit }>("/api/audits", b);
    setAudits((current) => [audit, ...current]);
    return audit;
  }
  async function auditBusiness(b: Business) {
    await perform(`audit:${b.placeId || b.website}`, async () => {
      if (demo) {
        setNotice(
          "Sign in to audit a real website. Sample reports are available below.",
        );
        return;
      }
      const a = await scan(b);
      setSelected(a.id);
      setDirect(false);
    });
  }
  async function batch() {
    await perform("batch", async () => {
      const list = nextBatch;
      let finished = 0;
      for (const b of list) {
        setNotice(
          `Auditing ${finished + 1} of ${list.length}: ${b.name}. Each audit can take up to 45 seconds.`,
        );
        await scan(b);
        finished++;
      }
      setNotice(
        `${finished} audits saved. Open Saved prospects to review them.`,
      );
    });
  }
  async function update(id: string, input: AuditChanges) {
    let changes: AuditChanges & Pick<Audit, "won_at"> = { ...input };
    if (!demo) {
      const result = await api<Pick<Audit, "won" | "won_at">>(
        `/api/audits/${id}`,
        changes,
        "PATCH",
      );
      changes = { ...changes, won: result.won, won_at: result.won_at };
    } else {
      if (changes.stage && changes.stage !== "Closed") changes.won = false;
      if (changes.won !== undefined)
        changes.won_at = changes.won ? new Date().toISOString() : null;
      const kind =
        changes.stage ||
        (changes.won
          ? "Deal won"
          : changes.replied
            ? "Reply received"
            : changes.meeting
              ? "Meeting booked"
              : changes.outreach
                ? "Draft saved"
                : changes.followUpDate
                  ? "Follow-up scheduled"
                  : "");
      if (kind)
        setDaily((d) => ({
          ...d,
          events: [
            { at: new Date().toISOString(), kind, audit_id: id },
            ...d.events,
          ],
        }));
    }
    const next = audits.map((a) => (a.id === id ? { ...a, ...changes } : a));
    saveAudits(next);
  }
  async function remove(id: string) {
    if (!demo) await api(`/api/audits/${id}`, undefined, "DELETE");
    saveAudits(audits.filter((a) => a.id !== id));
  }
  async function draft(audit: Audit, options?: DraftOptions) {
    const outreach = demo
      ? templateOutreach(audit, agency, options || profile)
      : (
          await api<{ outreach: Outreach }>("/api/outreach", {
            auditId: audit.id,
            agency,
            ...(options || { service: profile.service, tone: profile.tone }),
          })
        ).outreach;
    const attach = (rows: Audit[]) => rows.map((a) => (a.id === audit.id ? { ...a, outreach } : a));
    if (demo) saveAudits(attach(audits));
    else setAudits(attach);
    await refreshAccount();
    return outreach;
  }
  async function billing(
    action: "checkout" | "portal",
    plan?: PaidPlan,
    currency: "NGN" | "USD" = "USD",
  ) {
    await perform("billing", async () => {
      const result = await api<{ url: string }>("/api/billing", {
        action,
        plan,
        interval: billingInterval,
        currency,
      });
      if (result.url) location.assign(result.url);
    });
  }
  function exportCsv() {
    const rows = [
      [
        "Business",
        "Website",
        "Public emails",
        "Public phones",
        "Social profiles",
        "Opportunity score",
        "Evidence coverage",
        "Stage",
        "Deal value",
        "Currency",
        "Won",
        "Replied",
        "Meeting booked",
        "Audited at",
        "Follow-up date",
        "Sample",
      ],
      ...filtered.map((a) => [
        a.business.name,
        a.business.website,
        a.metrics.emails?.join("; ") || "",
        a.metrics.phones?.join("; ") || "",
        a.metrics.socialLinks.join("; "),
        a.scoring.score,
        a.scoring.coverage,
        a.stage,
        a.deal_amount ?? "",
        a.currency || "USD",
        a.won ? "Yes" : "No",
        a.replied ? "Yes" : "No",
        a.meeting ? "Yes" : "No",
        a.createdAt,
        a.followUpDate || "",
        a.demo ? "Yes" : "No",
      ]),
    ];
    downloadFile(
      "foundry-prospects.csv",
      rows.map((r) => r.map(csvCell).join(",")).join("\r\n"),
      "text/csv;charset=utf-8",
    );
  }
  const filtered = audits
    .filter(
      (a) =>
        a.business.name.toLowerCase().includes(query.toLowerCase()) &&
        (stageFilter === "all" || a.stage === stageFilter),
    )
    .sort((a, b) =>
      sort === "recent"
        ? b.createdAt.localeCompare(a.createdAt)
        : (b.scoring.score ?? -1) - (a.scoring.score ?? -1),
    );
  const qualified = audits.filter(
    (a) => (a.scoring.score ?? 0) >= 60 && a.scoring.coverage >= 65,
  ).length;
  const avg = audits.length
    ? Math.round(
        audits.reduce((n, a) => n + a.scoring.coverage, 0) / audits.length,
      )
    : 0;
  function toggleWatch(a: Audit) {
    void perform("watch", async () => {
      const enabled = !a.watchNext;
      if (demo && enabled && audits.filter((a) => a.watchNext).length >= 3)
        throw new Error("Stop watching a site before adding another.");
      const next = demo
        ? enabled
          ? new Date(Date.now() + 604800000).toISOString()
          : null
        : (
            await api<{ next: string | null }>("/api/watch", {
              id: a.id,
              enabled,
            })
          ).next;
      saveAudits(
        audits.map((row) =>
          row.id === a.id
            ? { ...row, watchNext: next, watchFailed: false }
            : row,
        ),
      );
      setNotice(
        demo
          ? "Sample only. No real checks are scheduled."
          : enabled
            ? "Weekly monitoring enabled. Changes will appear in Watchlist."
            : "Monitoring stopped. Previous checks are still available.",
      );
    });
  }
  function startAudit() {
    nav("discover");
    setDirect(true);
    setTimeout(() => document.getElementById("direct-website")?.focus(), 0);
  }
  function nav(next: View) {
    window.scrollTo(0, 0);
    if (next === "discover") setDirect(true);
    if (next !== "matches") setFirstResults(undefined);
    setView(next);
    setMobile(false);
    setNotice("");
    setError("");
  }
  const navs = [
    { key: "overview" as View, label: "Daily", icon: House },
    { key: "matches" as View, label: "Company matches", icon: Target },
    {
      key: "discover" as View,
      label: config.search ? "Discover" : "Website audits",
      icon: config.search ? Compass : ScanLine,
    },
    { key: "prospects" as View, label: "Saved prospects", icon: FolderHeart },
    { key: "pipeline" as View, label: "Pipeline", icon: LayoutGrid },
    { key: "compare" as View, label: "Compare sites", icon: Columns2 },
    { key: "watch" as View, label: "Watchlist", icon: Eye },
    { key: "settings" as View, label: "Settings", icon: Settings2 },
  ];
  const needsSetup = !!session && setupFor === session.user.id && view === "overview"
    && !audits.length && !paymentReference && !searchPaused;
  const waitingForProfile = session && view === "overview" && !error && (!profileReady || !account);
  if (loading) return <main className="loading-page" role="status">Opening your workspace…</main>;
  return (
    <div className="workspace">
      <a className="skip-link" href="#main">
        Skip to content
      </a>
      {mobile && (
        <button
          className="nav-backdrop"
          aria-label="Close navigation overlay"
          onClick={() => setMobile(false)}
        />
      )}
      <aside
        ref={navigationRef}
        id="workspace-navigation"
        role={mobile ? "dialog" : undefined}
        aria-modal={mobile ? true : undefined}
        aria-label="Workspace navigation"
        className={`sidebar ${mobile ? "is-open" : ""}`}
      >
        <div className="sidebar-brand">
          <Brand />
          <button
            className="icon-btn mobile-only"
            aria-label="Close navigation"
            onClick={() => setMobile(false)}
          >
            <X size={18} />
          </button>
        </div>
        <div className="workspace-label">
          <span className="workspace-avatar">
            <Layers3Icon />
          </span>
          <div>
            <strong>
              {demo
                ? "Sample workspace"
                : agency === "Your agency"
                  ? "Your workspace"
                  : agency}
            </strong>
            <span>Local lead intelligence</span>
          </div>
        </div>
        <div className="nav-label">WORKSPACE</div>
        <nav className="side-nav" aria-label="Main navigation">
          {navs.map((n) => (
            <button
              key={n.key}
              className={view === n.key ? "active" : ""}
              aria-current={view === n.key ? "page" : undefined}
              onClick={() => nav(n.key)}
            >
              <n.icon size={18} />
              {n.label}
              {n.key === "watch" && audits.some((a) => a.watchNext) && (
                <span className="nav-count">
                  {audits.filter((a) => a.watchNext).length}
                </span>
              )}
              {n.key === "prospects" && (
                <span className="nav-count">{audits.length}</span>
              )}
            </button>
          ))}
          {!demo && account?.isFounder && (
            <button onClick={() => location.assign("/founder")}>
              <ShieldCheck size={18} /> Founder dashboard
            </button>
          )}
        </nav>
        <div className="sidebar-bottom">
          <div className="sidebar-tip">
            <Image
              className="sidebar-photo"
              src="/images/neighborhood-cafe.webp"
              alt=""
              width={400}
              height={160}
              sizes="240px"
            />
            <span className="sidebar-tip-icon">
              <Telescope size={19} />
            </span>
            <strong>A sharper first conversation.</strong>
            <p>
              Lead with a finding. Back it with evidence. Make the next step
              easy.
            </p>
            <button
              onClick={() => {
                nav("discover");
                setDirect(true);
              }}
            >
              Audit a website <ScanLine size={15} />
            </button>
          </div>
          <div className="account-row">
            <span className="avatar">
              {session?.user.email?.[0]?.toUpperCase() || (
                <Image
                  src="/icon.svg"
                  alt=""
                  width={34}
                  height={34}
                  unoptimized
                />
              )}
            </span>
            <div>
              <strong>
                {session?.user.email?.split("@")[0] || "Explore Foundry"}
              </strong>
              <small>
                {demo ? "Sample mode" : `${account?.plan || "free"} workspace`}
              </small>
            </div>
            {session ? (
              <button
                className="icon-btn"
                title="Sign out"
                aria-label="Sign out"
                onClick={() =>
                  perform("signout", async () => {
                    const { error } = await browserDb()!.auth.signOut();
                    if (error) throw error;
                  })
                }
              >
                <LogOut size={16} />
              </button>
            ) : (
              <a href="/login" aria-label="Sign in">
                <ArrowUpRight size={17} />
              </a>
            )}
          </div>
        </div>
      </aside>
      <div className="workspace-main" inert={mobile ? true : undefined}>
        <header className="topbar">
          <div className="breadcrumb">
            <button
              className="icon-btn mobile-only"
              aria-label="Open navigation"
              aria-expanded={mobile}
              aria-controls="workspace-navigation"
              onClick={() => setMobile(true)}
            >
              <Menu size={20} />
            </button>
            <span>Workspace</span>
            <ChevronRight size={13} />
            <strong>{navs.find((n) => n.key === view)?.label}</strong>
          </div>
          <div className="top-actions">
            <span className="environment-dot" />
            {demo ? "Sample data" : "Live workspace"}
            {demo && (
              <a href="/login" className="btn small">
                Sign in
              </a>
            )}
          </div>
        </header>
        <main id="main" className="main-content">
              {demo && (
                <div className="demo-banner">
                  <span>
                    <Sparkles size={15} />
                    <strong>Take a look around.</strong> These businesses and
                    measurements are fictional. Changes stay in this browser.
                  </span>
                  <a href="/login?mode=signup">Run your first free audit</a>
                </div>
              )}
              {error && (
                <div className="error global-message" role="alert">
                  {error}
                  <button
                    className="icon-btn"
                    aria-label="Dismiss error"
                    onClick={() => setError("")}
                  >
                    <X size={16} />
                  </button>
                </div>
              )}
              {notice && (
                <div className="notice global-message" role="status">
                  {notice}
                </div>
              )}
              {waitingForProfile && <p role="status">Opening your workspace…</p>}
              {session && needsSetup && !waitingForProfile && account && (
                  <FirstMatch
                    key={session.user.id}
                    profile={profile}
                    exclude={[...new Set(daily.inbox.map(companyKey))]}
                    onFound={(p, result) => {
                      setProfile(p);
                      setCity(p.market || "");
                      setNiche(p.industry || "Plumber");
                      setSetupFor(null);
                      setFirstResults(result);
                      nav("matches");
                      void refreshAccount();
                    }}
                    skip={() => {
                      try {
                        localStorage.setItem(
                          "foundry.skip." + session.user.id,
                          "1",
                        );
                      } catch {}
                      setSetupFor(null);
                    }}
                  />
                )}
              {dailyError && (
                <div className="error" role="alert">
                  {dailyError}{" "}
                  <button className="text-link" onClick={reloadDaily}>
                    Retry
                  </button>
                </div>
              )}
              {free && auditUsage && (view === "matches" || view === "discover" || view === "watch" ||
                (view === "overview" && (exhausted || config.search))) && (
                <aside className="automation-usage" role="status">
                  <div>
                    <strong>{exhausted ? "You’ve used all 5 free credits" :
                      `${remaining} of 5 free credits left this month`}</strong>
                    <p>{exhausted
                      ? "New searches and audits pause until the first of next month (UTC). Your saved reports are still available."
                      : "Each business search or website check uses one credit, including weekly checks. Resets on the first of each month (UTC)."}</p>
                  </div>
                  <button className="btn small" onClick={() => {
                    nav("settings");
                    requestAnimationFrame(() => document.getElementById("plans")?.scrollIntoView());
                  }}>
                    {config.billing ? "Upgrade" : "View plans"} <ArrowRight size={15} />
                  </button>
                </aside>
              )}
              {view === "matches" && (demo || (profileReady && account) ? (
                <CompanyMatches
                  key={session?.user.id || "sample"}
                  user={session?.user.id}
                  initial={firstResults}
                  profile={profile}
                  audits={audits}
                  inbox={daily.inbox}
                  busy={busy}
                  exhausted={exhausted}
                  searchPaused={searchPaused}
                  perform={perform}
                  saveProfile={async (next) => {
                    if (demo) {
                      localStorage.setItem("foundry.sample.profile",JSON.stringify(next));
                    } else {
                      await api("/api/profile",next,"PUT");
                    }
                    setProfile(next);
                    setNiche(next.industry || "Plumber");
                    setCity(next.market || "");
                    setSetupFor(null);
                  }}
                  openDraft={async (business,existing) => {
                    const a = existing ?? await scan(business);
                    if (!a.outreach) {
                      try {
                        await draft(a, {service:profile.service,tone:profile.tone});
                      } catch (error) {
                        if(!existing) setNotice("Audit saved. You can retry the draft without another audit.");
                        throw error;
                      }
                    }
                    setDraftId(a.id);
                    setSelected(a.id);
                  }}
                  saveLead={async (website) => {
                    const {business}=await api<{business:Business}>("/api/matches/save",{website});
                    setDaily(d=>({...d,inbox:[business,...d.inbox.filter(b=>b.website!==website)]}));
                    setNotice(business.name+" saved to your lead inbox.");
                  }}
                  importLeads={() => nav("discover")}
                />
              ) : !error && <p role="status">Loading your preferences…</p>)}
              {view === "overview" && !waitingForProfile && !needsSetup && (
                <Overview
                  profile={profile}
                  demo={demo}
                  audits={audits}
                  open={setSelected}
                  start={startAudit}
                  navigate={nav}
                >
                  <Daily
                    key={session?.user.id || "demo"}
                    user={session?.user.id || "demo"}
                    data={daily}
                    profile={profile}
                    audits={audits}
                    open={setSelected}
                    settings={() => nav("settings")}
                    start={startAudit}
                    pick={(b) => {
                      setBusinessName(b.name);
                      setWebsite(websiteLabel(b.website || ""));
                      startAudit();
                    }}
                  />
                  {session &&
                    config.search &&
                    profile.industry &&
                    profile.market && (
                      <Discovery
                        key={session.user.id}
                        user={session.user.id}
                        city={profile.market}
                        niche={profile.industry}
                        audits={audits}
                        busy={!!busy || exhausted}
                        exhausted={searchPaused}
                        onUsage={refreshAccount}
                        onAudit={auditBusiness}
                      />
                    )}
                </Overview>
              )}
              {(view === "compare" || view === "watch") && (
                <Research
                  key={view}
                  demo={demo}
                  audits={audits}
                  open={setSelected}
                  start={startAudit}
                  watchMode={view === "watch"}
                  exhausted={exhausted}
                  toggle={toggleWatch}
                  busy={Boolean(busy)}
                />
              )}
              {(view === "discover" || view === "pipeline") &&
                due.length > 0 && (
                  <section className="followup-card">
                    <div className="section-heading">
                      <div>
                        <span className="eyebrow">
                          KEEP THE CONVERSATION MOVING
                        </span>
                        <h2>
                          {due.length} follow-up{due.length === 1 ? "" : "s"}{" "}
                          due
                        </h2>
                        <p>
                          Today and overdue. Open a prospect to review your
                          notes and draft.
                        </p>
                      </div>
                    </div>
                    <div className="followup-list">
                      {due.map((a) => (
                        <button
                          key={a.id}
                          className="followup-row"
                          onClick={() => setSelected(a.id)}
                        >
                          <span>
                            <strong>{a.business.name}</strong>
                            <small>
                              {a.followUpDate} · {a.stage}
                            </small>
                          </span>
                          <ScanLine size={16} />
                        </button>
                      ))}
                    </div>
                  </section>
                )}
              {view === "discover" && (
                <>
                  <div className="page-heading discovery-heading">
                    <div>
                      <span className="eyebrow">
                        GOOD RESEARCH. BETTER CONVERSATIONS.
                      </span>
                      <h1>
                        A fresh look at <em>opportunity.</em>
                      </h1>
                      <p>Check a website or import a list of prospects.</p>
                    </div>
                    <button className="btn" onClick={() => setDirect(!direct)}>
                      <Plus size={16} />
                      Audit a website
                    </button>
                  </div>
                  <div
                    className="workspace-wayfinding"
                    aria-label="Research workflow"
                  >
                    <span className="current">
                      <Compass size={17} />
                      Find a business
                    </span>
                    <i />
                    <span>
                      <ShieldCheck size={17} />
                      Review the evidence
                    </span>
                    <i />
                    <span>
                      <FileText size={17} />
                      Start a conversation
                    </span>
                  </div>
                  {direct && (
                    <section className="direct-card">
                      <div className="section-heading">
                        <div>
                          <h2>Already have a business in mind?</h2>
                          <p>
                            Just enter the domain. We’ll check HTTPS automatically.
                            Review comparisons require a business search.
                          </p>
                        </div>
                        <button
                          className="icon-btn"
                          aria-label="Close website audit form"
                          onClick={() => setDirect(false)}
                        >
                          <X size={18} />
                        </button>
                      </div>
                      <form
                        className="discovery-form"
                        onSubmit={(e) => {
                          e.preventDefault();
                          const url = auditWebsite(website);
                          if (!url) {
                            setError("Enter a public domain like example.com.");
                            return;
                          }
                          const name = businessName.trim() || url.hostname.replace(/^www\./, "");
                          if (demo) {
                            try {
                              localStorage.setItem(
                                "foundry.first-website",
                                JSON.stringify({
                                  name,
                                  website: url.href,
                                  createdAt: Date.now(),
                                }),
                              );
                            } catch {}
                            location.assign("/login?mode=signup");
                            return;
                          }
                          auditBusiness({ name, website: url.href });
                        }}
                      >
                        <label>
                          Business name
                          <input
                            minLength={2}
                            maxLength={180}
                            placeholder="Optional — we can use the domain"
                            value={businessName}
                            onChange={(e) => setBusinessName(e.target.value)}
                          />
                        </label>
                        <label>
                          Website domain
                          <input
                            id="direct-website"
                            name="website"
                            type="text"
                            inputMode="url"
                            autoCapitalize="none"
                            autoCorrect="off"
                            spellCheck={false}
                            maxLength={2048}
                            required
                            placeholder="example.com"
                            value={website}
                            onChange={(e) => setWebsite(e.target.value)}
                          />
                        </label>
                        <button
                          className="btn primary"
                          disabled={Boolean(busy) || exhausted}
                        >
                          {busy.startsWith("audit:") ? (
                            <LoaderCircle size={16} className="spin" />
                          ) : (
                            <ScanLine size={16} />
                          )}
                          {demo ? "Start free audit" : "Run audit"}
                        </button>
                      </form>
                    </section>
                  )}
                  <AuditQueue
                    remaining={remaining}
                    onUsage={refreshAccount}
                    key={session?.user.id || "sample"}
                    demo={demo}
                    showForm={true}
                    inbox={daily.inbox}
                    reload={reloadDaily}
                    onAudits={(rows) => {
                      setAudits(rows);
                      reloadDaily();
                      void refreshAccount();
                    }}
                    onOpen={setSelected}
                  />
                  {config.search && (
                    <section className="search-card">
                      <div className="section-heading">
                        <div>
                          <h2>Where should we look?</h2>
                          <p>
                            Choose a business type and a location. Start with
                            one focused market.
                          </p>
                        </div>
                        <span className="soft-icon">
                          <Search size={22} />
                        </span>
                      </div>
                      <form className="discovery-form" onSubmit={search}>
                        <label>
                          Business type
                          <div className="input-icon">
                            <Compass size={16} />
                            <input
                              value={niche}
                              onChange={(e) => setNiche(e.target.value)}
                              required
                              minLength={2}
                              maxLength={100}
                              placeholder="e.g. Plumbers"
                            />
                          </div>
                        </label>
                        <label>
                          City or area
                          <div className="input-icon">
                            <Globe size={16} />
                            <input
                              value={city}
                              onChange={(e) => setCity(e.target.value)}
                              required
                              minLength={2}
                              maxLength={150}
                              placeholder="e.g. Miami, Florida"
                            />
                          </div>
                        </label>
                        <button
                          className="btn primary"
                          disabled={Boolean(busy) || !config.search || searchPaused}
                        >
                          {busy === "search" ? (
                            <LoaderCircle className="spin" size={16} />
                          ) : (
                            <Search size={16} />
                          )}
                          Find businesses
                        </button>
                      </form>
                      <div className="suggestions">
                        <span>Try a market</span>
                        {[
                          ["Med spa", "Austin, Texas"],
                          ["Plumber", "Miami, Florida"],
                          ["Dentist", "Denver, Colorado"],
                        ].map(([n, c]) => (
                          <button
                            key={n}
                            onClick={() => {
                              setNiche(n);
                              setCity(c);
                            }}
                          >
                            {n} <span>· {c.split(",")[0]}</span>
                          </button>
                        ))}
                      </div>
                    </section>
                  )}
                  <div className="stat-grid">
                    <Stat
                      label="Saved prospects"
                      value={audits.length}
                      icon={<FolderHeart size={17} />}
                      note={
                        demo
                          ? "A preview of your prospect list"
                          : "Your research, in one place"
                      }
                    />
                    <Stat
                      label="High-opportunity leads"
                      value={qualified}
                      icon={<ChartNoAxesCombined size={17} />}
                      note="Score ≥60 with ≥65% coverage"
                    />
                    <Stat
                      label="Average evidence coverage"
                      value={`${avg}%`}
                      icon={<ShieldCheck size={17} />}
                      note="Measured inputs behind the score"
                    />
                  </div>
                  {searched ? (
                    <section className="results-section">
                      <div className="section-heading">
                        <div>
                          <h2>
                            Businesses to investigate{" "}
                            <span className="count-pill">
                              {businesses.length}
                            </span>
                          </h2>
                          <p>
                            Search results are starting points. Run an audit to
                            rank the opportunity.
                          </p>
                        </div>
                        {nextBatch.length > 0 && (
                          <button
                            className="btn"
                            disabled={Boolean(busy)}
                            onClick={batch}
                          >
                            {busy === "batch" ? (
                              <LoaderCircle size={15} className="spin" />
                            ) : (
                              <Sparkles size={15} />
                            )}
                            Audit next {nextBatch.length}
                          </button>
                        )}
                      </div>
                      {businesses.length === 0 ? (
                        <div className="empty-state">
                          <Search size={28} />
                          <h3>No businesses returned.</h3>
                          <p>
                            Try a broader city or a different business type.
                          </p>
                        </div>
                      ) : (
                        <div className="business-grid">
                          {businesses.map((b) => {
                            const existing = audits.find(
                              (a) => a.business.placeId === b.placeId,
                            );
                            return (
                              <article
                                className="business-card"
                                key={b.placeId}
                              >
                                <span className="business-initial">
                                  <Store size={20} />
                                </span>
                                <h3>{b.name}</h3>
                                <p>{b.address}</p>
                                <div className="business-facts">
                                  <span>{b.rating ?? "—"} rating</span>
                                  <span>{b.reviewCount ?? "—"} reviews</span>
                                </div>
                                <div className="business-site">
                                  {b.website
                                    ? new URL(b.website).hostname
                                    : "No website listed"}
                                </div>
                                <div className="button-row spread">
                                  {b.mapsUrl && (
                                    <a
                                      href={b.mapsUrl}
                                      target="_blank"
                                      rel="noopener noreferrer"
                                      className="text-link"
                                    >
                                      Google Maps <ArrowUpRight size={12} />
                                    </a>
                                  )}
                                  <button
                                    className="btn small"
                                    disabled={Boolean(busy) || (exhausted && !existing)}
                                    onClick={() =>
                                      existing
                                        ? setSelected(existing.id)
                                        : auditBusiness(b)
                                    }
                                  >
                                    {busy === `audit:${b.placeId}` ? (
                                      <LoaderCircle
                                        size={14}
                                        className="spin"
                                      />
                                    ) : existing ? (
                                      <Check size={14} />
                                    ) : (
                                      <ArrowRight size={14} />
                                    )}{" "}
                                    {existing ? "View audit" : "Run audit"}
                                  </button>
                                </div>
                                {b.attribution?.map((a) => (
                                  <small key={a}>{a}</small>
                                ))}
                              </article>
                            );
                          })}
                        </div>
                      )}
                      <div className="attribution">
                        Business listings and review data:{" "}
                        <strong>Google Maps</strong> · Review comparisons use
                        only this returned sample.
                      </div>
                    </section>
                  ) : (
                    <section>
                      <div className="section-heading">
                        <div>
                          <h2>
                            {demo
                              ? "A look at the opportunities"
                              : "Recent opportunities"}
                          </h2>
                          <p>
                            {demo
                              ? "Open a sample audit to see what an evidence-led pitch looks like."
                              : "Your saved audits, ranked by measurable opportunity."}
                          </p>
                        </div>
                        <button
                          className="text-link"
                          onClick={() => setView("prospects")}
                        >
                          View all prospects
                        </button>
                      </div>
                      <AuditTable
                        audits={filtered.slice(0, 5)}
                        onOpen={setSelected}
                      />
                    </section>
                  )}
                  <div className="bottom-note">
                    <ShieldCheck size={15} />
                    <p>
                      Research signals, not buying intent. Every report
                      separates measurements, heuristics, and unknowns.
                    </p>
                  </div>
                </>
              )}
              {view === "prospects" && (
                <>
                  <div className="page-heading">
                    <div>
                      <span className="eyebrow">
                        YOUR RESEARCH, READY TO USE
                      </span>
                      <h1>
                        Saved prospects<span>.</span>
                      </h1>
                      <p>
                        A clear reason to reach out, with the evidence attached.
                      </p>
                    </div>
                    <button
                      className="btn"
                      onClick={exportCsv}
                      disabled={!filtered.length}
                    >
                      <ArrowDownToLine size={16} />
                      Export CSV
                    </button>
                  </div>
                  <div className="table-filters">
                    <div className="input-icon filter-search">
                      <Search size={16} />
                      <input
                        aria-label="Search saved prospects"
                        placeholder="Search businesses…"
                        value={query}
                        onChange={(e) => setQuery(e.target.value)}
                      />
                    </div>
                    <ChoiceGroup
                      className="prospect-sort"
                      label="Sort prospects"
                      value={sort}
                      onChange={setSort}
                      options={[
                        { value: "score", label: "Top opportunity" },
                        { value: "recent", label: "Most recent" },
                      ]}
                    />
                    <ChoiceGroup
                      className="prospect-stages"
                      label="Filter by stage"
                      variant="chips"
                      value={stageFilter}
                      onChange={setStageFilter}
                      options={[
                        { value: "all", label: "All stages" },
                        ...STAGES.map((stage) => ({
                          value: stage,
                          label: stage,
                        })),
                      ]}
                    />
                  </div>
                  <AuditTable audits={filtered} onOpen={setSelected} />
                </>
              )}
              {view === "pipeline" && (
                <>
                  <div className="page-heading">
                    <div>
                      <span className="eyebrow">
                        FROM FIRST FINDING TO FIRST CLIENT
                      </span>
                      <h1>
                        Keep the conversation moving<span>.</span>
                      </h1>
                      <p>
                        Open a prospect to update its stage or add a private
                        note.
                      </p>
                    </div>
                    <button className="btn" onClick={() => setView("discover")}>
                      <Plus size={15} />
                      Find prospects
                    </button>
                  </div>
                  <PipelineValue audits={audits} />
                  <div className="pipeline">
                    {STAGES.map((stage) => (
                      <section className="pipeline-column" key={stage}>
                        <h2>
                          <span
                            className={`stage-dot stage-${STAGES.indexOf(stage)}`}
                          />
                          {stage}
                          <span>
                            {audits.filter((a) => a.stage === stage).length}
                          </span>
                        </h2>
                        {audits
                          .filter((a) => a.stage === stage)
                          .map((a) => (
                            <button
                              className="pipeline-card"
                              key={a.id}
                              onClick={() => setSelected(a.id)}
                            >
                              <div className="button-row spread">
                                <span className="business-initial">
                                  <Store size={20} />
                                </span>
                                <Score value={a.scoring.score} />
                              </div>
                              <h3>{a.business.name}</h3>
                              {a.deal_amount != null && (
                                <b>
                                  {money(a.deal_amount, a.currency)}
                                  {a.won ? " · Won" : ""}
                                </b>
                              )}
                              {a.meeting && <small> · Meeting booked</small>}
                              <p>
                                {a.metrics.performance !== null
                                  ? `${a.metrics.performance}/100 mobile performance`
                                  : "Performance unknown"}
                              </p>
                              <small>
                                {a.scoring.coverage}% evidence coverage
                              </small>
                              {a.followUpDate && (
                                <span
                                  className={`followup-tag ${isFollowUpDue(a) ? "due" : ""}`}
                                >
                                  Follow up {a.followUpDate}
                                </span>
                              )}
                            </button>
                          ))}
                        {!audits.some((a) => a.stage === stage) && (
                          <div className="pipeline-empty">
                            No prospects here yet.
                          </div>
                        )}
                      </section>
                    ))}
                  </div>
                </>
              )}
              {view === "settings" && (
                <>
                  <div className="page-heading">
                    <div>
                      <span className="eyebrow">
                        MAKE ROOM FOR YOUR NEXT CLIENT
                      </span>
                      <h1>
                        Your workspace<span>.</span>
                      </h1>
                      <p>
                        Manage your usage, reporting name, and subscription.
                      </p>
                    </div>
                  </div>
                  <div className="settings-grid">
                    {!demo && <Reminders key={session?.user.id} />}
                  <AgencySettings
                      profile={profile}
                      onChange={setProfile}
                      onSaved={() => {
                        setSetupFor(null);
                        if (profile.market) setCity(profile.market);
                        setNiche(profile.industry || "Plumber");
                      }}
                      demo={demo}
                    />
                    <section className="settings-card">
                      <h2>
                        Monthly usage{" "}
                        <span className="count-pill">
                          {account?.plan || "free"}
                        </span>
                      </h2>
                      <p>
                        Allowances reset on the first of each month, UTC.
                        Attempted provider calls count toward usage.
                      </p>
                      {(
                        account?.usage || [
                          { action: "audit", used: 0, allowance: 5 },
                          { action: "outreach", used: 0, allowance: 20 },
                        ]
                      ).map((u) => (
                        <div className="usage" key={u.action}>
                          <div>
                            <strong>
                              {u.action === "search"
                                ? "Business searches"
                                : u.action === "audit"
                                  ? account && !free ? "Audits" : "Searches & website checks"
                                  : "Outreach drafts"}
                            </strong>
                            <span>
                              {Math.min(u.used, u.allowance)} / {u.allowance}
                            </span>
                          </div>
                          <div className="meter">
                            <i
                              style={{
                                width: `${Math.min(100, (u.used / u.allowance) * 100)}%`,
                              }}
                            />
                          </div>
                        </div>
                      ))}
                      {demo && (
                        <small>
                          Sample counters. Sign in to see your actual usage.
                        </small>
                      )}
                    </section>
                  </div>
                  {params.get("checkout") === "success" && (
                    <div className="notice">
                      Checkout finished. Your plan updates after payment is
                      confirmed.{" "}
                      <button className="text-link" onClick={refreshAccount}>
                        Refresh plan
                      </button>
                    </div>
                  )}
                  <section className="billing-section" id="plans">
                    <div className="section-heading">
                      <div>
                        <h2>Find your pace.</h2>
                        <p>
                          {config.billing
                            ? "Checkout shows the configured price before you subscribe."
                            : "Paid plans are not open yet. Explore the workspace while billing is being connected."}
                        </p>
                      </div>
                      <button
                        className="btn"
                        disabled={
                          demo ||
                          (!config.billing && !account?.hasSubscription) ||
                          Boolean(busy)
                        }
                        onClick={() => billing("portal")}
                      >
                        Manage billing <ArrowUpRight size={14} />
                      </button>
                    </div>
                    {account?.paidUntil && (
                      <p className="billing-status">
                        Paid access through{" "}
                        {new Date(account.paidUntil).toLocaleDateString()}.{" "}
                        {account.renewalStatus === "non-renewing" ||
                        account.renewalStatus === "cancelled"
                          ? "Renewal is cancelled."
                          : account.hasSubscription
                            ? "Manage billing to view renewal and payment details."
                            : "Subscription confirmation is pending."}
                      </p>
                    )}
                    <PricingCards
                      interval={billingInterval}
                      onInterval={setBillingInterval}
                      onChoose={(plan, currency) =>
                        billing("checkout", plan, currency)
                      }
                      currentPlan={account?.plan}
                      disabled={demo || Boolean(busy)}
                      available={config.billing}
                    />
                  </section>
                  {demo && (
                    <button
                      className="btn"
                      onClick={() => {
                        saveAudits(demoAudits());
                        setNotice("Sample workspace reset.");
                      }}
                    >
                      Reset sample workspace
                    </button>
                  )}
                </>
              )}
        </main>
      </div>
      {selectedAudit && (
        <Report
          aiAvailable={
            !demo && config.ai && !!account && account.plan !== "free"
          }
          key={selectedAudit.id}
          startWithOutreach={selectedAudit.id===draftId}
          audit={selectedAudit}
          agency={agency}
          profile={profile}
          onRetry={async (audit) => {
            if (exhausted) {
              setSelected(null);
              nav("settings");
              return;
            }
            if (!audit.business.website)
              throw new Error("No website available to retry.");
            try {
              const fresh = await scan({
                name: audit.business.name,
                website: audit.business.website,
              });
              setSelected(fresh.id);
            } finally {
              await refreshAccount();
            }
          }}
          exhausted={exhausted}
          onClose={() => {setSelected(null);setDraftId(null);}}
          onUpdate={update}
          onDelete={remove}
          onDraft={draft}
        />
      )}
    </div>
  );
}
function Stat({
  label,
  value,
  icon,
  note,
}: {
  label: string;
  value: string | number;
  icon: React.ReactNode;
  note: string;
}) {
  return (
    <article className="stat-card">
      <div>
        <span>{label}</span>
        {icon}
      </div>
      <strong>{value}</strong>
      <p>{note}</p>
    </article>
  );
}
function Score({ value }: { value: number | null }) {
  return (
    <span
      className={`score-badge ${value === null ? "unknown" : value >= 60 ? "high" : value >= 35 ? "medium" : "low"}`}
    >
      {value ?? "—"}
    </span>
  );
}
function AuditTable({
  audits,
  onOpen,
}: {
  audits: Audit[];
  onOpen: (id: string) => void;
}) {
  return audits.length ? (
    <div className="table-shell">
      <table className="audit-table">
        <thead>
          <tr>
            <th>Business</th>
            <th>Mobile speed</th>
            <th>Booking link</th>
            <th>Score</th>
            <th>Stage</th>
            <th>
              <span className="sr-only">Open audit</span>
            </th>
          </tr>
        </thead>
        <tbody>
          {audits.map((a) => (
            <tr key={a.id}>
              <td>
                <button className="business-name" onClick={() => onOpen(a.id)}>
                  <span className="business-initial" aria-hidden="true">
                    <Store size={19} />
                  </span>
                  <span>
                    <strong>{a.business.name}</strong>
                    <small>
                      {a.business.address ||
                        a.business.website ||
                        "Website not supplied"}
                    </small>
                  </span>
                </button>
              </td>
              <td>
                <span
                  className={
                    a.metrics.performance !== null && a.metrics.performance < 50
                      ? "rose-text"
                      : ""
                  }
                >
                  {a.metrics.performance ?? "—"}
                  <small> / 100</small>
                </span>
              </td>
              <td>
                <span
                  className={`booking-tag ${a.metrics.booking === "detected" ? "detected" : ""}`}
                >
                  {a.metrics.booking === "detected"
                    ? "Detected"
                    : a.metrics.booking === "not_detected"
                      ? "Not detected"
                      : "Unknown"}
                </span>
              </td>
              <td>
                <div className="score-cell">
                  <Score value={a.scoring.score} />
                  <small>{a.scoring.coverage}% coverage</small>
                </div>
              </td>
              <td>
                <span className="stage-tag">{a.stage}</span>
              </td>
              <td>
                <button
                  className="icon-btn"
                  aria-label={`Open audit for ${a.business.name}`}
                  onClick={() => onOpen(a.id)}
                >
                  <ArrowUpRight size={17} />
                </button>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  ) : (
    <div className="empty-state">
      <FileText size={30} />
      <h3>No prospects to show.</h3>
      <p>Run your first audit or adjust your filters.</p>
    </div>
  );
}
