import { track } from "@/lib/product-events";
import { z } from "zod";
import {
  ApiError,
  authenticate,
  json,
  quota,
  readBody,
  route,
} from "@/lib/server";
import { directoryEntry } from "@/lib/company-directory";
import { introductoryDraft } from "@/lib/outreach";
import { profileSchema } from "@/lib/agency";

export function POST(req: Request) {
  return route(req, async () => {
    const { db, user } = await authenticate(req);
    const { website, name, ...options } = await readBody(
      req,
      profileSchema
        .pick({ service: true, tone: true, name: true })
        .extend({ website: z.url().max(2048) }),
    );
    let business = directoryEntry(website);
    if (!business) {
      const { data, error } = await db
        .from("lead_inbox")
        .select("name,website")
        .eq("website", website)
        .maybeSingle();
      if (error) throw new ApiError(503, "Could not load this lead.");
      if (!data) throw new ApiError(404, "This lead is no longer available.");
      business = data;
    }
    await quota(db, "outreach");
    const outreach = introductoryDraft(business, name, options);
    await track(user.id, "intro");
    return json({ outreach });
  });
}
