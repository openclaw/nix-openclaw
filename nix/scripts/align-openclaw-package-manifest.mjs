#!/usr/bin/env node
// Make OpenClaw's package.json describe the dependency tree Nix installs.
//
// Before OpenClaw copies its runtime to a cloud worker, it walks this
// manifest. Each exact pin must resolve to that installed version ("Node
// runtime dependency identity mismatch"), and each non-optional dependency
// must be installed ("Node runtime dependency is not installed"). The Nix
// package differs from upstream in two deliberate ways:
//
// - The wrapper's security overrides install newer versions than some of
//   OpenClaw's pins. Record the installed version as the pin. An override
//   below OpenClaw's pin, or a mismatch on a package the wrapper does not
//   override, fails the build: raise the override instead.
// - The install step deletes some dependencies (the bundled npm CLI). Drop
//   them from the manifest. A package listed as removed that is still
//   installed fails the build.
//
// usage: align-openclaw-package-manifest.mjs <wrapper package.json> <openclaw package root> [removed package...]
import fs from "node:fs";
import path from "node:path";

const EXACT = /^\d+\.\d+\.\d+$/;
// OpenClaw's check merges the sections in this order; later ones win.
const SECTIONS = ["peerDependencies", "dependencies", "optionalDependencies"];

// "undici@^8.0.0" -> "undici", "@scope/pkg@1" -> "@scope/pkg".
function overridePackageName(key) {
  const at = key.indexOf("@", 1);
  return at === -1 ? key : key.slice(0, at);
}

function compareVersions(a, b) {
  const pa = a.split(".").map(Number);
  const pb = b.split(".").map(Number);
  for (let i = 0; i < 3; i++) {
    if (pa[i] !== pb[i]) return pa[i] < pb[i] ? -1 : 1;
  }
  return 0;
}

// Node's lookup from the package directory: its own node_modules, then each
// ancestor's, skipping directories that are themselves node_modules.
function resolveInstalledManifest(packageRoot, name) {
  let dir = packageRoot;
  while (true) {
    if (path.basename(dir) !== "node_modules") {
      const manifest = path.join(dir, "node_modules", name, "package.json");
      if (fs.existsSync(manifest)) return JSON.parse(fs.readFileSync(fs.realpathSync(manifest), "utf8"));
    }
    const parent = path.dirname(dir);
    if (parent === dir) return undefined;
    dir = parent;
  }
}

function alignManifest({ wrapperManifestPath, packageRoot, removed }) {
  const wrapper = JSON.parse(fs.readFileSync(wrapperManifestPath, "utf8"));
  const overridden = new Set(Object.keys(wrapper.overrides ?? {}).map(overridePackageName));
  const manifestPath = path.join(packageRoot, "package.json");
  const manifest = JSON.parse(fs.readFileSync(manifestPath, "utf8"));

  const specs = new Map();
  for (const section of SECTIONS) {
    for (const [name, spec] of Object.entries(manifest[section] ?? {})) specs.set(name, spec);
  }

  const changes = [];
  const errors = [];
  for (const name of removed) {
    if (!specs.has(name)) continue;
    const installed = resolveInstalledManifest(packageRoot, name);
    if (installed) {
      errors.push(`${name}: listed as removed, but ${installed.version} is still installed`);
    } else {
      changes.push({ name, from: specs.get(name), to: undefined });
    }
  }
  for (const [name, pin] of [...specs].toSorted(([a], [b]) => a.localeCompare(b))) {
    if (!EXACT.test(pin) || removed.includes(name)) continue;
    const installed = resolveInstalledManifest(packageRoot, name);
    if (!installed || installed.version === pin) continue;
    if (!overridden.has(name)) {
      errors.push(`${name}: OpenClaw pins ${pin}, but ${installed.version} is installed and the wrapper does not override it`);
    } else if (!EXACT.test(installed.version) || compareVersions(installed.version, pin) < 0) {
      errors.push(`${name}: the wrapper override installs ${installed.version}, below OpenClaw's pin ${pin}; raise the override`);
    } else {
      changes.push({ name, from: pin, to: installed.version });
    }
  }
  if (errors.length > 0) {
    throw new Error(`OpenClaw's package.json does not match the installed tree:\n  ${errors.join("\n  ")}`);
  }
  if (changes.length === 0) return changes;

  for (const { name, to } of changes) {
    for (const section of SECTIONS) {
      if (manifest[section]?.[name] === undefined) continue;
      if (to === undefined) delete manifest[section][name];
      else manifest[section][name] = to;
    }
  }
  const mode = fs.statSync(manifestPath).mode;
  fs.chmodSync(manifestPath, mode | 0o200);
  fs.writeFileSync(manifestPath, `${JSON.stringify(manifest, null, 2)}\n`);
  fs.chmodSync(manifestPath, mode);
  return changes;
}

const [wrapperManifestPath, packageRoot, ...removed] = process.argv.slice(2);
if (!wrapperManifestPath || !packageRoot) {
  console.error("usage: align-openclaw-package-manifest.mjs <wrapper package.json> <openclaw package root> [removed package...]");
  process.exit(2);
}
let changes;
try {
  changes = alignManifest({ wrapperManifestPath, packageRoot, removed });
} catch (error) {
  console.error(error.message);
  process.exit(1);
}
for (const { name, from, to } of changes) {
  if (to === undefined) console.log(`openclaw npm install: drop dependency ${name} ${from} (removed from the Nix package)`);
  else console.log(`openclaw npm install: pin ${name} ${from} -> ${to} (wrapper override)`);
}
