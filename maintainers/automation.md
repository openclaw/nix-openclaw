# Maintainer Automation

Maintainer automation is an agentic repair loop for the public packaging pipeline. It is not a second release pipeline and not a private deployment monitor.

## Daily Objective

Answer first:

```text
Does nix-openclaw publish the latest upstream version for both supported tracks?
```

Answer `YES` only when:

- `openclaw-gateway` matches the newest stable upstream source release.
- `openclaw-app` matches the newest stable upstream release with a published public `OpenClaw-*.zip`.

If both tracks are current and stable pin automation/CI are healthy, stop with a short CTO-level report:

- current gateway
- latest upstream gateway
- current app
- latest published app
- whether action was needed

## Repair Loop

To prove stable-pin repairs before landing, dispatch `Pin Stable OpenClaw
Version` on a maintainer branch. It runs the Linux/macOS package gates and
verifies a local promotion commit, including added and removed generated files.
Only runs from `main` publish the resulting pin update through a pull request
and dispatch publication CI after verifying the squash merge. Publication
requires the same source base used for validation; moved bases are regenerated
and validated by a later run. Automation never force-updates its pin branches.
Branch validation has a separate concurrency group per ref, so hourly main
promotion cannot replace a queued validation. Main keeps its existing serialized
promotion group, including any run already in flight.

Linux and macOS independently materialize the selected pins and must produce
identical binary diff digests. After all Linux gates pass, its exact diff is
uploaded as a same-run artifact; promotion downloads that immutable artifact ID,
verifies it against the cross-platform digest, and applies it to the validated
source base with `git apply --index`. Promotion does not resolve upstream inputs
or regenerate a third payload. Missing, corrupt, or inapplicable payloads fail
closed; no cross-run cache or alternate regeneration path is used.

If the desired state is not true, keep working until it is true or until the exact blocker is proven.

Diagnose across:

- upstream release data
- stable release selection
- pin materialization
- generated config options
- package builds
- smoke checks
- module activation
- workflow behavior
- caches
- CI runner failures

Do not ask for a repair strategy when the desired state is clear.

If the fix belongs in `nix-openclaw`, edit the repo, self-review the diff until there are no actionable findings, run the relevant targeted checks plus the full gate, open a pull request, and verify GitHub Actions before merging.

If upstream has not published public macOS app assets, call that out directly, keep the app pin on the newest public zip, keep packaging the latest stable gateway, and repair `nix-openclaw` only if it fails to do that.

## Runtime plugin lock checks

`nix develop --command node nix/scripts/update-openclaw-runtime-plugin-locks.mjs --check`
compares regenerated artifacts without creating or changing the generated directory.
Use no argument to write updates. Unknown or repeated flags fail before Nix
runs; `--help` prints usage without fetching artifacts.

During pin updates, the generator reuses the updater's prefetched source only
after independently hashing its NAR and matching the pinned source hash. A
mismatch aborts before reading the catalog; standalone generation still realizes
the pinned source through Nix.

Catalog rows use four independent materializer processes by default. Each owns
its temporary packages and runs the same integrity, compatibility, dependency
evidence, and Nix installation probes. The parent sorts results and writes locks,
sidecars, and the report only after every process succeeds. A fatal failure
cancels sibling process groups, including synchronous Nix/prefetch commands.
Set `OPENCLAW_RUNTIME_PLUGIN_LOCK_JOBS=1` for serial diagnosis or byte comparison;
values from `1` through `8` are accepted. `update-pins.sh` logs each major
materialization phase's elapsed seconds.

Plugin compatibility checks use the pinned `node-semver` tool from `nix develop`
(also supplied by `scripts/update-pins.sh` and CI). Peer ranges use npm syntax,
including wildcards, caret, tilde and OR ranges. Plugin API ranges follow upstream
OpenClaw: comparator intersections only, bare major.minor as a minimum, and
release-suffix normalization. Minimum host versions retain numeric correction
ordering after stable releases; legacy bare minimums remain accepted. Missing
tooling aborts generation before processing artifacts.
