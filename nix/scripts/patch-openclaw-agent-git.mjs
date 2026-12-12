// command -p deliberately ignores PATH. Keep that trust boundary in Nix, whose
// sandbox has no /usr/bin utilities, by binding the audited installer to tools.
export function patchAgentGitInstaller(source, env = process.env) {
  const coreutils = env.OPENCLAW_COREUTILS_BIN;
  const sed = env.OPENCLAW_GNUSED_BIN;
  for (const directory of [coreutils, sed]) {
    if (typeof directory !== "string" || !/^\/(?:[A-Za-z0-9+_.=-]+\/)*[A-Za-z0-9+_.=-]+$/.test(directory)) {
      throw new Error("OpenClaw Git shim requires absolute trusted utility directories");
    }
  }
  const usesPortableDate = !source.includes("command -p realpath");
  const counts = { ...(usesPortableDate ? { date: 2 } : { realpath: 1 }), od: 1, mkdir: 2, mktemp: 2, rm: 1, sed: 1, tail: 1, cat: 1, chmod: 2, mv: 2 };
  for (const [tool, count] of Object.entries(counts)) {
    const before = `command -p ${tool}`;
    if (source.split(before).length !== count + 1) throw new Error(`OpenClaw Git shim ${tool} contract is unsupported`);
  }
  if ([...source.matchAll(/command -p (\w+)/g)].some((match) => !(match[1] in counts))) {
    throw new Error("OpenClaw Git shim has unsupported utility commands");
  }
  const marker = "function buildAgentGitShimInstallCommand(e,t){";
  if (source.split(marker).length !== 2) throw new Error("OpenClaw Git shim installer contract is unsupported");
  const [shared, original] = source.split(marker);
  let installer = original.replace("${RESOLVE_AGENT_GIT}", "${t?RESOLVE_AGENT_GIT:NIX_RESOLVE_AGENT_GIT}");
  if (installer === original) throw new Error("OpenClaw Git shim resolver contract is unsupported");
  for (const tool of Object.keys(counts).filter((name) => !["realpath", "od", "date"].includes(name))) {
    const before = `command -p ${tool}`;
    installer = installer.replaceAll(before, `\${t?${JSON.stringify(before)}:${JSON.stringify(`${tool === "sed" ? sed : coreutils}/${tool}`)}}`);
  }
  // The same function runs inside containers when t is supplied. Keep their
  // system tools and the copied portable shim body independent of host paths.
  const resolver = `const NIX_RESOLVE_AGENT_GIT=RESOLVE_AGENT_GIT.replaceAll("command -p realpath",${JSON.stringify(`${coreutils}/realpath`)}).replaceAll("command -p od",${JSON.stringify(`${coreutils}/od`)});`;
  let body = "";
  if (usesPortableDate) {
    if (source.split("command -p -v timeout").length !== 2) throw new Error("OpenClaw Git shim timeout contract is unsupported");
    const token = "${AGENT_GIT_SHIM}";
    if (installer.split(token).length !== 2) throw new Error("OpenClaw Git shim body contract is unsupported");
    installer = installer.replace(token, "${NIX_AGENT_GIT_SHIM}");
    const header = String.raw`printf '#!/bin/sh\\ngit="'`;
    if (installer.split(header).length !== 2) throw new Error("OpenClaw Git shim header contract is unsupported");
    // The container copies from line three. Keep the host tool path in line two.
    installer = installer.replace(header, `printf '#!/bin/sh\\\\nnix_git_date="%s";nix_git_timeout="%s";git="' \${t?"date":${JSON.stringify(`${coreutils}/date`)}} \${t?"timeout":${JSON.stringify(`${coreutils}/timeout`)}}`);
    body = `const NIX_AGENT_GIT_SHIM=AGENT_GIT_SHIM.replaceAll("command -p date",'command -p "$nix_git_date"').replaceAll("command -p -v timeout",'command -p -v "$nix_git_timeout"');`;
  }
  return shared + resolver + body + marker + installer;
}
