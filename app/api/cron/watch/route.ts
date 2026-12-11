import { adminDb, json, route } from "@/lib/server";
import { runAudit } from "@/lib/audit";
import { snapshot } from "@/lib/toolkit";
export const maxDuration = 300;
const day = 86400000;
export async function GET(req: Request) {
  if (
    !process.env.CRON_SECRET ||
    req.headers.get("authorization") !== "Bearer " + process.env.CRON_SECRET
  )
    return json({ error: "Unauthorized" }, 401);
  return route(req, async () => {
    const db = adminDb();
    const { data, error } = await db
      .from("audits")
      .select("id,watch_next,payload,watch_history")
      .lte("watch_next", new Date().toISOString())
      .order("watch_next")
      .limit(20);
    if (error) throw error;
    let completed = 0,
      failed = 0;
    // Claim only the current wave. An interrupted run becomes eligible tomorrow.
    for (let i = 0; i < data.length; i += 4) {
      await Promise.all(
        data.slice(i, i + 4).map(async (row) => {
          const lease = new Date(Date.now() + 3600000).toISOString();
          const claim = await db
            .from("audits")
            .update({ watch_next: lease })
            .eq("id", row.id)
            .eq("watch_next", row.watch_next)
            .select("id");
          if (claim.error) throw claim.error;
          if (!claim.data.length) return;
          let point;
          try {
            const { name, website } = row.payload.business;
            const audit = await runAudit({ name, website });
            if (
              audit.metrics.https !== null ||
              audit.metrics.performance !== null
            )
              point = snapshot(audit.metrics, audit.createdAt);
          } catch {
            /* Preserve the last reliable measurements. */
          }
          const result = await db
            .from("audits")
            .update({
              watch_history: point
                ? [...row.watch_history, point].slice(-12)
                : row.watch_history,
              watch_next: new Date(Date.now() + 7 * day).toISOString(),
              watch_failed: !point,
            })
            .eq("id", row.id)
            .eq("watch_next", lease)
            .select("id");
          if (result.error) throw result.error;
          if (result.data.length) point ? completed++ : failed++;
        }),
      );
    }
    return json({ completed, failed });
  });
}
