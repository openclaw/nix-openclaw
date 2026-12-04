import assert from "node:assert/strict";
import childProcess from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";

const scriptPath = path.join(
  path.dirname(fileURLToPath(import.meta.url)),
  "check-openclaw-npm-wrapper-lock.sh",
);

const sri = `sha512-${Buffer.alloc(64).toString("base64")}`;
const locked = (name, version, dependencies) => ({
  version,
  resolved: `https://registry.npmjs.org/${name}/-/${name}-${version}.tgz`,
  integrity: sri,
  ...(dependencies ? { dependencies } : {}),
});

function writeWrapper(packages) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "openclaw-npm-wrapper-lock-"));
  const root = {
    name: "nix-openclaw-openclaw-wrapper",
    version: "0.0.0",
    private: true,
    dependencies: { openclaw: "2.0.0" },
  };
  fs.writeFileSync(path.join(dir, "package.json"), `${JSON.stringify(root, null, 2)}\n`);
  // npm's own lock omits `private` from the root entry.
  const { private: _private, ...lockRoot } = root;
  fs.writeFileSync(
    path.join(dir, "package-lock.json"),
    `${JSON.stringify({
      name: root.name,
      version: root.version,
      lockfileVersion: 3,
      requires: true,
      packages: { "": lockRoot, ...packages },
    }, null, 2)}\n`,
  );
  return dir;
}

function runCheck(dir) {
  const before = fs.readFileSync(path.join(dir, "package-lock.json"), "utf8");
  const result = childProcess.spawnSync("sh", [scriptPath], {
    encoding: "utf8",
    env: {
      ...process.env,
      // npm ships beside the node binary running this test.
      PATH: `${path.dirname(process.execPath)}${path.delimiter}${process.env.PATH ?? ""}`,
      OPENCLAW_NPM_WRAPPER_DIR: dir,
    },
  });
  const after = fs.readFileSync(path.join(dir, "package-lock.json"), "utf8");
  fs.rmSync(dir, { recursive: true, force: true });
  assert.equal(after, before, "the check must never modify the wrapper lock");
  return result;
}

const openclaw = locked("openclaw", "2.0.0", { "p-limit": "^7.0.0", "p-locate": "^4.0.0" });
const pLocate = locked("p-locate", "4.0.0", { "p-limit": "^2.0.0" });

test("a lock that resolves every runtime dependency edge offline passes", () => {
  const result = runCheck(writeWrapper({
    "node_modules/openclaw": openclaw,
    "node_modules/p-limit": locked("p-limit", "7.3.1"),
    "node_modules/p-locate": pLocate,
    "node_modules/p-locate/node_modules/p-limit": locked("p-limit", "2.3.0"),
  }));
  assert.equal(result.status, 0, result.stderr);
  assert.match(result.stdout, /openclaw npm wrapper lock: ok/);
});

test("a stale in-place update that mis-resolves a new direct dependency fails", () => {
  // Shape produced by `npm install --package-lock-only` over the previous
  // release's lock: the old nested transitive p-limit@2 stays under openclaw
  // and the hoisted p-limit@7 that the new release requires never appears, so
  // npm has to ask the registry for p-limit.
  const result = runCheck(writeWrapper({
    "node_modules/openclaw": openclaw,
    "node_modules/openclaw/node_modules/p-limit": locked("p-limit", "2.3.0"),
    "node_modules/p-locate": pLocate,
  }));
  assert.equal(result.status, 1);
  assert.match(result.stderr, /ENOTCACHED/);
  assert.match(result.stderr, /registry\.npmjs\.org\/p-limit/);
  assert.match(result.stderr, /cannot be resolved offline/);
});

test("a lock missing a runtime dependency entirely fails", () => {
  const result = runCheck(writeWrapper({
    "node_modules/openclaw": openclaw,
    "node_modules/p-limit": locked("p-limit", "7.3.1"),
  }));
  assert.equal(result.status, 1);
  assert.match(result.stderr, /ENOTCACHED/);
  assert.match(result.stderr, /registry\.npmjs\.org\/p-locate/);
});

test("a lock npm can only accept by rewriting it offline fails", () => {
  // The root entry drifted from package.json (openclaw 1.0.0 vs 2.0.0) while
  // the locked package already satisfies it: npm repairs the scratch copy
  // without the registry, but `npm ci` would consume the unrepaired lock.
  const result = runCheck(writeWrapper({
    "": {
      name: "nix-openclaw-openclaw-wrapper",
      version: "0.0.0",
      dependencies: { openclaw: "1.0.0" },
    },
    "node_modules/openclaw": locked("openclaw", "2.0.0"),
  }));
  assert.equal(result.status, 1);
  assert.match(result.stderr, /rewrote the wrapper package-lock\.json offline/);
});

test("a wrapper directory without a lock fails before invoking npm", () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "openclaw-npm-wrapper-lock-"));
  fs.writeFileSync(path.join(dir, "package.json"), "{}\n");
  const result = childProcess.spawnSync("sh", [scriptPath], {
    encoding: "utf8",
    env: { ...process.env, OPENCLAW_NPM_WRAPPER_DIR: dir },
  });
  fs.rmSync(dir, { recursive: true, force: true });
  assert.equal(result.status, 1);
  assert.match(result.stderr, /package-lock\.json missing/);
});

test("the shipped wrapper excludes MCP SDK versions with unsafe redirects", () => {
  const wrapper = new URL("../npm/openclaw/", import.meta.url);
  const manifest = JSON.parse(fs.readFileSync(new URL("package.json", wrapper), "utf8"));
  const lock = JSON.parse(fs.readFileSync(new URL("package-lock.json", wrapper), "utf8"));
  const sdkName = "@modelcontextprotocol/sdk";
  const fixed = (version) => {
    const parts = version.split(".").map(Number);
    return parts.length === 3 && parts.every(Number.isInteger)
      && (parts[0] > 1 || (parts[0] === 1 && parts[1] >= 32));
  };
  assert.ok(fixed(manifest.overrides[sdkName]), "the override must retain the SDK security fixes");
  const installed = Object.entries(lock.packages).filter(([name]) => name.endsWith(`node_modules/${sdkName}`));
  assert.ok(installed.length > 0, "the shipped SDK must be present in the lock");
  for (const [name, pkg] of installed) {
    assert.ok(fixed(pkg.version), `${name} must retain the SDK security fixes`);
  }
});

test("the gateway runtime retains patched dependency versions", () => {
  const wrapper = new URL("../npm/openclaw/", import.meta.url);
  const manifest = JSON.parse(fs.readFileSync(new URL("package.json", wrapper), "utf8"));
  const lock = JSON.parse(fs.readFileSync(new URL("package-lock.json", wrapper), "utf8"));
  const floors = {
    undici: [8, 12, 2], zod: [4, 6, 6], tar: [8, 1, 2],
    minimatch: [11, 0, 10], ws: [8, 23, 1], "@hono/node-server": [2, 1, 11],
  };
  const atLeast = (version, floor) => {
    if (typeof version !== "string") return false;
    const parts = version.split(".").map(Number);
    if (parts.length !== 3 || !parts.every(Number.isInteger)) return false;
    for (let i = 0; i < floor.length; i++) {
      if (parts[i] !== floor[i]) return parts[i] > floor[i];
    }
    return true;
  };
  for (const [name, floor] of Object.entries(floors)) {
    assert.ok(atLeast(manifest.overrides[name === "undici" ? "undici@^8.0.0" : name], floor));
    const installed = Object.entries(lock.packages).filter(([key]) =>
      key.endsWith(`node_modules/${name}`) && !key.startsWith("node_modules/npm/"));
    assert.ok(installed.length > 0, `${name} must be present`);
    for (const [key, pkg] of installed) assert.ok(atLeast(pkg.version, floor), `${key}@${pkg.version}`);
  }
});
