import test from "node:test";
import assert from "node:assert/strict";
import dns from "node:dns/promises";
import http from "node:http";
import https from "node:https";
import { EventEmitter } from "node:events";
import { auditWebsite, websiteLabel } from "../lib/website";
import { businessSchema, websiteSchema } from "../lib/validation";
import { fetchPublicHtml } from "../lib/safe-fetch";
import { runAudit } from "../lib/audit";

test("a typed domain, a pasted page and a lead opened after signup", () => {
  const parsed = businessSchema.parse({ name: "Test", website: " WWW.Example.com " });
  assert.equal(parsed.website, "https://www.example.com/");
  assert.equal(websiteLabel(parsed.website!), "www.example.com");
  assert.equal(websiteSchema.parse("http://example.com/menu?id=2#info"), "http://example.com/menu?id=2");
  assert.equal(websiteSchema.parse("example.com/menu"), "https://example.com/menu");
  for (const input of [" ", "https://", "ftp://example.com", "bad name.com", "me@example.com", "example.com:3000"]) {
    assert.equal(auditWebsite(input), null);
  }
});

function request(reply: (req: EventEmitter) => void) {
  const req = new EventEmitter();
  queueMicrotask(() => {
    reply(req);
    req.emit("close");
  });
  return req;
}

function html(statusCode = 200, location?: string) {
  return (_url: URL, _options: unknown, respond: (res: EventEmitter) => void) =>
    request(() => {
      const response = Object.assign(new EventEmitter(), {
        statusCode, headers: { "content-type": "text/html", location }, destroy() {},
      });
      respond(response);
      response.emit("data", Buffer.from("<title>Example</title>"));
      response.emit("end");
    });
}

const publicAddress = async () => [{ address: "93.184.216.34", family: 4 }];
const refused = () => request(req => req.emit("error", Object.assign(new Error(), { code: "ECONNREFUSED" })));

test("an HTTP-only homepage is measured, including its actual mobile target", async t => {
  t.mock.method(dns, "lookup", publicAddress);
  t.mock.method(https, "get", refused);
  t.mock.method(http, "get", html());
  let measured = "";
  t.mock.method(globalThis, "fetch", async (url: URL) => {
    measured = url.searchParams.get("url") || "";
    return Response.json({ lighthouseResult: { categories: { performance: { score: 0.89 } } } });
  });
  const audit = await runAudit({ name: "Test", website: websiteSchema.parse("example.com") });
  assert.equal(measured, "http://example.com/");
  assert.equal(audit.business.website, measured);
  assert.equal(audit.metrics.https, false);
  assert.equal(audit.metrics.performance, 89);
});

test("the final page determines HTTPS, and a throttled mobile test isn't scored as zero", async t => {
  t.mock.method(dns, "lookup", publicAddress);
  t.mock.method(http, "get", html(301, "https://example.com/"));
  t.mock.method(https, "get", html());
  t.mock.method(globalThis, "fetch", async () => new Response(null, { status: 429 }));
  const audit = await runAudit({ name: "Test", website: "http://example.com/" });
  assert.equal(audit.metrics.https, true);
  assert.equal(audit.metrics.performance, null);
  assert.match(audit.warnings.join(" "), /request limit/);
  assert.equal(audit.scoring.parts.find(p => p.key === "speed")?.opportunity, null);
});

test("no HTTP retry for a specific page, failed redirect or certificate error", async t => {
  t.mock.method(dns, "lookup", publicAddress);
  const plain = t.mock.method(http, "get", html());
  const secure = t.mock.method(https, "get", refused);
  await assert.rejects(fetchPublicHtml("https://example.com/menu?id=2"));
  secure.mock.restore();
  let redirects = 0;
  const redirectOnce = t.mock.method(https, "get", (...args: Parameters<ReturnType<typeof html>>) =>
    redirects++ === 0 ? html(302, "https://www.example.com/")(...args) : refused());
  await assert.rejects(fetchPublicHtml("https://example.com"));
  redirectOnce.mock.restore();
  t.mock.method(https, "get", () => request(req => req.emit("error",
    Object.assign(new Error(), { code: "CERT_HAS_EXPIRED" }))));
  await assert.rejects(fetchPublicHtml("https://example.com"));
  assert.equal(plain.mock.callCount(), 0);
});
