import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawnSync } from "node:child_process";
import test from "node:test";
import { compactLayouts, patchCompactNpmBundle, verifyCompactNpmContract } from "./patch-openclaw-npm-compact.mjs";
import { oauth, ownership } from "./patch-openclaw-npm-compact.fixtures.mjs";
import { functionDeclaration } from "../tests/runtime-modules.mjs";

const readFixture = (name) => JSON.parse(fs.readFileSync(new URL(`./fixtures/compact-npm/${name}.json`, import.meta.url), "utf8"));
const shared = readFixture("shared");
const fixtures = Object.fromEntries(["2026.12.2", "2026.12.3"].map((version) => [version, { ...shared, ...readFixture(version) }]));
const trustedEnv = { OPENCLAW_COREUTILS_BIN: "/trusted/bin", OPENCLAW_GNUSED_BIN: "/trusted/bin" };
const sealedWorkers = ["managed-handoff-runtime.mjs", "package-update-activation-recovery.mjs"];

for (const [version, fixture] of Object.entries(fixtures)) {
  test(`published ${version} layout patches only audited targets and preserves sealed workers`, (t) => {
    const root = fs.mkdtempSync(path.join(os.tmpdir(), "openclaw-compact-layout-"));
    t.after(() => fs.rmSync(root, { recursive: true, force: true }));
    const dist = path.join(root, "dist");
    fs.mkdirSync(dist);
    const modules = new Map(Object.entries(fixture));
    for (const name of sealedWorkers) modules.set(name, `// sealed worker\n${oauth}\n${ownership}`);
    for (const [name, source] of modules) fs.writeFileSync(path.join(dist, name), source);
    const sources = verifyCompactNpmContract(modules);
    // Both published graphs retain the complete functions exercised by the
    // behavioral tests, including issuer checks and refresh-lease boundaries.
    for (const name of ["canReuseStoredTokens", "createMcpOAuthClientProvider", "isStoredMcpOAuthAccessTokenUsable", "resolveMcpOAuthAccessToken"]) {
      assert.equal(functionDeclaration(sources.oauth, name), functionDeclaration(oauth, name));
    }
    assert.equal(functionDeclaration(sources.ownership, "checkPathStatAndPermissions"), ownership);
    const patcher = new URL("./patch-openclaw-npm-dist.mjs", import.meta.url);
    const run = () => spawnSync(process.execPath, [patcher.pathname], {
      encoding: "utf8", env: { ...process.env, ...trustedEnv, OPENCLAW_PACKAGE_ROOT: root },
    });
    const result = run();
    assert.equal(result.status, 0, result.stderr);
    const changed = [...modules].filter(([name, source]) => fs.readFileSync(path.join(dist, name), "utf8") !== source).map(([name]) => name);
    assert.deepEqual(changed.sort(), ["ownership", "install", "oauth", "gitShim"].map((key) => compactLayouts[version][key][0]).sort());
    for (const name of sealedWorkers) assert.equal(fs.readFileSync(path.join(dist, name), "utf8"), modules.get(name));
    const patched = new Map([...modules.keys()].map((name) => [name, fs.readFileSync(path.join(dist, name), "utf8")]));
    assert.match(run().stderr, /unsupported or already patched/);
    for (const [name, source] of patched) assert.equal(fs.readFileSync(path.join(dist, name), "utf8"), source);
  });

  test(`published ${version} layout rejects drift in every audited chunk before patching`, () => {
    for (const [key, [name]] of Object.entries(compactLayouts[version])) {
      for (const mutation of ["changed", "missing"]) {
        const modules = new Map(Object.entries(fixture));
        if (mutation === "changed") modules.set(name, `${modules.get(name)}\n// drift`);
        else modules.delete(name);
        const before = new Map(modules);
        assert.throws(() => patchCompactNpmBundle(modules), key === "ownership" && mutation === "missing" ? /ownership layout/ : new RegExp(`compact ${key} contract`));
        assert.deepEqual(modules, before);
      }
    }
  });
}

test("compact layouts reject mixed release targets and ambiguous ownership", () => {
  const old = compactLayouts["2026.12.2"];
  const current = compactLayouts["2026.12.3"];
  for (const key of ["ownership", "install", "oauth", "reload"]) {
    const modules = new Map(Object.entries(fixtures["2026.12.3"]));
    modules.delete(current[key][0]);
    modules.set(old[key][0], fixtures["2026.12.2"][old[key][0]]);
    assert.throws(() => verifyCompactNpmContract(modules), /unsupported/);
    for (const [version, other] of [["2026.12.2", current], ["2026.12.3", old]]) {
      const additive = new Map(Object.entries(fixtures[version]));
      additive.set(other[key][0], fixtureFor(other[key][0]));
      assert.throws(() => verifyCompactNpmContract(additive), /unsupported/);
    }
  }
  assert.throws(() => verifyCompactNpmContract(new Map(Object.entries({ ...fixtures["2026.12.2"], ...fixtures["2026.12.3"] }))), /ambiguous/);
});

function fixtureFor(name) {
  return fixtures["2026.12.2"][name] ?? fixtures["2026.12.3"][name];
}
