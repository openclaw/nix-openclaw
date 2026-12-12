import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import test from "node:test";

for (const tools of ["", "/synthetic/tools/bin"]) {
  test(`batteries wrapper builds without the retired Python setting (tools=${Boolean(tools)})`, (t) => {
    const root = fs.mkdtempSync(path.join(os.tmpdir(), "batteries-install-"));
    t.after(() => fs.rmSync(root, { recursive: true, force: true }));
    const setup = path.join(root, "setup");
    fs.writeFileSync(setup, 'makeWrapper() { printf "%s\\n" "$@" > "$out/arguments"; }\n');
    const env = { ...process.env, out: path.join(root, "out"), STDENV_SETUP: setup,
      OPENCLAW_GATEWAY_BIN: process.execPath, OPENCLAW_TOOLS_PATH: tools, OPENCLAW_APP_PACKAGE: "" };
    delete env.OPENCLAW_PINNED_WRITE_PYTHON;
    const result = spawnSync("sh", [new URL("./openclaw-batteries-install.sh", import.meta.url).pathname], {
      env, encoding: "utf8",
    });
    assert.equal(result.status, 0, result.stderr);
    const args = fs.readFileSync(path.join(env.out, "arguments"), "utf8");
    assert.doesNotMatch(args, /OPENCLAW_PINNED_WRITE_PYTHON/);
    assert.match(args, /OPENCLAW_DISABLE_PERSISTED_PLUGIN_REGISTRY\n1/);
    assert.equal(args.includes(tools || "--prefix"), Boolean(tools));
  });
}
