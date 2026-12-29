import { adminDb } from "./server";
import type { PreviewOutcome } from "./import-prospects";

export async function recordImport(
  owner: string,
  result: PreviewOutcome | "validation" | "capacity" | "storage" | "saved",
  added = 0,
  skipped = 0,
) {
  try {
    const { error } = await adminDb()
      .rpc("record_import", {
        owner,
        result,
        added_count: added,
        skipped_count: skipped,
      })
      .abortSignal(AbortSignal.timeout(2500));
    if (error) console.warn("Import counter unavailable");
  } catch {
    // Statistics should never cause a successful save to appear to fail.
    console.warn("Import counter unavailable");
  }
}
