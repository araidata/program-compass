import assert from "node:assert/strict";
import test from "node:test";
import { spawnSync } from "node:child_process";

test("actual server tool registry preserves native records and safeguards with in-memory services", () => {
  const env = { ...process.env };
  for (const key of [
    "DATABASE_URL",
    "DIRECT_URL",
    "AI_GATEWAY_API_KEY",
    "VERCEL_OIDC_TOKEN",
  ])
    delete env[key];
  const result = spawnSync(
    process.execPath,
    [
      "--conditions=react-server",
      "--import",
      "tsx",
      "tests/assistant-efficiency-offline.mts",
    ],
    { encoding: "utf8", env, timeout: 30000 },
  );
  assert.equal(result.status, 0, result.stdout + result.stderr);
  assert.match(result.stdout, /preservation passed/);
});
