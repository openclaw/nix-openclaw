import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";

export function runtimeModules(root) {
  return fs.readdirSync(path.join(root, "dist"), { withFileTypes: true })
    .filter((entry) => entry.isFile() && /\.m?js$/.test(entry.name))
    .filter((entry) => !["managed-handoff-runtime.mjs", "package-update-activation-recovery.mjs"].includes(entry.name))
    .map((entry) => ({
      name: entry.name,
      source: fs.readFileSync(path.join(root, "dist", entry.name), "utf8"),
    }));
}

// Compile candidate boundaries without executing package code. This preserves
// strings, regexps and nested braces in both formatted and compact emissions.
export function functionDeclaration(source, name) {
  const start = new RegExp(`(?:async )?function ${name}\\(`).exec(source)?.index;
  if (start === undefined) throw new Error(`Missing runtime function: ${name}`);
  for (let end = source.indexOf("}", start); end !== -1; end = source.indexOf("}", end + 1)) {
    const candidate = source.slice(start, end + 1);
    try {
      new vm.Script(`(${candidate})`);
      return candidate;
    } catch (error) {
      if (!(error instanceof SyntaxError)) throw error;
    }
  }
  throw new Error(`Unsupported runtime function: ${name}`);
}
