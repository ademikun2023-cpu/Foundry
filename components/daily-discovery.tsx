"use client";
import { useEffect, useState } from "react";
import { api } from "@/lib/client";
import type { Business, Audit } from "@/lib/types";

// Only mounted when Places is enabled. Opt-in and usage stay local to this
// browser, and never trigger an audit. Keep signed search results in memory.
export default function Discovery({
  user,
  city,
  niche,
  audits,
  onAudit,
  busy,
}: {
  user: string;
  city: string;
  niche: string;
  audits: Audit[];
  onAudit: (b: Business) => void;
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
  useEffect(() => {
    if (!enabled) return;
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
      }
    }, 100);
    const expire = setTimeout(() => {
      if (active) {
        setResults([]);
        setStatus("Open Discover to refresh your search.");
      }
    }, 30 * 60000);
    return () => {
      active = false;
      clearTimeout(timer);
      clearTimeout(expire);
    };
  }, [enabled, key, city, niche]);
  const fresh = results.filter(
    (b) => !audits.some((a) => a.business.placeId === b.placeId),
  );
  return (
    <section className="hub-card daily-search">
      <label className="deal-check">
        <input
          type="checkbox"
          checked={enabled}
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
        Use one search credit when you first open Daily each day (UTC) on this
        browser. Audits are always manual.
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
