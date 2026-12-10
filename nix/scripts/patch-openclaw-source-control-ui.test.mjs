import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import vm from "node:vm";

const patchFile = new URL("../patches/allow-nix-store-plugin-control-ui.patch", import.meta.url);
const selector = new URL("./patch-openclaw-source-ownership.mjs", import.meta.url);

test("legacy source Control UI patch uses the upstream policy without the removed ownership helper", (t) => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "openclaw-source-ui-"));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  const put = (name, source) => {
    const file = path.join(root, name);
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(file, source);
  };
  put("src/plugins/control-ui-assets.ts", `import path from "node:path";
import { root } from "../infra/fs-safe.js";
import { walkRootDirectory } from "../infra/root-walk.js";
import type { PluginManifestControlUi } from "./manifest-types.js";

export const CONTROL_UI_PLUGIN_MAX_ASSET_BYTES = 4 * 1024 * 1024;
export async function readPluginControlUiAssets(
  rootDir: string,
  declaration: PluginManifestControlUi,
) {
  const pluginRoot = await root(rootDir, {
    hardlinks: "reject",
    symlinks: "reject",
    maxBytes: CONTROL_UI_PLUGIN_MAX_ASSET_BYTES,
  });
  return pluginRoot;
}
`);
  put("src/gateway/control-ui-plugin-assets.ts", `import {
  readPluginControlUiAssets,
  type PluginControlUiAsset,
} from "../plugins/control-ui-assets.js";
import { loadPluginManifest, type PluginManifestControlUi } from "../plugins/manifest.js";
import { createPluginCache, withPluginCache } from "../plugins/plugin-cache.js";
import { capturePluginLifecycleAuthority } from "../plugins/registry-lifecycle.js";
function reload(record) {
        // Explicit UI reload owns a fresh metadata read without replacing the
        // backend's process-stable manifest, imports, or registration authority.
        const loaded = withPluginCache(createPluginCache(), () =>
          loadPluginManifest(record.rootDir!, true, record.rootDir),
        );
        if (!loaded.ok || loaded.manifest.id !== record.id || !loaded.manifest.controlUi) {
          throw new Error("active plugin browser declaration is missing or invalid");
        }
}
`);
  const run = spawnSync(process.execPath, [selector.pathname], {
    cwd: root, encoding: "utf8",
    env: { ...process.env, PATCH_NIX_STORE_PLUGIN_CONTROL_UI: patchFile.pathname },
  });
  assert.equal(run.status, 0, run.stdout + run.stderr);
  const assets = fs.readFileSync(path.join(root, "src/plugins/control-ui-assets.ts"), "utf8");
  const reload = fs.readFileSync(path.join(root, "src/gateway/control-ui-plugin-assets.ts"), "utf8");
  for (const source of [assets, reload]) {
    assert.doesNotMatch(source, /isTrustedNixStorePluginRoot/);
    assert.match(source, /import \{ shouldRejectHardlinkedPluginFiles \} from/);
  }
  const assetPolicy = assets.match(/hardlinks: (.+),\n/)[1];
  const reloadPolicy = reload.match(/            (shouldRejectHardlinkedPluginFiles\(.+\)),\n/)[1].replaceAll("!", "");
  for (const nix of [false, true]) {
    for (const rootDir of ["/nix/store/plugin", "/mutable/plugin"]) {
      const reject = !(nix && rootDir.startsWith("/nix/store/"));
      const context = vm.createContext({ rootDir, record: { rootDir },
        shouldRejectHardlinkedPluginFiles: (params) => {
          assert.equal(params.origin, "config");
          assert.equal(params.rootDir, rootDir);
          return reject;
        },
      });
      assert.equal(vm.runInContext(assetPolicy, context), reject ? "reject" : "allow");
      assert.equal(vm.runInContext(reloadPolicy, context), reject);
    }
  }
});
