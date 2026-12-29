import { z } from "zod";
import { authenticate, json, readBody, route } from "@/lib/server";
import { recordImport } from "@/lib/import-health";
import { previewOutcomes } from "@/lib/import-prospects";

export function POST(req: Request) {
  return route(req, async () => {
    const { user } = await authenticate(req);
    const { reason } = await readBody(
      req,
      z.strictObject({ reason: z.enum(previewOutcomes) }),
      128,
    );
    await recordImport(user.id, reason);
    return json({ ok: true });
  });
}
