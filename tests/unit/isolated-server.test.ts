import test from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { createServer } from "node:net";

test("isolated server refuses remote, ordinary and connection-override databases before launch", () => {
  for (const database of [
    "postgresql://test:test@example.com/compass_e2e_test",
    "postgresql://test:test@127.0.0.1/production",
    "postgresql://test:test@127.0.0.1/compass_e2e_test?host=example.com",
  ]) {
    const result = spawnSync(
      process.execPath,
      ["scripts/serve-isolated.mjs", "--database-url", database],
      { encoding: "utf8" },
    );
    assert.notEqual(result.status, 0);
    assert.match(result.stderr, /disposable loopback database/);
    assert.doesNotMatch(result.stdout, /server PID|READY/);
  }
});

test("isolated server refuses privileged ports before launch", () => {
  const result = spawnSync(
    process.execPath,
    [
      "scripts/serve-isolated.mjs",
      "--database-url",
      "postgresql://test:test@127.0.0.1/compass_e2e_test",
      "--port",
      "80",
    ],
    { encoding: "utf8" },
  );
  assert.notEqual(result.status, 0);
  assert.match(result.stderr, /unprivileged local port/);
  assert.doesNotMatch(result.stdout, /server PID|READY/);
});

test("isolated server refuses an occupied port instead of reusing another app", async () => {
  const listener = createServer();
  await new Promise<void>((accept) => listener.listen(0, "127.0.0.1", accept));
  try {
    const address = listener.address();
    assert.ok(address && typeof address !== "string");
    const result = spawnSync(
      process.execPath,
      [
        "scripts/serve-isolated.mjs",
        "--database-url",
        "postgresql://test:test@127.0.0.1/compass_e2e_test",
        "--port",
        String(address.port),
      ],
      { encoding: "utf8" },
    );
    assert.notEqual(result.status, 0);
    assert.match(result.stderr, /EADDRINUSE/);
    assert.doesNotMatch(result.stdout, /server PID|READY/);
  } finally {
    await new Promise<void>((accept) => listener.close(() => accept()));
  }
});
