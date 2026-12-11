#!/usr/bin/env node
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { resolveRuntimePluginVersion } from "./openclaw-runtime-plugin-version.mjs";
import { catalogFiles, readCatalogRows, skip } from "./runtime-plugin-locks/catalog.mjs";
import { createNixTools } from "./runtime-plugin-locks/nix.mjs";
import { materializeRows, lockJobs } from "./runtime-plugin-locks/workers.mjs";
import { createGeneratedOutput } from "./runtime-plugin-locks/output.mjs";

const scriptDir = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(scriptDir, "../..");
const sourceInfoPath = path.join(repoRoot, "nix/sources/openclaw-source.nix");
const outputDir = path.join(repoRoot, "nix/generated/openclaw-runtime-plugins");
const prepareNpmScriptPath = path.join(scriptDir, "openclaw-runtime-plugin-prepare-npm.mjs");
const args = process.argv.slice(2);
const usage = "usage: update-openclaw-runtime-plugin-locks.mjs [--check]";
if (args.length === 1 && ["--help", "-h"].includes(args[0])) {
  console.log(usage);
  process.exit(0);
}
if (args.length > 1 || (args.length === 1 && args[0] !== "--check")) {
  console.error(usage);
  process.exit(2);
}
const checkMode = args[0] === "--check";
const jobs = lockJobs(process.env.OPENCLAW_RUNTIME_PLUGIN_LOCK_JOBS);
const { resolveOpenClawSourcePath } =
  createNixTools({ repoRoot, sourceInfoPath, prepareNpmScriptPath });

function readSourceField(field) {
  const sourceInfo = fs.readFileSync(sourceInfoPath, "utf8");
  const match = sourceInfo.match(new RegExp(`${field} = "([^"]+)";`));
  if (!match) {
    throw new Error(`Could not read ${field} from ${sourceInfoPath}`);
  }
  return match[1];
}

const releaseVersion = readSourceField("releaseVersion");
const runtimePluginVersion = readSourceField("runtimePluginVersion");
const releaseTag = readSourceField("releaseTag");
const pinnedRev = readSourceField("rev");
const pinnedHash = readSourceField("hash");
const openclawSourcePath = resolveOpenClawSourcePath(
  process.env.OPENCLAW_RUNTIME_PLUGIN_SOURCE_PATH, pinnedHash,
);
const taggedPackageVersion = JSON.parse(
  fs.readFileSync(path.join(openclawSourcePath, "package.json"), "utf8"),
).version;
const expectedRuntimePluginVersion = resolveRuntimePluginVersion(
  releaseVersion,
  taggedPackageVersion,
);
if (runtimePluginVersion !== expectedRuntimePluginVersion) {
  throw new Error(
    `runtimePluginVersion ${runtimePluginVersion} does not match tagged package metadata`
    + ` ${expectedRuntimePluginVersion}`,
  );
}
const rows = readCatalogRows(openclawSourcePath);
const uniqueRows = [];
const locks = [];
const supported = [];
const skipped = [];
const seenCatalogKeys = new Set();

for (const row of rows) {
  const dedupeKey = row.id ?? row.catalogEntryName ?? "";
  if (seenCatalogKeys.has(dedupeKey)) {
    skipped.push(skip(row, "duplicate-catalog-row", `duplicate catalog key ${dedupeKey}`));
    continue;
  }
  seenCatalogKeys.add(dedupeKey);

  uniqueRows.push(row);
}

console.error(`Materializing ${uniqueRows.length} runtime plugin rows with ${jobs} workers`);
const batches = await materializeRows(uniqueRows, {
  jobs,
  workerData: {
    repoRoot, sourceInfoPath, prepareNpmScriptPath,
    releaseVersion, runtimePluginVersion, releaseTag, pinnedRev,
  },
});
const packageLocks = { generatedFiles: new Map() };
for (const { results, generatedFiles } of batches) {
  for (const result of results) {
    if (result.lock) {
      locks.push(result.lock);
      supported.push(result.supported);
    } else if (result.skipped) {
      skipped.push(result.skipped);
    } else {
      throw new Error("Worker returned no lock or skip result");
    }
  }
  for (const [file, content] of generatedFiles) {
    if (packageLocks.generatedFiles.has(file)) {
      throw new Error(`Duplicate generated sidecar ${file}`);
    }
    packageLocks.generatedFiles.set(file, content);
  }
}
const { desiredGeneratedFiles, existingGeneratedFiles, checkGeneratedFiles } =
  createGeneratedOutput({ repoRoot, outputDir, packageLocks });

locks.sort((a, b) => a.id.localeCompare(b.id));
supported.sort((a, b) => a.id.localeCompare(b.id));
skipped.sort((a, b) =>
  `${a.catalogFile}:${a.id ?? a.catalogEntryName ?? ""}`.localeCompare(
    `${b.catalogFile}:${b.id ?? b.catalogEntryName ?? ""}`,
  ),
);

const report = {
  openclawVersion: releaseVersion,
  runtimePluginVersion,
  openclawReleaseTag: releaseTag,
  openclawRev: pinnedRev,
  openclawHash: pinnedHash,
  catalogFiles,
  supported,
  skipped,
};
const desiredFiles = desiredGeneratedFiles(locks, report);

if (checkMode) {
  checkGeneratedFiles(desiredFiles);
  console.log(
    `${path.relative(repoRoot, outputDir)} is up to date for OpenClaw ${releaseVersion}: ${supported.length} supported, ${skipped.length} skipped`,
  );
  process.exit(0);
}

fs.mkdirSync(outputDir, { recursive: true });

for (const file of existingGeneratedFiles()) {
  if (!desiredFiles.has(file)) {
    fs.rmSync(file);
  }
}

for (const [file, content] of desiredFiles) {
  fs.writeFileSync(file, content);
}

console.log(
  `wrote ${path.relative(repoRoot, outputDir)} for OpenClaw ${releaseVersion}: ${supported.length} supported, ${skipped.length} skipped`,
);
