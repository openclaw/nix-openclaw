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

const securityFloors = {
  undici: [8, 12, 2], zod: [4, 6, 6], tar: [8, 1, 2],
  minimatch: [11, 0, 10], ws: [8, 23, 1], "@hono/node-server": [2, 1, 11],
};

function assertPatchedRuntime(manifest, lock) {
  const atLeast = (version, floor) => {
    if (typeof version !== "string" || !/^\d+\.\d+\.\d+$/.test(version)) return false;
    const parts = version.split(".").map(Number);
    for (let i = 0; i < floor.length; i++) {
      if (parts[i] !== floor[i]) return parts[i] > floor[i];
    }
    return true;
  };
  // These exact npm roots are removed by openclaw-gateway-npm-install.sh.
  // Their shrinkwrapped private dependencies never enter the installed gateway.
  const npmRoots = ["node_modules/npm", "node_modules/openclaw/node_modules/npm"];
  const retained = Object.fromEntries(Object.entries(lock.packages).filter(([key]) =>
    !npmRoots.some((root) => key === root || key.startsWith(`${root}/`))));
  const resolve = (owner, name) => {
    let dir = owner;
    while (true) {
      const key = `${dir ? `${dir}/` : ""}node_modules/${name}`;
      if (retained[key]) return [key, retained[key]];
      if (!dir) return undefined;
      dir = path.posix.dirname(dir);
      if (dir === ".") dir = "";
    }
  };
  const gateway = retained["node_modules/openclaw"];
  assert.ok(gateway, "the gateway must be present");
  for (const name of ["ws", "minimatch"]) {
    assert.ok(gateway.dependencies?.[name], `the gateway must declare ${name}`);
    assert.ok(resolve("node_modules/openclaw", name), `the gateway must resolve ${name}`);
  }
  const legacyArchive = Boolean(gateway.dependencies?.tar);
  if (!legacyArchive) {
    assert.ok(gateway.dependencies?.["@openclaw/fs-safe"],
      "tar absence requires the gateway's fs-safe archive backend");
    const fsSafe = resolve("node_modules/openclaw", "@openclaw/fs-safe");
    assert.ok(fsSafe, "the gateway must resolve its fs-safe archive backend");
    assert.ok(atLeast(gateway.version, [2026, 12, 2]) && atLeast(fsSafe[1].version, [0, 28, 2]),
      "tar absence requires the 2026.12.2 fs-safe archive layout or newer");
  }
  for (const [name, floor] of Object.entries(securityFloors)) {
    const override = name === "undici" ? "undici@^8.0.0" : name;
    assert.ok(atLeast(manifest.overrides?.[override], floor), `${name} override must retain its security floor`);
    const installed = Object.entries(retained).filter(([key]) => key.endsWith(`node_modules/${name}`));
    if (name !== "tar" || legacyArchive) assert.ok(installed.length > 0, `${name} must be present`);
    for (const [key, pkg] of installed) assert.ok(atLeast(pkg.version, floor), `${key}@${pkg.version}`);
    // A safe hoisted copy must not conceal a missing or vulnerable nested edge.
    for (const [owner, pkg] of Object.entries(retained)) {
      if (!pkg.dependencies?.[name] && !pkg.optionalDependencies?.[name]) continue;
      const resolved = resolve(owner, name);
      assert.ok(resolved, `${owner} must resolve ${name}`);
      assert.ok(atLeast(resolved[1].version, floor), `${owner} resolves ${resolved[0]}@${resolved[1].version}`);
    }
  }
}

const wrapper = new URL("../npm/openclaw/", import.meta.url);
const shippedManifest = JSON.parse(fs.readFileSync(new URL("package.json", wrapper), "utf8"));
const shippedLock = JSON.parse(fs.readFileSync(new URL("package-lock.json", wrapper), "utf8"));

test("the gateway runtime retains patched dependency versions", () => {
  assertPatchedRuntime(shippedManifest, shippedLock);
});

function securityFixture({ legacy = false, nested = false } = {}) {
  const dependencies = { ws: "8.22.0", minimatch: "10.2.6", "@openclaw/fs-safe": "0.28.2" };
  if (legacy) dependencies.tar = "7.5.22";
  const packages = {
    "node_modules/openclaw": { version: legacy ? "2026.11.6" : "2026.12.2", dependencies },
    // npm's old private tar is deliberately excluded, as in the shipped lock.
    "node_modules/npm": { dependencies: { tar: "7.5.22" } },
    "node_modules/npm/node_modules/tar": { version: "7.5.22" },
  };
  const root = nested ? "node_modules/openclaw/node_modules" : "node_modules";
  packages[`${root}/@openclaw/fs-safe`] = { version: legacy ? "0.26.13" : "0.28.2" };
  for (const [name, floor] of Object.entries(securityFloors)) {
    if (name !== "tar" || legacy) packages[`${root}/${name}`] = { version: floor.join(".") };
  }
  return { manifest: structuredClone(shippedManifest), lock: { packages }, root };
}

for (const legacy of [false, true]) {
  for (const nested of [false, true]) {
    const layout = `${legacy ? "2026.11.6 tar" : "2026.12.2 fs-safe"}, ${nested ? "nested" : "hoisted"}`;
    test(`${layout}: patched dependencies pass`, () => {
      const { manifest, lock } = securityFixture({ legacy, nested });
      assertPatchedRuntime(manifest, lock);
    });
    for (const name of ["tar", "ws", "minimatch"]) {
      test(`${layout}: vulnerable ${name} is rejected even beside a patched copy`, () => {
        const { manifest, lock, root } = securityFixture({ legacy, nested });
        lock.packages[`${root}/${name}`] = { version: securityFloors[name].map((n, i) => i === 2 ? n - 1 : n).join(".") };
        lock.packages[`node_modules/other/node_modules/${name}`] = { version: securityFloors[name].join(".") };
        assert.throws(() => assertPatchedRuntime(manifest, lock), new RegExp(`${name}@`));
      });
    }
  }
}

test("tar absence requires a declared and resolvable fs-safe archive backend", () => {
  for (const missing of ["declaration", "package"]) {
    const { manifest, lock, root } = securityFixture();
    if (missing === "declaration") delete lock.packages["node_modules/openclaw"].dependencies["@openclaw/fs-safe"];
    else delete lock.packages[`${root}/@openclaw/fs-safe`];
    assert.throws(() => assertPatchedRuntime(manifest, lock), /fs-safe archive backend/);
  }
});

for (const name of ["tar", "ws", "minimatch"]) {
  test(`missing ${name} dependency edges fail, including transitive fs-safe dependencies`, () => {
    const { manifest, lock, root } = securityFixture();
    lock.packages[`${root}/@openclaw/fs-safe`].dependencies = { [name]: "*" };
    delete lock.packages[`${root}/${name}`];
    lock.packages[`node_modules/other/node_modules/${name}`] = { version: securityFloors[name].join(".") };
    assert.throws(() => assertPatchedRuntime(manifest, lock), new RegExp(`must resolve ${name}`));
  });

  test(`${name} security override cannot be removed or lowered`, () => {
    for (const value of [undefined, "1.0.0"]) {
      const { manifest, lock } = securityFixture();
      manifest.overrides[name] = value;
      assert.throws(() => assertPatchedRuntime(manifest, lock), /override must retain its security floor/);
    }
  });
}

test("the legacy gateway cannot use npm's removed private tar", () => {
  const { manifest, lock, root } = securityFixture({ legacy: true });
  delete lock.packages[`${root}/tar`];
  assert.throws(() => assertPatchedRuntime(manifest, lock), /tar must be present/);
});

test("the legacy layout cannot drop tar just because it also carries fs-safe", () => {
  const { manifest, lock, root } = securityFixture({ legacy: true });
  delete lock.packages["node_modules/openclaw"].dependencies.tar;
  delete lock.packages[`${root}/tar`];
  assert.throws(() => assertPatchedRuntime(manifest, lock), /2026.12.2 fs-safe archive layout/);
});

test("a tar dependency reintroduced by fs-safe must meet the unchanged floor", () => {
  const { manifest, lock, root } = securityFixture();
  lock.packages[`${root}/@openclaw/fs-safe`].dependencies = { tar: "^8.0.0" };
  lock.packages[`${root}/tar`] = { version: "8.1.2" };
  assertPatchedRuntime(manifest, lock);
  lock.packages[`${root}/tar`].version = "8.1.1";
  assert.throws(() => assertPatchedRuntime(manifest, lock), /tar@8.1.1/);
});

test("only npm bundles explicitly removed by the installer are excluded", () => {
  const { manifest, lock } = securityFixture();
  lock.packages["node_modules/openclaw/node_modules/npm/node_modules/tar"] = { version: "7.5.22" };
  assertPatchedRuntime(manifest, lock);
  lock.packages["node_modules/other/node_modules/npm/node_modules/tar"] = { version: "7.5.22" };
  assert.throws(() => assertPatchedRuntime(manifest, lock), /tar@7.5.22/);
});
