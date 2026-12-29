import { z } from "zod";
import { adminDb } from "@/lib/server";

function page(title: string, action: boolean, status = 200) {
  return new Response(
    `<!doctype html><html lang="en"><head><meta charset="utf-8">
    <meta name="viewport" content="width=device-width, initial-scale=1">
    <title>Foundry · Reminders</title>
    <style>body{font:17px/1.55 system-ui;color:#291f27;max-width:30rem;margin:12vh auto;padding:24px;background:#fcf7f9}b{color:#ac3558}h1{font:36px Georgia}button{background:#291f27;color:white;border:0;border-radius:12px;padding:14px 20px;font:inherit;cursor:pointer}</style>
    </head><body><b>Foundry.</b><h1>${title}</h1>
    ${action ? '<form method="post"><button>Unsubscribe from reminders</button></form>' : ""}
    </body></html>`,
    {
      status,
      headers: {
        "Content-Type": "text/html; charset=utf-8",
        "Cache-Control": "no-store",
        "Referrer-Policy": "no-referrer",
        "X-Robots-Tag": "noindex, nofollow",
      },
    },
  );
}
// Link scanners must not disable email. A browser confirmation or one-click POST can.
export function GET() {
  return page("Stop receiving Foundry reminders?", true);
}
export async function POST(req: Request) {
  const token = z.uuid().safeParse(new URL(req.url).searchParams.get("token"));
  if (!token.success)
    return page(
      "This link isn’t valid. Manage reminders in Settings.",
      false,
      400,
    );
  const { error } = await adminDb().rpc("unsubscribe_reminder", {
    subscription: token.data,
  });
  return error
    ? page("Please try again.", true, 503)
    : page("These reminders are off.", false);
}
