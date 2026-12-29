"use client";

import { useEffect, useState } from "react";
import { ArrowRight, Check, MapPin, Target } from "@/components/icons";
import { api, logActivity } from "@/lib/client";
import { markets } from "@/lib/matches";
import { industries } from "@/lib/service-fit";
import type { AgencyProfile } from "@/lib/types";
import { prefs, type Results } from "./company-matches";
import s from "./first-match.module.css";

export default function FirstMatch({
  profile,
  exclude,
  onFound,
  skip,
}: {
  profile: AgencyProfile;
  exclude: string[];
  onFound: (profile: AgencyProfile, result: Results) => void;
  skip: () => void;
}) {
  const [service, setService] = useState("");
  const [industry, setIndustry] = useState("");
  const [market, setMarket] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  useEffect(() => {
    logActivity("setup");
  }, []);

  function choices(
    items: readonly string[],
    value: string,
    choose: (v: string) => void,
  ) {
    return (
      <div className={s.choices}>
        {items.map((item) => (
          <button
            type="button"
            key={item}
            aria-pressed={value === item}
            onClick={() => choose(item)}
          >
            {value === item && <Check size={14} aria-hidden="true" />}
            {item}
          </button>
        ))}
      </div>
    );
  }
  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!market || !industry || service.trim().length < 2 || busy) return;
    setBusy(true);
    setError("");
    try {
      const next = { ...profile, service: service.trim(), industry, market };
      await api("/api/profile", next, "PUT");
      const params = prefs(next);
      const result = await api<Pick<Results, "matches" | "more">>(
        "/api/matches",
        {
          ...params,
          exclude: exclude.filter((key) => key.length <= 256),
        },
      );
      onFound(next, {
        ...result,
        query: JSON.stringify(params),
        time: Date.now(),
      });
    } catch (e) {
      setError(
        e instanceof Error ? e.message : "Couldn’t load matches. Try again.",
      );
    } finally {
      setBusy(false);
    }
  }
  return (
    <section className={s.welcome} aria-labelledby="welcome">
      <div className={s.heading}>
        <span className="eyebrow">
          <Target size={16} /> WELCOME TO FOUNDRY
        </span>
        <h1 id="welcome">
          Find your first <em>prospect.</em>
        </h1>
        <p>
          Tell us who you want to work with. Pick a company, then draft your
          introduction.
        </p>
      </div>
      <form onSubmit={submit}>
        <fieldset disabled={busy}>
          <label htmlFor="offer">What do you offer?</label>
          <input
            id="offer"
            name="service"
            value={service}
            required
            minLength={2}
            maxLength={160}
            placeholder="e.g. Booking websites"
            onChange={(e) => setService(e.target.value)}
          />
          {choices(["Web design", "SEO", "Social media"], service, setService)}
        </fieldset>
        <fieldset disabled={busy}>
          <legend>Who do you want to help?</legend>
          {choices(industries, industry, setIndustry)}
        </fieldset>
        <fieldset disabled={busy}>
          <legend>Where are they based?</legend>
          {choices(markets, market, setMarket)}
          <p>
            <MapPin size={14} /> Our starter directory covers these four cities.
          </p>
        </fieldset>
        {error && (
          <div role="alert" className="error">
            {error}
          </div>
        )}
        <div className={s.footer}>
          <button
            className="btn primary"
            disabled={busy || service.trim().length < 2 || !industry || !market}
          >
            {busy ? "Finding companies…" : "Find companies · 1 credit"}{" "}
            <ArrowRight size={16} />
          </button>
          <button
            type="button"
            className="text-link"
            disabled={busy}
            onClick={() => {
              logActivity("skip");
              skip();
            }}
          >
            Skip for now
          </button>
        </div>
        <p>No results? You keep your credit.</p>
      </form>
    </section>
  );
}
