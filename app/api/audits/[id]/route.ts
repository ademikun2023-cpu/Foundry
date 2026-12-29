import { outreachSchema } from "@/lib/agency";
import { z } from "zod";
import { ApiError, authenticate, json, readBody, route } from "@/lib/server";
type Context = { params: Promise<{ id: string }> };
export async function PATCH(req: Request, context: Context) {
  return route(req, async () => {
    const { id } = await context.params;
    if (!z.uuid().safeParse(id).success)
      throw new ApiError(400, "Invalid audit ID.");
    const { db } = await authenticate(req);
    const body = await readBody(
      req,
      z.object({
        currency: z.enum(["USD", "NGN"]).optional(),
        deal_amount: z
          .number()
          .nonnegative()
          .max(99999999999.99)
          .multipleOf(0.01)
          .nullable()
          .optional(),
        won: z.boolean().optional(),
        replied: z.boolean().optional(),
        meeting: z.boolean().optional(),
        stage: z
          .enum(["New lead", "Contacted", "Interested", "Closed"])
          .optional(),
        notes: z.string().max(5000).optional(),
        followUpDate: z.iso.date().nullable().optional(),
        outreach: outreachSchema.optional(),
      }),
    );
    const { followUpDate, ...rest } = body;
    const { data, error } = await db
      .from("audits")
      .update({
        ...rest,
        ...(followUpDate !== undefined ? { follow_up_date: followUpDate } : {}),
      })
      .eq("id", id)
      .select("id,won,won_at")
      .single();
    if (error || !data) throw new ApiError(404, "Audit not found.");
    return json({ ok: true, won: data.won, won_at: data.won_at });
  });
}
export async function DELETE(req: Request, context: Context) {
  return route(req, async () => {
    const { id } = await context.params;
    const { db } = await authenticate(req);
    const { data, error } = await db
      .from("audits")
      .delete()
      .eq("id", id)
      .select("id");
    if (error) throw new ApiError(500, "Could not delete audit.");
    if (!data?.length) throw new ApiError(404, "Audit not found.");
    return json({ ok: true });
  });
}
