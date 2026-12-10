# Gates

Use targeted checks while debugging, then run the full relevant gate before handoff.

## Required Checks

- `scripts/check-flake-lock-owners.sh`
- `nix fmt -- --ci`
- JavaScript contracts on the pinned Node 24 runtime: `node --test scripts/*.test.mjs maintainers/scripts/*.test.mjs nix/scripts/*.test.mjs nix/scripts/*.test.js`
- The package-content gate exercises the installed archive backend (legacy tar or the gateway's fs-safe facade): PAX handling, link/path limits and gzip round trips. It resolves Hono from its MCP Node transport owner to check static-file boundaries and raw backslash rejection, and checks literal minimatch escaping and bounded WebSocket automatic pong responses.
- Private pnpm runtime check (`checks.<system>.pnpm-runtime`, included in `package-artifacts`): offline local-tarball install, package execution, and frozen-lockfile rejection for both supported private pnpm majors
- Linux battery Node runtime check (`checks.x86_64-linux.battery-node-runtime`, included in `package-artifacts`): actual batteries and exposed built-in summarize executable selection and offline article extraction
- updater shell syntax
- workflow YAML parse
- `nix flake show --accept-flake-config`
- Linux supported surface:
  `checks.x86_64-linux.package-artifacts`, `module-render` including
  `source-override-render`, `runtime-smoke`, `platform-activation`,
  `runtime-plugin-packages`, `runtime-plugin-host`, and `qmd-opt-in`
- Darwin supported surface when available:
  `checks.aarch64-darwin.package-artifacts`, `module-render` including
  `source-override-render`, `runtime-smoke`, `platform-activation`,
  `runtime-plugin-packages`, `runtime-plugin-host`, and `qmd-opt-in`
- `scripts/hm-activation-macos.sh` when a macOS runner is available
- `scripts/check-macos-app.sh`: preserve upstream signed bytes/symlinks and verify the universal app signature

Run contract tests inside `nix develop` to select the pinned Node, Bash, Git, coreutils, and GNU sed.
CI selects those same packages with `nix shell` on both Linux and macOS.

Gateway smoke checks allow up to 90 seconds for cold startup, including state
worker initialization, and still require a successful authenticated health probe.

CI runs for fork PRs after a maintainer approves the workflow run; the repository
requires approval for all outside contributors. The platform jobs depend on the
provenance job. Linux and macOS 27 (`xcode-27`) retain all supported-surface
checks; fork PRs run the macOS job on `macos-latest`. The historical installed-baseline qualification still verifies Node 22
from its pinned historical package; current packaging contracts use Node 24.
The baseline pins historical commit `393177115c64d5066f174967cb94eb10aadd6a3e`,
which repairs the replaced July app artifact's checksum without changing the
v2026.7.1 source, app version, or flake inputs.

## CI Verification

Linux supported-surface builds have a 65-minute shell budget within a 75-minute
job. A cold dependency build can consume the previous 50-minute budget before
the Home Manager VM assertions run; retain time for activation and result
collection without skipping any supported-surface checks. Both CI and stable-pin
validation use the same bounds.

After pushing maintainer fixes, verify the GitHub Actions run for the pushed commit.

Never say you will keep polling unless a blocking poll is already running. If reporting a poll, name the active run or local polling session.

If CI fails, inspect the failing run, classify the failure, fix what belongs to `nix-openclaw`, and rerun until green or until the exact external blocker is proven.

Darwin CI uses Apple Silicon `xcode-27` runners. Nix continues to supply the SDK and deployment targets from the unchanged flake lock; the upstream signed app is copied unchanged. No Intel hardware job or Xcode pin is needed.
