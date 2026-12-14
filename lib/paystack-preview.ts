import { randomUUID } from "node:crypto";
import { billingAmount, providerCode } from "./billing-catalog";
import { PLANS } from "./plans";
import { paymentUrl, paystack, transactionPlan, validatePayment, verifyPlan, type Transaction } from "./paystack";

// The preview never writes to Supabase or grants access to a real account.
export function testOrigin() {
  const host = process.env.VERCEL_URL;
  if (process.env.VERCEL_ENV !== "preview" ||
      process.env.VERCEL_GIT_COMMIT_REF !== "paystack-test" ||
      !host || !/^[a-z0-9-]+\.vercel\.app$/.test(host)) return null;
  return "https://" + host;
}

function requireSandbox() {
  const origin = testOrigin();
  if (!origin || !process.env.PAYSTACK_SECRET_KEY?.startsWith("sk_test_"))
    throw new Error("Paystack test environment required");
  return origin;
}

type TestPlan = {
  domain: string; name: string; plan_code: string; currency: string;
  interval: string; amount: number; is_archived?: boolean; is_deleted?: boolean;
};

export async function matchTestPlans() {
  requireSandbox();
  const plans = await paystack<TestPlan[]>("/plan?perPage=100");
  return PLANS.flatMap((p) => (["monthly", "yearly"] as const).map((interval) => {
    const name = "Foundry " + p.name + (interval === "monthly" ? " Monthly" : " Yearly");
    const amount = billingAmount(p.key, interval, "NGN");
    const matches = plans.filter((v) =>
      v.domain === "test" && !v.is_archived && !v.is_deleted &&
      v.name.trim() === name && v.currency === "NGN" &&
      v.interval === (interval === "monthly" ? "monthly" : "annually") &&
      amount !== null && v.amount === amount && /^PLN_[a-zA-Z0-9]+$/.test(v.plan_code)
    );
    const code = matches.length === 1 ? matches[0].plan_code : null;
    const connected = !!code && providerCode(p.key, interval, "NGN") === code;
    return { plan: p.key, name, interval, amount, code, connected };
  }));
}

export async function openTestCheckout(code: string) {
  const origin = requireSandbox();
  const choice = (await matchTestPlans()).find((p) => p.connected && p.code === code);
  if (!choice) throw new Error("Test plan mismatch");
  await verifyPlan(choice.plan, choice.interval, "NGN");
  const reference = "foundry-test-" + randomUUID();
  const result = await paystack<{ authorization_url: string; reference: string }>(
    "/transaction/initialize", {
      email: reference + "@example.com", amount: String(choice.amount),
      currency: "NGN", reference, plan: code, channels: ["card"],
      callback_url: origin + "/paystack-test",
    },
  );
  if (result.reference !== reference) throw new Error("Reference mismatch");
  return paymentUrl(result.authorization_url);
}

export async function verifyTestReturn(reference: string) {
  requireSandbox();
  if (!/^foundry-test-[a-f0-9-]{36}$/.test(reference)) return false;
  const tx = await paystack<Transaction & { domain: string }>(
    "/transaction/verify/" + reference,
  );
  if (tx.domain !== "test" || tx.customer?.email !== reference + "@example.com")
    return false;
  const code = transactionPlan(tx);
  if (!code) return false;
  return validatePayment(tx, reference, code).currency === "NGN";
}
