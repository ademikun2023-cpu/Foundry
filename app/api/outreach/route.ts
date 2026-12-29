import { track } from "@/lib/product-events";
import { z } from "zod";
import {
  ApiError,
  adminDb,
  authenticate,
  json,
  quota,
  readBody,
  route,
} from "@/lib/server";
import { composeDraft, draftEvidence, suggestFocus } from "@/lib/outreach";
import { DRAFT_TOPICS, type Audit } from "@/lib/types";
import { suggestCopy } from "@/lib/draft-provider";
export const maxDuration = 45;
export async function POST(req: Request) {
  return route(req, async () => {
    const { db, user } = await authenticate(req);
    const { auditId, agency, service, tone, focus, useAI, instructions } =
      await readBody(
        req,
        z.object({
          auditId: z.uuid(),
          focus: z.enum(DRAFT_TOPICS).optional(),
          useAI: z.boolean().default(false),
          instructions: z.string().trim().max(500).optional(),
          agency: z.string().trim().min(2).max(100),
          service: z
            .string()
            .trim()
            .min(2)
            .max(160)
            .default("Website improvements"),
          tone: z.enum(["friendly", "direct"]).default("friendly"),
        }),
      );
    const { data, error } = await db
      .from("audits")
      .select("payload")
      .eq("id", auditId)
      .single();
    if (error || !data) throw new ApiError(404, "Audit not found.");
    const audit = data.payload as Audit;
    const choices = draftEvidence(audit);
    const evidence = focus
      ? choices.find((item) => item.id === focus)
      : suggestFocus(choices, service);
    if (focus && !evidence)
      throw new ApiError(400, "That finding isn’t available in this audit.");
    if (useAI || instructions) {
      const account = await db.rpc("get_account");
      if (account.error)
        throw new ApiError(503, "Could not verify your subscription.");
      if (!["starter", "growth", "agency"].includes(account.data?.plan))
        throw new ApiError(
          403,
          "Custom Claude drafts require an active paid plan.",
        );
      if (!useAI || !evidence || audit.demo)
        throw new ApiError(
          400,
          "Select a verified finding for custom drafting.",
        );
      if (!process.env.ANTHROPIC_API_KEY || !process.env.ANTHROPIC_MODEL)
        throw new ApiError(
          503,
          "Claude is not connected yet. Choose a standard draft.",
        );
    }
    await quota(db, "outreach");
    const copy =
      useAI && evidence && !audit.demo
        ? await suggestCopy(audit.business.name, audit.createdAt, evidence, {
            service,
            tone,
            instructions,
          })
        : undefined;
    const outreach = composeDraft(
      audit,
      agency,
      { service, tone },
      evidence,
      copy,
    );
    // Separate column prevents a concurrent stage/note edit from being overwritten.
    const { error: saveError } = await adminDb()
      .from("audits")
      .update({ outreach })
      .eq("id", auditId)
      .eq("user_id", user.id);
    if (saveError) throw new ApiError(503, "Draft could not be saved.");
    await track(user.id, "draft");
    return json({ outreach });
  });
}
