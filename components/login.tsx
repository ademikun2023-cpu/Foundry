"use client";
import { useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import { isAuthError, isAuthRetryableFetchError } from "@supabase/supabase-js";
import {
  Eye,
  EyeOff,
  Fingerprint,
  Gauge,
  Layers3,
  LoaderCircle,
  Mail,
  ShieldCheck,
  Store,
} from "lucide-react";
import Image from "next/image";
import GoogleLogin from "./google-login";
import { loginIssue } from "@/lib/auth-return";
import Brand from "./brand";
import { browserDb } from "@/lib/client";
export default function Login() {
  const params = useSearchParams();
  const next = params.get("next");
  const destination = next === "founder" ? "/founder"
    : next === "pipeline" ? "/dashboard?view=pipeline"
    : next === "matches" ? "/dashboard?view=matches" : "/dashboard";
  const [mode, setMode] = useState<"login" | "signup" | "reset" | "password">(
    params.get("reset") === "1"
      ? "password"
      : params.get("mode") === "signup"
        ? "signup"
        : "login",
  );
  const [email, setEmail] = useState(""),
    [password, setPassword] = useState(""),
    [busy, setBusy] = useState(false),
    [message, setMessage] = useState(""),
    [error, setError] = useState(() => loginIssue(params.get("issue")));
  const [unconfirmed, setUnconfirmed] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [cooldown, setCooldown] = useState("");
  const emailAction = mode === "signup" || mode === "reset";
  const requestKey = `${mode}:${email.trim().toLowerCase()}`;
  const paused = cooldown === requestKey;
  useEffect(() => {
    if (!cooldown) return;
    const timer = window.setTimeout(() => setCooldown(""), 60_000);
    return () => window.clearTimeout(timer);
  }, [cooldown]);
  const db = browserDb();
  const [googleEnabled, setGoogleEnabled] = useState(false);
  const [googleBusy, setGoogleBusy] = useState(false);
  const pending = busy || googleBusy;
  useEffect(() => {
    const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
    const apikey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
    if (!db || !url || !apikey) return;

    // Only offer OAuth when this Supabase project has Google enabled.
    const controller = new AbortController();
    fetch(new URL("/auth/v1/settings", url), {
      headers: { apikey },
      cache: "no-store",
      signal: controller.signal,
    })
      .then((res) => (res.ok ? res.json() : null))
      .then((settings) => setGoogleEnabled(settings?.external?.google === true))
      .catch(() => { /* Email sign-in still works if this check fails. */ });
    const restore = () => setGoogleBusy(false);
    window.addEventListener("pageshow", restore);
    return () => {
      controller.abort();
      window.removeEventListener("pageshow", restore);
    };
  }, [db]);

  useEffect(() => {
    const sub = db?.auth.onAuthStateChange((event) => {
      if (event === "PASSWORD_RECOVERY") setMode("password");
    });
    return () => sub?.data.subscription.unsubscribe();
  }, [db]);
  async function resend() {
    if (!db || pending || paused || !email || unconfirmed !== email) return;
    setBusy(true);
    setError("");
    setMessage("");
    setCooldown(requestKey);
    try {
      const { error } = await db.auth.resend({
        type: "signup", email, options: { emailRedirectTo: location.origin + "/dashboard" },
      });
      if (error) throw error;
      setMessage("Check your inbox for the newest confirmation link. Open it only once.");
    } catch {
      setError("We couldn’t send another link. Check your inbox or try again later.");
    } finally { setBusy(false); }
  }
  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (pending || paused) return;
    setError("");
    setMessage("");
    if (!db) {
      setError(
        "Live accounts are not configured yet. Explore the sample workspace below.",
      );
      return;
    }
    setBusy(true);
    try {
      if (mode === "reset") {
        const { error } = await db.auth.resetPasswordForEmail(email, {
          redirectTo: `${location.origin}/login?reset=1`,
        });
        if (error) throw error;
        setCooldown(requestKey);
        setMessage(
          "If an account exists for this address, a reset link will arrive shortly.",
        );
      } else if (mode === "password") {
        const { error } = await db.auth.updateUser({ password });
        if (error) throw error;
        location.assign("/dashboard");
      } else if (mode === "signup") {
        const { data, error } = await db.auth.signUp({
          email,
          password,
          options: { emailRedirectTo: `${location.origin}/dashboard` },
        });
        if (error) throw error;
        if (data.session) location.assign("/dashboard");
        else {
          setCooldown(requestKey);
          setMessage("Check your inbox and spam folder for your confirmation link, then sign in.");
        }
      } else {
        const { error } = await db.auth.signInWithPassword({ email, password });
        if (error) throw error;
        location.assign(destination);
      }
    } catch (e) {
      if (mode === "login" && isAuthError(e) && e.code === "email_not_confirmed") {
        setUnconfirmed(email);
        setError("Confirm your email using the newest link in your inbox, or request another one.");
      } else if (
        emailAction && isAuthError(e) &&
        (e.code === "over_email_send_rate_limit" || e.status === 429 ||
          /email rate limit exceeded/i.test(e.message))
      ) {
        setCooldown(requestKey);
        setError(
          "We couldn’t send an email right now. Check your inbox and spam folder for an earlier link. If nothing arrived, please try again later.",
        );
      } else if (isAuthRetryableFetchError(e)) {
        setError(
          navigator.onLine === false
            ? "You’re offline. Reconnect to the internet and try again."
            : "We couldn’t reach Foundry’s account service. Please try again in a minute.",
        );
      } else {
        setError(e instanceof Error ? e.message : "Request failed. Please try again.");
      }
    } finally {
      setBusy(false);
    }
  }
  return (
    <main className="auth-page">
      <header className="auth-topbar">
        <Brand />
        <a href="/" className="text-link">
          Back to home
        </a>
      </header>
      <div className="auth-layout">
        <aside className="auth-editorial">
          <span className="eyebrow">GOOD RESEARCH. BETTER CONVERSATIONS.</span>
          <h2>
            A fresh look.
            <br />
            <em>A new possibility.</em>
          </h2>
          <p>
            Find the businesses you can help. Bring the evidence that makes your
            first conversation count.
          </p>
          <div className="auth-photo">
            <Image
              src="/images/neighborhood-cafe.webp"
              alt="A neighborhood café storefront"
              width={1400}
              height={933}
              sizes="(max-width: 850px) 0px, 45vw"
            />
            <div className="auth-photo-note">
              <Store size={22} />
              <span>
                Real businesses.
                <br />
                <strong>Room to grow.</strong>
              </span>
            </div>
          </div>
          <div className="auth-benefits">
            <span>
              <Gauge size={17} /> Measured findings
            </span>
            <span>
              <ShieldCheck size={17} /> Clear next steps
            </span>
          </div>
        </aside>
        <div className="auth-card">
          <div className="auth-symbol">
            <Fingerprint size={29} />
          </div>
          <span className="eyebrow">YOUR NEXT CLIENT STARTS HERE</span>
          <h1>
            {mode === "signup"
              ? "Build a better pipeline."
              : mode === "reset"
                ? "Reset your password."
                : mode === "password"
                  ? "Choose a new password."
                  : "Welcome back."}
          </h1>
          <p>
            {mode === "signup"
              ? "Start with a free website audit. No card needed."
              : "Evidence for the pitch. Clarity for the next step."}
          </p>
          {!db && (
            <div className="notice">
              Live accounts will open once the workspace is connected. You can
              explore the sample now.
            </div>
          )}
          <form onSubmit={submit}>
            {googleEnabled && (mode === "login" || mode === "signup") && (
              <GoogleLogin destination={destination} pending={pending} setBusy={setGoogleBusy} report={setError} />
            )}
            {mode !== "password" && (
              <label>
                Email address
                <input
                  type="email"
                  value={email}
                  disabled={pending}
                  onChange={(e) => {
                    setEmail(e.target.value);
                    setMessage("");
                    setError("");
                  }}
                  placeholder="you@agency.com"
                  autoComplete="email"
                  required
                  maxLength={254}
                />
              </label>
            )}
            {mode !== "reset" && (
              <label>
                Password
                <span className="password-control">
                  <input
                    type={showPassword ? "text" : "password"}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    autoComplete={
                      mode === "login" ? "current-password" : "new-password"
                    }
                    minLength={8}
                    maxLength={128}
                    required
                    placeholder="At least 8 characters"
                  />
                  <button
                    type="button"
                    aria-label={
                      showPassword ? "Hide password" : "Show password"
                    }
                    aria-pressed={showPassword}
                    onClick={() => setShowPassword(!showPassword)}
                  >
                    {showPassword ? <EyeOff size={19} /> : <Eye size={19} />}
                  </button>
                </span>
              </label>
            )}
            {error && (
              <div className="error" role="alert">
                {error}
              </div>
            )}
            {mode === "login" && unconfirmed && unconfirmed === email && (
              <button disabled={pending || paused} type="button" className="text-link" onClick={resend}>
                {paused ? "Please wait before resending" : "Resend confirmation email"}
              </button>
            )}
            {message && (
              <div className="notice" role="status">
                {message}
              </div>
            )}
            <button className="btn primary full" disabled={pending || paused || !db}>
              {busy ? (
                <LoaderCircle className="spin" size={16} />
              ) : (
                <Mail size={16} />
              )}{" "}
              {paused
                ? "Please wait before retrying"
                : mode === "signup"
                ? "Create account"
                : mode === "reset"
                  ? "Send reset link"
                  : mode === "password"
                    ? "Save password"
                    : "Sign in"}
            </button>
          </form>
          <div className="auth-links">
            <button
              disabled={pending}
              onClick={() => {
                setMode(mode === "login" ? "signup" : "login");
                setMessage("");
                setError("");
              }}
            >
              {mode === "login"
                ? "New to Foundry? Create an account"
                : "Already have an account? Sign in"}
            </button>
            {mode === "login" && (
              <button
                disabled={pending}
                onClick={() => {
                  setError("");
                  setMessage("");
                  setMode("reset");
                }}
              >
                Forgot password?
              </button>
            )}
            {emailAction && (error || message || paused) && (
              <a href="/#free-audit" className="auth-sample-link">
                <Gauge size={17} /> Run a free audit without signing up
              </a>
            )}
            <a href="/dashboard?sample=1" className="auth-sample-link">
              <Layers3 size={17} /> Explore the sample workspace
            </a>
          </div>
        </div>
      </div>
      <p className="auth-foot">Find the opportunity. Bring the evidence.</p>
    </main>
  );
}
