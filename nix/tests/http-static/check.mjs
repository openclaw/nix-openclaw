import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { createRequire } from "node:module";
import { once } from "node:events";
import http from "node:http";

const gatewayRequire = createRequire(path.join(process.env.OPENCLAW_PACKAGE_ROOT, "package.json"));
// Hono belongs to the MCP Node transport, and need not be hoisted to OpenClaw.
const require = createRequire(gatewayRequire.resolve("@modelcontextprotocol/node"));
const { Hono } = require("hono");
const { serve } = require("@hono/node-server");
const { serveStatic } = require("@hono/node-server/serve-static");
const scratch = fs.mkdtempSync(path.join(os.tmpdir(), "openclaw-http-static-"));
let server;
try {
  fs.mkdirSync(path.join(scratch, "private"));
  fs.writeFileSync(path.join(scratch, "private", "secret.txt"), "synthetic private file");
  fs.writeFileSync(path.join(scratch, "public.txt"), "synthetic public file");
  const app = new Hono();
  app.use("/private/*", (context) => context.text("denied", 401));
  app.use("*", serveStatic({ root: scratch }));
  server = serve({ fetch: app.fetch, hostname: "127.0.0.1", port: 0 });
  if (!server.listening) await once(server, "listening");
  const base = `http://127.0.0.1:${server.address().port}`;
  const publicFile = await fetch(`${base}/public.txt`);
  assert.equal(publicFile.status, 200);
  assert.equal(await publicFile.text(), "synthetic public file");
  for (const pathname of ["/private/secret.txt", "/%70rivate/secret.txt", "/%2570rivate/secret.txt"]) {
    const response = await fetch(`${base}${pathname}`);
    assert.notEqual(await response.text(), "synthetic private file", pathname);
    assert.ok([401, 404].includes(response.status), pathname);
  }
  // fetch normalizes backslashes before sending; preserve the raw request target.
  const rawPathStatus = await new Promise((resolve, reject) => {
    const request = http.get(base, { path: "/private\\secret.txt" }, (response) => {
      response.resume();
      resolve(response.statusCode);
    });
    request.on("error", reject);
  });
  assert.equal(rawPathStatus, 400, "raw backslashes must be rejected before URL normalization");
  console.log("openclaw Hono adapter: static files and middleware boundaries ok");
} finally {
  if (server) {
    server.closeAllConnections();
    await new Promise((resolve, reject) => server.close((error) => error ? reject(error) : resolve()));
  }
  fs.rmSync(scratch, { recursive: true, force: true });
}
