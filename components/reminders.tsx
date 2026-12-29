"use client";
import { Mail } from "@/components/icons";
import { useEffect, useState } from "react";
import { api } from "@/lib/client";
import s from "./reminders.module.css";

type Preference = { enabled: boolean; ready: boolean };
export default function Reminders() {
  const [pref, setPref] = useState<Preference>();
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState(false);
  const [version, refresh] = useState(0);
  useEffect(() => {
    let active = true;
    setError(false);
    api<Preference>("/api/reminders")
      .then((p) => {
        if (active) setPref(p);
      })
      .catch(() => {
        if (active) setError(true);
      });
    return () => {
      active = false;
    };
  }, [version]);
  async function toggle() {
    if (!pref || saving) return;
    setSaving(true);
    setError(false);
    try {
      setPref(
        await api<Preference>(
          "/api/reminders",
          { enabled: !pref.enabled },
          "PUT",
        ),
      );
    } catch {
      setError(true);
    } finally {
      setSaving(false);
    }
  }
  return (
    <section className={s.card}>
      <h2>
        <Mail size={18} /> Email reminders
      </h2>
      <p>
        Get a reminder when follow-ups are due and up to one weekly suggestion
        based on your service and leads. No credits used.
      </p>
      {pref && (
        <label>
          <input
            type="checkbox"
            role="switch"
            checked={pref.enabled}
            disabled={saving}
            onChange={toggle}
          />
          Email me reminders
        </label>
      )}
      {error ? (
        <p role="alert">
          Couldn’t confirm your email preference.{" "}
          <button className="text-link" onClick={() => refresh((v) => v + 1)}>
            Reload
          </button>
        </p>
      ) : (
        <p role="status">
          {!pref
            ? "Loading preferences…"
            : saving
              ? "Saving…"
              : !pref.ready
                ? pref.enabled
                  ? "Preference saved. Delivery is paused until email is connected."
                  : "Delivery is paused. You can save your preference now."
                : pref.enabled
                  ? "On · You can unsubscribe anytime."
                  : "Off · No reminders will be sent."}
        </p>
      )}
    </section>
  );
}
