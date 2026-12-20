import { directoryEntry } from "@/lib/company-directory";
import { recordImport } from "@/lib/import-health";
import {
  adminDb,
  ApiError,
  authenticate,
  json,
  readBody,
  route,
} from "@/lib/server";
import { parsePublicUrl } from "@/lib/safe-fetch";
import { inspectImport, ImportError } from "@/lib/import-prospects";
import { z } from "zod";

export function GET(req: Request) {
  return route(req, async () => {
    const { db } = await authenticate(req);
    const [activity, inbox] = await Promise.all([
      db
        .from("prospect_events")
        .select("audit_id,kind,at")
        .gte("at", new Date(Date.now() - 16 * 86400000).toISOString())
        .order("at", { ascending: false })
        .limit(1000),
      db
        .from("lead_inbox")
        .select("name,website")
        .order("imported_at")
        .limit(500),
    ]);
    if (activity.error || inbox.error)
      throw new ApiError(
        503,
        "Could not refresh your activity and lead inbox.",
      );
    return json({
      events: activity.data,
      inbox: inbox.data.map((lead) => {
        const entry = directoryEntry(lead.website);
        return entry ? { ...entry, ...lead } : lead;
      }),
    });
  });
}
export function POST(req: Request) {
  return route(req, async () => {
    const { user } = await authenticate(req);
    let result;
    try {
      const { text } = await readBody(
        req,
        z.object({ text: z.string().max(50000) }),
        220000,
      );
      result = inspectImport(text);
      for (const row of result.items) parsePublicUrl(row.website!);
    } catch (e) {
      await recordImport(
        user.id,
        e instanceof ImportError ? e.reason : "validation",
      );
      if (e instanceof ApiError) throw e;
      throw new ApiError(
        400,
        "Check your CSV. Use public websites on standard ports only.",
      );
    }
    const { data, error } = await adminDb().rpc("save_leads", {
      owner_id: user.id,
      items: result.items,
    });
    if (error) {
      await recordImport(
        user.id,
        error.code === "P0001" ? "capacity" : "storage",
      );
      throw new ApiError(
        error.code === "P0001" ? 409 : 503,
        error.code === "P0001"
          ? "Keep at most 500 pending leads. Audit or remove some first."
          : "Could not save the import.",
      );
    }
    const skipped = result.items.length + result.duplicates - data;
    await recordImport(user.id, "saved", data, skipped);
    return json({ added: data, skipped });
  });
}
export function DELETE(req: Request) {
  return route(req, async () => {
    const { db } = await authenticate(req);
    const { website } = await readBody(
      req,
      z.object({ website: z.string().max(2048) }),
    );
    const { error } = await db
      .from("lead_inbox")
      .delete()
      .eq("website", website);
    if (error) throw new ApiError(503, "Could not remove that lead.");
    return json({ ok: true });
  });
}
