import type { Business, DraftTopic } from "./types";

const sectors = {
  "Dental care": {
    words: /\b(dent\w*|orthodont\w*|clinics?|health\w*|medical)\b/i,
    action: "book a first appointment",
    question:
      "Do new patients usually call to book their first appointment, or do they book online?",
  },
  Hotels: {
    words:
      /\b(hotels?|hospitality|lodging|accommodation|resorts?|guesthouses?)\b/i,
    action: "book a room directly",
    question:
      "Would you like more guests to book directly through your site instead of a travel platform?",
  },
  Restaurants: {
    words:
      /\b(restaurants?|dining|food|eateries|cafes?|bars?|bistro|kitchen)\b/i,
    action: "reserve a table",
    question:
      "When guests find your menu online, how do you prefer them to reserve a table?",
  },
  "Beauty & wellness": {
    words: /\b(salons?|spas?|beauty|wellness|hair\w*|barbers?)\b/i,
    action: "choose a treatment and book a visit",
    question:
      "Do clients tend to book a treatment online or message you for available times?",
  },
  "Real estate": {
    words:
      /\b(real estate|estate agen\w*|property|properties|realt\w*|lettings?)\b/i,
    action: "request a viewing",
    question:
      "Once someone finds a property they like, how do you prefer them to arrange a viewing?",
  },
  "Online retail": {
    words:
      /\b(fashion|clothing|retail\w*|e[ -]?commerce|stores?|shops?|boutiques?|apparel)\b/i,
    action: "go from a product page to checkout",
    question:
      "Do shoppers usually go straight to checkout or message you with questions first?",
  },
  "Home services": {
    words: /\b(plumb\w*|trades?|repairs?|home services?|contractors?)\b/i,
    action: "request a quote",
    question:
      "When someone needs a quote, is it easier for your team to get a call or a short form with photos?",
  },
  Fitness: {
    words: /\b(gyms?|fitness|pilates|yoga|personal train\w*|sports?)\b/i,
    action: "sign up for a first session",
    question: "How do most new members find and book their first session?",
  },
};
export type Industry = keyof typeof sectors;
export const industries = Object.keys(sectors) as Industry[];
export function sector(value: string) {
  return industries.find((i) => sectors[i].words.test(value));
}
export function category(b: Business) {
  return b.industry ?? sector(b.name);
}

// Ordered by most relevant client type. A specialty shouldn't fall back to
// a pitch for an unrelated measurement just because the audit has one.
type Service = {
  words: RegExp;
  topics: DraftTopic[];
  clients: Industry[];
  angle: string;
  offer: string;
};
const services: Service[] = [
  {
    words: /shopify|e[ -]?commerce|checkout|online store|woocommerce/i,
    topics: ["speed", "viewport"],
    clients: ["Online retail"],
    angle: "shopping on mobile",
    offer: "a quick walkthrough of the steps a mobile visitor takes",
  },
  {
    words: /book|appointment|schedul|reservations?/i,
    topics: ["booking"],
    clients: [
      "Dental care",
      "Beauty & wellness",
      "Hotels",
      "Fitness",
      "Restaurants",
    ],
    angle: "online bookings",
    offer: "a sample mobile booking page",
  },
  {
    words: /seo|reviews?|reputation|google (business|maps)|search engine/i,
    topics: ["reviews"],
    clients: [
      "Home services",
      "Dental care",
      "Real estate",
      "Restaurants",
      "Beauty & wellness",
    ],
    angle: "local search visibility",
    offer: "a few search terms I’d check for your business",
  },
  {
    words: /speed|performance|web vitals|load time/i,
    topics: ["speed"],
    clients: ["Online retail", "Hotels", "Real estate"],
    angle: "page speed",
    offer: "a plan for testing your busiest pages on mobile",
  },
  {
    words: /https|certificate|ssl/i,
    topics: ["https"],
    clients: [],
    angle: "secure connections",
    offer: "a short HTTPS checklist",
  },
  {
    words: /responsive|mobile|ui\/ux|ux design/i,
    topics: ["viewport", "speed"],
    clients: ["Restaurants", "Online retail", "Fitness", "Beauty & wellness"],
    angle: "mobile layout",
    offer: "a mobile layout idea",
  },
  {
    words:
      /social|instagram|tiktok|content|photograph|videograph|branding|graphic design/i,
    topics: [],
    clients: [
      "Restaurants",
      "Beauty & wellness",
      "Online retail",
      "Fitness",
      "Hotels",
    ],
    angle: "visual content",
    offer: "two content ideas tailored to your audience",
  },
  {
    words:
      /copywriting|conversion|lead gen|marketing|ads\b|advertising|funnel/i,
    topics: ["booking"],
    clients: ["Real estate", "Home services", "Fitness", "Dental care"],
    angle: "turning visits into enquiries",
    offer: "a sample call to action for your next campaign",
  },
  {
    words: /web|site|developer|landing page|wordpress|redesign|ui design/i,
    topics: ["speed", "viewport", "booking", "https"],
    clients: [
      "Home services",
      "Real estate",
      "Hotels",
      "Restaurants",
      "Dental care",
    ],
    angle: "website usability",
    offer: "a quick sketch of one page I’d focus on",
  },
];
export function serviceFit(service: string): Service {
  return (
    services.find((s) => s.words.test(service)) ?? {
      words: /$^/,
      topics: [],
      clients: [],
      angle: service,
      offer: "two ideas for your team",
    }
  );
}

export function conversation(b: Business, service: string) {
  const industry = category(b);
  const fit = serviceFit(service);
  const action = industry ? sectors[industry].action : "take the next step";
  return {
    intro: /^(i |we )/i.test(service)
      ? service.replace(/[.!?]+$/, "") + "."
      : "I specialise in " +
        (/^[A-Z][a-z]/.test(service)
          ? service[0].toLowerCase() + service.slice(1)
          : service) +
        ".",
    prompt: industry
      ? sectors[industry].question
      : "What would you most like new visitors to do when they reach your website?",
    offer: fit.offer,
    reason: industry
      ? "Explore " + fit.angle + " for people looking to " + action + "."
      : "Check whether " + fit.angle + " is a priority for this business.",
  };
}
