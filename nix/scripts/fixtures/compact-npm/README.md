# Published compact runtime fixtures

These are unmodified UTF-8 chunks from the public npm tarballs
`https://registry.npmjs.org/openclaw/-/openclaw-2026.12.2.tgz` and
`https://registry.npmjs.org/openclaw/-/openclaw-2026.12.3.tgz` (`package/dist/`).
`shared.json` contains the five byte-identical policy, paths, cache, Control UI
asset, and Git installer chunks. Each version file contains its four remaining
chunks. Full sources exercise the production SHA-256 gate before any patch.

In 2026.12.3 the discovery owner became `discovery-bwOdF_BW.mjs`; discovery now
ignores staged `.openclaw-install-` directories and carries multi-entry package
identities. Its permission function is unchanged. The install, OAuth and Control
UI reload chunks changed their imported graph names, with unchanged bodies.
The ownership policy/cache imports still bind to the shared audited chunks.
OAuth store readers remain asynchronous, and token reuse and refresh leases are
unchanged. All four new chunks are independently fingerprinted as one layout;
mixing release targets is rejected.

The separately sealed `managed-handoff-runtime.mjs` and
`package-update-activation-recovery.mjs` also changed upstream. Neither is an
importable owner or patch target. Tests use synthetic sealed-worker content to
prove it stays untouched even when it contains the same function markers.
