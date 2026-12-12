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
  "2026.12.9": {
    policy: ["hardlink-policy-BmnQ0jqK.mjs", "0d09715f49ec1b5e9ba614581ffc63cb2aa8f3cc589b0fcce2711274b1fb7d60"],
    paths: ["paths-DByYcLX1.mjs", "1ca7224efcf47146f5956b2424bf9d7f47e73e92a2495bcc7bdb60c997fc60c7"],
    cache: ["plugin-cache-files-DIU3Z8DG.mjs", "4e9537fd6257a5880ddd067538e114ebad1a8a343170f38f4e2a771d56463aba"],
    ownership: ["discovery-Dge2bk0x.mjs", "dfbff6ac1e6972b877864c38b18ffa68f9afa604c047af388ecff466a09f0d56"],
    install: ["missing-configured-plugin-install-DcSiZiGd.mjs", "38de92f5a575dac3eedebbbf61408a3d7cb9a19b0841fafb54ef836c04e1423e"],
    oauth: ["mcp-oauth-D5_nGqKs.mjs", "ce1acf053442b727af93ae1dc7c6f4aabf4c0f7e3a81fcfacf0c86cb0606beb8"],
    oauthStore: ["mcp-oauth-store-ChCqbXQQ.mjs", "d4534e42b6861ba81c58428a92156c39b6812031d471dbf778f841281d210a8f"],
    assets: ["control-ui-assets-CuDHR5WS.mjs", "e1d38c6ddef7ab25987207015047bb779c98f18555c7dbcdc51af2447e9a7d2e"],
    pluginAssets: ["control-ui-assets-DL_rNIwa.mjs", "d1aaf57b32b52ad1d1adce63945f805c186dd0d004c01affc663653a0826112e"],
    reload: ["control-ui-plugin-assets-DgEecDic.mjs", "01b82105607f0bcbd2405f43fd3b84a2ecddbbd34b875c12826a3c3a6d0a13f4"],
    gitShim: ["agent-git-shim-install-B_AirxOM.mjs", "c7b1f6f556aedddfaf497ed36be7fc1bce1b16ea23a95d20e6d8e173d01777b8"],
  },
  "2026.12.2": compactContracts,
  "2026.12.3": {
    ...compactContracts,
    ownership: ["discovery-bwOdF_BW.mjs", "6dd79b235d0ffe690f66790b57cd8a14180a923ff17a146d1195147070f2413d"],
    install: ["missing-configured-plugin-install-ClP7DNcZ.mjs", "4b4d0b8e266231f7e6e78978ef74c9d3e9c89a0dd8a22865af878a6b17067d49"],
    oauth: ["mcp-oauth-B_0XTiXc.mjs", "35c0dd5edcaf174c2587176317c7ec244a033a85ee166d62c7d682a131284831"],
    reload: ["control-ui-plugin-assets-BgmPRwav.mjs", "e1e2571a0f783bd7b14dbba5f6243a73b58ffaee499c2542c93ce99bd3945e8b"],
  },
  "2026.12.8": {
    ...compactContracts,
    policy: ["hardlink-policy-CcI8Uah_.mjs", "566cf0e7f6eb7f5b9f79de3d666739efa3a3685edaac5df67f1695961155730b"],
    cache: ["plugin-cache-files-D9iHb3xu.mjs", "c9e45f15de5a53436bfaf8426ee7dae1d657a6ebda0e43fb4ac0cb8cf20bc764"],
    ownership: ["discovery-DHo9N8p0.mjs", "7bd8c4970fac320c5fd90422c73cd6ecbaff5a108530f388653b2942c5c4f2c3"],
    install: ["missing-configured-plugin-install-Haz6i1Fw.mjs", "d1141c586b3a2e63f48ef3b0f785a9b11a3cc670fd2f94a785b85b9b61e74e94"],
    oauth: ["mcp-oauth-BQq9tB1e.mjs", "dfc39c63de76a6276cc18093b71373e5decf78c3db2b41d6c30d4129b28a066f"],
    oauthStore: ["mcp-oauth-store-VQd6uI-V.mjs", "08c7d5a295f10770e027035d2169185b17b7808bc049e8ab631b7f5bd2c045b5"],
    assets: ["control-ui-assets-BQqgGGXL.mjs", "31f511bdc9d04fcb1b0d195bd8aea4c9f967b0e66fd477df572f513ae54b4ab6"],
    reload: ["control-ui-plugin-assets-C_TqDQKT.mjs", "add1180589c2e570ccbb656966e251afd5e60889816ee987ab39b11d98f5c69d"],
  },
  "2026.12.6": {
    ...compactContracts,
    policy: ["hardlink-policy-CcI8Uah_.mjs", "566cf0e7f6eb7f5b9f79de3d666739efa3a3685edaac5df67f1695961155730b"],
    cache: ["plugin-cache-files-D9iHb3xu.mjs", "c9e45f15de5a53436bfaf8426ee7dae1d657a6ebda0e43fb4ac0cb8cf20bc764"],
    ownership: ["discovery-CcQj-ttm.mjs", "9c1edc3c7de413b4ad9036eb857a8887351556652458f85cd9ddb61d8c8d99ce"],
    install: ["missing-configured-plugin-install-D9IQEkO8.mjs", "8e02003374033a8124006a003bfee3c1ac70aea0ee2ee5273c85f96cba40b510"],
    oauth: ["mcp-oauth-D43jLl5L.mjs", "aa6f87cfce8e0ed4176b80a3550b0b3d4af536ea0714d50a90ef9990a7e51dd4"],
    oauthStore: ["mcp-oauth-store-C1GntPzl.mjs", "ca19eff20d22dc9866066d4e05f1332957dd0b1cddf1dcefe45efa8f287c6214"],
    assets: ["control-ui-assets-BQqgGGXL.mjs", "31f511bdc9d04fcb1b0d195bd8aea4c9f967b0e66fd477df572f513ae54b4ab6"],
    reload: ["control-ui-plugin-assets-DiHhjTWJ.mjs", "47f9d8f9d57ef713bf4ad577e2d6b812231e81b633957463ca6b5e4e756f3ff0"],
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
      if (name !== contract[key]?.[0] && modules.has(name)) {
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
  const repairLoops = [
    "for(const t of o.collectInstallCandidates(O,A))",
    "for(const t of o.collectInstallCandidates(k,j))",
  ].filter((loop) => install.includes(loop));
  if (repairLoops.length !== 1) throw new Error("OpenClaw compact repair loop contract is unsupported");
  for (const loop of ["for(const e of a.collectInstallCandidates(s,f))", ...repairLoops]) {
    install = replaceOnce(install, loop, `if((e.env??process.env).OPENCLAW_NIX_MODE!=="1")${loop}`, "candidate loop");
  }
  const helper = sources.oauthStore === undefined ? "oauth" : "oauthStore";
  const oauthSources = { oauth: sources.oauth, [helper]: sources[helper] };
  for (const [key, before, after, label] of [
    ["oauth", "return r},async saveClientInformation", 'return typeof r?.issuer==="string"&&r.issuer.length>0?r:void 0},async saveClientInformation', "OAuth client getter"],
    ["oauth", "return canReuseStoredTokens(t)?t.tokens:void 0", 'return typeof t.tokens?.issuer==="string"&&t.tokens.issuer.length>0&&canReuseStoredTokens(t)?t.tokens:void 0', "OAuth token getter"],
    ["oauth", "if(t.tokens?.access_token&&", 'if(t.tokens?.access_token&&typeof t.tokens.issuer==="string"&&t.tokens.issuer.length>0&&', "OAuth login token guard"],
    [helper, "if(!n?.access_token||t.rejectedAccessToken===n.access_token)", 'if(!n?.access_token||typeof n.issuer!=="string"||!n.issuer||t.rejectedAccessToken===n.access_token)', "OAuth read-only helper"],
    ["oauth", "const c=!o?.access_token||s;", 'const c=!o?.access_token||typeof o.issuer!=="string"||!o.issuer||s;', "OAuth authorization challenge"],
    ["oauth", "if(!o?.access_token){", 'if(!o?.access_token||typeof o.issuer!=="string"||!o.issuer){', "OAuth leased token resolver"],
  ]) oauthSources[key] = replaceOnce(oauthSources[key], before, after, label);
  const gitShim = patchAgentGitInstaller(sources.gitShim, env);
  return { ownership, install, ...oauthSources, gitShim };
}

export function patchCompactNpmBundle(modules) {
  const { contract, sources } = verifiedCompactNpmContract(modules);
  return Object.entries(transformCompactNpmSources(sources)).map(([key, source]) => [contract[key][0], source]);
}
