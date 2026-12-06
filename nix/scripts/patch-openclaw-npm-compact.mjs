import { createHash } from "node:crypto";
import { patchAgentGitInstaller } from "./patch-openclaw-agent-git.mjs";

// Audited npm shared graphs. The separately sealed workers are not
// importable runtime chunks and must never receive these substitutions.
export const compactContracts = {
  policy: ["hardlink-policy-DoZuEcBt.mjs", "a446cf1cf65a5b188d4e851565f950bced26bd24f0e3f72d9685487497e71044"],
  paths: ["paths-BUy2mGZ8.mjs", "5789afd0d85c9103e589905e9f8e5b9008204fbc954d0f5e7ce33506d838f6af"],
  cache: ["plugin-cache-files-B5O6fNCP.mjs", "a242e2dd143d8eb5ca0ed2798826f49033668f0d5e4af720c4c03f33350b7c71"],
  ownership: ["discovery-B-Epuzh8.mjs", "9c3b8f766becfc771940f9e80603e69c6ae4b5603568dd4f53e01d5da3d4b046"],
  install: ["missing-configured-plugin-install-MplTMzHZ.mjs", "ad34bfd410dedada2eb4205b4a913b5ce03cf0492306a426e28845c053e70991"],
  oauth: ["mcp-oauth-RbjYkmgV.mjs", "5ae8f60a3d546f0b6f1bf7c2f653e97157fe7b6c87a386f02ce0cbd8cd5325db"],
  assets: ["control-ui-assets-DQuBQ-65.mjs", "27b8a4d07b8ab665bdf5eff1f0ab3b36c382bedabaa0a0c2fb0b5ed116fea95a"],
  reload: ["control-ui-plugin-assets-B6qgJG1l.mjs", "691051dbd0e01465bb1e405c6197294a36dd2316901029f25eb58001fdb1da7e"],
  gitShim: ["agent-git-shim-install-CvCEPpDO.mjs", "2a0ebd922c28b74810b5f420c8bedc0ab0159dfb114eec2041a480710e536257"],
};

export const compactLayouts = {
  "2026.12.2": compactContracts,
  "2026.12.3": {
    ...compactContracts,
    ownership: ["discovery-bwOdF_BW.mjs", "6dd79b235d0ffe690f66790b57cd8a14180a923ff17a146d1195147070f2413d"],
    install: ["missing-configured-plugin-install-ClP7DNcZ.mjs", "4b4d0b8e266231f7e6e78978ef74c9d3e9c89a0dd8a22865af878a6b17067d49"],
    oauth: ["mcp-oauth-B_0XTiXc.mjs", "35c0dd5edcaf174c2587176317c7ec244a033a85ee166d62c7d682a131284831"],
    reload: ["control-ui-plugin-assets-BgmPRwav.mjs", "e1e2571a0f783bd7b14dbba5f6243a73b58ffaee499c2542c93ce99bd3945e8b"],
  },
};

export function usesCompactNpmContract(modules) {
  return [...modules].some(([name, source]) => name.startsWith("hardlink-policy-") &&
    source.includes("function shouldRejectHardlinkedPluginFiles(e){"));
}

function verifiedCompactNpmContract(modules) {
  const layouts = Object.values(compactLayouts).filter((contract) => modules.has(contract.ownership[0]));
  if (layouts.length !== 1) {
    throw new Error("OpenClaw compact ownership layout is unsupported or ambiguous");
  }
  const contract = layouts[0];
  for (const layout of Object.values(compactLayouts)) {
    for (const [key, [name]] of Object.entries(layout)) {
      if (name !== contract[key][0] && modules.has(name)) {
        throw new Error(`OpenClaw compact ${key} layout is unsupported: mixed release chunk ${name}`);
      }
    }
  }
  const sources = {};
  for (const [key, [name, expected]] of Object.entries(contract)) {
    const source = modules.get(name);
    if (source === undefined || createHash("sha256").update(source).digest("hex") !== expected) {
      throw new Error(`OpenClaw compact ${key} contract is unsupported or already patched: ${name}`);
    }
    sources[key] = source;
  }
  return { contract, sources };
}

export function verifyCompactNpmContract(modules) {
  return verifiedCompactNpmContract(modules).sources;
}

function replaceOnce(source, before, after, label) {
  if (source.split(before).length !== 2) throw new Error(`OpenClaw compact ${label} contract is unsupported`);
  return source.replace(before, after);
}

export function transformCompactNpmSources(sources, env = process.env) {
  const ownership = replaceOnce(sources.ownership,
    'e.origin!==`bundled`&&e.uid!==null&&typeof i.uid===`number`',
    'e.origin!==`bundled`&&e.uid!==null&&shouldRejectHardlinkedPluginFiles(e)&&typeof i.uid===`number`',
    "ownership");
  let install = sources.install;
  for (const loop of [
    "for(const e of a.collectInstallCandidates(s,f))",
    "for(const t of o.collectInstallCandidates(O,A))",
  ]) {
    install = replaceOnce(install, loop, `if((e.env??process.env).OPENCLAW_NIX_MODE!=="1")${loop}`, "candidate loop");
  }
  let oauth = sources.oauth;
  for (const [before, after, label] of [
    ["return r},async saveClientInformation", 'return typeof r?.issuer==="string"&&r.issuer.length>0?r:void 0},async saveClientInformation', "OAuth client getter"],
    ["return canReuseStoredTokens(t)?t.tokens:void 0", 'return typeof t.tokens?.issuer==="string"&&t.tokens.issuer.length>0&&canReuseStoredTokens(t)?t.tokens:void 0', "OAuth token getter"],
    ["if(!n?.access_token||t.rejectedAccessToken===n.access_token)", 'if(!n?.access_token||typeof n.issuer!=="string"||!n.issuer||t.rejectedAccessToken===n.access_token)', "OAuth read-only helper"],
    ["const c=!o?.access_token||s;", 'const c=!o?.access_token||typeof o.issuer!=="string"||!o.issuer||s;', "OAuth authorization challenge"],
    ["if(!o?.access_token){", 'if(!o?.access_token||typeof o.issuer!=="string"||!o.issuer){', "OAuth leased token resolver"],
  ]) oauth = replaceOnce(oauth, before, after, label);
  const gitShim = patchAgentGitInstaller(sources.gitShim, env);
  return { ownership, install, oauth, gitShim };
}

export function patchCompactNpmBundle(modules) {
  const { contract, sources } = verifiedCompactNpmContract(modules);
  return Object.entries(transformCompactNpmSources(sources)).map(([key, source]) => [contract[key][0], source]);
}
