import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { execFileSync, spawnSync } from "node:child_process";
import { mkdtempSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { test } from "node:test";

const workflow = readFileSync(new URL("../.github/workflows/pin-stable-openclaw-version.yml", import.meta.url), "utf8");
// Execute the workflow's actual shell bodies so a staging regression cannot
// hide behind a separate test implementation of promotion.
function stepScripts(name) {
  return [...workflow.matchAll(new RegExp(`      - name: ${name}\\n[\\s\\S]*?        run: \\|\\n((?:          .*\\n|\\n)+)`, "g"))]
    .map((match) => match[1].replace(/^          /gm, ""));
}
const digestScripts = stepScripts("Record materialized diff digest");
const [promotionScript] = stepScripts("Promote selected release");
assert.equal(digestScripts.length, 2);
assert.ok(promotionScript);

test("dry run selects committed pins and skips both platform materializers", (t) => {
  const root = mkdtempSync(join(tmpdir(), "current-pin-dry-run-"));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  for (const directory of ["scripts", "nix/sources", "nix/packages"]) {
    mkdirSync(join(root, directory), { recursive: true });
  }
  for (const name of ["select-current-pins.sh", "publish-release-tag.sh"]) {
    writeFileSync(join(root, "scripts", name), readFileSync(new URL(`./${name}`, import.meta.url)));
    execFileSync("chmod", ["+x", join(root, "scripts", name)]);
  }
  writeFileSync(join(root, "scripts/update-pins.sh"), "#!/bin/sh\necho unexpected-updater >&2\nexit 91\n");
  execFileSync("chmod", ["+x", join(root, "scripts/update-pins.sh")]);
  const source = 'releaseTag = "v2026.9.4";\nreleaseVersion = "2026.9.4";\nrev = "current-sha";\n';
  writeFileSync(join(root, "nix/sources/openclaw-source.nix"), source);
  writeFileSync(join(root, "nix/packages/openclaw-app.nix"),
    'version = "2026.9.4";\nurl = "https://github.com/openclaw/openclaw/releases/download/v2026.9.4/OpenClaw-2026.9.4.zip";\n');
  const output = join(root, "output");
  for (const shell of [...stepScripts("Select release"), ...stepScripts("Materialize selected release")]) {
    const result = spawnSync("bash", ["-euc", shell.replace(/\$\{\{[^}]+\}\}/g, "fixture")], {
      cwd: root, encoding: "utf8", env: { ...process.env, DRY_RUN: "true", GITHUB_OUTPUT: output, GITHUB_STEP_SUMMARY: join(root, "summary") },
    });
    assert.equal(result.status, 0, result.stderr);
    assert.doesNotMatch(result.stderr, /unexpected-updater/);
  }
  assert.match(readFileSync(output, "utf8"), /source_sha=current-sha/);
  assert.equal(readFileSync(join(root, "nix/sources/openclaw-source.nix"), "utf8"), source);
});

function fixture(t, { deletionOnly = false, removePlugin = true } = {}) {
  const root = mkdtempSync(join(tmpdir(), "pin-promotion-"));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const env = {
    ...process.env,
    GIT_AUTHOR_NAME: "Pin test", GIT_AUTHOR_EMAIL: "pin@example.invalid",
    GIT_COMMITTER_NAME: "Pin test", GIT_COMMITTER_EMAIL: "pin@example.invalid",
    GIT_CONFIG_NOSYSTEM: "1", GIT_CONFIG_GLOBAL: "/dev/null",
    GITHUB_ACTIONS: "true", GITHUB_OUTPUT: join(root, "output"), RUNNER_TEMP: root,
    GITHUB_REPOSITORY: "openclaw/nix-openclaw",
    PROMOTE_REF: "refs/heads/test-promotion",
  };
  const git = (...args) => execFileSync("git", args, { cwd: root, env, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] }).trim();
  const write = (path, text) => {
    mkdirSync(dirname(join(root, path)), { recursive: true });
    writeFileSync(join(root, path), text);
  };
  git("init", "--quiet", "--initial-branch=main");
  write("nix/sources/openclaw-source.nix", "old pin\n");
  write("nix/generated/openclaw-runtime-plugins/qqbot.nix", "retired plugin\n");
  write("README.md", "unrelated\n");
  // The updater only supplies the pin allowlist. Promotion must never regenerate
  // the validated payload; these fixtures exercise actual Git patch application.
  write("scripts/update-pins.sh", `#!/usr/bin/env bash
set -euo pipefail
if [[ "$1" == apply ]]; then echo unexpected-materialization >&2; exit 91; fi
printf '%s\\n' nix/sources/openclaw-source.nix
{
  git ls-files -- nix/generated/openclaw-runtime-plugins
  find nix/generated/openclaw-runtime-plugins -type f
} | sort -u
`);
  execFileSync("chmod", ["+x", join(root, "scripts/update-pins.sh")]);
  git("add", ".");
  git("commit", "--quiet", "-m", "fixture");
  const baseline = git("rev-parse", "HEAD");
  env.SOURCE_BASE = baseline;
  if (removePlugin) rmSync(join(root, "nix/generated/openclaw-runtime-plugins/qqbot.nix"));
  if (!deletionOnly) {
    write("nix/sources/openclaw-source.nix", "new pin\n");
    write("nix/generated/openclaw-runtime-plugins/new-plugin.nix", "new plugin\n");
  }
  write("README.md", "unrelated dirty edit\n");
  const shell = (script, extraEnv = {}) => {
    if (script === promotionScript) {
      // Simulate artifact transfer to a fresh checkout of the validated base,
      // keeping unrelated local dirt to exercise promotion's staging boundary.
      git("add", "--all", "nix");
      write("validated-pins/materialized-pins.patch", execFileSync("git", ["diff", "--cached", "--binary", "--", "nix"], {
        cwd: root, env, encoding: "utf8",
      }));
      git("restore", "--source", "HEAD", "--staged", "--worktree", "--", "nix");
      if (extraEnv.PAYLOAD_TEST === "missing") rmSync(join(root, "validated-pins/materialized-pins.patch"));
      if (extraEnv.PAYLOAD_TEST === "corrupt") write("validated-pins/materialized-pins.patch", "corrupt\n");
      if (extraEnv.PAYLOAD_TEST === "wrong-base") write("nix/sources/openclaw-source.nix", "changed base\n");
    }
    return spawnSync("bash", ["-e", "-c", script.replace(/\$\{\{[^}]+\}\}/g, "fixture")], {
      cwd: root, env: { ...env, ...extraEnv }, encoding: "utf8",
    });
  };
  return { root, git, shell, baseline, env, write };
}
function checked(result) {
  assert.equal(result.status, 0, result.stderr + result.stdout);
  return result.stdout;
}
function digest(f, script) {
  checked(f.shell(script));
  return readFileSync(join(f.root, "output"), "utf8").trim().split("=")[1];
}

for (const deletionOnly of [false, true]) {
  test(`promotion includes removed plugins${deletionOnly ? " in a deletion-only update" : ", additions, and modified pins"}`, (t) => {
    const validators = digestScripts.map((script) => {
      const f = fixture(t, { deletionOnly });
      return digest(f, script);
    });
    assert.equal(validators[0], validators[1]);
    assert.notEqual(validators[0], createHash("sha256").update("").digest("hex"));
    const f = fixture(t, { deletionOnly });
    const output = checked(f.shell(promotionScript, { VALIDATED_MATERIALIZATION_DIGEST: validators[0] }));
    assert.match(output, /Validated promotion commit.*skipping publication/);
    assert.notEqual(f.git("rev-parse", "HEAD"), f.baseline);
    const changes = f.git("diff-tree", "--no-commit-id", "--name-status", "-r", "HEAD");
    assert.match(changes, /D\s+nix\/generated\/openclaw-runtime-plugins\/qqbot.nix/);
    if (!deletionOnly) {
      assert.match(changes, /A\s+nix\/generated\/openclaw-runtime-plugins\/new-plugin.nix/);
      assert.match(changes, /M\s+nix\/sources\/openclaw-source.nix/);
    }
    assert.doesNotMatch(changes, /README/);
    assert.equal(f.git("status", "--porcelain", "--untracked-files=no"), "M README.md");
  });
}

test("a different removed-plugin set fails before committing", (t) => {
  const validator = fixture(t, { removePlugin: false });
  const expected = digest(validator, digestScripts[0]);
  const promoter = fixture(t);
  const result = promoter.shell(promotionScript, { VALIDATED_MATERIALIZATION_DIGEST: expected });
  assert.notEqual(result.status, 0);
  assert.match(result.stderr, /different release diff/);
  assert.equal(promoter.git("rev-parse", "HEAD"), promoter.baseline);
});

test("unchanged pins do not create a promotion commit", (t) => {
  const f = fixture(t, { deletionOnly: true, removePlugin: false });
  assert.match(checked(f.shell(promotionScript, {
    VALIDATED_MATERIALIZATION_DIGEST: createHash("sha256").update("").digest("hex"),
  })), /No pin changes detected/);
  assert.equal(f.git("rev-parse", "HEAD"), f.baseline);
});

for (const mode of ["success", "reuse-branch", "stale-base", "create-failure", "ambiguous-create", "blocked-merge", "ambiguous-merge", "wrong-head", "wrong-tree", "dispatch-failure"]) {
  test(`main publication: ${mode}`, (t) => {
    const validator = fixture(t);
    const expected = digest(validator, digestScripts[0]);
    const f = fixture(t);
    const remote = mkdtempSync(join(tmpdir(), "pin-remote-"));
    t.after(() => rmSync(remote, { recursive: true, force: true }));
    f.git("init", "--bare", remote);
    f.git("remote", "add", "origin", remote);
    f.git("push", "origin", `${f.baseline}:refs/heads/main`);
    let previousHead;
    const branch = `automation/stable-pins-${f.baseline.slice(0, 12)}-${expected.slice(0, 12)}`;
    if (mode === "reuse-branch") {
      // An earlier attempt has identical content but different commit metadata.
      f.git("add", "--all", "nix");
      previousHead = f.git("commit-tree", f.git("write-tree"), "-p", f.baseline, "-m", "earlier attempt");
      f.git("push", "origin", `${previousHead}:refs/heads/${branch}`);
      f.git("reset", "--mixed", f.baseline);
    }
    f.write("bin/gh", `#!/usr/bin/env bash
set -euo pipefail
printf '%s\\n' "$*" >> "$CALL_LOG"
case "$1 $2" in
  'api repos/openclaw/nix-openclaw/git/ref/heads/main')
    if [[ $MODE == stale-base ]]; then echo changed; else git ls-remote origin refs/heads/main | cut -f1; fi
    ;;
  'pr list')
    [[ ! -f "$PR_CREATED" ]] || echo 7
    ;;
  'pr create')
    [[ $MODE != create-failure ]]
    touch "$PR_CREATED"
    [[ $MODE != ambiguous-create ]]
    ;;
  'pr merge')
    [[ $MODE != blocked-merge ]]
    candidate=$(git ls-remote origin 'refs/heads/automation/stable-pins-*' | cut -f1)
    [[ "$*" == *"--squash --match-head-commit $candidate" ]]
    git checkout --detach "$SOURCE_BASE" >&2
    git merge --squash "$candidate" >&2
    [[ $MODE != wrong-tree ]] || printf 'wrong\\n' > nix/sources/openclaw-source.nix
    git add nix
    git commit -m 'squash publication' >&2
    git push origin HEAD:refs/heads/main >&2
    [[ $MODE != ambiguous-merge ]]
    ;;
  'api repos/openclaw/nix-openclaw/pulls/7')
    head=$(git ls-remote origin 'refs/heads/automation/stable-pins-*' | cut -f1)
    [[ $MODE != wrong-head ]] || head=wrong
    printf 'true\\t%s\\t%s\\n' "$head" "$(git rev-parse HEAD)"
    ;;
  'workflow run')
    [[ $MODE != dispatch-failure ]]
    ;;
  'run list')
    [[ "$*" == *'--event workflow_dispatch'* && "$*" == *"--commit $(git rev-parse HEAD)"* ]]
    echo 8
    ;;
  *) echo "Unexpected gh request: $*" >&2; exit 2 ;;
esac
`);
    execFileSync("chmod", ["+x", join(f.root, "bin/gh")]);
    const result = f.shell(promotionScript, {
      PATH: `${join(f.root, "bin")}:${process.env.PATH}`,
      MODE: mode,
      CALL_LOG: join(f.root, "calls"),
      PR_CREATED: join(f.root, "pr-created"),
      PROMOTE_REF: "refs/heads/main",
      VALIDATED_MATERIALIZATION_DIGEST: expected,
    });
    const succeeds = mode === "success" || mode === "reuse-branch";
    assert.equal(result.status === 0, succeeds, result.stderr + result.stdout);
    const calls = readFileSync(join(f.root, "calls"), "utf8");
    assert.equal(calls.includes("workflow run"), succeeds || mode === "dispatch-failure", calls);
    if (mode !== "stale-base") {
      assert.ok(f.git("ls-remote", "origin", `refs/heads/${branch}`), "publication retains its proposed branch");
    }
    if (succeeds) {
      assert.match(result.stdout, /Published https:\/\/github.com\/openclaw\/nix-openclaw\/pull\/7/);
      const branchHead = f.git("ls-remote", "origin", "refs/heads/automation/stable-pins-*").split(/\s/)[0];
      assert.notEqual(branchHead, f.git("rev-parse", "HEAD"));
      assert.equal(f.git("diff", branchHead, "HEAD", "--", "nix"), "");
      if (previousHead) assert.equal(branchHead, previousHead, "existing branch must not be force-updated");
    }
  });
}

for (const mode of ["missing", "corrupt", "wrong-base"]) {
  test(`artifact promotion rejects ${mode} payload before commit`, (t) => {
    const validator = fixture(t);
    const expected = digest(validator, digestScripts[0]);
    const promoter = fixture(t);
    const result = promoter.shell(promotionScript, {
      VALIDATED_MATERIALIZATION_DIGEST: expected, PAYLOAD_TEST: mode,
    });
    assert.notEqual(result.status, 0);
    assert.equal(promoter.git("rev-parse", "HEAD"), promoter.baseline);
  });
}

test("payload artifact is only uploaded after validation and downloaded by same-run ID", () => {
  assert.match(workflow, /name: Upload validated pin payload[\s\S]*?if: success\(\)/);
  assert.match(workflow, /artifact-ids: \$\{\{ needs\.validate-linux\.outputs\.payload_artifact_id \}\}/);
  assert.doesNotMatch(promotionScript, /update-pins\.sh apply/);
});
