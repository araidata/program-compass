import { spawnSync } from "node:child_process";
import { mkdirSync, existsSync, renameSync, writeFileSync } from "node:fs";
import { dirname, resolve, join } from "node:path";
import { fileURLToPath } from "node:url";
import { performance } from "node:perf_hooks";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const npm = process.env.npm_execpath;
if (!npm) throw new Error("Run through npm run verify");
const env = { ...process.env };
for (const key of [
  "DATABASE_URL",
  "DATABASE_URL_UNPOOLED",
  "DIRECT_URL",
  "VERCEL",
  "VERCEL_ENV",
  "ALLOW_PRODUCTION_MIGRATION",
])
  delete env[key];
const moved = [],
  results = [];
const output = join(root, "outputs/stabilization/verification-" + Date.now());
mkdirSync(output, { recursive: true });
try {
  for (const name of [".env", ".env.local"]) {
    const source = join(root, name),
      held = source + ".credential-free-check";
    if (existsSync(held))
      throw new Error("Temporary environment path is occupied");
    if (existsSync(source)) {
      renameSync(source, held);
      moved.push([source, held]);
    }
  }
  for (const name of [
    "lint",
    "typecheck",
    "format:check",
    "db:validate",
    "test",
    "build",
  ]) {
    const start = performance.now();
    const r = spawnSync(process.execPath, [npm, "run", name], {
      cwd: root,
      env,
      encoding: "utf8",
      maxBuffer: 30e6,
    });
    writeFileSync(
      join(output, name.replace(":", "-") + ".log"),
      (r.stdout ?? "") + (r.stderr ?? ""),
    );
    const result = {
      command: "npm run " + name,
      exitCode: r.status,
      seconds: Math.round((performance.now() - start) / 10) / 100,
    };
    results.push(result);
    console.log(JSON.stringify(result));
  }
} finally {
  for (const [source, held] of moved.reverse()) renameSync(held, source);
  writeFileSync(join(output, "timings.json"), JSON.stringify(results, null, 2));
}
process.exitCode = results.some((r) => r.exitCode !== 0) ? 1 : 0;
