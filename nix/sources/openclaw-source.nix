# Pinned OpenClaw source for nix-openclaw
{
  owner = "openclaw";
  repo = "openclaw";
  pnpmMajor = "12";
  applyPublicSurfaceHardlinksPatch = false;
  applySkipPluginAutoEnableNixModePatch = false;
  applyNixStorePluginOwnershipPatch = true;
  releaseTag = "v2026.12.3";
  releaseVersion = "2026.12.3";
  runtimePluginVersion = "2026.12.3";
  rev = "c690870c055d6fa0c7b421b5e95ed207b2f79704";
  hash = "sha256-GZpCZUMXybBLRjweceWYvdG2jVDro5BCn5s7kv0TahU=";
  gatewayNpmDepsHash = "sha256-hMAZFFM6vJz9pcQHwCaB2OIeqgJxM8782+HdevRpyZ0=";
}
