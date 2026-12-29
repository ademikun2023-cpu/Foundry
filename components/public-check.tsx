"use client";
import { useState } from "react";
import { api } from "@/lib/client";
import { ArrowRight, Check, CircleHelp, LoaderCircle } from "@/components/icons";
type Preview = {
  website: string;
  checkedHost: string;
  https: boolean;
  mobileViewport: boolean;
  booking: string;
};
export default function PublicCheck() {
  const [site, setSite] = useState(""),
    [busy, setBusy] = useState(false),
    [error, setError] = useState(""),
    [result, setResult] = useState<Preview>();
  function remember() {
    if (result)
      try {
        localStorage.setItem(
          "foundry.first-website",
          JSON.stringify({ website: result.website, createdAt: Date.now() }),
        );
      } catch {}
  }
  return (
    <div className="quick-check" id="free-audit">
      <form
        onSubmit={async (e) => {
          e.preventDefault();
          if (busy) return;
          setBusy(true);
          setError("");
          setResult(undefined);
          try {
            setResult(await api<Preview>("/api/public-audit", { website: site }));
          } catch (e) {
            setError(
              e instanceof Error &&
                !(e instanceof TypeError || e instanceof SyntaxError)
                ? e.message
                : "The check couldn’t finish. Please try again.",
            );
          } finally {
            setBusy(false);
          }
        }}
      >
        <input
          aria-label="Website domain to check"
          name="website"
          placeholder="example.com"
          type="text"
          inputMode="url"
          autoCapitalize="none"
          autoCorrect="off"
          spellCheck={false}
          required
          maxLength={2048}
          value={site}
          disabled={busy}
          onChange={(e) => {
            setSite(e.target.value);
            setResult(undefined);
            setError("");
          }}
        />
        <button className="btn primary" disabled={busy}>
          {busy ? (
            <>
              <LoaderCircle size={16} className="spin" />
              Checking…
            </>
          ) : (
            <>
              Check site <ArrowRight size={16} />
            </>
          )}
        </button>
      </form>
      {error && <p role="alert">{error}{" "}
        {error.startsWith("Monthly allowance") && <a href="/dashboard?view=settings#plans">View plans</a>}
        {error.startsWith("Preview limit") && <a href="/login">Sign in</a>}
      </p>}
      {result ? (
        <section className="quick-result" aria-live="polite">
          <strong>Homepage check · {result.checkedHost}</strong>
          {(
            [
              ["HTTPS", result.https],
              ["Mobile viewport", result.mobileViewport],
              ["Booking link", result.booking === "detected"],
            ] as const
          ).map(([label, found]) => (
            <div key={label}>
              {label}
              <span>
                {found ? <Check size={15} /> : <CircleHelp size={15} />}
                {found ? "Detected" : "Not detected"}
              </span>
            </div>
          ))}
          <small>
            We checked the homepage HTML. A booking widget or another page may
            offer more options.
          </small>
          <a onClick={remember} href="/login?mode=signup">
            Create an account for the full audit →
          </a>
          <a href="/login" onClick={remember}>
            Already registered? Sign in
          </a>
        </section>
      ) : (
        <small>5 free checks per month · No signup needed</small>
      )}
    </div>
  );
}
