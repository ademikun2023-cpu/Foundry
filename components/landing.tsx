"use client";

import { useEffect, useState } from "react";
import { authReturn } from "@/lib/auth-return";
import Image from "next/image";
import {
  Activity,
  AudioLines,
  BadgeCheck,
  BookOpen,
  CalendarCheck,
  Check,
  ChevronDown,
  Compass,
  FileText,
  Gauge,
  Globe2,
  Layers3,
  Mail,
  MapPin,
  Menu,
  MousePointer2,
  Search,
  ShieldCheck,
  SlidersHorizontal,
  Sparkles,
  Store,
  X,
} from "lucide-react";
import PublicCheck from "./public-check";
import Brand, { Wordmark } from "./brand";

const steps = [
  {
    id: "find",
    label: "Find the signal",
    icon: Search,
    heading: "A little research. A much better starting point.",
    copy: "Start with a business website, or search a niche and city when discovery is available. Bring the public signals into one clear view.",
  },
  {
    id: "audit",
    label: "See the evidence",
    icon: Gauge,
    heading: "Specific findings. A reason to get in touch.",
    copy: "Read the measurements behind an opportunity score. Know what was checked, what needs attention, and what is still unknown.",
  },
  {
    id: "draft",
    label: "Make it personal",
    icon: Mail,
    heading: "Turn an observation into a conversation.",
    copy: "Create an editable email, DM, and follow-up from your audit findings. Set your service and tone, then review every word before you send.",
  },
] as const;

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
  const [menu, setMenu] = useState(false);
  const [step, setStep] = useState(1);
  return (
    <div className="foundry-home">
      <a className="skip-link" href="#main">
        Skip to content
      </a>
      <header className="home-nav">
        <Brand />
        <nav className="desktop-links" aria-label="Main navigation">
          <a href="#how-it-works">How it works</a>
          <a href="#workspace">The workspace</a>
          <a href="#questions">Questions</a>
        </nav>
        <div className="home-nav-actions">
          <a className="nav-signin" href="/login">
            Sign in
          </a>
          <a className="btn ink" href="/login?mode=signup">
            Get started
          </a>
          <button
            className="home-menu-toggle icon-btn"
            aria-label={menu ? "Close menu" : "Open menu"}
            aria-expanded={menu}
            aria-controls="home-mobile-nav"
            onClick={() => setMenu(!menu)}
          >
            {menu ? <X size={22} /> : <Menu size={22} />}
          </button>
        </div>
        {menu && (
          <nav
            id="home-mobile-nav"
            className="home-mobile-nav"
            aria-label="Mobile navigation"
            onKeyDown={(e) => {
              if (e.key === "Escape") setMenu(false);
            }}
          >
            <a href="#how-it-works" onClick={() => setMenu(false)}>
              <Compass size={19} />
              How it works
            </a>
            <a href="#workspace" onClick={() => setMenu(false)}>
              <Layers3 size={19} />
              The workspace
            </a>
            <a href="#questions" onClick={() => setMenu(false)}>
              <BookOpen size={19} />
              Questions
            </a>
            <a href="/dashboard?sample=1" className="nav-preview">
              <Image
                src="/images/neighborhood-cafe.webp"
                alt=""
                width={64}
                height={48}
              />
              <span>
                Take a look inside<small>Explore the sample workspace</small>
              </span>
            </a>
            <a href="/login">Sign in to your account</a>
          </nav>
        )}
      </header>

      <main id="main">
        <section className="home-hero" aria-labelledby="hero-title">
          <div className="hero-heading">
            <span className="home-eyebrow">
              <AudioLines size={17} /> LESS GUESSWORK. MORE GOOD WORK.
            </span>
            <h1 id="hero-title">
              Your next client.
              <br />
              <em>Hiding in plain sight.</em>
            </h1>
            <p>
              Find the businesses you can help.
              <br className="desktop-break" /> Bring the evidence that starts a
              better conversation.
            </p>
            <PublicCheck />
            <div className="hero-actions">
              <a href="/dashboard?sample=1" className="sample-link">
                <Layers3 size={17} /> Explore the workspace
              </a>
            </div>
          </div>
          <div className="hero-scene">
            <div className="scene-orbit" aria-hidden="true" />
            <div className="scene-caption scene-caption-left">
              <span className="little-cross" aria-hidden="true">
                +
              </span>
              <p>
                Real businesses.
                <br />
                Room to grow.
              </p>
              <small>
                Built for agencies
                <br />
                with an eye for opportunity.
              </small>
            </div>
            <figure className="hero-photo">
              <Image
                src="/images/neighborhood-cafe.webp"
                alt="A neighborhood café storefront"
                width={1400}
                height={933}
                sizes="(max-width: 600px) 90vw, 600px"
                preload
              />
              <figcaption>A world of local opportunity.</figcaption>
            </figure>
            <div className="floating-note note-signal">
              <span className="note-icon">
                <Search size={20} />
              </span>
              <div>
                <strong>Find your focus.</strong>
                <p>
                  One niche. One city.
                  <br />A clearer starting point.
                </p>
              </div>
            </div>
            <div className="floating-note note-speed">
              <span className="note-icon peach">
                <Gauge size={21} />
              </span>
              <div>
                <small>ILLUSTRATIVE AUDIT</small>
                <strong>Mobile performance</strong>
                <div className="mini-meter">
                  <span />
                </div>
                <p>
                  <b>36 / 100</b> <span>Worth a closer look</span>
                </p>
              </div>
            </div>
            <div className="floating-note note-proof">
              <span className="proof-check">
                <Check size={20} />
              </span>
              <div>
                <strong>Lead with proof.</strong>
                <p>Not another generic pitch.</p>
              </div>
            </div>
            <div className="scene-caption scene-caption-right">
              <Sparkles size={23} />
              <p>
                Less noise.
                <br />
                More possibility.
              </p>
            </div>
          </div>
          <p className="scene-disclaimer">
            Example measurements, not an audit of the pictured business.
          </p>
        </section>

        <section
          className="signal-strip"
          aria-label="What Foundry brings together"
        >
          <span>THE SIGNALS BEHIND THE STORY</span>
          <div>
            <Gauge />
            Website performance
          </div>
          <div>
            <MapPin />
            Local presence
          </div>
          <div>
            <CalendarCheck />
            Booking visibility
          </div>
          <div>
            <Mail />
            Personal outreach
          </div>
        </section>

        <section id="how-it-works" className="home-section how-section">
          <div className="section-title">
            <span className="home-eyebrow">FROM RESEARCH TO REACHING OUT</span>
            <h2>
              Less digging.
              <br />
              <em>More connecting.</em>
            </h2>
            <p>
              A focused workflow for finding a business, understanding its gaps,
              and making your first move.
            </p>
          </div>
          <div className="workflow-demo">
            <div
              className="workflow-tabs"
              role="group"
              aria-label="Explore the workflow"
            >
              {steps.map((s, i) => (
                <button
                  key={s.id}
                  aria-pressed={step === i}
                  onClick={() => setStep(i)}
                >
                  <s.icon size={18} />
                  {s.label}
                </button>
              ))}
            </div>
            <div className="workflow-content" key={step}>
              <div className="workflow-copy">
                <span className="feature-icon">
                  {step === 0 ? (
                    <Compass />
                  ) : step === 1 ? (
                    <Activity />
                  ) : (
                    <Mail />
                  )}
                </span>
                <h3>{steps[step].heading}</h3>
                <p>{steps[step].copy}</p>
                <a href="/dashboard?sample=1" className="btn">
                  Try the sample workspace
                </a>
                <small>Illustrative data. No account needed.</small>
              </div>
              <div className="product-preview">
                <div className="preview-toolbar">
                  <Wordmark />
                  <span>Sample workspace</span>
                </div>
                {step === 0 ? (
                  <div className="preview-find">
                    <span className="home-eyebrow">A FOCUSED START</span>
                    <h4>Where should we look?</h4>
                    <div>
                      <Store size={18} />
                      <span>Home services</span>
                    </div>
                    <div>
                      <MapPin size={18} />
                      <span>Miami, Florida</span>
                    </div>
                    <p>
                      <ShieldCheck size={16} /> Research first. Outreach second.
                    </p>
                  </div>
                ) : step === 1 ? (
                  <div className="preview-audit">
                    <div className="preview-business">
                      <span>
                        <Store size={23} />
                      </span>
                      <div>
                        <h4>Harbor Plumbing</h4>
                        <p>Fictional sample business</p>
                      </div>
                      <span className="sample-badge">SAMPLE</span>
                    </div>
                    <div className="preview-metrics">
                      <div>
                        <Gauge size={19} />
                        <strong>
                          36<small>/100</small>
                        </strong>
                        <span>Mobile performance</span>
                      </div>
                      <div>
                        <Activity size={19} />
                        <strong>
                          8.2<small>s</small>
                        </strong>
                        <span>Lab load time (LCP)</span>
                      </div>
                    </div>
                    <div className="preview-finding">
                      <BadgeCheck size={21} />
                      <div>
                        <strong>The finding, not a guess.</strong>
                        <p>
                          Slow mobile performance is a reason to investigate. It
                          isn’t a measurement of lost sales.
                        </p>
                      </div>
                    </div>
                    <div className="preview-footer">
                      <FileText size={15} /> Every score has a story behind it.
                    </div>
                  </div>
                ) : (
                  <div className="preview-draft">
                    <div className="draft-address">
                      <Mail size={17} />
                      <span>A website observation for Harbor Plumbing</span>
                    </div>
                    <p>Hi Harbor Plumbing team,</p>
                    <p>
                      Your sample mobile audit scored <mark>36/100</mark>, with
                      a lab load time of <mark>8.2 seconds</mark>.
                    </p>
                    <p>
                      I work on website improvements. Would a short report with
                      practical next steps be useful?
                    </p>
                    <div className="draft-state">
                      <Check size={15} />
                      Editable draft · Nothing sent
                    </div>
                  </div>
                )}
              </div>
            </div>
          </div>
        </section>

        <section id="workspace" className="home-section workspace-story">
          <div className="story-photo">
            <Image
              src="/images/neighborhood-cafe.webp"
              alt="Independent neighborhood storefront"
              width={1400}
              height={933}
              sizes="(max-width: 760px) 100vw, 50vw"
            />
            <div className="story-photo-label">
              <Store size={21} />
              <span>
                Small businesses.
                <br />
                <strong>Meaningful opportunities.</strong>
              </span>
            </div>
          </div>
          <div className="story-copy">
            <span className="home-eyebrow">
              ONE PLACE TO MOVE THINGS FORWARD
            </span>
            <h2>
              A little structure.
              <br />
              <em>A lot more clarity.</em>
            </h2>
            <p>
              Keep your research close and your next step closer. From the first
              audit to the follow-up that matters.
            </p>
            <div className="story-feature">
              <Layers3 />
              <div>
                <h3>A pipeline with context.</h3>
                <p>
                  Save prospects, track stages, and keep notes with the original
                  findings.
                </p>
              </div>
            </div>
            <div className="story-feature">
              <FileText />
              <div>
                <h3>Reports worth sharing.</h3>
                <p>
                  Give business owners a clear view of the evidence, with your
                  agency’s identity.
                </p>
              </div>
            </div>
            <div className="story-feature">
              <SlidersHorizontal />
              <div>
                <h3>Your service. Your voice.</h3>
                <p>
                  Tailor your outreach drafts and keep the final word on what
                  gets sent.
                </p>
              </div>
            </div>
            <a href="/dashboard?sample=1&view=prospects" className="btn ink">
              Look around the workspace
            </a>
          </div>
        </section>

        <section className="evidence-band">
          <ShieldCheck size={32} />
          <h2>
            Useful signals.
            <br />
            <em>Honest limits.</em>
          </h2>
          <p>
            A score tells you where to look, not who will buy. Foundry separates
            measured data, estimated signals, and unknowns—so your pitch stays
            grounded.
          </p>
          <a href="/sample" className="btn">
            Read a sample report
          </a>
        </section>

        <section id="questions" className="home-section home-faq">
          <div>
            <span className="home-eyebrow">A FEW THINGS WORTH KNOWING</span>
            <h2>
              Good questions.
              <br />
              <em>Clear answers.</em>
            </h2>
          </div>
          <div className="faq-questions">
            {[
              [
                "Who is Foundry for?",
                "Agencies and freelancers who help local businesses with websites, visibility, and customer journeys. Start with a niche you know and a problem you can solve.",
              ],
              [
                "Can I start with a website I already know?",
                "Yes. Paste a website URL to run a direct audit. Business discovery is separate and depends on Google Places availability; direct audits do not require it.",
              ],
              [
                "What do the audits actually measure?",
                "Foundry checks available website performance data, HTTPS, mobile viewport and likely booking links. When business search is available, it can compare review counts within the returned local sample. Missing data stays marked as unknown.",
              ],
              [
                "Does Foundry send messages for me?",
                "No. It prepares editable outreach drafts for you to review and copy. AI-assisted drafts are available when the AI provider is connected; otherwise the tool uses evidence-based templates.",
              ],
            ].map(([q, a]) => (
              <details key={q}>
                <summary>
                  {q}
                  <ChevronDown size={19} />
                </summary>
                <p>{a}</p>
              </details>
            ))}
          </div>
        </section>
        <section className="home-cta">
          <span className="home-eyebrow">
            <MousePointer2 size={18} /> YOUR NEXT GOOD CONVERSATION
          </span>
          <h2>
            It starts with
            <br />
            <em>a closer look.</em>
          </h2>
          <a className="btn primary" href="/login?mode=signup">
            Start your first audit
          </a>
          <p>
            Or <a href="/dashboard?sample=1">explore a sample</a> at your own pace.
          </p>
        </section>
      </main>
      <footer className="home-footer">
        <Brand />
        <span>Find the opportunity. Bring the evidence.</span>
        <nav aria-label="Footer navigation">
          <a href="/login">Sign in</a>
          <a href="/dashboard">Workspace</a>
          <a
            href="https://unsplash.com/photos/iEBZlElPSHo"
            target="_blank"
            rel="noopener noreferrer"
          >
            Photography: Benjamin Cheng
          </a>
        </nav>
      </footer>
    </div>
  );
}
