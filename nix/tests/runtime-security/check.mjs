import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { once } from "node:events";
import path from "node:path";

const require = createRequire(path.join(process.env.OPENCLAW_PACKAGE_ROOT, "package.json"));
const { minimatch, escape } = require("minimatch");
for (const options of [{ magicalBraces: true }, { magicalBraces: true, windowsPathsNoEscape: true }]) {
  for (const literal of ["!secret.txt", "#notes.md", "report{draft,final}.txt"]) {
    const pattern = escape(literal, options);
    assert.equal(minimatch(literal, pattern, options), true, literal);
    assert.equal(minimatch("unrelated.txt", pattern, options), false, literal);
  }
}
const pattern = `${escape("x\\*")}.{js,ts}`;
assert.equal(minimatch("x\\*.js", pattern), true);
assert.equal(minimatch("x\\anything.js", pattern), false);
console.log("openclaw minimatch escaped literals: ok");

const { WebSocket, WebSocketServer } = require("ws");
const server = new WebSocketServer({ host: "127.0.0.1", port: 0 });
let client, peer, timeout;
try {
  await once(server, "listening");
  const connection = once(server, "connection");
  client = new WebSocket(`ws://127.0.0.1:${server.address().port}`);
  client.on("error", () => {});
  await once(client, "open");
  [peer] = await connection;
  peer.on("error", () => {});
  const message = once(client, "message");
  peer.send("connected");
  assert.equal(String((await message)[0]), "connected");
  let queuedPongs = 0;
  // Retain write callbacks to model a peer that stops reading, without allocating a large buffer.
  peer.pong = () => { queuedPongs++; };
  const closed = once(client, "close");
  for (let i = 0; i < 128; i++) client.ping("bounded");
  await Promise.race([
    closed,
    new Promise((_, reject) => { timeout = setTimeout(() => reject(new Error("unbounded automatic pong queue")), 2000); }),
  ]);
  assert.ok(queuedPongs > 0 && queuedPongs < 128, "automatic pong responses must be bounded");
  console.log("openclaw WebSocket automatic pong backpressure: ok");
} finally {
  clearTimeout(timeout);
  client?.terminate();
  peer?.terminate();
  await new Promise((resolve, reject) => server.close((error) => error ? reject(error) : resolve()));
}
