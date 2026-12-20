import { z } from "zod";
import { authenticate, json, readBody, route } from "@/lib/server";
import { track } from "@/lib/product-events";

export function POST(req: Request) {
  return route(req, async () => {
    const { user } = await authenticate(req);
    const { kind } = await readBody(
      req,
      z.object({
        kind: z.enum(["visit", "setup", "skip", "copy"]),
      }),
      256,
    );
    await track(user.id, kind);
    return json({ ok: true });
  });
}
