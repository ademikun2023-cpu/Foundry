"use client";
import { useEffect, useRef, useState } from "react";
import { api } from "@/lib/client";
import type { Business, Audit } from "@/lib/types";

// The opt-in is local; searches spend account credits on the server.
export default function Discovery({
  user,
  city,
  niche,
  audits,
  onAudit,
  onUsage,
  exhausted,
  busy,
}: {
  user: string;
  city: string;
  niche: string;
  audits: Audit[];
  onAudit: (b: Business) => void;
  onUsage: () => void;
  exhausted: boolean;
  busy: boolean;
}) {
  const key = "foundry.discovery." + user;
  const [enabled, setEnabled] = useState(() => {
    try {
      return localStorage.getItem(key) === "on";
    } catch {
      return false;
    }
  });
  const [status, setStatus] = useState("");
  const [results, setResults] = useState<Business[]>([]);
  const refresh = useRef(onUsage);
  refresh.current = onUsage;
  useEffect(() => {
    if (!enabled || exhausted) return;
    let active = true;
    const day = new Date().toISOString().slice(0, 10);
    const timer = setTimeout(async () => {
      try {
        if (localStorage.getItem(key + ".day") === day) {
          setStatus(
            "Today’s search has already run in this browser. Use Discover for another search.",
          );
          return;
        }
        localStorage.setItem(key + ".day", day);
        setStatus("Looking for businesses…");
        const data = await api<{ businesses: Business[] }>("/api/search", {
          niche,
          city,
        });
        if (!active) return;
        setResults(data.businesses);
        setStatus(
          "Today’s Google Places results · Previously audited listings excluded. Search results expire in 30 minutes.",
        );
      } catch (e) {
        if (active) setStatus((e as Error).message);
      } finally {
        if (active) refresh.current();
      }
    }, 100);
    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [enabled, key, city, niche, exhausted]);
  useEffect(() => {
    if (!results.length) return;
    const expire = setTimeout(() => {
      setResults([]);
      setStatus("Open Discover to refresh your search.");
    }, 30 * 60000);
    return () => clearTimeout(expire);
  }, [results]);
  const fresh = results.filter(
    (b) => !audits.some((a) => a.business.placeId === b.placeId),
  );
  return (
    <section className="hub-card daily-search">
      <label className="deal-check">
        <input
          type="checkbox"
          checked={enabled}
          disabled={exhausted && !enabled}
          onChange={(e) => {
            try {
              localStorage.setItem(key, e.target.checked ? "on" : "off");
              setEnabled(e.target.checked);
              setResults([]);
              setStatus("");
            } catch {
              setStatus("Enable browser storage to use daily discovery.");
            }
          }}
        />
        Daily search · {niche} in {city}
      </label>
      <small>
        {exhausted ? "Daily search paused until your allowance resets." :
          "Uses one credit when you first open Daily each day (UTC) on this browser. Auditing a result uses another."}
      </small>
      {status && <small role="status">{status}</small>}
      {fresh.map((b) => (
        <div className="hub-row" key={b.placeId}>
          <span>
            <strong>{b.name}</strong>
            <small>{b.address}</small>
            {b.attribution?.map((s) => (
              <small key={s}>{s}</small>
            ))}
          </span>
          <button
            disabled={busy}
            className="btn small"
            onClick={() => onAudit(b)}
          >
            Run audit
          </button>
        </div>
      ))}
    </section>
  );
}
