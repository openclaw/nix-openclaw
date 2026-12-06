import assert from "node:assert/strict";
import path from "node:path";
import fs from "node:fs";
import test from "node:test";
import vm from "node:vm";
import { usesCompactNpmContract, verifyCompactNpmContract, transformCompactNpmSources } from "./patch-openclaw-npm-compact.mjs";
import { oauth, ownership } from "./patch-openclaw-npm-compact.fixtures.mjs";
import { functionDeclaration } from "../tests/runtime-modules.mjs";

function sources() {
  return {
    oauth, ownership,
    gitShim: fs.readFileSync(new URL("./patch-openclaw-agent-git.fixture.mjs", import.meta.url), "utf8"),
    install: 'function health(e){const a={collectInstallCandidates:()=>[1]},s={},f=new Set,found=[];for(const e of a.collectInstallCandidates(s,f))found.push(e);return found}function repair(e){const o={collectInstallCandidates:()=>[1]},O={},A=new Set,found=["recorded"];for(const t of o.collectInstallCandidates(O,A))found.push(t);return found}',
  };
}

test("compact shared graph selection excludes sealed workers and rejects unrecognized contents", () => {
  const marker = "function shouldRejectHardlinkedPluginFiles(e){";
  assert.equal(usesCompactNpmContract(new Map([["managed-handoff-runtime.mjs", marker]])), false);
  assert.equal(usesCompactNpmContract(new Map([["hardlink-policy-new.mjs", marker]])), true);
  assert.throws(() => verifyCompactNpmContract(new Map([["hardlink-policy-DoZuEcBt.mjs", marker]])), /compact ownership layout is unsupported/);
});

test("compact transforms retain ownership, install, issuer and refresh-lease boundaries", async () => {
  let store = {};
  let stat = { uid: 200, mode: 0o755 };
  const context = vm.createContext({
    path, process: { platform: "linux", env: {} },
    pluginCacheStatSync: () => stat, formatPosixMode: () => "777",
    shouldRejectHardlinkedPluginFiles: (e) => !(e.env?.OPENCLAW_NIX_MODE === "1" && e.rootDir.startsWith("/nix/store/")),
    normalizeOptionalString: (value) => value,
    readMcpOAuthStore: async () => store,
    readMcpOAuthStoreReadOnly: async () => store,
    withMcpOAuthLease: async (_key, run) => run({ assertOwned: async () => {} }, { admission: {} }),
    mcpOAuthAuthorizationRequiredError: () => new Error("requires OAuth authorization"),
    AbortController, racePromiseWithAbortSignal: (promise) => promise,
    TOKEN_EXPIRY_SKEW_MS: 30000,
  });
  const result = transformCompactNpmSources(sources(), { OPENCLAW_COREUTILS_BIN: "/trusted/bin", OPENCLAW_GNUSED_BIN: "/trusted/bin" });
  vm.runInContext([result.ownership, result.install, result.oauth].join("\n"), context);
  const params = { origin: "config", uid: 100, rootDir: "/nix/store/plugin", source: "/nix/store/plugin/index.js" };
  for (const mode of ["0", "1"]) {
    const e = { ...params, env: { OPENCLAW_NIX_MODE: mode } };
    assert.equal(context.checkPathStatAndPermissions(e) === null, mode === "1");
    assert.equal(context.health(e).length, mode === "1" ? 0 : 1);
    assert.equal(context.repair(e).length, mode === "1" ? 1 : 2);
  }
  assert.match(context.checkPathStatAndPermissions({ ...params, rootDir: "/mutable", env: { OPENCLAW_NIX_MODE: "1" } }).message, /ownership/);
  stat = { uid: 200, mode: 0o777 };
  assert.match(context.checkPathStatAndPermissions({ ...params, env: { OPENCLAW_NIX_MODE: "1" } }).message, /world-writable/);
  stat = null;
  assert.match(context.checkPathStatAndPermissions(params).message, /cannot stat/);
  const lease = { assertOwned: async () => {} };
  const provider = await context.createMcpOAuthClientProvider({ identity: { storeKey: "synthetic" }, lease });
  for (const issuer of [undefined, null, "", 123, "https://auth.example.test"]) {
    const valid = typeof issuer === "string" && issuer.length > 0;
    store = { clientInformation: { issuer }, tokens: { issuer, access_token: "synthetic" }, tokenExpiresAt: Date.now() + 600000 };
    assert.equal(Boolean(await provider.clientInformation()), valid);
    assert.equal(Boolean(await provider.tokens()), valid);
    for (const authorizationChallenge of [false, true]) {
      const promise = context.resolveMcpOAuthAccessToken({ identity: { storeKey: "synthetic" }, authorizationChallenge });
      if (valid) assert.equal(await promise, "synthetic");
      else await assert.rejects(promise, /requires OAuth/);
    }
  }
  store.refreshClaim = "another-lease";
  await assert.rejects(provider.tokens(), /refresh outcome is uncertain/);
  await assert.rejects(context.resolveMcpOAuthAccessToken({ identity: { storeKey: "synthetic" } }), /refresh outcome is uncertain/);
  delete store.refreshClaim;
  store.tokens.refresh_token = "synthetic-refresh";
  store.discoveryState = { authorizationServerUrl: "https://new.example.test" };
  store.tokensAuthorizationServerUrl = "https://old.example.test";
  assert.equal(await provider.tokens(), undefined);
});

test("compact transforms reject drift atomically and function extraction preserves nested syntax", () => {
  const original = sources();
  const changed = { ...original, oauth: original.oauth.replace("const c=!o?.access_token||s;", "const c=false;") };
  const before = structuredClone(changed);
  assert.throws(() => transformCompactNpmSources(changed), /OAuth authorization challenge/);
  assert.deepEqual(changed, before);
  const body = 'async function sample(e){const f=()=>({text:"}",template:`${e}`});return /[}]/.test(f().text)}';
  assert.equal(functionDeclaration(`const x=1;${body}function other(){}`, "sample"), body);
  assert.throws(() => functionDeclaration("function broken(){", "broken"), /Unsupported/);
});
