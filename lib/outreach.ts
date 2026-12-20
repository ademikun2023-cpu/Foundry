import { conversation, serviceFit } from "./service-fit";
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
  for (const id of serviceFit(service).topics) {
    const found = items.find((item) => item.id === id);
    if (found) return found;
  }
}

export function introductoryDraft(
  business: Audit["business"],
  agency: string,
  options: Pick<DraftOptions, "service" | "tone">,
): Outreach {
  const { service, tone } = options;
  const { prompt, offer, intro } = conversation(business, service);
  const name = business.name.replace(/[\r\n]+/g, " ").trim();
  const greeting = (tone === "direct" ? "Hello " : "Hi ") + name + " team,";
  const signature = agency === "Your agency" ? "" : "\n\nBest,\n" + agency;
  const ask =
    tone === "direct"
      ? "Can I send " + offer + "?"
      : "I’d be happy to send over " + offer + " if that would help.";
  return {
    service,
    tone,
    source: "template",
    subject: (service + " for " + name).slice(0, 200),
    email: [
      greeting,
      prompt,
      intro + " " + ask + signature,
      "If this isn’t relevant, let me know and I won’t follow up.",
    ].join("\n\n"),
    dm: [greeting, prompt, intro, ask].join(" "),
    followUp:
      greeting +
      "\n\nIs " +
      service +
      " a priority for " +
      name +
      " right now? I can send " +
      offer +
      " if that would help." +
      signature,
  };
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
  if (!evidence) return introductoryDraft(audit.business, agency, options);
  const direct = tone === "direct";
  const name = audit.business.name.replace(/[\r\n]+/g, " ").trim();
  const greeting = `${direct ? "Hello" : "Hi"} ${name} team,`;
  const topic = {
    speed: "mobile speed",
    reviews: "Google reviews",
    booking: "online booking",
    https: "HTTPS",
    viewport: "mobile layout",
  }[evidence.id];
  const { fact, nextStep: step } = evidence;
  const example = {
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
  }[evidence.id];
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
  const intro = conversation(audit.business, service).intro + " ";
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
    dm: `${greeting} ${intro}${fact} ${dmAsk}`,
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
