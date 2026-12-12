import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawnSync } from "node:child_process";
import test from "node:test";
import vm from "node:vm";
import { compactLayouts, patchCompactNpmBundle, verifyCompactNpmContract } from "./patch-openclaw-npm-compact.mjs";
import { oauth, ownership } from "./patch-openclaw-npm-compact.fixtures.mjs";
import { functionDeclaration } from "../tests/runtime-modules.mjs";

const readFixture = (name) => JSON.parse(fs.readFileSync(new URL(`./fixtures/compact-npm/${name}.json`, import.meta.url), "utf8"));
const shared = readFixture("shared");
const fixtures = Object.fromEntries(Object.entries(compactLayouts).map(([version, layout]) => [version, {
  ...Object.fromEntries(Object.values(layout).filter(([name]) => name in shared).map(([name]) => [name, shared[name]])),
  ...readFixture(version),
}]));
const trustedEnv = { OPENCLAW_COREUTILS_BIN: "/trusted/bin", OPENCLAW_GNUSED_BIN: "/trusted/bin" };
const sealedWorkers = ["managed-handoff-runtime.mjs", "package-update-activation-recovery.mjs"];

for (const [version, fixture] of Object.entries(fixtures)) {
  test(`published ${version} layout patches only audited targets and preserves sealed workers`, async (t) => {
    const root = fs.mkdtempSync(path.join(os.tmpdir(), "openclaw-compact-layout-"));
    t.after(() => fs.rmSync(root, { recursive: true, force: true }));
    const dist = path.join(root, "dist");
    fs.mkdirSync(dist);
    const modules = new Map(Object.entries(fixture));
    for (const name of sealedWorkers) modules.set(name, `// sealed worker\n${oauth}\n${ownership}`);
    for (const [name, source] of modules) fs.writeFileSync(path.join(dist, name), source);
    const sources = verifyCompactNpmContract(modules);
    assert.equal(functionDeclaration(sources.ownership, "checkPathStatAndPermissions"), ownership);
    const patcher = new URL("./patch-openclaw-npm-dist.mjs", import.meta.url);
    const run = () => spawnSync(process.execPath, [patcher.pathname], {
      encoding: "utf8", env: { ...process.env, ...trustedEnv, OPENCLAW_PACKAGE_ROOT: root },
    });
    const result = run();
    assert.equal(result.status, 0, result.stderr);
    const changed = [...modules].filter(([name, source]) => fs.readFileSync(path.join(dist, name), "utf8") !== source).map(([name]) => name);
    const targets = ["ownership", "install", "oauth", "oauthStore", "gitShim"].filter((key) => key in compactLayouts[version]);
    assert.deepEqual(changed.sort(), targets.map((key) => compactLayouts[version][key][0]).sort());
    for (const name of sealedWorkers) assert.equal(fs.readFileSync(path.join(dist, name), "utf8"), modules.get(name));
    const patched = new Map([...modules.keys()].map((name) => [name, fs.readFileSync(path.join(dist, name), "utf8")]));
    await assertIssuerBoundOAuth(patched, compactLayouts[version]);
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
  for (const [oldVersion, currentVersion] of [["2026.12.2", "2026.12.3"], ["2026.12.3", "2026.12.6"], ["2026.12.6", "2026.12.8"], ["2026.12.8", "2026.12.9"]]) {
    const old = compactLayouts[oldVersion];
    const current = compactLayouts[currentVersion];
    for (const key of ["ownership", "install", "oauth", "reload"]) {
      const modules = new Map(Object.entries(fixtures[currentVersion]));
      modules.delete(current[key][0]);
      modules.set(old[key][0], fixtures[oldVersion][old[key][0]]);
      assert.throws(() => verifyCompactNpmContract(modules), /unsupported/);
      for (const [version, other] of [[oldVersion, current], [currentVersion, old]]) {
        const additive = new Map(Object.entries(fixtures[version]));
        additive.set(other[key][0], fixtureFor(other[key][0]));
        assert.throws(() => verifyCompactNpmContract(additive), /unsupported/);
      }
    }
    const additiveStore = new Map(Object.entries(fixtures[oldVersion]));
    const store = (current.oauthStore ?? compactLayouts["2026.12.6"].oauthStore)[0];
    additiveStore.set(store, fixtureFor(store));
    assert.throws(() => verifyCompactNpmContract(additiveStore), /mixed release chunk/);
  }
  assert.throws(() => verifyCompactNpmContract(new Map(Object.entries({ ...fixtures["2026.12.2"], ...fixtures["2026.12.3"] }))), /ambiguous/);
});

function fixtureFor(name) {
  return Object.values(fixtures).find((fixture) => name in fixture)[name];
}

async function assertIssuerBoundOAuth(patched, layout) {
  const oauthSource = patched.get(layout.oauth[0]);
  const helperSource = patched.get((layout.oauthStore ?? layout.oauth)[0]);
  let store = {};
  const context = vm.createContext({
    normalizeOptionalString: (value) => value,
    readMcpOAuthStore: async () => store,
    readMcpOAuthStoreReadOnly: async () => store,
    withMcpOAuthLease: async (_key, run) => run({ assertOwned: async () => {} }, { admission: {} }),
    mcpOAuthAuthorizationRequiredError: () => new Error("requires OAuth authorization"),
    AbortController, racePromiseWithAbortSignal: (promise) => promise,
    TOKEN_EXPIRY_SKEW_MS: 30000,
    randomUUID: () => "synthetic-state",
  });
  const helpers = ["usableUntil", "isStoredMcpOAuthAccessTokenUsable"].filter((name) => helperSource.includes("function " + name + "("));
  vm.runInContext([
    ...helpers.map((name) => functionDeclaration(helperSource, name)),
    ...["canReuseStoredTokens", "createMcpOAuthClientProvider", "resolveMcpOAuthAccessToken"].map((name) => functionDeclaration(oauthSource, name)),
  ].join("\n"), context);
  const client = await context.createMcpOAuthClientProvider({ identity: { storeKey: "synthetic" }, lease: { assertOwned: async () => {} } });
  const login = await context.createMcpOAuthClientProvider({ identity: { storeKey: "synthetic" }, lease: { assertOwned: async () => {} }, login: { assertCurrent() {} }, allowAuthorizationRedirect: true });
  for (const issuer of [undefined, null, "", 123, "https://auth.example.test"]) {
    const valid = typeof issuer === "string" && issuer.length > 0;
    store = { clientInformation: { issuer }, tokens: { issuer, access_token: "synthetic" }, tokenExpiresAt: Date.now() + 600000 };
    assert.equal(Boolean(await client.clientInformation()), valid);
    assert.equal(Boolean(await client.tokens()), valid);
    if (valid) await assert.rejects(login.state(), /Existing authentication/);
    else assert.equal(await login.state(), "synthetic-state");
    for (const authorizationChallenge of [false, true]) {
      const resolved = context.resolveMcpOAuthAccessToken({ identity: { storeKey: "synthetic" }, authorizationChallenge });
      if (valid) assert.equal(await resolved, "synthetic");
      else await assert.rejects(resolved, /requires OAuth/);
    }
  }
}
