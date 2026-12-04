import { standardCapabilities } from "../src/lib/domain/capability-catalogue";
import { defaultMethods } from "../src/lib/domain/methods";
import type { PrismaClient } from "../src/generated/prisma/client";

export async function seedFoundation(client: PrismaClient) {
  await client.$transaction(
    async (tx) => {
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(87341602)`;
      await tx.organization.upsert({
        where: { id: "organization" },
        create: { id: "organization" },
        update: {},
      });
      await tx.applicationSettings.upsert({
        where: { id: "application" },
        create: { id: "application" },
        update: {},
      });
      const definitions = [
        { key: "secops", name: "Security Operations", sortOrder: 0 },
        {
          key: "sae",
          name: "Security Architecture & Engineering",
          sortOrder: 1,
        },
        { key: "grc", name: "Governance, Risk & Compliance", sortOrder: 2 },
      ];
      for (const definition of definitions) {
        const existing = await tx.pillar.findUnique({
          where: { key: definition.key },
        });
        if (existing) continue;
        const pillar = await tx.pillar.create({
          data: {
            ...definition,
            functions:
              definition.key === "sae"
                ? {
                    create: [{ name: "Architecture" }, { name: "Engineering" }],
                  }
                : undefined,
          },
        });
        await tx.changeEvent.create({
          data: {
            action: "foundation.seeded",
            entityType: "Pillar",
            entityId: pillar.id,
            details: definition,
          },
        });
      }
      await tx.planningMethodVersion.upsert({
        where: { id: defaultMethods.id },
        create: {
          id: defaultMethods.id,
          values: defaultMethods.values,
          basis: defaultMethods.basis,
          effectiveDate: new Date(`${defaultMethods.effectiveDate}T00:00:00Z`),
          provisional: true,
          createdAt: new Date(defaultMethods.createdAt),
        },
        update: {},
      });
      await seedCapabilityCatalogue(tx);
    },
    { timeout: 30_000, maxWait: 10_000 },
  );
}

type Transaction = Parameters<Parameters<PrismaClient["$transaction"]>[0]>[0];

/** Seed missing approved catalogue records and scopes, preserving every edit. */
async function seedCapabilityCatalogue(tx: Transaction) {
  const pillars = await tx.pillar.findMany();
  for (const [index, topic] of standardCapabilities.entries()) {
    let capability = await tx.capability.findUnique({
      where: { code: topic.code },
      include: { pillars: true },
    });
    if (!capability) {
      const owners = topic.owner
        .split(" / ")
        .map((owner) => (owner === "IT" ? "IT Operations" : owner));
      capability = await tx.capability.create({
        data: {
          id: `strategic-44:${topic.code}`,
          code: topic.code,
          groupCode: topic.code.slice(0, 2),
          name: topic.name,
          description: topic.description,
          catalogue: "strategic-44-2026-12",
          sortOrder: index,
          functionalOwner: owners.length > 1 ? "Shared ownership" : owners[0],
          primaryFunction: owners.length > 1 ? owners[0] : null,
          supportingFunctions: owners.length > 1 ? owners.slice(1) : [],
          components: topic.components.map((c) => ({ ...c })),
          reassessmentRequired: true,
          scaleVersion: defaultMethods.id,
        },
        include: { pillars: true },
      });
      await tx.changeEvent.create({
        data: {
          action: "catalogue.seeded",
          entityType: "Capability",
          entityId: capability.id,
          details: { code: topic.code, catalogue: "strategic-44-2026-12" },
        },
      });
    }
    if (capability.catalogue !== "strategic-44-2026-12")
      throw new Error("Standard capability code conflicts with a local record");
    if (capability.pillars.length === 0)
      await tx.capabilityPillar.createMany({
        data: pillars
          .filter((p) => (topic.pillars as readonly string[]).includes(p.key))
          .map((p) => ({ capabilityId: capability.id, pillarId: p.id })),
        skipDuplicates: true,
      });
  }
}
