/** Full recovery backup, including authentication rows. Never print row contents. */
import { config } from "dotenv";
import { createHash } from "node:crypto";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import pg from "pg";

config({ path: [".env.local", ".env"], quiet: true });
const environment = process.env.DATABASE_ENVIRONMENT;
if (!["development", "production"].includes(environment ?? ""))
  throw new Error("Select Development or Production explicitly");
const url = process.argv.includes("--pooled")
  ? process.env.DATABASE_URL
  : process.env.DIRECT_URL;
if (!url) throw new Error("The selected database connection is required");
const target = new URL(url);
const expected = process.argv
  .find((a) => a.startsWith("--expected-host="))
  ?.slice(16);
if (!expected || target.hostname !== expected)
  throw new Error("Database host confirmation does not match");
const client = new pg.Client({
  connectionString: url,
  connectionTimeoutMillis: 15000,
});
try {
  await client.connect();
  await client.query("BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY");
  const identity = (
    await client.query(
      "SELECT current_database() AS database,current_schema() AS schema",
    )
  ).rows[0];
  if (identity.schema !== "public")
    throw new Error("Expected the public application schema");
  const names = (
    await client.query(
      "SELECT tablename FROM pg_tables WHERE schemaname='public' ORDER BY tablename",
    )
  ).rows;
  const tables: Record<string, string[]> = {};
  for (const { tablename } of names) {
    const quoted = '"' + String(tablename).replaceAll('"', '""') + '"';
    tables[tablename] = (
      await client.query(
        `SELECT row_to_json(t)::text AS row FROM public.${quoted} t`,
      )
    ).rows.map((r) => r.row);
  }
  await client.query("COMMIT");
  const backup = {
    format: "program-compass-full-row-backup",
    version: 1,
    createdAt: new Date().toISOString(),
    environment,
    host: target.hostname,
    ...identity,
    tables,
  };
  const bytes = JSON.stringify(backup, null, 2);
  const sha256 = createHash("sha256").update(bytes).digest("hex");
  const path = `outputs/backups/pre-stabilization-${environment}-${new Date().toISOString().replaceAll(/[:.]/g, "-")}.json`;
  await mkdir("outputs/backups", { recursive: true });
  await writeFile(path, bytes, { flag: "wx" });
  if ((await readFile(path, "utf8")) !== bytes)
    throw new Error("Backup read-back failed");
  await writeFile(path + ".sha256", sha256 + "\n", { flag: "wx" });
  console.log(
    JSON.stringify({
      path,
      sha256,
      environment,
      host: target.hostname,
      ...identity,
      counts: Object.fromEntries(
        Object.entries(tables).map(([k, v]) => [k, v.length]),
      ),
    }),
  );
} catch (error) {
  console.error(
    "Backup failed; no database writes were performed.",
    error instanceof Error
      ? ((error as { code?: string }).code ?? "Check database access")
      : "Check database access",
  );
  process.exitCode = 1;
} finally {
  await client.end();
}
