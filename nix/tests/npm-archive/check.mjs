import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { createRequire } from "node:module";

const require = createRequire(path.join(process.env.OPENCLAW_PACKAGE_ROOT, "package.json"));
const manifest = JSON.parse(fs.readFileSync(path.join(process.env.OPENCLAW_PACKAGE_ROOT, "package.json"), "utf8"));
if (!manifest.dependencies?.tar) {
  await import("./check-fs-safe.mjs");
  process.exit(0);
}
const { Header, create, extract, list } = require("tar");
const scratch = fs.mkdtempSync(path.join(os.tmpdir(), "openclaw-tar-"));
try {
  const header = (fields) => {
    const block = Buffer.alloc(512);
    new Header(fields).encode(block);
    return block;
  };
  const body = Buffer.alloc(512);
  body.write("10 size=0\n");
  const archive = path.join(scratch, "crafted.tar");
  // Consecutive PAX metadata must not expose an embedded header as a real file.
  fs.writeFileSync(archive, Buffer.concat([
    header({ path: "pax-1", type: "ExtendedHeader", size: 10 }), body,
    header({ path: "pax-2", type: "ExtendedHeader", size: 512 }),
    header({ path: "hidden.txt", type: "File", size: 0, mode: 0o644 }), Buffer.alloc(1024),
  ]));
  const victim = path.join(scratch, "hidden.txt");
  fs.writeFileSync(victim, "trusted content");
  const entries = [];
  await assert.rejects(
    list({ file: archive, onReadEntry: (entry) => { entries.push(entry.path); entry.resume(); }, onwarn() {} }),
    { code: "TAR_BAD_ARCHIVE" },
  );
  assert.deepEqual(entries, [], "PAX metadata must not become archive entries");
  await assert.rejects(extract({ file: archive, cwd: scratch, onwarn() {} }), { code: "TAR_BAD_ARCHIVE" });
  assert.equal(fs.readFileSync(victim, "utf8"), "trusted content");

  const validArchive = path.join(scratch, "valid.tar.gz");
  await create({ file: validArchive, cwd: scratch, gzip: true }, ["hidden.txt"]);
  fs.mkdirSync(path.join(scratch, "unpacked"));
  await extract({ file: validArchive, cwd: path.join(scratch, "unpacked") });
  assert.equal(fs.readFileSync(path.join(scratch, "unpacked", "hidden.txt"), "utf8"), "trusted content");
  const deepArchive = path.join(scratch, "deep-link.tar");
  fs.writeFileSync(deepArchive, Buffer.concat([
    header({ path: "deep-link", type: "SymbolicLink", linkpath: "a/b/c/target", size: 0 }),
    Buffer.alloc(1024),
  ]));
  const warnings = [];
  await extract({ file: deepArchive, cwd: scratch, maxDepth: 2, onwarn: (_code, message) => warnings.push(message) });
  assert.equal(fs.lstatSync(path.join(scratch, "deep-link"), { throwIfNoEntry: false }), undefined);
  assert.ok(warnings.some((message) => message.includes("linkpath excessively deep")),
    "link targets must obey the extraction depth limit before path reservation");
  console.log("openclaw npm archive safety and round trip: ok");
} finally {
  fs.rmSync(scratch, { recursive: true, force: true });
}
