import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import { createLockBuilder } from "./runtime-plugin-locks/builder.mjs";

const releaseVersion = "2026.9.4";
const packageName = "@openclaw/partial";
const row = {
  id: "partial", label: "Partial", kind: "plugin", source: "official",
  catalogFile: "official-external-plugin-catalog.json", catalogEntryName: packageName,
  selectedSource: "npm", install: { npmSpec: packageName, minHostVersion: ">=2026.9.4" },
};
const packageLockResult = {
  dependencyMode: "package-lock",
  npmDepsHash: `sha256-${"A".repeat(43)}=`,
  npmPackageLockFile: "partial.package-lock.json",
  npmPackageLockSha256: "0".repeat(64),
  npmPackageLockEvidence: { source: "release" },
};

function writeJson(file, value) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, `${JSON.stringify(value, null, 2)}\n`);
}

// Mirrors the Codex tarball: runtime bundling is off, but one dependency is bundled.
function partialBundleArtifact(t, id = row.id, unbundled = true) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "runtime-lock-builder-"));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  const packageRoot = path.join(root, "package");
  writeJson(path.join(packageRoot, "package.json"), {
    name: packageName, version: releaseVersion, type: "module",
    dependencies: { acorn: "8.19.0", ws: "8.22.0" },
    bundledDependencies: ["acorn"],
    openclaw: { release: { bundleRuntimeDependencies: !unbundled }, extensions: ["./index.ts"], runtimeExtensions: ["./dist/index.js"] },
    peerDependencies: { openclaw: `>=${releaseVersion}` },
  });
  writeJson(path.join(packageRoot, "openclaw.plugin.json"), { id });
  writeJson(path.join(packageRoot, "node_modules/acorn/package.json"), { name: "acorn", version: "8.19.0" });
  fs.mkdirSync(path.join(packageRoot, "dist"));
  fs.writeFileSync(path.join(packageRoot, "dist/index.js"), "export default {};\n");
  const storePath = path.join(root, "partial.tgz");
  const tar = spawnSync("tar", ["-czf", storePath, "-C", root, "package"], { encoding: "utf8" });
  assert.equal(tar.status, 0, tar.stderr);
  return {
    storePath, packageName, version: releaseVersion, selectedSource: "npm", npmSpec: packageName,
    tarballUrl: "https://registry.npmjs.org/@openclaw/partial/-/partial-2026.9.4.tgz",
    nixHash: `sha256-${"B".repeat(43)}=`,
  };
}

function builderWith(materialize) {
  const calls = [];
  const { buildArtifactLock } = createLockBuilder({
    releaseVersion,
    packageLocks: {
      materialize(args) {
        calls.push(args);
        return materialize(args);
      },
    },
    prepareLockedPackage: () => assert.fail("shrinkwrap preparation is not expected"),
    computeNpmDepsHash: () => assert.fail("shrinkwrap hashing is not expected"),
    probeLockMaterialization: () => assert.fail("shrinkwrap probe is not expected"),
  });
  return { buildArtifactLock, calls };
}

test("partial bundles with release package-lock evidence use package-lock mode", async (t) => {
  const { buildArtifactLock, calls } = builderWith(() => packageLockResult);
  const result = await buildArtifactLock(row, partialBundleArtifact(t));
  assert.equal(result.skipped, undefined);
  assert.equal(calls.length, 1);
  assert.equal(calls[0].partialBundle, true);
  assert.equal(calls[0].attrName, "partial");
  assert.equal(result.lock.dependencyMode, "package-lock");
  assert.equal(result.lock.npmPackageLockFile, "partial.package-lock.json");
  assert.deepEqual(result.lock.bundledPackageRoots, []);
  assert.deepEqual(result.lock.bundleDependencies, []);
  assert.equal(result.supported.dependencyMode, "package-lock");
});

test("partial bundles without package-lock evidence stay skipped", async (t) => {
  const { buildArtifactLock } = builderWith(() => null);
  const result = await buildArtifactLock(row, partialBundleArtifact(t));
  assert.equal(result.lock, undefined);
  assert.equal(result.skipped.reason, "partial-bundled-runtime-dependencies");
  assert.match(result.skipped.detail, /node_modules\/ws/);
});

test("partial bundles keep the package-lock failure reason", async (t) => {
  const { buildArtifactLock } = builderWith(({ onFailure }) =>
    onFailure("package-lock-materialization-failed", new Error("npm ci failed")));
  const result = await buildArtifactLock(row, partialBundleArtifact(t));
  assert.equal(result.skipped.reason, "package-lock-materialization-failed");
});

for (const [label, candidate, unbundled] of [
  ["Codex harness", { ...row, id: "codex" }, true],
  ["unofficial catalog", { ...row, source: "community" }, true],
  ["bundling expected", row, false],
]) {
  test(`partial bundle stays skipped: ${label}`, async (t) => {
    const { buildArtifactLock, calls } = builderWith(() => packageLockResult);
    const result = await buildArtifactLock(candidate, partialBundleArtifact(t, candidate.id, unbundled));
    assert.equal(result.skipped.reason, "partial-bundled-runtime-dependencies");
    assert.equal(calls.length, 0);
  });
}
