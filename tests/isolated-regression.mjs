import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { readdir, readFile } from "node:fs/promises";
import { createRequire } from "node:module";
import { randomBytes } from "node:crypto";
import { isolatedDatabase } from "./isolated-database.mjs";
import { PGLiteSocketServer } from "@electric-sql/pglite-socket";
import { serializeExtendedQueries } from "./pglite-protocol.mjs";
const require = createRequire(import.meta.url);
const env = {
  ...process.env,
  DATABASE_ENVIRONMENT: "development",
  RUN_DATABASE_TESTS: "true",
  NEXT_PUBLIC_COMPASS_SSO_ENABLED: "false",
  BETTER_AUTH_SECRET: randomBytes(32).toString("hex"),
  DATABASE_URL: "postgresql://isolated:isolated@127.0.0.1:1/isolated",
  DIRECT_URL: "postgresql://isolated:isolated@127.0.0.1:1/isolated",
};
for (const k of Object.keys(env))
  if (/^(VERCEL|UPSTASH_|REDIS_|KV_)/.test(k)) delete env[k];
const db = await isolatedDatabase("regression");
for (const name of (await readdir("prisma/migrations"))
  .filter((name) => /^\d/.test(name))
  .sort())
  await db.exec(
    await readFile(`prisma/migrations/${name}/migration.sql`, "utf8"),
  );
const socket = db.connectionString
  ? undefined
  : new PGLiteSocketServer({
      db,
      host: "127.0.0.1",
      port: 0,
      maxConnections: 16,
    });
if (socket) {
  serializeExtendedQueries(socket);
  await socket.start();
}
env.DATABASE_URL = env.DIRECT_URL =
  db.connectionString ??
  `postgresql://postgres:postgres@${socket.getServerConn()}/postgres`;
assert.equal(new URL(env.DIRECT_URL).hostname, "127.0.0.1");
try {
  const child = spawn(
    process.execPath,
    [require.resolve("@playwright/test/cli"), "test", ...process.argv.slice(2)],
    { env, stdio: "inherit", windowsHide: true },
  );
  process.exitCode = await new Promise((resolve) =>
    child.once("exit", (code) => resolve(code ?? 1)),
  );
} finally {
  await socket?.stop();
  await db.close();
}
