"use client";
import Script from "next/script";
import { useEffect, useRef, useState } from "react";
import { browserDb } from "@/lib/client";

// Public web client ID, scoped to Foundry's configured Supabase project.
// There is no OAuth client secret in the browser.
const clientId = process.env.NEXT_PUBLIC_GOOGLE_CLIENT_ID ||
  (process.env.NEXT_PUBLIC_SUPABASE_URL?.replace(/\/$/, "") ===
    "https://ivdwtzzhmirqsghvakgp.supabase.co"
    ? "1034056705252-7k4c6gqge24h4t8uhsbbq4d6abmrcjlo.apps.googleusercontent.com"
    : "");

type GoogleID = {
  initialize(options: {
    client_id: string;
    nonce: string;
    callback: (response: { credential?: string }) => void;
    auto_select: boolean;
  }): void;
  renderButton(el: HTMLElement, options: Record<string, string | number>): void;
};

export default function GoogleLogin({
  pending, setBusy, report, destination,
}: {
  destination: "/founder" | "/dashboard" | "/dashboard?view=matches" | "/dashboard?view=pipeline";
  pending: boolean;
  setBusy: (busy: boolean) => void;
  report: (message: string) => void;
}) {
  const box = useRef<HTMLDivElement>(null);
  const [loaded, setLoaded] = useState(false);
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const blocked = useRef(pending);
  blocked.current = pending;
  useEffect(() => {
    if (!clientId || failed) return;
    let active = true;
    const timer = window.setTimeout(() => {
      if (!box.current?.querySelector("iframe")) setFailed(true);
    }, 10000);
    async function render() {
      const id = (window as Window & { google?: { accounts: { id: GoogleID } } }).google?.accounts.id;
      if (!id || !box.current) throw new Error("Google is unavailable");
      const raw = crypto.randomUUID();
      const hash = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(raw));
      const nonce = Array.from(new Uint8Array(hash), x => x.toString(16).padStart(2, "0")).join("");
      if (!active || !box.current) return;
      id.initialize({
        client_id: clientId,
        nonce,
        auto_select: false,
        async callback({ credential }) {
          const db = browserDb();
          if (!active || blocked.current || !db) return;
          blocked.current = true;
          setBusy(true);
          report("");
          try {
            if (!credential) throw new Error("Missing ID token");
            const { data, error } = await db.auth.signInWithIdToken({
              provider: "google", token: credential, nonce: raw,
            });
            if (error || !data.session) throw new Error("No verified session");
            location.replace(destination);
          } catch {
            if (!active) return;
            report("Google sign-in didn’t finish. Open Foundry in Chrome or Safari and try again, or sign in with email.");
            setBusy(false);
            setAttempt(n => n + 1);
          }
        },
      });
      box.current.replaceChildren();
      id.renderButton(box.current, {
        type: "standard", theme: "outline", size: "large", shape: "pill",
        text: "continue_with", width: Math.min(400, box.current.clientWidth),
      });
    }
    if (loaded) void render().catch(() => { if (active) setFailed(true); });
    return () => { active = false; window.clearTimeout(timer); };
  }, [loaded, failed, attempt, setBusy, report, destination]);
  if (!clientId) return null;
  if (failed) return <small role="status">Google couldn’t load here. Open this page in Chrome or Safari, or use email below.</small>;
  return (
    <>
      <Script src="https://accounts.google.com/gsi/client" onReady={() => setLoaded(true)} onError={() => setFailed(true)} />
      <div ref={box} inert={pending} style={{ width:"100%", minWidth:0, minHeight:40, display:"flex", justifyContent:"center" }} />
      <span style={{ textAlign:"center", fontSize:13, color:"#775f6e" }}>
        {pending ? "Signing in…" : "or continue with email"}
      </span>
    </>
  );
}
