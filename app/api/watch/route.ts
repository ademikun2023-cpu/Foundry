import { z } from "zod";
import {
  adminDb,
  ApiError,
  authenticate,
  json,
  readBody,
  route,
} from "@/lib/server";

export async function POST(req: Request) {
  return route(req, async () => {
    const { user } = await authenticate(req);
    const { id, enabled } = await readBody(
      req,
      z.object({ id: z.uuid(), enabled: z.boolean() }),
    );
    const { data, error } = await adminDb().rpc("set_watch", {
      owner_id: user.id,
      audit_id: id,
      enabled,
    });
    if (error) {
      const messages: Record<string, string> = {
        "Website required": "Select a saved audit with a website.",
        "Watch limit":
          "You can monitor three sites at a time. Stop watching one first.",
        "Already watching": "You’re already watching this site.",
      };
      throw new ApiError(
        409,
        messages[error.message] || "Could not change monitoring. Try again.",
      );
    }
    return json({ next: data });
  });
}
