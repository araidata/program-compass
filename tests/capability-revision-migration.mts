import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { readFile, readdir } from "node:fs/promises";
import pg from "pg";
import { config } from "dotenv";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "../src/generated/prisma/client";
import { seedFoundation } from "../scripts/seed-foundation";
import { standardCapabilities } from "../src/lib/domain/capability-catalogue";
config({ path: [".env.local", ".env"], quiet: true });
if (
  process.env.DATABASE_ENVIRONMENT !== "development" ||
  process.env.RUN_DATABASE_TESTS !== "true"
)
  throw Error(
    "Isolated migration tests require Development and RUN_DATABASE_TESTS=true",
  );
const schema = `compass_capability_${randomUUID().replaceAll("-", "")}`;
assert.match(schema, /^compass_capability_[a-f0-9]{32}$/);
const sql = new pg.Client({
  connectionString: process.env.DIRECT_URL,
  connectionTimeoutMillis: 15000,
});
let target: PrismaClient | undefined;
let created = false;
try {
  await sql.connect();
  // Inspect source shape and aggregate counts before any application database mutation.
  const source = await sql.query(
    `SELECT catalogue,count(*)::int AS count FROM "Capability" GROUP BY catalogue`,
  );
  console.log("Source capability catalogues", source.rows);
  await sql.query(`CREATE SCHEMA "${schema}"`);
  created = true;
  await sql.query(`SET search_path TO "${schema}"`);
  const migrations = (
    await readdir("prisma/migrations", { withFileTypes: true })
  )
    .filter((e) => e.isDirectory())
    .map((e) => e.name)
    .sort();
  const revision = migrations.find((n) => n.endsWith("_capability_revision"))!;
  for (const name of migrations.filter((n) => n < revision))
    await sql.query(
      await readFile(`prisma/migrations/${name}/migration.sql`, "utf8"),
    );
  // Synthetic old-catalogue fixture includes all original standard IDs and a local record.
  const { catalogueTopics } = await import("../src/lib/domain/catalogue");
  await sql.query(
    `INSERT INTO "Organization" (id,name,"updatedAt") VALUES ('organization','Acme County',now())`,
  );
  await sql.query(
    `INSERT INTO "Pillar" (id,key,name,"sortOrder","updatedAt") VALUES ('p-grc','grc','GRC',0,now()),('p-sae','sae','SA&E',1,now()),('p-secops','secops','SecOps',2,now())`,
  );
  for (const t of catalogueTopics) {
    await sql.query(
      `INSERT INTO "Capability" (id,code,"groupCode",name,"currentLevel","targetLevel",rationale,"assessedAt","updatedAt") VALUES ($1,$2,$3,$4,2,4,'Preserve prior observations',now(),now())`,
      ["old:" + t.code, t.code, t.code.slice(0, 2), t.name],
    );
    await sql.query(
      `INSERT INTO "CapabilityIndicator" (id,"capabilityId",name,"passThreshold","failThreshold","updatedAt") VALUES ($1,$2,'Preserved KPI',95,80,now())`,
      ["kpi:" + t.code, "old:" + t.code],
    );
  }
  await sql.query(
    `INSERT INTO "Capability" (id,code,"groupCode",name,catalogue,"updatedAt") VALUES ('local','LOCAL.01','GV','Local capability','local',now())`,
  );
  await sql.query(
    `INSERT INTO "Capability" (id,code,"groupCode",name,"updatedAt") VALUES ('local-default','LOCAL.02','GV','Local default catalogue',now())`,
  );
  await sql.query(
    `INSERT INTO "PlanningCycle" (id,name,"asOf",dataset) VALUES ('old-cycle','Prior capture',CURRENT_DATE,'{"preserved":true}')`,
  );
  await sql.query(
    `INSERT INTO "CapabilitySnapshot" ("cycleId","capabilityId",assessment) VALUES ('old-cycle','old:ID.02','{"currentLevel":2,"targetLevel":4,"code":"ID.02"}')`,
  );
  const before = await sql.query(
    `SELECT id,"capabilityId",assessment FROM "CapabilitySnapshot" CROSS JOIN (SELECT 'snapshot' AS id) s`,
  );
  for (const name of migrations.filter((n) => n >= revision))
    await sql.query(
      await readFile(`prisma/migrations/${name}/migration.sql`, "utf8"),
    );
  const caps = (await sql.query(`SELECT * FROM "Capability" ORDER BY code`))
    .rows;
  assert.equal(
    caps.filter((c) => c.catalogue === "strategic-44-2026-12" && !c.archived)
      .length,
    44,
  );
  for (const [group, count] of [
    ["GV", 9],
    ["ID", 7],
    ["PR", 19],
    ["DE", 5],
    ["RR", 4],
  ] as const)
    assert.equal(
      caps.filter(
        (c) => c.catalogue === "strategic-44-2026-12" && c.groupCode === group,
      ).length,
      count,
    );
  assert.equal(caps.find((c) => c.id === "old:PR.03").code, "ID.07");
  assert.equal(caps.find((c) => c.id === "old:PR.03").currentLevel, 2);
  assert.equal(caps.find((c) => c.id === "old:ID.02").currentLevel, null);
  assert.equal(caps.find((c) => c.code === "ID.03").currentLevel, null);
  assert.equal(caps.find((c) => c.code === "PR.06").currentLevel, null);
  assert.equal(caps.find((c) => c.id === "old:RR.01").archived, true);
  assert.equal(caps.find((c) => c.id === "local").name, "Local capability");
  assert.equal(caps.find((c) => c.id === "local-default").code, "LOCAL.02");
  assert.equal(
    (await sql.query(`SELECT count(*)::int n FROM "CapabilityIndicator"`))
      .rows[0].n,
    30,
  );
  assert.deepEqual(
    (
      await sql.query(
        `SELECT id,"capabilityId",assessment FROM "CapabilitySnapshot" CROSS JOIN (SELECT 'snapshot' AS id) s`,
      )
    ).rows,
    before.rows,
  );
  const history = (
    await sql.query(
      `SELECT details FROM "ChangeEvent" WHERE "entityId"='old:ID.02' AND action='catalogue.revised'`,
    )
  ).rows[0].details;
  assert.equal(history.before.currentLevel, 2);
  assert.equal(history.before.rationale, "Preserve prior observations");
  await sql.query(
    `UPDATE "Capability" SET "currentLevel"=0,"targetLevel"=5 WHERE code='PR.19'`,
  );
  target = new PrismaClient({
    adapter: new PrismaPg(
      { connectionString: process.env.DIRECT_URL, max: 1 },
      { schema },
    ),
  });
  await seedFoundation(target);
  await seedFoundation(target);
  assert.equal(
    await target.capability.count({
      where: { archived: false, catalogue: "strategic-44-2026-12" },
    }),
    44,
  );
  assert.equal(await target.capabilityIndicator.count(), 30);
  const scopes = await target.capability.findMany({
    where: { archived: false, catalogue: "strategic-44-2026-12" },
    include: { pillars: true },
  });
  assert.ok(scopes.every((c) => c.pillars.length > 0));
  for (const t of standardCapabilities) {
    const c = scopes.find((c) => c.code === t.code)!;
    assert.deepEqual(c.components, JSON.parse(JSON.stringify(t.components)));
  }
  // Database-level maturity bounds distinguish genuinely assessed zero from null.
  await assert.rejects(() =>
    target!.capability.update({
      where: { code: "PR.19" },
      data: { currentLevel: 6 },
    }),
  );
  console.log(
    "PASS: 44 standard capabilities; exact groups; stable IDs/KPIs/history/capture/local records; split ratings reset; zero accepted; duplicate-free seed replay; component defaults and scope",
  );
  await target.$disconnect();
  target = undefined;
  const fresh = `compass_capability_${randomUUID().replaceAll("-", "")}`;
  assert.match(fresh, /^compass_capability_[a-f0-9]{32}$/);
  await sql.query(`CREATE SCHEMA "${fresh}"`);
  try {
    await sql.query(`SET search_path TO "${fresh}"`);
    for (const name of migrations)
      await sql.query(
        await readFile(`prisma/migrations/${name}/migration.sql`, "utf8"),
      );
    assert.equal(
      (await sql.query('SELECT count(*)::int n FROM "Capability"')).rows[0].n,
      0,
      "Schema-only replay must permit exact relational restore",
    );
    target = new PrismaClient({
      adapter: new PrismaPg(
        { connectionString: process.env.DIRECT_URL, max: 1 },
        { schema: fresh },
      ),
    });
    await seedFoundation(target);
    await seedFoundation(target);
    const seeded = await target.capability.findMany({
      include: { pillars: true },
    });
    assert.equal(seeded.length, 44);
    assert.ok(
      seeded.every(
        (c) =>
          c.pillars.length > 0 &&
          c.currentLevel === null &&
          c.targetLevel === null,
      ),
    );
    const pam = seeded.find((c) => c.code === "PR.06")!;
    await target.capability.update({
      where: { id: pam.id },
      data: { name: "Local PAM name", coverage: "Partial" },
    });
    await seedFoundation(target);
    assert.equal(
      (await target.capability.findUniqueOrThrow({ where: { id: pam.id } }))
        .name,
      "Local PAM name",
    );
    assert.equal(
      (await target.capability.findUniqueOrThrow({ where: { id: pam.id } }))
        .coverage,
      "Partial",
    );
    assert.equal(await target.capability.count(), 44);
    console.log(
      "PASS: fresh schema replay, complete 44-entry seed, repeat seed, unassessed defaults and preservation of subsequent edits",
    );
  } finally {
    await target?.$disconnect();
    target = undefined;
    await sql.query("ROLLBACK");
    await sql.query(`SET search_path TO "${schema}"`);
    await sql.query(`DROP SCHEMA "${fresh}" CASCADE`);
  }
} finally {
  await target?.$disconnect();
  if (created) {
    await sql.query("ROLLBACK");
    await sql.query(`SET search_path TO public`);
    await sql.query(`DROP SCHEMA "${schema}" CASCADE`);
  }
  await sql.end();
}
