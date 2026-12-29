import { z } from "zod";
import { directoryEntry } from "@/lib/company-directory";
import {
  adminDb,
  ApiError,
  authenticate,
  json,
  readBody,
  route,
} from "@/lib/server";

export function POST(req: Request) {
  return route(req, async () => {
    const { user } = await authenticate(req);
    const { website } = await readBody(
      req,
      z.object({ website: z.url().max(2048) }),
    );
    const entry = directoryEntry(website);
    if (!entry) throw new ApiError(404, "This company is no longer listed.");
    const { error } = await adminDb().rpc("save_leads", {
      owner_id: user.id,
      items: [entry],
    });
    if (error)
      throw new ApiError(
        error.code === "P0001" ? 409 : 503,
        error.code === "P0001"
          ? "Your inbox is full. Audit or remove a lead first."
          : "Could not save this company.",
      );
    return json({ business: entry });
  });
}
