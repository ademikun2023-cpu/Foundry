import { z } from "zod";
import { ApiError, authenticate, json, readBody, route } from "@/lib/server";
import { directoryEntry } from "@/lib/company-directory";
import { deliveryReady } from "@/lib/reminders";

function preference(req: Request) {
  return route(req, async () => {
    const { db } = await authenticate(req);
    if (
      req.method === "GET" &&
      new URL(req.url).searchParams.has("suggestion")
    ) {
      const { data, error } = await db.rpc("weekly_suggestion");
      if (error)
        throw new ApiError(503, "Could not load the latest suggestion.");
      return json({
        website: data,
        entry: data ? (directoryEntry(data) ?? null) : null,
      });
    }
    const settings =
      req.method === "PUT"
        ? await readBody(req, z.object({ enabled: z.boolean() }).strict(), 128)
        : {};
    const { data, error } = await db.rpc("reminder_preference", settings);
    if (error || typeof data !== "boolean")
      throw new ApiError(503, "Could not confirm your reminder preference.");
    return json({ enabled: data, ready: deliveryReady() });
  });
}
export { preference as GET, preference as PUT };
