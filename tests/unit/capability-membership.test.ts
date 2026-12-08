import test from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";

test("native Domain membership rejects unknown keys before mutations and persists custom saved IDs", () => {
  const result = spawnSync(
    process.execPath,
    [
      "--conditions=react-server",
      "--import",
      "tsx",
      "tests/unit/helpers/capability-membership.mts",
    ],
    { encoding: "utf8" },
  );
  assert.equal(result.status, 0, result.stdout + result.stderr);
});
