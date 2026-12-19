// Supervise a production build against an explicitly named disposable local DB.
// No dotenv loading, migration, seeding, detached process, or security override.
import { spawn } from "node:child_process";
import { randomBytes } from "node:crypto";
import { createRequire } from "node:module";
import { createServer } from "node:net";
import {
  createWriteStream,
  mkdirSync,
  readFileSync,
  statfsSync,
  writeFileSync,
} from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { setTimeout as delay } from "node:timers/promises";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const require = createRequire(import.meta.url);
const args = process.argv.slice(2);
const option = (name) => {
  const index = args.indexOf(name);
  return index < 0 ? undefined : args[index + 1];
};
const database = new URL(
  option("--database-url") ?? process.env.DIRECT_URL ?? "http://invalid",
);
const port = Number(option("--port") ?? 3148);
if (
  !["postgres:", "postgresql:"].includes(database.protocol) ||
  !["127.0.0.1", "localhost"].includes(database.hostname) ||
  database.search ||
  !/^(initiative_access|compass_e2e_[a-z0-9_]+)$/.test(
    database.pathname.slice(1),
  )
)
  throw new Error(
    "Use a disposable loopback database named initiative_access or compass_e2e_<name>, without query overrides.",
  );
if (!Number.isInteger(port) || port < 1024 || port > 65535)
  throw new Error("Use an unprivileged local port.");
// Refuse an occupied port before a health response from another process can
// accidentally be mistaken for this child's readiness.
await new Promise((accept, reject) => {
  const probe = createServer();
  probe.once("error", reject);
  probe.listen(port, "127.0.0.1", () => probe.close(accept));
});
const build = readFileSync(join(root, ".next/BUILD_ID"), "utf8").trim();
const disk = statfsSync(root);
if (disk.bavail * disk.bsize < 512 * 1024 * 1024)
  throw new Error(
    "At least 512 MiB free space is required for server logs and browser validation.",
  );

const directory = join(root, "outputs/initiative-access/server");
mkdirSync(directory, { recursive: true });
const startedAt = new Date().toISOString();
const logPath = join(directory, `startup-${Date.now()}.log`);
const log = createWriteStream(logPath, { flags: "wx" });
const env = { ...process.env };
for (const name of [
  "VERCEL",
  "VERCEL_ENV",
  "ALLOW_PRODUCTION_MIGRATION",
  "DATABASE_URL_UNPOOLED",
])
  delete env[name];
Object.assign(env, {
  DATABASE_URL: database.href,
  DIRECT_URL: database.href,
  DATABASE_ENVIRONMENT: "development",
  RUN_DATABASE_TESTS: "true",
  BETTER_AUTH_URL: `http://127.0.0.1:${port}`,
  BETTER_AUTH_SECRET: randomBytes(40).toString("hex"),
});
const child = spawn(
  process.execPath,
  [
    require.resolve("next/dist/bin/next"),
    "start",
    "--hostname",
    "127.0.0.1",
    "--port",
    String(port),
  ],
  {
    cwd: root,
    env,
    windowsHide: true,
    stdio: ["ignore", "pipe", "pipe"],
  },
);
const state = {
  startedAt,
  supervisorPid: process.pid,
  pid: child.pid,
  port,
  build,
  database: `${database.hostname}:${database.port}${database.pathname}`,
  logPath,
  status: "starting",
};
const receipt = () =>
  writeFileSync(join(directory, "state.json"), JSON.stringify(state, null, 2));
receipt();
for (const [stream, output] of [
  [child.stdout, process.stdout],
  [child.stderr, process.stderr],
])
  stream.on("data", (data) => {
    log.write(data);
    output.write(data);
  });
child.on("error", (error) => {
  state.status = "error";
  state.error = error.message;
  receipt();
  console.error(error.message);
});
child.on("close", (code, signal) => {
  Object.assign(state, {
    status: "exited",
    exitCode: code,
    signal,
    exitedAt: new Date().toISOString(),
  });
  receipt();
  log.end();
  process.exitCode = code ?? 1;
});
for (const signal of ["SIGINT", "SIGTERM"])
  process.on(signal, () => {
    child.kill(signal);
  });
console.log(
  `Isolated server PID ${child.pid}; build ${build}; startup log: ${logPath}`,
);
let ready = false;
for (let attempt = 0; attempt < 60 && child.exitCode === null; attempt++) {
  try {
    const response = await fetch(`${env.BETTER_AUTH_URL}/api/planning`, {
      signal: AbortSignal.timeout(1500),
    });
    if (response.ok) {
      ready = true;
      break;
    }
  } catch {
    /* The child may still be binding or initializing. */
  }
  await delay(500);
}
if (ready && child.exitCode === null) {
  state.status = "ready";
  receipt();
  console.log(
    `READY: ${env.BETTER_AUTH_URL}; loopback-only; disposable development DB; logs retained.`,
  );
} else if (child.exitCode === null) {
  console.error(
    "Readiness failed; stopping this child. Review the retained startup log.",
  );
  child.kill();
}
