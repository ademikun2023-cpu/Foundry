import { createHmac } from "node:crypto";
import { z } from "zod";
import { ApiError, adminDb, json, readBody, route } from "@/lib/server";
import { parsePublicUrl, fetchPublicHtml } from "@/lib/safe-fetch";
import { inspectHtml } from "@/lib/audit";
export const maxDuration = 25;
export async function POST(req: Request) {
  return route(req, async () => {
    const { website } = await readBody(
      req,
      z.object({ website: z.string().trim().min(3).max(2048) }),
      4096,
    );
    let url: URL;
    try {
      url = parsePublicUrl(
        /^https?:\/\//i.test(website) ? website : "https://" + website,
      );
    } catch {
      throw new ApiError(400, "Enter a public website, like example.com.");
    }
    const db = adminDb();
    const ip =
      req.headers.get("x-vercel-forwarded-for")?.split(",")[0].trim() ||
      "local";
    const digest = (v: string) =>
      createHmac("sha256", process.env.SUPABASE_SERVICE_ROLE_KEY!)
        .update("preview:" + new Date().toISOString().slice(0, 13) + ":" + v)
        .digest("hex");
    const { data, error } = await db.rpc("allow_preview", {
      visitor: digest(ip),
      host_key: digest(url.hostname.replace(/^www\./, "")),
    });
    if (error)
      throw new ApiError(503, "Free checks are temporarily unavailable.");
    if (!data)
      throw new ApiError(
        429,
        "Free check limit reached. Try again next hour or sign in.",
      );
    try {
      const home = await fetchPublicHtml(url.origin);
      const { https, mobileViewport, booking } = inspectHtml(
        home.html,
        home.url,
      );
      return json({
        website: url.origin,
        checkedHost: new URL(home.url).hostname,
        https,
        mobileViewport,
        booking,
      });
    } catch {
      throw new ApiError(
        422,
        "We couldn’t read that homepage. Check the address or try another site.",
      );
    }
  });
}
