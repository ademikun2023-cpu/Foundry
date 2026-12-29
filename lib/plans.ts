export type PaidPlan = "starter" | "growth" | "agency";
export type BillingInterval = "monthly" | "yearly";
export const PLANS = [
  {
    key: "starter",
    name: "Starter",
    monthly: 15.29,
    yearly: 74,
    audits: 100,
    description: "Build a focused prospecting habit.",
  },
  {
    key: "growth",
    name: "Growth",
    monthly: 106.67,
    yearly: 500.59,
    audits: 500,
    description: "Research more markets, consistently.",
  },
  {
    key: "agency",
    name: "Agency",
    monthly: 185.64,
    yearly: 888.89,
    audits: 2000,
    description: "Room for a busy agency pipeline.",
  },
] as const;
export function usdCents(plan: PaidPlan, interval: BillingInterval) {
  return Math.round(planDetails(plan)[interval] * 100);
}
export const dollars = (amount: number) =>
  new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD",
    maximumFractionDigits: Number.isInteger(amount) ? 0 : 2,
  }).format(amount);
export function planDetails(key: PaidPlan) {
  return PLANS.find((plan) => plan.key === key)!;
}
