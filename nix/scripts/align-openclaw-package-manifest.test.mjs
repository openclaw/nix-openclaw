import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import test from "node:test";

const script = path.join(import.meta.dirname, "align-openclaw-package-manifest.mjs");

// The gateway's installed layout: npm hoists dependencies beside openclaw.
function fixture(t, { overrides, openclaw, hoisted = {}, nested = {}, removed = [] }) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "align-pins-"));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const write = (file, value) => {
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(file, `${JSON.stringify(value, null, 2)}\n`);
  };
  const wrapper = path.join(dir, "wrapper", "package.json");
  write(wrapper, { dependencies: { openclaw: "1.0.0" }, overrides });
  const modules = path.join(dir, "lib", "node_modules");
  const packageRoot = path.join(modules, "openclaw");
  write(path.join(packageRoot, "package.json"), { name: "openclaw", version: "1.0.0", ...openclaw });
  for (const [name, version] of Object.entries(hoisted)) {
    write(path.join(modules, name, "package.json"), { name, version });
  }
  for (const [name, version] of Object.entries(nested)) {
    write(path.join(packageRoot, "node_modules", name, "package.json"), { name, version });
  }
  const run = () => spawnSync(process.execPath, [script, wrapper, packageRoot, ...removed], { encoding: "utf8" });
  const manifest = () => JSON.parse(fs.readFileSync(path.join(packageRoot, "package.json"), "utf8"));
  return { run, manifest };
}

test("a security override above OpenClaw's pin becomes the pin", (t) => {
  const { run, manifest } = fixture(t, {
    overrides: { ws: "8.23.1", "undici@^8.0.0": "8.12.5", "@scope/lib": "2.0.1" },
    openclaw: {
      dependencies: { ws: "8.22.0", undici: "8.12.4", "@scope/lib": "2.0.0", ranged: "^1.0.0", same: "3.0.0" },
      optionalDependencies: { optional: "1.0.0" },
    },
    hoisted: { ws: "8.23.1", undici: "8.12.5", "@scope/lib": "2.0.1", ranged: "1.9.0", same: "3.0.0" },
  });
  const result = run();
  assert.equal(result.status, 0, result.stderr);
  assert.deepEqual(manifest().dependencies, {
    ws: "8.23.1", undici: "8.12.5", "@scope/lib": "2.0.1", ranged: "^1.0.0", same: "3.0.0",
  });
  // A missing optional dependency is OpenClaw's to skip, not a mismatch.
  assert.deepEqual(manifest().optionalDependencies, { optional: "1.0.0" });
  assert.match(result.stdout, /pin ws 8\.22\.0 -> 8\.23\.1/);
});

test("a nested copy wins over the hoisted one, as in Node's lookup", (t) => {
  const { run, manifest } = fixture(t, {
    overrides: { ws: "8.23.1" },
    openclaw: { dependencies: { ws: "8.22.0" } },
    hoisted: { ws: "7.5.10" },
    nested: { ws: "8.23.1" },
  });
  const result = run();
  assert.equal(result.status, 0, result.stderr);
  assert.equal(manifest().dependencies.ws, "8.23.1");
});

test("an override below OpenClaw's pin fails and leaves the manifest alone", (t) => {
  const { run, manifest } = fixture(t, {
    overrides: { "@modelcontextprotocol/sdk": "1.32.0", ws: "8.23.1" },
    openclaw: { dependencies: { "@modelcontextprotocol/sdk": "1.32.2", ws: "8.22.0" } },
    hoisted: { "@modelcontextprotocol/sdk": "1.32.0", ws: "8.23.1" },
  });
  const result = run();
  assert.equal(result.status, 1);
  assert.match(result.stderr, /@modelcontextprotocol\/sdk: the wrapper override installs 1\.32\.0, below OpenClaw's pin 1\.32\.2/);
  assert.deepEqual(manifest().dependencies, { "@modelcontextprotocol/sdk": "1.32.2", ws: "8.22.0" });
});

test("a mismatch on a package the wrapper does not override fails", (t) => {
  const { run } = fixture(t, {
    overrides: {},
    openclaw: { dependencies: { zod: "4.6.7" } },
    hoisted: { zod: "4.6.8" },
  });
  const result = run();
  assert.equal(result.status, 1);
  assert.match(result.stderr, /zod: OpenClaw pins 4\.6\.7, but 4\.6\.8 is installed and the wrapper does not override it/);
});

test("a dependency the Nix package removes is dropped from the manifest", (t) => {
  const { run, manifest } = fixture(t, {
    overrides: { ws: "8.23.1" },
    openclaw: { dependencies: { npm: "12.2.1", ws: "8.22.0" }, optionalDependencies: { kept: "1.0.0" } },
    hoisted: { ws: "8.23.1" },
    removed: ["npm", "absent-from-manifest"],
  });
  const result = run();
  assert.equal(result.status, 0, result.stderr);
  assert.deepEqual(manifest().dependencies, { ws: "8.23.1" });
  assert.deepEqual(manifest().optionalDependencies, { kept: "1.0.0" });
  assert.match(result.stdout, /drop dependency npm 12\.2\.1/);
});

test("a package listed as removed that is still installed fails", (t) => {
  const { run, manifest } = fixture(t, {
    overrides: {},
    openclaw: { dependencies: { npm: "12.2.1" } },
    hoisted: { npm: "12.2.1" },
    removed: ["npm"],
  });
  const result = run();
  assert.equal(result.status, 1);
  assert.match(result.stderr, /npm: listed as removed, but 12\.2\.1 is still installed/);
  assert.deepEqual(manifest().dependencies, { npm: "12.2.1" });
});
