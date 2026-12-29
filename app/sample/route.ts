import { demoAudits } from "@/lib/demo";
import { reportHtml } from "@/lib/report";
export function GET() {
  const html = reportHtml(demoAudits()[0], "Your agency").replace(
    "<body>",
    '<body><nav aria-label="Sample report"><a href="/">Foundry.</a><a href="/dashboard?sample=1">Open demo ↗</a></nav>',
  );
  return new Response(html, {
    headers: {
      "Content-Type": "text/html; charset=utf-8",
      "X-Robots-Tag": "noindex",
      "Content-Security-Policy":
        "default-src 'none'; style-src 'unsafe-inline'; img-src data:; base-uri 'none'; form-action 'none'",
    },
  });
}
