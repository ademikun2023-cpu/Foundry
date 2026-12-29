"use client";

import { useEffect, useRef, useState } from "react";
import Image from "next/image";
import { authReturn } from "@/lib/auth-return";
import { demoAudits } from "@/lib/demo";
import {
  ArrowRight, ArrowUpRight, Bell, CalendarClock, ChartNoAxesCombined,
  Check, ChevronRight, Compass, FileCheck2, Gauge, Globe,
  LayoutGrid, Mail, MapPin, Menu, Plus, ScanLine, Store, Target, X,
} from "./icons";
import PublicCheck from "./public-check";
import Brand, { Wordmark } from "./brand";

const sample = "/dashboard?sample=1";
const signup = "/login?mode=signup";
const links = [
  ["How it works", "#how-it-works"],
  ["Workspace", "#workspace"],
  ["Sample report", "/sample"],
  ["FAQ", "#questions"],
];

function Header() {
  const [open, setOpen] = useState(false);
  const [scrolled, setScrolled] = useState(false);
  const trigger = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    const scroll = () => setScrolled(window.scrollY > 16);
    scroll();
    window.addEventListener("scroll", scroll, { passive: true });
    return () => window.removeEventListener("scroll", scroll);
  }, []);

  return (
    <header className={"front-bar" + (scrolled || open ? " raised" : "")}
      onBlur={(e) => { if (!e.currentTarget.contains(e.relatedTarget)) setOpen(false); }}
      onKeyDown={(e) => {
        if (open && e.key === "Escape") {
          setOpen(false);
          trigger.current?.focus();
        }
      }}>
      <div className="front-row">
        <Brand />
        <nav className="front-wide" aria-label="Main navigation">
          {links.map(([title, url]) => <a key={url} href={url}>{title}</a>)}
        </nav>
        <a className="front-login" href="/login">Sign in</a>
        <a className="front-button" href={signup}>Get started free <ArrowUpRight size={17} /></a>
        <button ref={trigger} type="button" className="front-menu" aria-controls="phone-links"
          aria-label={open ? "Close menu" : "Open menu"} aria-expanded={open}
          onClick={() => setOpen(!open)}>
          {open ? <X size={24} /> : <Menu size={24} />}
        </button>
      </div>
      <nav id="phone-links" hidden={!open} aria-label="Mobile navigation">
        {[...links, ["Sign in", "/login"]].map(([title, url]) => (
          <a key={url} href={url} onClick={() => setOpen(false)}>{title}<ChevronRight size={18} /></a>
        ))}
      </nav>
    </header>
  );
}

const tabs = [
  { title: "Discover", icon: Compass, intro: "Potential clients" },
  { title: "Audit", icon: ScanLine, intro: "Website audit" },
  { title: "Opportunities", icon: Target, intro: "Where you can help" },
  { title: "Outreach", icon: Mail, intro: "Your first message" },
];
const examples = demoAudits().slice(0, 3);

function Walkthrough() {
  const [step, setStep] = useState(0);
  const [index, setIndex] = useState(0);
  const { business, metrics, scoring } = examples[index];
  const seconds = (metrics.lcpMs ?? 0) / 1000;
  const buttons = useRef<(HTMLButtonElement | null)[]>([]);

  function goTo(next: number) {
    setStep(next);
    buttons.current[next]?.focus({ preventScroll: true });
  }

  return (
    <section id="how-it-works" aria-label="How Foundry works" className="tour">
      <div className="tour-tabs" role="group" aria-label="Explore the steps">
        {tabs.map(({ title, icon: Icon }, i) => (
          <button key={title} type="button" aria-pressed={step === i} aria-controls="tour-screen"
            ref={(el) => { buttons.current[i] = el; }} onClick={() => setStep(i)}>
            <Icon size={19} />{title}
          </button>
        ))}
      </div>
      <div className="tour-body">
        <div className="tour-top">
          <span><LayoutGrid size={16} /> Sample workspace</span>
          <a href={sample}>Open demo <ArrowUpRight size={15}/></a>
        </div>
        <div id="tour-screen" aria-live="polite">
          <div className="tour-view" key={step}>
            <div className="tour-heading">
              <h2>{tabs[step].intro}</h2>
              {step === 0 ? <span><MapPin size={16} /> Florida · Plumbing</span> :
                <button onClick={() => goTo(0)}><Store size={17} /> {business.name} <ChevronRight size={14}/></button>}
            </div>
            {step === 0 && (
              <div className="tour-list">
                <div className="tour-columns"><span>Business</span><span>Mobile score</span><span>Opportunity</span></div>
                {examples.map(({ business: b, metrics: m, scoring: s }, i) => (
                  <button key={b.name} onClick={() => { setIndex(i); goTo(1); }}>
                    <span><i>{b.name.split(" ").slice(0,2).map(word => word[0]).join("")}</i>{b.name}</span>
                    <span><Gauge size={17} />{m.performance}/100</span>
                    <span><meter min="0" max="100" value={s.score ?? 0} aria-label="Opportunity score"/>{s.score}/100</span>
                    <ChevronRight size={17} />
                  </button>
                ))}
              </div>
            )}
            {step === 1 && (
              <div className="tour-stats">
                <div><Gauge size={22} />Mobile performance<strong>{metrics.performance}<small>/100</small></strong></div>
                <div><Globe size={22} />Main content load<strong>{seconds}<small> sec</small></strong></div>
                <div><ChartNoAxesCombined size={22} />Opportunity score<strong>{scoring.score}<small>/100</small></strong></div>
              </div>
            )}
            {step === 2 && (
              <div className="tour-ideas">
                <div><Gauge size={21} /><span><b>Speed up the mobile homepage</b>The largest visible element took {seconds} seconds to load in the test. Check image sizes and scripts first.</span></div>
                <div><CalendarClock size={21}/><span><b>Check the booking flow</b>No booking link showed up in the homepage scan. Try booking on a phone before suggesting a fix.</span></div>
              </div>
            )}
            {step === 3 && (
              <div className="tour-pitch">
                <b>Subject: A quick mobile fix for {business.name}</b>
                <p>Hi {business.name} team,</p>
                <p>I tested your homepage on mobile. The main content took {seconds} seconds to appear. That’s a long wait for someone trying to reach a plumber.</p>
                <p>Would you like me to send over a couple of ways to speed it up?</p>
              </div>
            )}
          </div>
        </div>
        <div className="tour-foot">
          <span>Step {step + 1} of 4</span>
          {step < 3 ?
            <button onClick={() => goTo(step + 1)}>{["See website audit", "View opportunities", "See outreach draft"][step]} <ArrowRight size={16}/></button>
            : <a href={signup}>Write your own pitch <ArrowRight size={16}/></a>}
        </div>
      </div>
    </section>
  );
}

const questions = [
  ["Can I try Foundry without signing up?", "Yes. Enter a domain above for a quick homepage check. You can also explore the sample workspace and report without an account. Sign up to save your own prospects, audits and outreach."],
  ["Can I bring my own leads?", "Yes. Add a business by its website or import a CSV of prospects. Where local search is available, you can also look for businesses by industry and city."],
  ["What does an opportunity score mean?", "It helps you decide which business to research first. Foundry weighs available signals such as mobile performance, review counts and booking links. Missing data is marked unknown and excluded from the score. A high score doesn’t mean a business is ready to buy."],
  ["What’s included for free?", "You get five automated checks per month on the free plan. You can view your remaining allowance and upgrade options in your workspace."],
  ["Will Foundry contact businesses for me?", "No. Foundry prepares a draft based on your findings. You choose the tone, edit the message, and decide when and where to send it."],
];

function Workspace() {
  return (
    <section className="front-section front-work" id="workspace">
      <div className="front-copy">
        <span className="front-kicker"><CalendarClock size={19}/> Foundry Daily</span>
        <h2>Know who to<br/> follow up with.</h2>
        <p>Open your workspace to see which prospects need attention, what you found on their websites and when you last spoke.</p>
        <a className="front-link" href={sample}>Explore the sample workspace <ArrowUpRight size={18} /></a>
      </div>
      <div className="front-photo">
        <Image src="/images/neighbourhood.webp" alt="Sunlit cafés and shops on a street in Montmartre" fill sizes="(max-width: 800px) 94vw, 580px"/>
        <div className="front-reminder">
          <span><Bell size={18} /> Sample follow-up</span>
          <strong>Oakline Home Services</strong>
          <small>Ask if they’ve had a chance to review your mobile speed findings.</small>
        </div>
      </div>
      <div className="front-paper">
        <div className="front-sheet">
          <div><Wordmark/><span>Sample audit</span></div>
          <strong>Harbor Plumbing</strong>
          <small>Website opportunity report</small>
          <dl>
            <div><dt>Mobile performance</dt><dd>{examples[0].metrics.performance}/100</dd></div>
            <div><dt>Secure connection</dt><dd><Check size={16}/> HTTPS</dd></div>
            <div><dt>Booking link</dt><dd>Not detected</dd></div>
          </dl>
        </div>
      </div>
      <div className="front-copy">
        <span className="front-kicker"><FileCheck2 size={19}/> Client reports</span>
        <h2>Show them what<br/> you’d fix first.</h2>
        <p>Share a report with the numbers behind your pitch. Each finding comes with an explanation and a practical next step.</p>
        <a className="front-link" href="/sample">Read a sample report <ArrowUpRight size={18} /></a>
      </div>
    </section>
  );
}

export default function Landing() {
  useEffect(() => {
    // Providers may fall back to the configured Site URL instead of /dashboard.
    const url = new URL(location.href);
    const result = authReturn(url);
    if (result.error) location.replace("/login?issue=" + result.error);
    else if (result.callback && url.hash.includes("access_token=")) {
      const reset = new URLSearchParams(url.hash.slice(1)).get("type") === "recovery";
      location.replace((reset ? "/login?reset=1" : "/dashboard") + url.hash);
    }
  }, []);
  return (
    <div className="front">
      <a className="front-skip" href="#main">Skip to content</a>
      <Header/>
      <main id="main">
        <div className="front-intro">
          <div className="front-hero">
            <div className="front-sky">
              <Image src="/images/city-dusk.webp" alt="" fill preload sizes="100vw"/>
            </div>
            <h1>Find your next client.<br/><span>Know what to pitch.</span></h1>
            <p>Foundry helps freelancers and agencies spot website issues and turn them into personalised pitches.</p>
            <PublicCheck/>
          </div>
          <Walkthrough />
        </div>
        <Workspace/>
        <section id="questions" className="front-section front-faq">
          <div>
            <span className="front-kicker">FAQ</span>
            <h2>Common questions</h2>
          </div>
          <div>
            {questions.map(([q,a]) => (
              <details key={q}><summary>{q}<Plus size={21}/></summary><p>{a}</p></details>
            ))}
          </div>
        </section>
        <section className="front-cta">
          <h2>Start with one website.</h2>
          <a className="front-button" href={signup}>Get started free <ArrowRight size={19}/></a>
          <a className="front-link" href="#free-audit">Check a domain</a>
        </section>
      </main>
      <footer className="front-end">
        <div>
          <Brand/>
          <nav aria-label="Footer navigation">
            {links.map(([title,url]) => <a key={url} href={url}>{title}</a>)}
            <a href="/login">Sign in</a>
            <a href="/dashboard">Dashboard</a>
          </nav>
        </div>
        <div className="front-signature" aria-hidden="true">Foundry<span>.</span></div>
      </footer>
    </div>
  );
}
