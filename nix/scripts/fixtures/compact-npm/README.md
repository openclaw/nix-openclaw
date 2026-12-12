# Published compact runtime fixtures

These are unmodified UTF-8 chunks from the public npm tarballs
`https://registry.npmjs.org/openclaw/-/openclaw-<version>.tgz` (`package/dist/`)
for 2026.12.2, 2026.12.3, 2026.12.6, 2026.12.8 and 2026.12.9. `shared.json` contains the policy, paths,
cache, Control UI asset, and Git installer chunks shared by 2026.12.2 and
2026.12.3; 2026.12.6 and 2026.12.8 reuse only its paths and Git installer chunks. Each version
file contains its remaining audited chunks. Full sources exercise the production
SHA-256 gate before any patch.

In 2026.12.3 the discovery owner became `discovery-bwOdF_BW.mjs`; discovery now
ignores staged `.openclaw-install-` directories and carries multi-entry package
identities. Its permission function is unchanged. The install, OAuth and Control
UI reload chunks changed their imported graph names, with unchanged bodies.
The ownership policy/cache imports still bind to the shared audited chunks.
OAuth store readers remain asynchronous, and token reuse and refresh leases are
unchanged. All four new chunks are independently fingerprinted as one layout;
mixing release targets is rejected.

In 2026.12.6 the policy and cache chunks changed only their import names.
Discovery now imports helpers it previously inlined; its permission function is
unchanged. The install chunk adds a no-op repair probe around the unchanged
candidate loops. OAuth moved `isStoredMcpOAuthAccessTokenUsable` into
`mcp-oauth-store-C1GntPzl.mjs`, where status projection and the login fast path
also use it, so the read-only issuer guard is applied there. The Control UI
asset chunks add navigation icons only.

In 2026.12.8 the discovery permission function, install candidate loops and OAuth
guard sites remain compatible with the existing transformations. The policy,
cache, paths, Control UI reader and Git installer chunks are byte-identical to
2026.12.6. The install, OAuth and Control UI reload entry facades re-export their
shared implementations; the audited layout selects those implementation chunks,
not the facades. The OAuth store remains a separate audited guard target.

In 2026.12.9 the ownership and OAuth guard functions are unchanged. The second
install-candidate loop uses renamed local bindings. All eleven audited chunks now
have independent fingerprints in the version fixture. The Git installer no
longer resolves native Git candidates with `realpath`; it still checks their
native executable magic. Its portable body adds two `date` calls and a `timeout` lookup for a bounded blame probe. Bind those
commands through header variables: the host header uses Nix coreutils, and the
container header restores system tools without copying host paths.

The separately sealed `managed-handoff-runtime.mjs` and
`package-update-activation-recovery.mjs` also changed upstream. Neither is an
importable owner or patch target. Tests use synthetic sealed-worker content to
prove it stays untouched even when it contains the same function markers.
