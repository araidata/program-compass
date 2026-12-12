import test from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";

test("shared-snapshot reads keep job results, fall back to the main transaction and surface failures", () => {
  const result = spawnSync(
    process.execPath,
    [
      "--conditions=react-server",
      "--import",
      "tsx",
      "tests/unit/helpers/shared-snapshot.mts",
    ],
    { encoding: "utf8", env: { ...process.env, DATABASE_URL: "" } },
  );
  assert.equal(result.status, 0, result.stdout + result.stderr);
});
