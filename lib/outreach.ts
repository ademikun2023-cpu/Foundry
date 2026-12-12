import type { Audit, DraftOptions, DraftTopic, Outreach } from "./types";

export type DraftEvidence = {
  id: DraftTopic;
  title: string;
  fact: string;
  source: string;
  nextStep: string;
};

// Only measurements from the saved audit may become a pitch. Unknown != failed.
export function draftEvidence(audit: Audit): DraftEvidence[] {
  const m = audit.metrics;
  const evidence: DraftEvidence[] = [];
  function add(id: DraftTopic, title: string, fact: string, nextStep: string) {
    const finding = audit.findings.find(
      (f) => f.title === title && f.severity === "opportunity",
    );
    if (finding)
      evidence.push({ id, title, fact, nextStep, source: finding.source });
  }
  if (m.performance != null && m.performance >= 0 && m.performance < 90) {
    const paint =
      m.lcpMs != null && m.lcpMs > 0
        ? ` The largest visible element took ${(m.lcpMs / 1000).toFixed(1)} seconds to appear in that test.`
        : "";
    add(
      "speed",
      "Mobile performance",
      `In a mobile lab test, your site scored ${m.performance}/100 for performance.${paint}`,
      "check whether images or scripts are slowing down the first screen",
    );
  }
  if (
    m.reviewCount != null &&
    m.reviewBenchmark != null &&
    m.reviewCount >= 0 &&
    m.reviewCount < m.reviewBenchmark
  )
    add(
      "reviews",
      "Reviews in this search sample",
      `Your listing showed ${m.reviewCount} Google review${m.reviewCount === 1 ? "" : "s"}. The median for the other businesses in this search was ${m.reviewBenchmark}.`,
      "map out a simple way to ask customers for honest reviews after each job",
    );
  if (m.booking === "not_detected")
    add(
      "booking",
      "Booking visibility",
      "Our homepage check didn’t pick up a booking link. It may be in a widget or on another page.",
      "walk through the booking process on a phone and flag any confusing steps",
    );
  if (m.https === false)
    add(
      "https",
      "HTTPS",
      "The homepage we checked loaded over HTTP rather than HTTPS.",
      "check the certificate and how visitors are redirected to HTTPS",
    );
  if (m.mobileViewport === false)
    add(
      "viewport",
      "Mobile viewport",
      "Our homepage check didn’t find a device-width viewport tag.",
      "test how the text and forms fit on a phone",
    );
  return evidence;
}

export function suggestFocus(items: DraftEvidence[], service: string) {
  const matches: Record<DraftTopic, RegExp> = {
    speed: /speed|performance|web vitals/i,
    reviews: /reviews?|reputation|local seo|google business/i,
    booking: /book|appointment|scheduling|conversion/i,
    viewport: /responsive|mobile design|mobile ux/i,
    https: /https|certificate|ssl/i,
  };
  return items.find((item) => matches[item.id].test(service)) ?? items[0];
}

export type DraftCopy = { offer: string; dmAsk: string; followUpAsk: string };

export function composeDraft(
  audit: Audit,
  agency: string,
  options: Pick<DraftOptions, "service" | "tone">,
  evidence?: DraftEvidence,
  copy?: DraftCopy,
): Outreach {
  const { service, tone } = options;
  const direct = tone === "direct";
  const name = audit.business.name.replace(/[\r\n]+/g, " ").trim();
  const greeting = `${direct ? "Hello" : "Hi"} ${name} team,`;
  const topic = evidence
    ? {
        speed: "mobile speed",
        reviews: "Google reviews",
        booking: "online booking",
        https: "HTTPS",
        viewport: "mobile layout",
      }[evidence.id]
    : service;
  const fact =
    evidence?.fact ?? `I’m reaching out about ${service} for ${name}.`;
  const step = evidence?.nextStep ?? "learn what you’d like to improve";
  const example = evidence
    ? {
        booking: [
          "a quick walkthrough of the booking steps",
          "How do customers usually book after hours?",
        ],
        speed: [
          "a breakdown of what loads first",
          "Would it help to see which elements load last on mobile?",
        ],
        reviews: [
          "a sample message for requesting honest feedback",
          "Do you already ask customers for feedback after a visit?",
        ],
        viewport: [
          "a side-by-side mobile preview",
          "Would a phone preview of the layout help?",
        ],
        https: [
          "a short redirect checklist",
          "Would you like me to check where the HTTP link leads?",
        ],
      }[evidence.id]
    : [
        "a few ideas for " + service,
        "Is this a priority for your team right now?",
      ];
  const offer =
    copy?.offer ??
    (direct
      ? `I can ${step}. Should I send ${example[0]}?`
      : `I’d be happy to ${step}. Would ${example[0]} be useful?`);
  const followUp =
    copy?.followUpAsk ??
    (direct
      ? `Would you like ${example[0]}?`
      : `I can send ${example[0]} if it’s helpful. Should I put that together?`);
  const dmAsk = copy?.dmAsk ?? (direct ? `Want ${example[0]}?` : example[1]);
  const signature = agency === "Your agency" ? "" : `\n\nBest,\n${agency}`;
  const intro = evidence
    ? `I work on ${service === "Website improvements" ? "website improvements" : service}. `
    : "";
  return {
    service,
    tone,
    focus: evidence?.id,
    source: copy ? "ai" : "template",
    subject: (direct
      ? `${topic} at ${name}`
      : `A question about ${name}’s ${topic}`
    ).slice(0, 200),
    email: `${greeting}\n\n${fact}\n\n${intro}${offer}${signature}\n\nIf this isn’t relevant, let me know and I won’t follow up.`,
    dm: `${greeting} ${fact} ${dmAsk}`,
    followUp: `${greeting}\n\nFollowing up on my note about ${topic}. ${followUp}${signature}`,
  };
}

export function templateOutreach(
  audit: Audit,
  agency = "Your agency",
  options: Partial<DraftOptions> = {},
): Outreach {
  const items = draftEvidence(audit);
  const service = options.service?.trim() || "Website improvements";
  const evidence = options.focus
    ? items.find((e) => e.id === options.focus)
    : suggestFocus(items, service);
  return composeDraft(
    audit,
    agency,
    { service, tone: options.tone ?? "friendly" },
    evidence,
  );
}
