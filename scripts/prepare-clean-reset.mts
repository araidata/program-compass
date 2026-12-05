import { createHash } from "node:crypto";
import { readFile, readdir, mkdir, writeFile } from "node:fs/promises";
import { resolve } from "node:path";

const backupPath = process.argv
  .find((a) => a.startsWith("--backup="))
  ?.slice(9);
if (!backupPath)
  throw new Error("Supply --backup=path to a verified full-row backup");
const hash = (s: string) => createHash("sha256").update(s).digest("hex");
const bytes = await readFile(backupPath, "utf8");
const backupHash = hash(bytes);
if ((await readFile(backupPath + ".sha256", "utf8")).trim() !== backupHash)
  throw new Error("Backup checksum mismatch");
const backup = JSON.parse(bytes);
if (
  backup.format !== "program-compass-full-row-backup" ||
  backup.schema !== "public" ||
  !["development", "production"].includes(backup.environment)
)
  throw new Error("Unsupported backup target");
const tables = backup.tables as Record<string, string[]>;
const applied = new Set(
  (tables._prisma_migrations ?? [])
    .map((s) => JSON.parse(s))
    .filter((r) => r.finished_at && !r.rolled_back_at)
    .map((r) => r.migration_name as string),
);
const migrations = await Promise.all(
  (await readdir("prisma/migrations"))
    .filter((n) => /^\d/.test(n))
    .sort()
    .map(async (name) => ({
      name,
      checksum: hash(
        await readFile(`prisma/migrations/${name}/migration.sql`, "utf8"),
      ),
    })),
);
for (const raw of tables._prisma_migrations ?? []) {
  const r = JSON.parse(raw);
  // Historical Windows deployments recorded mixed terminal line endings.
  // Accept only equivalent line-ending bytes; never ignore SQL edits.
  const source = await readFile(
    `prisma/migrations/${r.migration_name}/migration.sql`,
    "utf8",
  );
  const lf = source.replace(/\r\n/g, "\n");
  const checksums = [
    source,
    lf,
    lf.replace(/\n/g, "\r\n"),
    lf.replace(/\n$/, "\r\n"),
  ].map(hash);
  if (r.finished_at && !r.rolled_back_at && !checksums.includes(r.checksum))
    throw new Error(`Applied migration checksum differs: ${r.migration_name}`);
}
const pending = migrations.filter((m) => !applied.has(m.name));
if (!pending.some((m) => m.name === "202612040007_strategic_stabilization"))
  throw new Error("The clean-reset migration must be pending");
const affected = [
  "CapabilitySnapshot",
  "PlanningCycle",
  "PlanningIssue",
  "Initiative",
  "InitiativeTeamEffort",
  "WorkActivity",
  "CapacityAssignment",
  "SkillObservation",
  "WorkforceConstraint",
  "PlanningScenario",
  "ScenarioItem",
  "AnnualCapabilityTarget",
  "ScenarioBudget",
  "FinancialCost",
  "Framework",
  "FrameworkRequirement",
  "RequirementAssessment",
  "CapabilityRequirementMapping",
  "Person",
  "WorkforceAssessment",
];
const imported = ["Technology", "BusinessObjective", "BusinessThreat"];
const records = (table: string) =>
  (tables[table] ?? []).map((s) => JSON.parse(s));
const plan = {
  version: 1,
  createdAt: new Date().toISOString(),
  environment: backup.environment,
  host: backup.host,
  database: backup.database,
  schema: backup.schema,
  backup: resolve(backupPath),
  backupHash,
  expectedTables: Object.fromEntries(
    Object.entries(tables).map(([table, rows]) => [
      table,
      { count: rows.length, hash: hash(JSON.stringify([...rows].sort())) },
    ]),
  ),
  pending,
  cleared: affected.map((table) => ({
    table,
    count: tables[table]?.length ?? 0,
  })),
  importedContent: imported.map((table) => ({
    table,
    records: records(table)
      .filter((r) => /^(acme-|demo-)/.test(r.id))
      .map((r) => ({ id: r.id, title: r.title ?? r.name })),
  })),
  initiatives: records("Initiative").map((r) => ({ id: r.id, title: r.title })),
  preserve: [
    "Organization",
    "OrganizationProfile",
    "ApplicationSettings",
    "Pillar",
    "OrganizationalFunction",
    "Position",
    "BauWork",
    "Responsibility",
    "NiceElement",
    "NiceRelation",
    "User",
    "Account",
    "Session",
    "Verification",
    "RateLimit",
  ].map((table) => ({ table, count: tables[table]?.length ?? 0 })),
  notes: [
    "Clear capability and KPI observations/targets; preserve definitions, ownership links, and business rationale.",
    "Remove PR.11 Physical & Environmental Security; restore SOC under DE.06 without changing its ID; seed Email Security PR.20.",
    "Retire free-text ownership classifications with configuration history; retain team and position foreign keys.",
    "Carry current capacity, budget and organizational configuration into Settings; discard the duplicate source planning model.",
    "Retain ongoing responsibility and BAU configuration, all position statuses and all login identities.",
    "Production requires coordinated application rollout; older application builds cannot use the retired schema.",
  ],
};
const reviewHash = hash(JSON.stringify(plan));
await mkdir("outputs/stabilization", { recursive: true });
const path = `outputs/stabilization/reset-review-${backup.environment}.json`;
await writeFile(path, JSON.stringify({ ...plan, reviewHash }, null, 2));
console.log(
  JSON.stringify({
    path,
    reviewHash,
    target: {
      environment: plan.environment,
      host: plan.host,
      database: plan.database,
    },
    pending: pending.map((m) => m.name),
    cleared: plan.cleared,
    preserved: plan.preserve,
  }),
);
