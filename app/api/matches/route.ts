import { track } from "@/lib/product-events";
import { z } from "zod";
import { authenticate, json, quota, readBody, route } from "@/lib/server";
import { directory } from "@/lib/company-directory";
import { directoryMatches } from "@/lib/matches";
import { profileSchema } from "@/lib/agency";

export function POST(req: Request) {
  return route(req, async () => {
    const { db, user } = await authenticate(req);
    const { exclude, ...prefs } = await readBody(
      req,
      profileSchema
        .pick({ service: true, industry: true, market: true })
        .extend({
          exclude: z.array(z.string().max(256)).max(1500),
        }),
      420000,
    );
    const result = directoryMatches(directory, prefs, new Set(exclude));
    if (result.matches.length) await quota(db, "search");
    await track(user.id, result.matches.length ? "search" : "empty");
    return json(result);
  });
}
