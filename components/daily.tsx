"use client";
import { useState } from "react";
import {
  ArrowUpRight,
  Bell,
  CalendarDays,
  CheckCircle2,
  History,
  Target,
  FileUp,
} from "@/components/icons";
import type { Audit, AgencyProfile, Business } from "@/lib/types";
import { dailySummary, revenue, type DailyData } from "@/lib/daily";

export function GoalFields({
  value,
  onChange,
}: {
  value: AgencyProfile;
  onChange: (next: AgencyProfile) => void;
}) {
  return (
    <>
      <label>
        Target city or country
        <input
          maxLength={100}
          value={value.market ?? ""}
          placeholder="Lagos, Nigeria"
          onChange={(e) => onChange({ ...value, market: e.target.value })}
        />
      </label>
      <label>
        Daily contacts
        <input
          type="number"
          min="1"
          max="100"
          required
          value={value.daily_goal === 0 ? "" : (value.daily_goal ?? 3)}
          onChange={(e) =>
            onChange({ ...value, daily_goal: Number(e.target.value) })
          }
        />
      </label>
      <label>
        Clients to win per month
        <input
          type="number"
          required
          min="1"
          max="1000"
          value={value.monthly_goal === 0 ? "" : (value.monthly_goal ?? 2)}
          onChange={(e) =>
            onChange({ ...value, monthly_goal: Number(e.target.value) })
          }
        />
      </label>
    </>
  );
}
export function PipelineValue({ audits }: { audits: Audit[] }) {
  const open = audits.filter((a) => a.stage !== "Closed"),
    won = audits.filter((a) => a.stage === "Closed" && a.won);
  return (
    <section className="pipeline-value hub-card">
      <div>
        Open pipeline<strong>{revenue(open)}</strong>
      </div>
      <div>
        Won revenue<strong>{revenue(won)}</strong>
      </div>
      <div>
        Replies / meetings
        <strong>
          {audits.filter((a) => a.replied).length} /{" "}
          {audits.filter((a) => a.meeting).length}
        </strong>
      </div>
      <div>
        Wins<strong>{won.length}</strong>
      </div>
      <small>
        {audits.length >= 500 && "Latest 500 reports. "}One deal per report. Add
        a value under Your next step. Only closed deals marked won count as
        revenue. Currencies stay separate.
      </small>
    </section>
  );
}
type Props = {
  data: DailyData;
  audits: Audit[];
  profile: AgencyProfile;
  open: (id: string) => void;
  settings: () => void;
  pick: (b: Business) => void;
  start: () => void;
  user: string;
};
export function Daily({
  data,
  audits,
  profile,
  open,
  settings,
  pick,
  start,
  user,
}: Props) {
  const {
    index,
    today,
    week,
    alerts,
    feed,
    tally,
    opens,
    wins,
    weeklyWins,
    targets,
  } = dailySummary(audits, data.events, profile);
  const contacts = tally("Contacted", today);
  const [tab, setTab] = useState<"plan" | "weekly" | "activity">("plan");
  const key = "daily.read." + user;
  const [read, setRead] = useState(() => {
    try {
      return localStorage.getItem(key) || "";
    } catch {
      return "";
    }
  });
  const [expanded, setExpanded] = useState(false);
  const unread = alerts.filter((e) => Date.parse(e.at) > Number(read)).length;
  const fresh = data.inbox.length
    ? data.inbox[Math.floor(Date.parse(today) / 86400000) % data.inbox.length]
    : null;
  const run = (label: string, value: number, goal: number) => (
    <div className="goal-line">
      <span>
        {label}{" "}
        <b>
          {value} / {goal}
        </b>
      </span>
      <progress value={value} max={goal} />
      {value >= goal && (
        <small>
          <CheckCircle2 size={14} /> Target reached
        </small>
      )}
    </div>
  );
  const rows = (list: typeof feed) =>
    list.map((e, i) => {
      const a = index.get(e.audit_id)!;
      return (
        <button key={i} className="hub-row" onClick={() => open(a.id)}>
          <span>
            <strong>{a.business.name}</strong>
            <small>
              {e.kind} ·{" "}
              {new Date(e.at).toLocaleDateString(undefined, {
                month: "short",
                day: "numeric",
              })}
            </small>
          </span>
          <ArrowUpRight size={16} />
        </button>
      );
    });
  return (
    <div className="daily">
      <div className="daily-nav">
        <div>
          {(
            [
              ["plan", "Today", Target],
              ["weekly", "Weekly report", CalendarDays],
              ["activity", "Activity", History],
            ] as const
          ).map(([id, label, Icon]) => (
            <button
              key={id}
              aria-pressed={tab === id}
              onClick={() => setTab(id)}
            >
              <Icon size={16} />
              {label}
            </button>
          ))}
        </div>
        <button
          className="daily-bell"
          aria-expanded={expanded}
          aria-label={unread + " unread notifications"}
          onClick={() => setExpanded(!expanded)}
        >
          <Bell size={18} />
          {unread > 0 && <b>{unread}</b>}
        </button>
      </div>
      {expanded && (
        <section className="hub-card daily-alerts">
          <div className="hub-head">
            <h2>Notifications</h2>
            {unread > 0 && (
              <button
                className="text-link"
                onClick={() => {
                  const now = String(Date.now());
                  setRead(now);
                  try {
                    localStorage.setItem(key, now);
                  } catch {}
                }}
              >
                Mark all read
              </button>
            )}
          </div>
          {alerts.length ? (
            rows(alerts)
          ) : (
            <p>No follow-ups due, recent report opens or website changes.</p>
          )}
        </section>
      )}
      {tab === "plan" && (
        <div className="daily-grid">
          <section className="hub-card">
            <div className="hub-head">
              <h2>Who to contact next</h2>
              <ArrowUpRight size={20} />
            </div>
            {targets.map(({ a, reason }) => (
              <button className="hub-row" key={a.id} onClick={() => open(a.id)}>
                <span>
                  <strong>{a.business.name}</strong>
                  <small>{reason}</small>
                </span>
                <ArrowUpRight size={18} />
              </button>
            ))}
            {!targets.length && (
              <>
                <p>
                  {audits.length
                    ? "No unscheduled new leads with measured gaps. Add a prospect or schedule a follow-up."
                    : "Start with a website you’re considering pitching. Foundry will show you which finding to lead with."}
                </p>
                <button className="text-link" onClick={start}>
                  Check a website →
                </button>
              </>
            )}
            {fresh && (
              <button className="hub-row" onClick={() => pick(fresh)}>
                <span>
                  <strong>Today’s CSV pick · {fresh.name}</strong>
                  <small>Review before running an audit</small>
                </span>
                <FileUp size={18} />
              </button>
            )}
          </section>
          <section className="hub-card daily-goals">
            <div className="hub-head">
              <h2>Your goals</h2>
              <button className="text-link" onClick={settings}>
                Edit goals
              </button>
            </div>
            {run("Contacted today", contacts, profile.daily_goal || 3)}
            {run(
              "Clients won this month",
              wins.length,
              profile.monthly_goal || 2,
            )}
            <small>
              Move a prospect to Contacted after reaching out. Each site counts
              once a day.
            </small>
          </section>
        </div>
      )}
      {tab === "weekly" && (
        <section className="hub-card">
          <div className="hub-head">
            <h2>Last seven days</h2>
            <small>
              {week} – {today}
            </small>
          </div>
          <div className="week-stats">
            {[
              ["Sites audited", tally("Audit saved")],
              ["Sites with drafts", tally("Draft saved")],
              ["Contacted", tally("Contacted")],
              ["Replies", tally("Reply received")],
              ["Meetings", tally("Meeting booked")],
              ["Report opens", opens],
              ["Wins", weeklyWins.length],
              ["Won value", revenue(weeklyWins)],
            ].map(([label, n]) => (
              <div key={label}>
                <small>{label}</small>
                <strong>{n}</strong>
              </div>
            ))}
          </div>
          <p>
            {alerts.some((e) => e.kind === "Follow-up due")
              ? "Start with overdue or scheduled follow-ups in Notifications."
              : !tally("Audit saved")
                ? "Run an audit on one new prospect this week."
                : !tally("Contacted")
                  ? "Pick one finding and use it in your first message. Mark the lead Contacted after you send it."
                  : "Review your contacted prospects and add dates for the next conversation."}
          </p>
          <small>
            Stage and draft counts are distinct sites. Report opens include your
            own. Activity tracking starts when this feature goes live.
          </small>
        </section>
      )}
      {tab === "activity" && (
        <section className="hub-card daily-alerts">
          <h2>Recent activity</h2>
          {feed.length ? (
            rows(feed.slice(0, 30))
          ) : (
            <p>Your first audit will appear here.</p>
          )}
        </section>
      )}
      {data.events.length >= 1000 && (
        <small>Summary limited to the latest 1,000 events.</small>
      )}
    </div>
  );
}
