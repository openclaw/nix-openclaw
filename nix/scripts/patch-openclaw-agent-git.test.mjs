import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { spawnSync } from "node:child_process";
import test from "node:test";
import { patchAgentGitInstaller } from "./patch-openclaw-agent-git.mjs";

const legacy = fs.readFileSync(new URL("./patch-openclaw-agent-git.fixture.mjs", import.meta.url), "utf8");
const published = JSON.parse(fs.readFileSync(new URL("./fixtures/compact-npm/2026.12.9.json", import.meta.url), "utf8"))["agent-git-shim-install-B_AirxOM.mjs"];
const current = legacy.split("\n")[1] + "\n" + published.replace(/^import[^\n]*\n/, "");
const tools = ["realpath", "od", "mkdir", "mktemp", "rm", "sed", "tail", "cat", "chmod", "mv", "date", "timeout"];

for (const [version, fixture] of [["legacy", legacy], ["2026.12.9", current]]) {

test(`${version}: Git installer validates utilities and rejects command drift`, () => {
  assert.throws(() => patchAgentGitInstaller(fixture, {}), /absolute trusted/);
  const env = { OPENCLAW_COREUTILS_BIN: "/trusted/bin", OPENCLAW_GNUSED_BIN: "/trusted/sed/bin" };
  assert.throws(() => patchAgentGitInstaller(fixture.replace("command -p od", "od"), env), /od contract/);
  if (version === "2026.12.9") assert.throws(() => patchAgentGitInstaller(fixture.replace("command -p date", "date"), env), /date contract/);
  assert.throws(() => patchAgentGitInstaller(fixture + "\ncommand -p extra", env), /unsupported utility/);
  assert.throws(() => patchAgentGitInstaller(fixture, { ...env, OPENCLAW_COREUTILS_BIN: "/bad;command" }), /absolute trusted/);
  const patched = patchAgentGitInstaller(fixture, env);
  assert.ok(patched.includes("/trusted/sed/bin/sed"));
  assert.ok(patched.includes("t?RESOLVE_AGENT_GIT:NIX_RESOLVE_AGENT_GIT"));
});

test(`${version}: Git installer ignores hostile PATH tools and skips script Git candidates`, async () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "openclaw-git-installer-"));
  try {
    const trusted = path.join(root, "trusted");
    const hostile = path.join(root, "hostile");
    const native = path.join(root, "native");
    for (const dir of [trusted, hostile, native]) fs.mkdirSync(dir);
    for (const tool of tools) {
      const resolved = spawnSync("/bin/sh", ["-c", `command -v ${tool}`], { encoding: "utf8" }).stdout.trim();
      assert.ok(path.isAbsolute(resolved), `${tool} must be in the test toolchain`);
      fs.symlinkSync(resolved, path.join(trusted, tool));
      fs.writeFileSync(path.join(hostile, tool), "#!/bin/sh\nexit 99\n", { mode: 0o755 });
    }
    fs.writeFileSync(path.join(hostile, "git"), "#!/bin/sh\nexit 98\n", { mode: 0o755 });
    // A native executable stands in for Git; the resolver must inspect, never execute it.
    const nativeGit = path.join(native, "git");
    fs.copyFileSync(process.execPath, nativeGit);
    fs.chmodSync(nativeGit, 0o755);
    const source = patchAgentGitInstaller(fixture, { OPENCLAW_COREUTILS_BIN: trusted, OPENCLAW_GNUSED_BIN: trusted });
    const modulePath = path.join(root, "installer.mjs");
    fs.writeFileSync(modulePath, source);
    const { t: install } = await import(pathToFileURL(modulePath).href);
    const bin = path.join(root, "wrapper's bin");
    const run = (command) => {
      const result = spawnSync("/bin/sh", ["-c", command], { encoding: "utf8", env: { PATH: `${hostile}:${native}` } });
      assert.equal(result.status, 0, result.stderr);
    };
    run(install(bin));
    const wrapper = fs.readFileSync(path.join(bin, "git"), "utf8");
    assert.ok(wrapper.includes(`git="${nativeGit}"`));
    assert.ok(wrapper.includes('exec "$git" "$@"'));
    if (version === "2026.12.9") {
      assert.ok(wrapper.includes(`${trusted}/date`));
      assert.ok(wrapper.includes(`${trusted}/timeout`));
      assert.ok(!wrapper.includes("command -p date"));
    }
    assert.ok(fs.existsSync(path.join(bin, "container/git")));
    const copied = path.join(root, "copied");
    const containerCommand = install(copied, path.join(bin, "git"));
    assert.ok(containerCommand.includes("command -p mkdir"));
    assert.ok(containerCommand.includes("command -p od"));
    assert.ok(!containerCommand.includes(trusted));
    run(containerCommand);
    const containerWrapper = fs.readFileSync(path.join(copied, "git"), "utf8");
    assert.ok(!containerWrapper.includes(trusted));
    if (version === "2026.12.9") {
      assert.ok(containerWrapper.includes('nix_git_date="date";nix_git_timeout="timeout";git='));
      assert.ok(containerWrapper.includes('command -p "$nix_git_date"'));
    }
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
});
}
