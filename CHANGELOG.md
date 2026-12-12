# Changelog

This changelog starts with the current pre-1.0 nix-openclaw Home Manager module
API transition.
Older repository history is available in git.

## Unreleased

- Add `gawk` to the NixOS gateway service's PATH. OpenClaw's worktree pack consolidation and Git shim scripts call `awk`, so pack maintenance failed with exit 127 and stayed suspended.
- Stop setting `CLAWDBOT_CONFIG_PATH` and `CLAWDBOT_STATE_DIR` on the NixOS gateway service. OpenClaw only reads `OPENCLAW_*` names, so the old names did nothing except trigger the `OPENCLAW_LEGACY_ENV_VARS` warning at startup. Thanks @angristan (#215).
- Delegate the NixOS and Home Manager gateway cgroups so OpenClaw can isolate agent exec commands on systemd 254 and newer. Thanks @angristan (#197, #207).
- Restore cloud-worker bootstrap by aligning the gateway manifest with installed security overrides, omitting the removed npm CLI, and preserving the hashed chrome-devtools-mcp entry point. Update MCP SDK to 1.32.2, undici to 8.14.1, and Zod to 4.6.7. Thanks @angristan (#198, #208).
- Support OpenClaw 2026.12.8's compact runtime graph with audited implementation-chunk fingerprints, preserving existing layout support, sealed workers, and Nix ownership and OAuth issuer guards.
- Admit OpenClaw 2026.12.9's audited compact runtime layout and renamed install loop; bind the new Git probe deadline to Nix coreutils without changing the pinned release. Allow sign-in to replace legacy issuer-less OAuth tokens.
- Stop exporting the retired Python interpreter setting from the batteries wrapper, eliminating `FS_SAFE_PYTHON_DEPRECATED` on current OpenClaw releases. Thanks @Patrick-Kappen (#200).
- Support OpenClaw 2026.12.6's compact runtime graph with explicitly audited chunk fingerprints, retaining 2026.12.2 and 2026.12.3 support. Apply the OAuth issuer guard to the token helper in its new store-chunk location and exercise the patched issuer checks for every published layout.
- Support OpenClaw 2026.12.3's compact runtime graph with explicitly audited chunk fingerprints, retaining 2026.12.2 support, sealed workers, Nix ownership checks, and OAuth issuer and refresh-lease guards.

- Restore security lock contracts after the OpenClaw 2026.12.2 pin: require its fs-safe archive backend when tar is absent, retain patched tar checks for legacy and transitive dependencies, and enforce WebSocket and minimatch floors at their resolved locations.

- Support OpenClaw 2026.12.2's compact runtime graph while retaining 2026.11.6: verify shared chunk fingerprints, preserve sealed workers, and enforce Nix ownership and OAuth issuer boundaries with the relocated helpers. Bind Git shim installation to trusted Nix utilities, adapt source overrides to multiline imports, validate the active archive backend, and resolve Hono through its MCP transport owner.
- Update tar, WebSocket, and minimatch to fix path-reservation resource exhaustion, unbounded automatic pong responses, and escaped filename pattern mismatches.
- Refresh the macOS 2026.11.6 checksum after upstream replaced the release ZIP; verify its OpenClaw Foundation signature, notarization, and universal architectures without changing the app version.
- Update the gateway's tar and Hono Node adapter to fix archive metadata smuggling, symlink extraction vulnerabilities, and static-file middleware bypasses; validate crafted PAX archives and normal archive round trips in the package gate.
- Publish validated stable-pin updates through pull requests, preserve the exact Linux/macOS-validated payload, and run main CI before mirrored tags can publish.
- Refresh Nixpkgs, Home Manager, packaged OpenClaw tools, and standalone QMD 2.9.0; preserve the Node 24 floor and private pnpm pins, and validate npm from the selected runtime when Node uses split outputs. QMD converts existing vector indexes on first use; back up state before upgrading, restart MCP servers, and restore the backup or re-embed after downgrading.
- Restore stable-pin materialization for OpenClaw 2026.11.6 by validating its minified runtime graph separately from sealed workers; retain Nix ownership, OAuth issuer, and Control UI checks against the selected MCP client, and wait for configured plugins during gateway readiness checks.
- Preserve bundled ACPX runtime identity by generating regular-file entry-point facades with canonical imports instead of symlinks. Thanks @clement-songis (#183).

- Guard OpenClaw 2026.11.1's read-only MCP OAuth token path against issuer-less credentials; identify stale issuer patches directly in package validation.
- Preserve existing release notes and proof when later main CI uses the same version; avoid unnecessary release edits from unrelated package changes.
- Preserve cached FFmpeg/GTK dependencies by scoping the patched Node runtime to OpenClaw packages and checks; keep private Node and pnpm pins unchanged.
- Fix stable-pin source validation for OpenClaw 2026.10.10 by retaining its verified Control UI hardlink policy while applying the remaining Nix ownership patch.

- Accept ACP agent runtime configuration by generating reachable `type`-discriminated options; preserve embedded runtimes, SecretRefs, and rendered JSON. Thanks @dezren39 (#176).
- Update the stable gateway's undici to 8.12.2 and Zod to 4.6.6 to fix HTTP client and oversized-collection validation vulnerabilities.
- Restore stable-pin validation for OpenClaw 2026.10.10's parent-realpath cache and upstream Control UI hardlink policy, preserving lock verification and filesystem guards.
- Run the Linux summarize battery and built-in Home Manager plugin on the same private patched Node 24 runtime as OpenClaw, including exposed CLI packages. Preserve their pinned CLI versions, consumer Node packages, custom plugin runtimes and macOS native artifacts.

- Use a private Node 24.22.1 runtime for OpenClaw packaging, pin updates, and validation, satisfying OpenClaw 2026.10.6 without replacing consumer Node packages.
- Upgrade the stable gateway to MCP SDK 1.32.0 so HTTP MCP and OAuth requests reject cross-origin redirects; retain issuer-bound saved credentials. Thanks @SebTardif (#172).
- Restore stable-pin validation for OpenClaw 2026.10.5 by loading Control UI asset limits from the pinned source in the patch check, retaining hardlink, symlink, and asset-bound assertions.
- Restore stable-pin packaging for OpenClaw 2026.10.5's shared plugin-install context while preserving Nix-mode candidate install suppression.
- Move macOS CI and stable-pin validation to the Apple Silicon Xcode 27 image while preserving Nix-owned SDK targets.
- Preserve the upstream macOS app's signed contents by disabling Nix fixups; verify installed bytes, symlinks, signatures, and universal architectures in CI. Thanks @vincentkoc (#160).
- Omit the unused upstream npm CLI and its vulnerable private dependencies from the Nix gateway; retain the pinned build-time package managers and declarative plugin installation.

- Restore stable-pin packaging for OpenClaw 2026.10.4's relocated realpath cache, direct discovery checks, and asynchronous OAuth store, preserving path, ownership, and saved-credential issuer checks.
- Fix CVE-2026-104850 in the stable npm gateway with MCP SDK 1.31.0 and require login again for saved OAuth credentials without an issuer; thanks @SebTardif (#163).
- Load hardlinked Control UI plugin assets and reload their manifests from canonical Nix-store roots in Nix mode, preserving rejection for mutable paths; thanks @paulcam206 (#165).

- Refresh Nixpkgs, Home Manager, bundled OpenClaw tools and example-plugin inputs, and update the private pnpm 11 runtime to 11.27.0.
- Refresh Nix inputs and the example plugin lock, and update private source-build pnpm runtimes to 11.27.1 and 12.6.0.
- Prevent newly published backports from downgrading the selected gateway or macOS app; order stable releases and numeric corrections by version.
- Accept OpenClaw 2026.9.5's verified canonical-realpath helper and discovery import layout during packaging while preserving the existing ownership, path, and hardlink guards.
- Restore source gateway builds through upstream build and production-deployment entry points, with verified offline pnpm stores and complete workspace dependencies.
- Make source-build provenance reproducible with `SOURCE_DATE_EPOCH` and record the known pinned Git commit.
- Fix source-build commands failing when Nix timing output is disabled.
- Compatibility: retire `OPENCLAW_NIX_TSC_MAX_OLD_SPACE_MB` because upstream no longer builds SDK declarations in a separate tsc stage; use upstream build controls or `NODE_OPTIONS`. `OPENCLAW_NIX_TSDOWN_MAX_OLD_SPACE_MB` forwards to upstream's corresponding setting.

- Escape Nix string interpolation in generated schema and plugin metadata, including paths containing spaces; reject unknown updater arguments and keep `--check` from creating generated directories.
- Compatibility: pass runtime environment values and plugin secret-file paths literally, preserving quotes and `$` without shell expansion; resolve home paths in Nix. File loading, matching `NAME=` prefixes, `_FILE` paths, and instance overrides remain supported.

- Provide Node 24 and Bash in the development shell, and run contract tests with the same pinned Node/Bash/Git toolchain on Linux and macOS.
- Accept valid npm peer ranges in runtime plugin catalog checks and align plugin API/minimum-host comparisons with OpenClaw, including numeric correction releases; report packaging constraints after compatibility succeeds.

- Update the source-build Node addon headers to `node-addon-api` 8.9.2; retain the existing Node 24 runtime floor.
- Compatibility: stop advertising the retired Garnix cache (`cache.garnix.io` returns NXDOMAIN); builds use the operator's configured substituters and the default NixOS cache.
- Compatibility: fix the hello-world plugin example by exporting the host-system function at the top level, locking its inputs, and installing the documented `hello-world` executable (previously emitted as `hello-world-openclaw`).

- Keep the shared macOS app pin on the universal ZIP when upstream also publishes architecture-specific ZIPs; source updates remain independent when the universal app lags.

## 2026.9.4 - 2026-09-11

**Highlights:** Package OpenClaw 2026.9.4 on Linux and macOS, restore automatic stable updates after runtime plugin removals, preserve Nix-managed skill discovery, and make Home Manager paths and activation consistent. Changes below cover the package state since `v2026.7.1`.

- Package upstream OpenClaw `2026.9.4` with its matching macOS app artifact, generated configuration, and reproducible runtime plugin locks.
- Restore stable pin promotion when an upstream release removes runtime plugins: hash and commit the complete staged update, including deletions, and allow branch validation to prove promotion without publishing; thanks @bastislack (#142).
- Materialize configured user and plugin skills as per-instance runtime copies, preserving all-agent discovery, extra load paths, and cleanup boundaries; thanks @vsumner (#118).
- Resolve leading `~/` in instance state, workspace, and config paths consistently for managed files, runtime profiles, and launchd/systemd services, including paths containing spaces and quotes; thanks @SebTardif (#130).
- Constrain workspace cleanup and replacement to configured roots, preserve stale paths from removed or moved instances with a warning, avoid changing symlink targets or hardlinked file permissions, and create home-relative workspace paths containing spaces correctly; thanks @SebTardif (#119, #120).
- Make QMD backend integration legacy-only according to the generated OpenClaw schema. Before upgrading to a retired schema such as 2026.9.3, carry custom indexed paths and session-indexing settings into Nix source before removing `memory.backend`, `memory.qmd`, and `memory.search.qmd`; no automatic migration is performed. Preserve legacy opt-in, standalone QMD CLI packaging, and explicit model prewarming, with checks for both schema contracts (2026-09-09).
- Fix Home Manager config symlink activation and systemd environment quoting for paths containing spaces, while preserving home-relative `~/` symlink destinations; thanks @SebTardif (#122).
- Clarify that Home Manager generations restore package/configuration selections, not OpenClaw's mutable state or database schema; remove unconditional instant-rollback claims (2026-09-09).
- Restart the configured launchd labels and systemd user units with `openclaw-reload` instead of the old hardcoded labels.
- Regenerate the gateway npm wrapper lock from scratch on every stable pin refresh and validate it offline before `npm ci`; updating the previous release's lock in place left OpenClaw 2026.9.x without its hoisted `p-limit@7` dependency and failed the Nix gateway build with ENOTCACHED (2026-09-07).
- Use the locked Node.js 24 runtime for OpenClaw builds, launchers, plugin materialization, private pnpm integrations, and bundled tools; Node.js 22 cannot install or run OpenClaw 2026.9.3 (2026-09-08).
- Recognize the root `.js` and `.mjs` packaging contracts in OpenClaw 2026.7.1-2 and 2026.9.3, reusing upstream's hardlink predicate for Nix store ownership and retaining existing candidate-install guard limitations; source overrides and native validation remain separate (2026-09-08).
- Require the runtime HEARTBEAT template only when advertised by the installed package manifest, matching its retirement in OpenClaw 2026.9.3 while retaining legacy checks and enforcing the six shared workspace documentation templates (2026-09-09).
- Preserve the complete locked npm dependency tree in the gateway output so hoisted packages remain resolvable after installation; retain nested versions, legacy dependency entries, and the existing `lib/openclaw` path (2026-09-09).
- Keep bundled runtime plugins on one canonical `dist` module graph and materialize the built ACPX package inside that tree, fixing relative chunk imports and physical-containment failures with OpenClaw 2026.9.3. Legacy releases selecting `dist/extensions` now discover the same packaged ACPX runtime (2026-09-09).
- Follow the pinned agent roster schema in Home Manager and its multi-agent checks. Keyed rosters use validated, lowercase profile IDs without an extra main agent; missing or empty non-explicit rosters emit `agents.entries.main = {}` even with workspace pinning disabled, without adding a workspace pin. Nonempty rosters, explicit ownership, and old-schema output stay unchanged (2026-09-08).
- Match OpenClaw 2026.9.3 canonical keyed agent IDs for runtime profiles and collision checks, stripping trailing hyphens only from underscore-prefixed IDs while preserving authored rosters (2026-09-09).
- Restore macOS app-default activation for the implicit Home Manager instance by supplying its existing `nixMode = true` default (2026-09-09).
- Support packaging OpenClaw 2026.8.1+ lockless runtime plugins once upstream ships npm package-lock release evidence, with dependencies bound to the pinned release SHA (2026-09-06).
- Keep OpenClaw's private pnpm tools out of the consumer Nixpkgs overlay, support pnpm 12 releases, update the private runtimes to pnpm 11.26.0 and 12.4.1, and fix the pnpm 12 Linux executable's loader and runtime libraries; thanks @jerome-benoit (#116, #117, #121).
- Preserve canonical scoped npm package encoding and fully escape generated CI table cells; thanks @vincentkoc (#114).
- Document declarative Gmail hook session keys and their allowed prefix to prevent rejected callbacks (#113).
- Refresh Nixpkgs, Home Manager, the packaged OpenClaw tools, and the Linux QMD memory backend to 2.8.3, keeping bundled tool plugin sources aligned with the flake lock.
- Refresh CI checkout to 7.0.1 and the Nix installer to 31.11.1, which fixes a Nix build crash.
- Admit @vincentkoc to the existing maintainer-only CI actor lists for provenance, Linux, and macOS validation (2026-09-09).
- Add an opt-in, non-main installed-baseline qualification for the unmodified `v2026.7.1` Nix recipe, using a disposable Linux VM and isolated macOS Home Manager profile. Build or startup failures block qualification without substituting packages; installed-generation upgrades remain unproven (2026-09-09).
- Run Linux JavaScript contract tests with Node.js 22 from the repository's locked Nixpkgs input and disable the global flake registry for that command, avoiding registry fetch failures (2026-09-09).
- Package upstream OpenClaw `2026.7.1-2`, retain runtime plugin version `2026.7.1` for correction releases, and repair the macOS `2026.7.1` app artifact hash; thanks @vincentkoc.

## 2026-09-04

### Changed

- Update the private pnpm 11 and 12 tools to 11.25.0 and 12.3.1, with Linux/macOS checks for offline installs and frozen lockfiles. Keep the existing Node.js 22 runtime and Nixpkgs overlay boundary.

### Fixed

- Patch the native pnpm 12 Linux executable to use the Nix loader and runtime libraries, so its public package output runs inside the Nix sandbox.
- Constrain workspace activation cleanup and replacement to configured workspace roots, preserve stale paths from removed or moved instances with a warning, and avoid changing symlink targets or hardlinked file permissions during cleanup. Create home-relative workspace paths containing spaces correctly during activation. Thanks @SebTardif (#119).

## 2026-08-30

### Fixed

- Keep OpenClaw's private pnpm pins under `openclawPackages` so the default overlay no longer replaces Nixpkgs' pnpm for unrelated packages. Thanks @jerome-benoit (#116).
- `openclaw-reload` now restarts the configured Home Manager launchd labels or
  systemd user units instead of the old hardcoded `.nix` and `.nix-test`
  labels.

## 2026-06-06

### Changed

- Changed the stable `openclaw` / `openclaw-gateway` package path to build from
  upstream's published npm package and shrinkwrap by default. Source/pnpm builds
  remain available for explicit source overrides.
- Updated stable pin automation to refresh the npm wrapper lockfile and
  `gatewayNpmDepsHash` with each selected upstream source release.
- Replaced the vague CI aggregate with named supported-surface proofs for
  package artifacts, module render, source-override render, runtime smoke,
  platform activation, runtime plugin catalog/host behavior, and QMD opt-in.
- Removed the temporary dogfood package and check outputs from the public flake
  surface.

### Added

- Added `programs.openclaw.runtimePluginSources` for locked,
  Nix-reproducible npm and ClawHub runtime plugin artifacts. Generated
  supported ids still use `programs.openclaw.runtimePlugins`.
- Added shrinkwrap materialization for runtime plugins with npm dependencies.
  Shrinkwrapped packages use `npmDepsHash`; plugins that bundle `node_modules`
  remain supported.
- Added `runtimePlugins` support for `acpx`, `codex`, `copilot`, `matrix`,
  `memory-lancedb`, `tlon`, and `whatsapp`.

## 2026-06-05

### Highlights

- The nix-openclaw Home Manager module now manages OpenClaw workspace bootstrap
  files explicitly instead of reading a single `programs.openclaw.documents`
  directory.
- Baseline: packaged upstream OpenClaw `v2026.6.1`
  (`2e08f0f4221f522b60423ed6ffd83427942b28de`).
- Scope: this entry describes the nix-openclaw module/API migration only; it
  does not claim later upstream OpenClaw tags or `main`.

### Trace

- nix-openclaw implementation commit:
  `85ac5a06bc00a0bc48c8e9831979e5e8b13184ce`
- Date written: 2026-06-05
- Packaged upstream OpenClaw release:
  `v2026.6.1` (`2e08f0f4221f522b60423ed6ffd83427942b28de`)

### Breaking Changes

#### nix-openclaw Shortcut Config Options Were Removed

nix-openclaw no longer has separate Home Manager shortcut options for provider,
channel, routing, or agent config. Put OpenClaw runtime config under
`programs.openclaw.config` and `programs.openclaw.instances.<name>.config`,
using the upstream OpenClaw config shape.

This is a nix-openclaw module API break, not an upstream OpenClaw runtime parser
change.

This entry is included because this changelog is the migration ledger for
current nix-openclaw Home Manager module breaks. The shortcut-option removal is
not caused by the workspace-file change, but users and agents upgrading
pre-1.0 nix-openclaw need one place to see every required config rewrite.

Before:

```nix
programs.openclaw = {
  providers.telegram = {
    enable = true;
    botTokenFile = "/run/agenix/telegram-bot-token";
    allowFrom = [ 12345678 ];
  };

  providers.anthropic.apiKeyFile = "/run/agenix/anthropic-api-key";
};
```

After:

```nix
programs.openclaw = {
  environment.ANTHROPIC_API_KEY = "/run/agenix/anthropic-api-key";

  config = {
    channels.telegram = {
      tokenFile = "/run/agenix/telegram-bot-token";
      allowFrom = [ 12345678 ];
    };

    models.providers.anthropic.apiKey = {
      source = "env";
      provider = "default";
      id = "ANTHROPIC_API_KEY";
    };
  };
};
```

For named instances, put per-instance OpenClaw config under the instance.
Top-level `programs.openclaw.config` is merged into every instance; instance
config is the boundary for prod/test routing, credentials, and host-specific
runtime settings:

```nix
programs.openclaw.instances.prod.config.channels.telegram = {
  tokenFile = "/run/agenix/telegram-prod";
  allowFrom = [ 12345678 ];
};
```

#### `programs.openclaw.documents` Is Removed

`programs.openclaw.documents` is removed and now fails evaluation. Replace it
with explicit workspace bootstrap files and extra managed workspace files.

The old option hid the ownership contract. One directory mixed upstream
bootstrap context with arbitrary companion files, and other Nix modules could
also write directly into the same workspace-like paths. That made deploy-time
clobbering hard to reason about: the file owner depended on activation order and
on whether a file happened to be copied through `documents` or written somewhere
else. The new API is deliberately explicit so each Nix-managed workspace target
has one declaration.

Before:

```nix
programs.openclaw.documents = ./documents;
```

The old directory commonly looked like this:

```text
documents/
|-- AGENTS.md
|-- SOUL.md
|-- TOOLS.md
|-- IDENTITY.md
|-- USER.md
|-- LORE.md
|-- PROMPTING-EXAMPLES.md
`-- HEARTBEAT.md
```

After:

```nix
programs.openclaw.workspace.bootstrapFiles = {
  agents = ./workspace/AGENTS.md;
  soul = ./workspace/SOUL.md;
  tools = ./workspace/TOOLS.md;
  identity = ./workspace/IDENTITY.md;
  user = ./workspace/USER.md;

  # Set a path only if HEARTBEAT.md should be Nix-managed.
  heartbeat = null;
};

programs.openclaw.workspace.files = {
  "LORE.md" = ./workspace/LORE.md;
  "PROMPTING-EXAMPLES.md" = ./workspace/PROMPTING-EXAMPLES.md;
};
```

File mapping:

| Old file | New declaration |
| --- | --- |
| `AGENTS.md` | `workspace.bootstrapFiles.agents` |
| `SOUL.md` | `workspace.bootstrapFiles.soul` |
| `TOOLS.md` | `workspace.bootstrapFiles.tools` |
| `IDENTITY.md` | `workspace.bootstrapFiles.identity` |
| `USER.md` | `workspace.bootstrapFiles.user` |
| `HEARTBEAT.md` | `workspace.bootstrapFiles.heartbeat` if Nix-managed |
| `LORE.md` | `workspace.files."LORE.md"` if Nix-managed |
| `PROMPTING-EXAMPLES.md` | `workspace.files."PROMPTING-EXAMPLES.md"` if Nix-managed |
| other companion docs | `workspace.files."<target path>"` if Nix-managed |
| `BOOTSTRAP.md` | runtime-owned; do not declare |
| `MEMORY.md` | runtime-owned; do not declare |
| `memory/` | runtime-owned; do not declare |

The old `documents` option required only `AGENTS.md`, `SOUL.md`, and
`TOOLS.md`. The new `workspace.bootstrapFiles` option requires `AGENTS.md`,
`SOUL.md`, `TOOLS.md`, `IDENTITY.md`, and `USER.md` when bootstrap files are
enabled.

Files from the old `documents` directory that are not re-declared under
`workspace.bootstrapFiles` or `workspace.files` intentionally stop being
managed by nix-openclaw.

#### OpenClaw Bootstrap Seeding Is Disabled For Nix-Managed Workspaces

When `workspace.bootstrapFiles` is set, nix-openclaw forces
`agents.defaults.skipBootstrap = true`. Config that tries to set it to `false`
now fails evaluation.

Before:

```nix
programs.openclaw.config.agents.defaults.skipBootstrap = false;
```

After:

```nix
# Omit this setting. nix-openclaw sets it to true when workspace bootstrap files
# are Nix-managed.
```

This prevents upstream OpenClaw from creating missing bootstrap files from
bundled templates in a declarative install. If runtime bootstrap seeding stayed
enabled, OpenClaw could create missing files such as `AGENTS.md`, `SOUL.md`, or
`USER.md` during first run, then a later Nix activation could replace some of
those files while leaving other runtime-created files behind. That recreates the
same unclear ownership model this migration removes.

#### Workspace File Ownership Is Explicit

`workspace.files` manages only extra files below the workspace. It rejects:

- bootstrap file targets such as `AGENTS.md`, `SOUL.md`, `TOOLS.md`,
  `IDENTITY.md`, `USER.md`, and `HEARTBEAT.md`
- runtime-owned targets such as `BOOTSTRAP.md`, `MEMORY.md`, `memory`, and
  `memory/...`
- absolute paths, parent-directory escapes, empty path segments, `.` or `..`
  path segments, trailing slashes, tabs, and newlines

If a deployment had separate `home.file` writers for files inside the same
OpenClaw workspace, migrate those files into `workspace.bootstrapFiles` or
`workspace.files` so there is one declarative owner.

Public and private modules can split ownership field-by-field. This lets a
public nix repo publish reusable default context while a private nix repo adds
`USER.md`, host-specific identity, or private companion files without copying
the public module or leaking private context:

```nix
# Public module.
programs.openclaw.workspace.bootstrapFiles = {
  agents = ./workspace/AGENTS.md;
  soul = ./workspace/SOUL.md;
  tools = ./workspace/TOOLS.md;
  identity = ./workspace/IDENTITY.md;
};

programs.openclaw.workspace.files."LORE.md" = ./workspace/LORE.md;

# Private module.
programs.openclaw.workspace.bootstrapFiles.user = ./workspace/USER.md;
```
