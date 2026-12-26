import { adminDb } from "./server";

export type BrowserEvent = "visit" | "setup" | "skip" | "copy";
export async function track(
  owner: string,
  kind: BrowserEvent | "search" | "empty" | "intro" | "draft",
) {
  if (!process.env.SUPABASE_SERVICE_ROLE_KEY) return;
  try {
    const { error } = await adminDb()
      .rpc("record_product_event", { owner, event_kind: kind })
      .abortSignal(AbortSignal.timeout(1500));
    if (error) console.warn("Product event unavailable");
  } catch {
    // Analytics must never make a completed, metered action look unsuccessful.
    console.warn("Product event unavailable");
  }
}
