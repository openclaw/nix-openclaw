# Performance Audit

Commit-tied metrics for packaging and CI changes. Keep this file short: current
snapshot, decision-relevant history, and exact commands. Raw logs belong in
GitHub Actions, local `/tmp` captures, or ignored `.agent/` notes.

## Stable-pin pipeline, 2026-12-10

Same selected release, unchanged pins in this change, unchanged seven supported
surfaces, independent Linux/Darwin materialization, and existing hosted runners:

- Before: [`6f36d5c`](https://github.com/openclaw/nix-openclaw/commit/6f36d5cec9f7679aa52713e9296ceaa247f7c60f),
  [pin run 48685697197](https://github.com/openclaw/nix-openclaw/actions/runs/48685697197).
- After: [`4a1f8ca`](https://github.com/openclaw/nix-openclaw/commit/4a1f8caabc48bb570b784e3ac63789d625010350),
  [pin run 48689588703](https://github.com/openclaw/nix-openclaw/actions/runs/48689588703).
  Subsequent changes only correct test coordination, not production behavior.

| Pin workflow measurement | Before | After | Observed change |
| --- | ---: | ---: | ---: |
| Linux materialization step | 6m01s | 4m39s | 22.7% faster |
| Linux supported-surface step | 6m19s | 7m17s | 15.3% slower |
| Linux validation job | 12m37s | 12m18s | 2.5% faster |
| Darwin materialization step | 15m16s | 10m42s | 29.9% faster |
| Darwin supported-surface step | 12m10s | 10m11s | 16.3% faster |
| Darwin validation job, including activation | 28m35s | 22m04s | 22.8% faster |
| Linux promotion job | 4m49s | 5s | 98.3% faster |
| Actual pipeline critical span | 33m45s | 22m28s | 33.4% faster |

The critical span is the first job start through promotion completion, including
inter-job scheduling gaps. Both runs validate a local promotion commit without
publishing from the branch. OS jobs were already concurrent. Linux runner time
across validation plus promotion fell from 17m26s to 12m23s (29.0%); do not confuse
that sum with the Linux validation job or the pipeline's Darwin-led critical path.
These are observed single-run comparisons, not estimates or statistical claims.

Before and after, **both OSes produced the same exact binary diff SHA-256**:
`70e2c2db0aff2eaf79ee9dc3b6e8b2267edb1334e0cd794fc3c757d453d07874`.
All platform gates and promotion passed. The changes remove duplicate source
realization, parallelize independent catalog work with four bounded processes,
and promote the exact same-run validated payload instead of regenerating it.
No cross-run cache, paid service, larger runner, pin change, or skipped assertion
is involved. Failure and parent interruption cancel synchronous probe groups.

Ordinary CI is a separate workload, using its committed pins:
[before 48683970657](https://github.com/openclaw/nix-openclaw/actions/runs/48683970657)
and [after 48691581800](https://github.com/openclaw/nix-openclaw/actions/runs/48691581800).
The after run includes the portable process-test coordination fix. Each OS passed
all 473 JavaScript contracts, its full supported surface, and activation gates.

| Ordinary CI measurement | Before | After | Observed change |
| --- | ---: | ---: | ---: |
| Linux validation job | 8m48s | 9m35s | 8.9% slower |
| Linux metered Nix invocation | 448s | 491s | 9.6% slower |
| Darwin validation job | 18m02s | 15m42s | 12.9% faster |
| Darwin metered Nix invocation | 885s | 738s | 16.6% faster |

Darwin builds allow four independent jobs instead of two. Linux build scheduling
and the supported-check graph are unchanged; **no ordinary Linux CI speedup is
claimed**. Hosted-runner variation remains visible in the unchanged Linux build.
Use Actions job/step timestamps and `ci-nix-build.sh` summaries to reproduce the
distinct job, step, and metered-invocation measurements above.

## Historical npm packaging comparison

[PR #100](https://github.com/openclaw/nix-openclaw/pull/100) compared the npm
package path with the source/pnpm build. These measurements describe that
change, not current release sizes:

- Source baseline: `d69b1fc1e736bbe78b46bd886fcc1791b5b9d942`.
- Comparison main: `4f0a37d3068f6b98e7da1fa26014b2ba72342d00`.
- Candidate: `4db66bdb2ced44fcf4e476cb30afdde7e09dc5c1`.
- Post-merge proof: `9e5fb2cb12f4b5d93ab26a192311925195c70e91`.

Stable gateway packages use upstream npm/shrinkwrap artifacts. Explicit
`gatewayPath` overrides retain the source/pnpm builder.

| Metric | Source baseline | npm candidate | Change | Command |
| --- | ---: | ---: | ---: | --- |
| Gateway closure | 2,273,877,888 B | 904,981,328 B | 60.2% smaller | `nix path-info -S "$gateway"` |
| `openclaw` closure | 3,215,431,032 B | 1,846,534,464 B | 42.6% smaller | `nix path-info -S "$openclaw"` |
| Gateway output | 2,169,012,224 B | 339,697,664 B | 84.3% smaller | `du -sk "$gateway"` |
| Package manifests | 1,452 | 541 | 62.7% fewer | `find "$gateway/lib/openclaw" -name package.json \| wc -l` |
| Files under `lib/openclaw` | 97,909 | 32,840 | 66.5% fewer | `find "$gateway/lib/openclaw" -type f \| wc -l` |
| Gateway forced rebuild | 399.37s then Nix determinism failure | 56.27s success | deterministic npm path | `/usr/bin/time -p nix build --rebuild --no-link <ref>#packages.aarch64-darwin.openclaw-gateway` |
| Garnix include targets | 10 | 5 | 50.0% fewer | `ruby -e 'require "yaml"; ...'` |

## Cache availability

The historical Garnix measurements below describe PR #100. Its cache endpoint
now returns NXDOMAIN, so the flake no longer advertises that substituter and
`garnix.yaml` has been removed. Builds use the operator's configured Nix caches
and the default NixOS cache.

## CI Proof Shape

The regular [CI workflow](../.github/workflows/ci.yml) has three validation jobs.
A branch-only dispatch can additionally qualify the historical installed baseline;
publication runs only after the main-branch validation jobs pass.

| Job | Proves | Notes |
| --- | --- | --- |
| `flake-input-provenance` | `flake.lock` owner policy | Runs before any package build; no Nix build graph. |
| `linux-supported-surface` | Linux package, module, runtime, activation, plugin, and QMD surface | One Nix invocation to avoid repeated setup/substitution work. |
| `macos-supported-surface` | Darwin package, module, runtime, activation, plugin, and QMD surface | Builds the activation package, then applies it through `scripts/hm-activation-macos.sh`. |

Supported-surface attrs:

- `package-artifacts`
- `module-render` including `source-override-render`
- `runtime-smoke`
- `platform-activation`
- `runtime-plugin-packages`
- `runtime-plugin-host`
- `qmd-opt-in`

Deleted surface:

- `checks.<system>.ci`
- `packages.<system>.openclaw-dogfood`
- `packages.<system>.openclaw-gateway-dogfood`
- `checks.<system>.package-contents-dogfood`

## Historical local proof for PR #100

| Proof | Result | Notes |
| --- | --- | --- |
| Workflow/Garnix YAML parse | pass | `.github/workflows/ci.yml`, pin workflow, historical `garnix.yaml` |
| `git diff --check` | pass | No whitespace errors. |
| Darwin supported surface, cold local pass | pass, 288s | 42 planned/built derivations; runtime plugin catalog dominated cost. |
| Darwin supported surface, post-merge warm pass | pass, 28s | 0 planned/built derivations; validates the mergeable head uses the cached supported surface. |
| Darwin `source-override-render` | pass | Catches `gatewayPath` module/source builder wiring. |
| Linux supported surface dry-run | pass | 58 planned derivations, including `openclaw-source-override-instance`. |
| Linux `source-override-render` dry-run | pass | Verifies source-override attr resolves on Linux. |

## Decisions

| Slice | Decision | Evidence |
| --- | --- | --- |
| npm default package | Accepted | Gateway closure 60.2% smaller; output 84.3% smaller; forced rebuild succeeds instead of failing determinism. |
| dogfood outputs | Removed | Dogfood was a temporary maintainer track, not part of the intended product contract. Use explicit source overrides instead. |
| `ci` aggregate | Removed | The name hid unrelated proof obligations. Named attrs expose what is proven. |
| supported-surface CI | Accepted | One platform job per OS builds all supported attrs in one Nix invocation, avoiding matrix/setup duplication. |
| source override | Render proof retained | `gatewayPath` is dev-only; CI proves module/source-builder wiring without reintroducing a full pnpm source build. |
| Garnix | Retired | The endpoint no longer resolves. GitHub Actions owns proof; cache publication configuration was removed. |
| larger runners / machine images | Excluded | Provider tuning may help cold start, but does not simplify the Nix graph or prove downstream install behavior. |
| Magic Nix Cache | Rejected | Remote experiment made Linux slower and blocked macOS proof startup. |

## Reproduction Commands

```bash
ruby -e 'require "yaml"; ARGV.each { |p| YAML.load_file(p) }; puts "yaml ok"' \
  .github/workflows/ci.yml .github/workflows/pin-stable-openclaw-version.yml
git diff --check

nix eval --accept-flake-config --json .#checks.aarch64-darwin --apply 'c: builtins.attrNames c'
nix eval --accept-flake-config --json .#checks.x86_64-linux --apply 'c: builtins.attrNames c'

maintainers/scripts/ci-nix-build.sh local-macos-supported-surface-current \
  --accept-flake-config --option max-jobs 4 --no-link \
  .#checks.aarch64-darwin.package-artifacts \
  .#checks.aarch64-darwin.module-render \
  .#checks.aarch64-darwin.runtime-smoke \
  .#checks.aarch64-darwin.platform-activation \
  .#checks.aarch64-darwin.runtime-plugin-packages \
  .#checks.aarch64-darwin.runtime-plugin-host \
  .#checks.aarch64-darwin.qmd-opt-in

nix build --accept-flake-config --dry-run --no-link \
  .#checks.x86_64-linux.package-artifacts \
  .#checks.x86_64-linux.module-render \
  .#checks.x86_64-linux.runtime-smoke \
  .#checks.x86_64-linux.platform-activation \
  .#checks.x86_64-linux.runtime-plugin-packages \
  .#checks.x86_64-linux.runtime-plugin-host \
  .#checks.x86_64-linux.qmd-opt-in
```
