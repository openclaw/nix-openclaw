import assert from "node:assert/strict";
import path from "node:path";
import test from "node:test";
import vm from "node:vm";
import { usesCompactNpmContract, verifyCompactNpmContract, transformCompactNpmSources } from "./patch-openclaw-npm-compact.mjs";
import { oauth, ownership } from "./patch-openclaw-npm-compact.fixtures.mjs";
import { functionDeclaration } from "../tests/runtime-modules.mjs";

function sources() {
  return {
    oauth, ownership,
    install: 'function health(e){const a={collectInstallCandidates:()=>[1]},s={},f=new Set,found=[];for(const e of a.collectInstallCandidates(s,f))found.push(e);return found}function repair(e){const o={collectInstallCandidates:()=>[1]},O={},A=new Set,found=["recorded"];for(const t of o.collectInstallCandidates(O,A))found.push(t);return found}',
  };
}

test("compact shared graph selection excludes sealed workers and rejects unrecognized contents", () => {
  const marker = "function shouldRejectHardlinkedPluginFiles(e){";
  assert.equal(usesCompactNpmContract(new Map([["managed-handoff-runtime.mjs", marker]])), false);
  assert.equal(usesCompactNpmContract(new Map([["hardlink-policy-new.mjs", marker]])), true);
  assert.throws(() => verifyCompactNpmContract(new Map([["hardlink-policy-DoZuEcBt.mjs", marker]])), /compact ownership layout is unsupported/);
});

test("compact transforms only OAuth and retains issuer and refresh-lease boundaries", async () => {
  let store = {};
  const context = vm.createContext({
    path, process: { platform: "linux", env: {} },
    shouldRejectHardlinkedPluginFiles: (e) => !(e.env?.OPENCLAW_NIX_MODE === "1" && e.rootDir.startsWith("/nix/store/")),
    normalizeOptionalString: (value) => value,
    readMcpOAuthStore: async () => store,
    readMcpOAuthStoreReadOnly: async () => store,
    withMcpOAuthLease: async (_key, run) => run({ assertOwned: async () => {} }, { admission: {} }),
    mcpOAuthAuthorizationRequiredError: () => new Error("requires OAuth authorization"),
    AbortController, racePromiseWithAbortSignal: (promise) => promise,
    TOKEN_EXPIRY_SKEW_MS: 30000,
  });
  const original = sources();
  const result = transformCompactNpmSources(original);
  assert.deepEqual(Object.keys(result), ["oauth"]);
  assert.deepEqual(original, sources());
  vm.runInContext(result.oauth, context);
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
