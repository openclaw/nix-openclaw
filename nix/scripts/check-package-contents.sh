#!/bin/sh
set -eu

if [ -z "${OPENCLAW_GATEWAY:-}" ]; then
  echo "OPENCLAW_GATEWAY is not set" >&2
  exit 1
fi

root="${OPENCLAW_GATEWAY}/lib/openclaw"

require_path() {
  if [ ! -e "$1" ]; then
    echo "Missing: $1" >&2
    exit 1
  fi
}

require_path "${root}/extensions"
require_path "${root}/extensions/memory-core"
require_path "${root}/extensions/memory-core/openclaw.plugin.json"
require_path "${root}/dist/extensions/memory-core/openclaw.plugin.json"
require_path "${root}/dist-runtime/extensions"
require_path "${root}/dist-runtime/extensions/memory-core/openclaw.plugin.json"
require_path "${root}/dist-runtime/extensions/acpx/openclaw.plugin.json"
require_path "${root}/dist-runtime/extensions/acpx/package.json"
require_path "${root}/dist-runtime/extensions/acpx/index.js"
require_path "${root}/dist-runtime/extensions/acpx/runtime-api.js"
require_path "${root}/dist-runtime/extensions/acpx/setup-api.js"
require_path "${root}/dist-runtime/extensions/acpx/skills/acp-router/SKILL.md"
require_path "${root}/docs/reference/templates"
for template in AGENTS SOUL IDENTITY USER BOOTSTRAP TOOLS; do
  require_path "${root}/docs/reference/templates/${template}.md"
done
require_path "${root}/skills"

node --input-type=module <<'NODE'
import fs from "node:fs";
import { createRequire } from "node:module";
import path from "node:path";
import { pathToFileURL } from "node:url";

const root = path.join(process.env.OPENCLAW_GATEWAY, "lib/openclaw");
const acpxRoot = path.join(root, "dist-runtime/extensions/acpx");
const acpx = JSON.parse(fs.readFileSync(path.join(acpxRoot, "package.json"), "utf8"));
const acpxEntries = [...(acpx.openclaw?.runtimeExtensions ?? []), acpx.openclaw?.runtimeSetupEntry].filter(Boolean);
if (acpxEntries.length === 0) throw new Error("Bundled ACPX has no declared runtime entry");
for (const entry of acpxEntries) {
  const file = path.resolve(acpxRoot, entry);
  if (!file.startsWith(`${acpxRoot}${path.sep}`)) throw new Error("Bundled ACPX runtime entry escapes package");
  fs.accessSync(file);
}
const packageJson = JSON.parse(fs.readFileSync(path.join(root, "package.json"), "utf8"));
if (packageJson.files.includes("src/agents/templates/")) {
  fs.accessSync(path.join(root, "src/agents/templates/HEARTBEAT.md"));
}
const npmModules = path.join(process.env.OPENCLAW_GATEWAY, "lib/node_modules");
if (fs.existsSync(npmModules)) {
  for (const directory of [npmModules, path.join(root, "node_modules")]) {
    for (const relative of ["npm", ".bin/npm", ".bin/npx"]) {
      if (fs.lstatSync(path.join(directory, relative), { throwIfNoEntry: false })) {
        throw new Error(`Unused bundled npm runtime remains: ${path.join(directory, relative)}`);
      }
    }
  }
}
const modules = fs.existsSync(npmModules) ? npmModules : path.join(root, "node_modules");
if (fs.existsSync(modules)) {
  for (const file of fs.readdirSync(modules, { recursive: true })) {
    if (path.basename(file) === "package.json" && path.basename(path.dirname(file)) === "form-data") {
      const require = createRequire(path.resolve(modules, file));
      for (const dependency of ["hasown", "combined-stream"]) require.resolve(dependency);
    }
  }
}
const dist = path.join(root, "dist");
const loaders = fs.readdirSync(dist, { withFileTypes: true })
  .filter((entry) => entry.isFile() && /\.m?js$/.test(entry.name))
  .filter((entry) => !["managed-handoff-runtime.mjs", "package-update-activation-recovery.mjs"].includes(entry.name))
  .map((entry) => path.join(dist, entry.name))
  .filter((file) => fs.readFileSync(file, "utf8").includes("function loadBundledPluginPublicArtifactModuleSync"));
if (loaders.length !== 1) {
  throw new Error(`Expected exactly one root bundled plugin public surface loader, found ${loaders.length}`);
}
const [loaderPath] = loaders;
if (fs.readFileSync(loaderPath, "utf8").includes("rejectHardlinks: true")) {
  throw new Error("Bundled plugin public surface loader still rejects hardlinked package files");
}

const loader = await import(pathToFileURL(loaderPath).href);
const loadBundledPluginPublicArtifactModuleSync =
  loader.loadBundledPluginPublicArtifactModuleSync;
const loadBundledPluginPublicArtifactModuleFromCandidatesSync =
  loader.loadBundledPluginPublicArtifactModuleFromCandidatesSync;
const minifiedLoader = loader.t;

if (
  typeof loadBundledPluginPublicArtifactModuleSync !== "function" &&
  typeof loadBundledPluginPublicArtifactModuleFromCandidatesSync !== "function" &&
  typeof minifiedLoader !== "function"
) {
  throw new Error("Bundled plugin public surface loader export not found");
}

const loadSingleParams = {
  dirName: "openai",
  artifactBasename: "provider-policy-api.js",
};
const loadCandidateParams = {
  dirName: "openai",
  artifactCandidates: ["provider-policy-api.js"],
};

function loadPublicArtifact() {
  if (typeof loadBundledPluginPublicArtifactModuleSync === "function") {
    return loadBundledPluginPublicArtifactModuleSync(loadSingleParams);
  }
  if (typeof loadBundledPluginPublicArtifactModuleFromCandidatesSync === "function") {
    return loadBundledPluginPublicArtifactModuleFromCandidatesSync(loadCandidateParams);
  }
  try {
    return minifiedLoader(loadSingleParams);
  } catch (error) {
    if (
      error instanceof TypeError &&
      String(error.message).includes("artifactCandidates is not iterable")
    ) {
      return minifiedLoader(loadCandidateParams);
    }
    throw error;
  }
}

if (!loadPublicArtifact()) {
  throw new Error("Bundled OpenAI provider policy artifact did not load");
}
NODE

require_js_alias_target() {
  alias="$1"
  alias_path="${root}/dist/${alias}"
  require_path "$alias_path"

  target="$(sed -n 's/^export \* from "\.\/\(.*\)";$/\1/p' "$alias_path" | head -1)"
  if [ -z "$target" ]; then
    echo "Alias has no export target: $alias_path" >&2
    exit 1
  fi
  require_path "${root}/dist/${target}"
}

require_js_alias_target "runtime-model-auth.runtime.js"

if ! find "${root}/skills" -name SKILL.md -type f | grep -q .; then
  echo "Missing bundled SKILL.md files under ${root}/skills" >&2
  exit 1
fi

echo "openclaw package contents: ok"

if [ -n "${OPENCLAW_MCP_REDIRECT_CHECK:-}" ]; then
  OPENCLAW_PACKAGE_ROOT="$root" node "$OPENCLAW_MCP_REDIRECT_CHECK"
fi
if [ -n "${OPENCLAW_MCP_OAUTH_CHECK:-}" ]; then
  OPENCLAW_PACKAGE_ROOT="$root" node "$OPENCLAW_MCP_OAUTH_CHECK"
fi
if [ -n "${OPENCLAW_MCP_OAUTH_FLOW_CHECK:-}" ]; then
  OPENCLAW_PACKAGE_ROOT="$root" node "$OPENCLAW_MCP_OAUTH_FLOW_CHECK"
fi
if [ -n "${OPENCLAW_CONTROL_UI_CHECK:-}" ]; then
  OPENCLAW_PACKAGE_ROOT="$root" node "$OPENCLAW_CONTROL_UI_CHECK"
fi
if [ -n "${OPENCLAW_ARCHIVE_CHECK:-}" ]; then
  OPENCLAW_PACKAGE_ROOT="$root" node "$OPENCLAW_ARCHIVE_CHECK"
fi
if [ -n "${OPENCLAW_HTTP_STATIC_CHECK:-}" ]; then
  OPENCLAW_PACKAGE_ROOT="$root" node "$OPENCLAW_HTTP_STATIC_CHECK"
fi
if [ -n "${OPENCLAW_RUNTIME_SECURITY_CHECK:-}" ]; then
  OPENCLAW_PACKAGE_ROOT="$root" node "$OPENCLAW_RUNTIME_SECURITY_CHECK"
fi
