import { notFound, redirect } from "next/navigation";
import { matchTestPlans, openTestCheckout, testOrigin, verifyTestReturn } from "@/lib/paystack-preview";

export const dynamic = "force-dynamic";
export const metadata = { title: "Paystack test checkout", robots: { index: false } };

async function checkout(data: FormData) {
  "use server";
  if (!testOrigin()) notFound();
  const url = await openTestCheckout(String(data.get("code"))).catch(() => null);
  redirect(url || "/paystack-test?error=checkout");
}

export default async function TestCheckout({ searchParams }: {
  searchParams: Promise<{ reference?: string; error?: string }>;
}) {
  if (!testOrigin()) notFound();
  const { reference, error } = await searchParams;
  const hasKey = process.env.PAYSTACK_SECRET_KEY?.startsWith("sk_test_");
  const plans = hasKey ? await matchTestPlans().catch(() => null) : null;
  const verified = reference && hasKey
    ? await verifyTestReturn(reference).catch(() => false) : null;
  return (
    <main style={{maxWidth: 720, margin: "7vh auto", padding: "0 20px", lineHeight: 1.5}}>
      <strong style={{color: "var(--rose-dark)"}}>Foundry / Test mode</strong>
      <h1>Test a subscription</h1>
      <p>Use Paystack’s test payment options. This preview never upgrades a real account.</p>
      {!hasKey ? <p role="status">Waiting for a Paystack test secret key and a fresh preview deployment.</p>
        : !plans ? <p role="alert">Couldn’t read the plans. Check the Foundry test key and try again.</p> : null}
      {error && <p role="alert">Couldn’t open checkout. Check the selected plan in Paystack.</p>}
      {verified !== null && <p role="status">{verified ? "Test payment verified." : "Test payment not verified."}</p>}
      {plans?.map(({name, amount, code, connected}) => (
        <form key={name} action={checkout} style={{display: "flex", alignItems: "center", justifyContent: "space-between", flexWrap:"wrap", gap:12, padding:"16px 0", borderTop:"1px solid var(--line)"}}>
          <div><strong>{name}</strong><br/>
            {amount && "₦" + (amount / 100).toLocaleString("en-NG")}
            <br/><small>{code ?? "No unique matching plan"}</small>
          </div>
          <button name="code" value={code ?? ""} disabled={!connected}
            style={{padding:"12px 18px", background:"var(--rose-dark)", color:"white", border:"none", borderRadius:24}}>
            {connected ? "Test checkout" : code ? "Awaiting connection" : "Check plan"}
          </button>
        </form>
      ))}
    </main>
  );
}
