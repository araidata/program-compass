/** Operator-only, reviewed, atomic reset. Not called by builds or seed. */
import { config } from "dotenv";
import { createHash, randomUUID } from "node:crypto";
import { readFile } from "node:fs/promises";
import pg from "pg";

const arg = (key: string) =>
  process.argv.find((a) => a.startsWith(`--${key}=`))?.slice(key.length + 3);
const path = arg("plan"),
  approval = arg("approve");
if (!path || !approval)
  throw new Error(
    "Supply the reviewed --plan=path and --approve=reviewHash after owner confirmation",
  );
const { reviewHash, ...plan } = JSON.parse(await readFile(path, "utf8"));
const hash = (s: string) => createHash("sha256").update(s).digest("hex");
if (
  plan.version !== 1 ||
  approval !== reviewHash ||
  hash(JSON.stringify(plan)) !== reviewHash
)
  throw new Error("Reset approval does not match the reviewed plan");
config({ path: [".env.local", ".env"], quiet: true });
const url = process.argv.includes("--pooled")
  ? process.env.DATABASE_URL
  : process.env.DIRECT_URL;
if (!url || process.env.DATABASE_ENVIRONMENT !== plan.environment)
  throw new Error("Reset environment does not match the plan");
const target = new URL(url);
if (
  target.hostname !== plan.host ||
  target.pathname.slice(1) !== plan.database ||
  plan.schema !== "public"
)
  throw new Error("Reset database identity does not match the plan");
const backup = await readFile(plan.backup, "utf8");
if (
  hash(backup) !== plan.backupHash ||
  (await readFile(plan.backup + ".sha256", "utf8")).trim() !== plan.backupHash
)
  throw new Error("Verified backup is unavailable or changed");
const quoted = (name: string) => {
  if (!/^[_A-Za-z][_A-Za-z0-9]*$/.test(name))
    throw new Error("Invalid table name");
  return '"' + name + '"';
};
const client = new pg.Client({
  connectionString: url,
  connectionTimeoutMillis: 15000,
});
try {
  await client.connect();
  await client.query("BEGIN ISOLATION LEVEL SERIALIZABLE");
  await client.query("SET LOCAL lock_timeout='5s'");
  await client.query("SET LOCAL statement_timeout='120s'");
  const identity = (
    await client.query(
      "SELECT current_database() AS database,current_schema() AS schema",
    )
  ).rows[0];
  if (identity.database !== plan.database || identity.schema !== plan.schema)
    throw new Error("Connected identity differs from the review");
  const actualNames = (
    await client.query(
      "SELECT tablename FROM pg_tables WHERE schemaname='public' ORDER BY tablename",
    )
  ).rows.map((r) => r.tablename);
  const expectedNames = Object.keys(plan.expectedTables).sort();
  if (JSON.stringify(actualNames) !== JSON.stringify(expectedNames))
    throw new Error(
      "Database tables changed since backup; prepare a fresh review",
    );
  if (expectedNames.length)
    await client.query(
      "LOCK TABLE " +
        expectedNames.map((n) => "public." + quoted(n)).join(",") +
        " IN ACCESS EXCLUSIVE MODE",
    );
  for (const name of expectedNames) {
    const rows = (
      await client.query(
        "SELECT row_to_json(t)::text AS row FROM public." + quoted(name) + " t",
      )
    ).rows
      .map((r) => r.row as string)
      .sort();
    if (hash(JSON.stringify(rows)) !== plan.expectedTables[name].hash)
      throw new Error(
        `Database changed since review: ${name}. No reset was applied.`,
      );
  }
  const preserved = new Map<string, string>();
  const hadTeamLead = (
    JSON.parse(backup).tables.OrganizationalFunction ?? []
  ).some((row: string) => Object.hasOwn(JSON.parse(row), "leadPositionId"));
  const retiredColumns = [
    "legacyState",
    "legacyPersonId",
    "leadPersonId",
    "workforceConfiguration",
    ...(!hadTeamLead ? ["leadPositionId"] : []),
  ];
  const preservedRows = async (name: string) =>
    JSON.stringify(
      (
        await client.query(
          "SELECT (to_jsonb(t) - $1::text[])::text AS row FROM " +
            quoted(name) +
            " t",
          [retiredColumns],
        )
      ).rows
        .map((r) => r.row as string)
        .sort(),
    );
  for (const name of [
    "User",
    "Account",
    "Session",
    "Verification",
    "RateLimit",
    "Organization",
    "OrganizationProfile",
    "ApplicationSettings",
    "Pillar",
    "Position",
    "OrganizationalFunction",
    "BauWork",
    "Responsibility",
    "NiceElement",
    "NiceRelation",
  ]) {
    if (plan.expectedTables[name])
      preserved.set(name, await preservedRows(name));
  }
  if (!plan.expectedTables._prisma_migrations)
    throw new Error(
      "An existing migration ledger is required; initialize fresh databases with the normal migration command",
    );
  await client.query("SET LOCAL compass.allow_clean_reset='2026-12-04'");
  for (const migration of plan.pending) {
    const sql = await readFile(
      `prisma/migrations/${migration.name}/migration.sql`,
      "utf8",
    );
    if (hash(sql) !== migration.checksum)
      throw new Error("Reviewed migration changed");
    await client.query(
      sql.replace(/^BEGIN;\s*/m, "").replace(/COMMIT;\s*$/, ""),
    );
    await client.query(
      'INSERT INTO "_prisma_migrations" (id,checksum,migration_name,started_at,finished_at,applied_steps_count) VALUES ($1,$2,$3,now(),now(),1)',
      [randomUUID(), migration.checksum, migration.name],
    );
  }
  for (const [name, before] of preserved) {
    if ((await preservedRows(name)) !== before)
      throw new Error(`Preservation check failed: ${name}`);
  }
  if (
    !hadTeamLead &&
    (
      await client.query(
        'SELECT 1 FROM "OrganizationalFunction" WHERE "leadPositionId" IS NOT NULL LIMIT 1',
      )
    ).rowCount
  )
    throw new Error("Unexpected team lead mapping");
  await client.query(
    'INSERT INTO "ChangeEvent" (id,"entityType","entityId",action,details,"createdAt") VALUES ($1,\'Database\',\'application\',\'database.strategicReset\',$2::jsonb,now())',
    [
      randomUUID(),
      JSON.stringify({
        reviewHash,
        backupHash: plan.backupHash,
        environment: plan.environment,
        migrations: plan.pending.map((m: { name: string }) => m.name),
      }),
    ],
  );
  await client.query("COMMIT");
  console.log(
    JSON.stringify({
      applied: true,
      environment: plan.environment,
      reviewHash,
      next: "Run foundational seed and the verified matching application; retain the recovery backup",
    }),
  );
} catch (error) {
  await client.query("ROLLBACK").catch(() => {});
  console.error(
    error instanceof Error ? error.message : "Reset failed and rolled back",
  );
  process.exitCode = 1;
} finally {
  await client.end();
}
