import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { gzipSync } from "node:zlib";
import { pathToFileURL } from "node:url";
import { runtimeModules } from "../runtime-modules.mjs";

const root = process.env.OPENCLAW_PACKAGE_ROOT;
// Exercise the gateway's archive facade, not a separate test-only dependency.
const owners = runtimeModules(root).filter(({ source }) =>
  /import\s*\{[^}]*\bextractArchive\b[^}]*\}\s*from\s*["']@openclaw\/fs-safe\/archive["']/.test(source));
assert.equal(owners.length, 1, "expected one installed fs-safe archive facade");
const module = await import(pathToFileURL(path.join(root, "dist", owners[0].name)));
const exported = (name) => {
  const fn = Object.values(module).find((value) => typeof value === "function" && value.name === name);
  assert.ok(fn, `missing archive facade function: ${name}`);
  return fn;
};
const extract = exported("extractArchive$1");
const inspect = exported("inspectTarArchive");

function header({ name, size = 0, type = "0", link = "" }) {
  const block = Buffer.alloc(512);
  block.write(name, 0, 100);
  for (const [offset, width, value] of [[100, 8, 0o644], [108, 8, 0], [116, 8, 0], [124, 12, size], [136, 12, 0]]) {
    block.write(value.toString(8).padStart(width - 1, "0") + "\0", offset, width);
  }
  block.fill(32, 148, 156);
  block.write(type, 156, 1);
  block.write(link, 157, 100);
  block.write("ustar\0", 257, 6);
  block.write("00", 263, 2);
  const checksum = block.reduce((sum, byte) => sum + byte, 0);
  block.write(checksum.toString(8).padStart(6, "0") + "\0 ", 148, 8);
  return block;
}

const scratch = fs.mkdtempSync(path.join(os.tmpdir(), "openclaw-fs-safe-archive-"));
try {
  const destination = path.join(scratch, "destination");
  fs.mkdirSync(destination);
  const victim = path.join(destination, "hidden.txt");
  fs.writeFileSync(victim, "trusted content");
  const archive = path.join(scratch, "crafted.tar");
  const body = Buffer.alloc(512);
  body.write("10 size=0\n");
  fs.writeFileSync(archive, Buffer.concat([
    header({ name: "pax-1", type: "x", size: 10 }), body,
    header({ name: "pax-2", type: "x", size: 512 }),
    header({ name: "hidden.txt" }), Buffer.alloc(1024),
  ]));
  await assert.rejects(inspect({ archivePath: archive, timeoutMs: 10000 }), { code: "archive-header-invalid" });
  await assert.rejects(extract({ archivePath: archive, destDir: destination, timeoutMs: 10000 }), { code: "archive-header-invalid" });
  assert.equal(fs.readFileSync(victim, "utf8"), "trusted content");

  const valid = path.join(scratch, "valid.tar.gz");
  const payload = Buffer.alloc(512);
  payload.write("trusted content");
  fs.writeFileSync(valid, gzipSync(Buffer.concat([header({ name: "hidden.txt", size: 15 }), payload, Buffer.alloc(1024)])));
  const unpacked = path.join(scratch, "unpacked");
  fs.mkdirSync(unpacked);
  await extract({ archivePath: valid, destDir: unpacked, timeoutMs: 10000 });
  assert.equal(fs.readFileSync(path.join(unpacked, "hidden.txt"), "utf8"), "trusted content");

  fs.writeFileSync(archive, Buffer.concat([header({ name: "deep-link", type: "2", link: "a/b/c/target" }), Buffer.alloc(1024)]));
  await assert.rejects(extract({ archivePath: archive, destDir: destination, timeoutMs: 10000 }), { code: "entry-link" });
  assert.equal(fs.lstatSync(path.join(destination, "deep-link"), { throwIfNoEntry: false }), undefined);
  fs.writeFileSync(archive, Buffer.concat([header({ name: "a/b/c/target" }), Buffer.alloc(1024)]));
  await assert.rejects(extract({ archivePath: archive, destDir: destination, timeoutMs: 10000, limits: { maxEntryPathComponents: 2 } }),
    { code: "archive-entry-path-components-exceeds-limit" });
  assert.equal(fs.existsSync(path.join(destination, "a")), false);
  console.log("openclaw fs-safe archive: PAX rejection, gzip round trip, link rejection and path limits ok");
} finally {
  fs.rmSync(scratch, { recursive: true, force: true });
}
