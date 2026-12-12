import { randomBytes } from "node:crypto";
import { adminDb, route } from "@/lib/server";
import { reportHtml } from "@/lib/report";
export const dynamic = "force-dynamic";
export async function GET(
  _req: Request,
  ctx: { params: Promise<{ token: string }> },
) {
  const { token } = await ctx.params;
  const nonce = randomBytes(18).toString("base64");
  const headers = {
    "Content-Type": "text/html; charset=utf-8",
    "Cache-Control": "private, no-store",
    "X-Robots-Tag": "noindex, nofollow, noarchive",
    "Referrer-Policy": "no-referrer",
    "Content-Security-Policy": `default-src 'none'; style-src 'unsafe-inline'; img-src data:; script-src 'nonce-${nonce}'; connect-src 'self'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'`,
  };
  if (!/^[a-f0-9]{64}$/.test(token))
    return new Response("Report not found.", { status: 404, headers });
  try {
    const { data, error } = await adminDb()
      .from("report_shares")
      .select("snapshot")
      .eq("token", token)
      .gt("expires_at", new Date().toISOString())
      .maybeSingle();
    if (error)
      return new Response("Report temporarily unavailable. Please retry.", {
        status: 503,
        headers,
      });
    if (!data)
      return new Response("This report link has expired or been revoked.", {
        status: 404,
        headers,
      });
    return new Response(
      reportHtml(
        data.snapshot.audit,
        data.snapshot.profile.name,
        data.snapshot.profile.logo,
      ).replace(
        "</body>",
        `<script nonce="${nonce}">
        function count() {
          if (document.visibilityState !== "visible") return;
          document.removeEventListener("visibilitychange", count);
          fetch(location.pathname,{method:"POST",credentials:"omit",keepalive:true}).catch(()=>{});
        }
        document.addEventListener("visibilitychange",count);count();
      </script></body>`,
      ),
      { headers },
    );
  } catch {
    return new Response("Report temporarily unavailable. Please retry.", {
      status: 503,
      headers,
    });
  }
}

// Link preview fetches and HEAD requests do not count. No visitor identifiers.
export function POST(
  req: Request,
  ctx: { params: Promise<{ token: string }> },
) {
  return route(req, async () => {
    const { token } = await ctx.params;
    if (/^[a-f0-9]{64}$/.test(token)) {
      const { error } = await adminDb().rpc("record_report_open", {
        link: token,
      });
      if (error) return new Response(null, { status: 503 });
    }
    return new Response(null, { status: 204 });
  });
}
