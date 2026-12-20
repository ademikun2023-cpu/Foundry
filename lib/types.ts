export type Stage = "New lead" | "Contacted" | "Interested" | "Closed";
export const STAGES: Stage[] = [
  "New lead",
  "Contacted",
  "Interested",
  "Closed",
];
export type Plan = "free" | "starter" | "growth" | "agency";
export type Business = {
  industry?: import("./service-fit").Industry;
  placeId?: string;
  name: string;
  website: string | null;
  address?: string;
  rating?: number | null;
  reviewCount?: number | null;
  reviewBenchmark?: number | null;
  mapsUrl?: string;
  attribution?: string[];
  sourceToken?: string;
};
export type Metrics = {
  performance: number | null;
  lcpMs: number | null;
  https: boolean | null;
  mobileViewport: boolean | null;
  booking: "detected" | "not_detected" | "unknown";
  bookingUrl: string | null;
  socialLinks: string[];
  emails?: string[];
  phones?: string[];
  contactSource?: string;
  reviewCount: number | null;
  reviewBenchmark: number | null;
};
export type ScorePart = {
  key: string;
  label: string;
  weight: number;
  opportunity: number | null;
  detail: string;
};
export type Scoring = {
  score: number | null;
  coverage: number;
  parts: ScorePart[];
};
export type Finding = {
  title: string;
  evidence: string;
  action: string;
  severity: "opportunity" | "good" | "unknown";
  source: string;
};
export type Snapshot = Pick<
  Metrics,
  "performance" | "lcpMs" | "booking" | "https" | "mobileViewport"
> & { at: string };
export type Activity = { audit_id: string; at: string; kind: string };
export type Deal = {
  deal_amount?: number | null;
  currency?: "NGN" | "USD";
  won?: boolean;
  replied?: boolean;
  meeting?: boolean;
};
export type Audit = Deal & {
  won_at?: string | null;
  watchNext?: string | null;
  watchFailed?: boolean;
  history?: Snapshot[];
  id: string;
  business: Business;
  createdAt: string;
  stage: Stage;
  notes: string;
  metrics: Metrics;
  scoring: Scoring;
  findings: Finding[];
  warnings: string[];
  outreach?: Outreach;
  demo?: boolean;
  followUpDate?: string | null;
};
export const DRAFT_TOPICS = [
  "speed",
  "reviews",
  "booking",
  "https",
  "viewport",
] as const;
export type DraftTopic = (typeof DRAFT_TOPICS)[number];
export type DraftOptions = Pick<AgencyProfile, "service" | "tone"> & {
  focus?: DraftTopic;
  useAI?: boolean;
  instructions?: string;
};
export type Outreach = {
  focus?: DraftTopic;
  subject: string;
  email: string;
  followUp: string;
  source: "template" | "ai";
  dm?: string;
  service?: string;
  tone?: "friendly" | "direct";
};
export type AppConfig = {
  auth: boolean;
  search: boolean;
  audits: boolean;
  ai: boolean;
  billing: boolean;
};
export type Account = {
  isFounder?: boolean;
  plan: Plan;
  usage: { action: string; used: number; allowance: number }[];
  subscriptionStatus: string | null;
  billingInterval?: "monthly" | "yearly" | null;
  renewalStatus?: string | null;
  paidUntil?: string | null;
  hasSubscription?: boolean;
};

export type AgencyProfile = {
  market?: string;
  daily_goal?: number;
  monthly_goal?: number;
  industry?: string;
  name: string;
  logo: string;
  service: string;
  tone: "friendly" | "direct";
};
export const defaultProfile: AgencyProfile = {
  name: "Your agency",
  logo: "",
  service: "Website improvements",
  tone: "friendly",
};
export type AuditJob = {
  id: string;
  business: Business;
  status: "queued" | "running" | "completed" | "failed";
  error: string | null;
  audit_id: string | null;
  created_at: string;
  started_at: string | null;
  attempts: number;
};
export type AuditChanges = Deal & {
  stage?: Stage;
  notes?: string;
  followUpDate?: string | null;
  outreach?: Outreach;
};
