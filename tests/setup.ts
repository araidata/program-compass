import { randomBytes, randomUUID } from "node:crypto";
import { hashPassword } from "better-auth/crypto";
import { database } from "../scripts/database";
import { seedFoundation } from "../scripts/seed-foundation";
import domainMembership from "./domain-membership-fixture.json";
import { standardCapabilities } from "../src/lib/domain/capability-catalogue";
import { seedReferences } from "../scripts/seed-references";

export default async function setup() {
  if (
    process.env.RUN_DATABASE_TESTS !== "true" ||
    process.env.DATABASE_ENVIRONMENT !== "development"
  )
    throw new Error(
      "Tests require RUN_DATABASE_TESTS=true and the isolated development database",
    );
  if (
    !["127.0.0.1", "localhost"].includes(
      new URL(process.env.DIRECT_URL ?? "http://invalid").hostname,
    )
  )
    throw new Error(
      "Browser fixtures require an isolated local PostgreSQL database; active Development/Production are prohibited",
    );
  const client = database();
  const run = randomUUID();
  const password = randomBytes(24).toString("base64url");
  const hashed = await hashPassword(password);
  const users: Record<string, { id: string; email: string }> = {};
  try {
    await seedFoundation(client);
    // Synthetic organization belongs only to this loopback-guarded test setup.
    for (const [sortOrder, definition] of [
      { key: "secops", name: "Security Operations" },
      { key: "sae", name: "Security Architecture & Engineering" },
      { key: "grc", name: "Governance, Risk & Compliance" },
    ].entries()) {
      const pillar = await client.pillar.upsert({
        where: { key: definition.key },
        update: {},
        create: { ...definition, sortOrder },
      });
      if (definition.key === "sae") {
        for (const name of ["Architecture", "Engineering"]) {
          await client.organizationalFunction.upsert({
            where: { pillarId_name: { pillarId: pillar.id, name } },
            update: {},
            create: { pillarId: pillar.id, name },
          });
        }
      }
    }
    const pillars = await client.pillar.findMany();
    for (const topic of standardCapabilities) {
      await client.capabilityPillar.createMany({
        data: pillars
          .filter((p) =>
            (domainMembership[topic.code] as readonly string[]).includes(p.key),
          )
          .map((p) => ({
            capabilityId: `capability:${topic.code}`,
            pillarId: p.id,
          })),
        skipDuplicates: true,
      });
    }
    await seedReferences(client);
    for (const role of ["admin", "editor", "viewer"] as const) {
      const id = randomUUID();
      const email = `${role}-${run}@example.invalid`;
      await client.user.create({
        data: {
          id,
          name: `Synthetic ${role}`,
          email,
          role,
          accounts: {
            create: {
              accountId: id,
              providerId: "credential",
              password: hashed,
            },
          },
        },
      });
      users[role] = { id, email };
    }
    process.env.E2E_FIXTURE = JSON.stringify({ password, users });
  } finally {
    await client.$disconnect();
  }
  return async () => {
    const cleanup = database();
    try {
      const ids = (
        await cleanup.user.findMany({
          where: { email: { endsWith: `${run}@example.invalid` } },
          select: { id: true },
        })
      ).map((user) => user.id);
      await cleanup.changeEvent.deleteMany({
        where: { OR: [{ actorId: { in: ids } }, { entityId: { in: ids } }] },
      });
      await cleanup.user.deleteMany({ where: { id: { in: ids } } });
    } finally {
      await cleanup.$disconnect();
    }
  };
}
