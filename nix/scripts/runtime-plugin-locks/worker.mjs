import { once } from "node:events";

import { createNpmPackageLockMaterializer } from "../openclaw-runtime-plugin-package-locks.mjs";
import { createLockBuilder } from "./builder.mjs";
import { createNixTools } from "./nix.mjs";

const [workerData] = await once(process, "message");

const {
  rows, repoRoot, sourceInfoPath, prepareNpmScriptPath,
  releaseVersion, runtimePluginVersion, releaseTag, pinnedRev,
} = workerData;
const { prepareLockedPackage, computeNpmDepsHash, probeLockMaterialization } =
  createNixTools({ repoRoot, sourceInfoPath, prepareNpmScriptPath });
const packageLocks = createNpmPackageLockMaterializer({
  releaseTag, releaseVersion, releaseRev: pinnedRev,
  prepare: prepareLockedPackage, computeNpmDepsHash,
});
const { processRow } = createLockBuilder({
  releaseVersion, packageLocks, prepareLockedPackage, computeNpmDepsHash, probeLockMaterialization,
});

// Each worker owns its temporary roots and evidence; only the parent writes the
// generated directory after all independent integrity and materialization probes.
const results = [];
for (const row of rows) {
  results.push(await processRow(row, releaseVersion, runtimePluginVersion));
}
process.send({ results, generatedFiles: [...packageLocks.generatedFiles] }, () => process.disconnect());
