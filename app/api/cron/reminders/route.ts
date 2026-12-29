import { adminDb, json, route } from "@/lib/server";
import { deliveryReady, sendReminder, type Reminder } from "@/lib/reminders";

export const maxDuration = 300;
export function GET(req: Request) {
  if (
    !process.env.CRON_SECRET ||
    req.headers.get("authorization") !== "Bearer " + process.env.CRON_SECRET
  )
    return json({ error: "Unauthorized" }, 401);
  return route(req, async () => {
    if (!deliveryReady()) return json({ paused: true, sent: 0 });
    const db = adminDb();
    const { data, error } = await db.rpc("claim_reminders", { batch_size: 60 });
    if (error) throw error;
    let sent = 0,
      failed = 0;
    for (const row of data as Reminder[]) {
      try {
        if (await sendReminder(db, row)) sent++;
        else continue;
      } catch {
        failed++;
      }
      await new Promise((resolve) => setTimeout(resolve, 600));
    }
    return json({ sent, failed }, failed ? 502 : 200);
  });
}
