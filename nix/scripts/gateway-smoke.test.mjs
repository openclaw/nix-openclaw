import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";

function checkShutdown(t, stdio) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "gateway-shutdown-"));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  fs.mkdirSync(path.join(root, "bin"));
  fs.mkdirSync(path.join(root, "tmp"));
  fs.writeFileSync(path.join(root, "package.json"), '{"type":"module"}');
  const executable = path.join(root, "bin/openclaw");
  const childScript = path.join(root, "child.mjs");
  fs.writeFileSync(childScript, `
import fs from "node:fs";
import path from "node:path";
process.on("SIGTERM", () => {
  setTimeout(() => {
    fs.mkdirSync(process.env.OPENCLAW_STATE_DIR, { recursive: true });
    fs.writeFileSync(path.join(process.env.OPENCLAW_STATE_DIR, "shutdown"), "done");
    fs.writeFileSync(path.join(process.env.OPENCLAW_GATEWAY, "stopped"), "done");
    process.exit(0);
  }, 200);
});
process.send("ready");
setInterval(() => {}, 1000);
`);
  fs.writeFileSync(executable, `#!${process.execPath}
import fs from "node:fs";
import path from "node:path";
import { fork } from "node:child_process";
if (process.argv.includes("--version")) console.log("synthetic gateway");
else if (process.argv.includes("run")) {
  const child = fork(${JSON.stringify(childScript)}, [], { stdio: ${JSON.stringify(["ignore", stdio, stdio, "ipc"])} });
  child.once("message", () => fs.writeFileSync(path.join(process.env.OPENCLAW_STATE_DIR, "ready"), "ready"));
  process.on("SIGTERM", () => { child.kill("SIGTERM"); process.exit(0); });
} else {
  console.log(JSON.stringify({ ok: fs.existsSync(path.join(process.env.OPENCLAW_STATE_DIR, "ready")) }));
}
`, { mode: 0o755 });
  const result = spawnSync(process.execPath, [fileURLToPath(new URL("./gateway-smoke.mjs", import.meta.url))], {
    env: { ...process.env, OPENCLAW_GATEWAY: root, TMPDIR: path.join(root, "tmp") },
    encoding: "utf8",
    timeout: 10000,
  });
  assert.equal(result.status, 0, result.stderr);
  assert.match(result.stdout, /openclaw gateway smoke: ok/);
  assert.equal(fs.readFileSync(path.join(root, "stopped"), "utf8"), "done");
  assert.deepEqual(fs.readdirSync(path.join(root, "tmp")), [], "shutdown must not recreate deleted smoke state");
}

for (const stdio of ["inherit", "ignore"]) {
  test(`gateway smoke waits for a respawned child before removing state (stdio: ${stdio})`, (t) => {
    checkShutdown(t, stdio);
  });
}

for (const { plugins, rewriteConfig } of [
  { plugins: {} },
  { plugins: { loaded: ["another-plugin"] } },
  { plugins: { loaded: ["test-plugin"] }, rewriteConfig: true },
]) {
  const name = rewriteConfig
    ? "gateway smoke rejects a healthy gateway that rewrites Nix-managed config"
    : `gateway smoke waits for the configured plugin after early health: ${JSON.stringify(plugins)}`;
  test(name, (t) => {
    const root = fs.mkdtempSync(path.join(os.tmpdir(), "gateway-readiness-"));
    t.after(() => fs.rmSync(root, { recursive: true, force: true }));
    fs.mkdirSync(path.join(root, "bin"));
    const executable = path.join(root, "bin/openclaw");
    fs.writeFileSync(executable, `#!${process.execPath}
import fs from "node:fs";
import path from "node:path";
if (process.argv.includes("--version")) console.log("synthetic gateway");
else if (process.argv.includes("run")) setInterval(() => {}, 1000);
else {
  const marker = path.join(process.env.OPENCLAW_STATE_DIR, "probes");
  const count = fs.existsSync(marker) ? Number(fs.readFileSync(marker, "utf8")) : 0;
  fs.writeFileSync(marker, String(count + 1));
  if (${Boolean(rewriteConfig)}) fs.writeFileSync(process.env.OPENCLAW_CONFIG_PATH, "{}");
  console.log(JSON.stringify({ ok: true, plugins: count === 0 ? ${JSON.stringify(plugins)} : { loaded: ["test-plugin"] } }));
}
`, { mode: 0o755 });
    fs.writeFileSync(path.join(root, "package.json"), '{"type":"module"}');
    const result = spawnSync(process.execPath, [fileURLToPath(new URL("./gateway-smoke.mjs", import.meta.url))], {
      env: { ...process.env, OPENCLAW_GATEWAY: root, OPENCLAW_RUNTIME_PLUGIN_SMOKE_ROOT: root, OPENCLAW_RUNTIME_PLUGIN_SMOKE_ID: "test-plugin" },
      encoding: "utf8",
      timeout: 10000,
    });
    if (rewriteConfig) {
      assert.equal(result.status, 1, result.stderr);
      assert.match(result.stderr, /Nix-managed config changed/);
      assert.doesNotMatch(result.stdout, /openclaw gateway smoke: ok/);
      return;
    }
    assert.equal(result.status, 0, result.stderr);
    assert.match(result.stdout, /openclaw gateway smoke: ok/);
  });
}
