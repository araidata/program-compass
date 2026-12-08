import { defaultFinancialDepartment } from "../src/lib/domain/financial-department";
import {
  CAPABILITY_CATALOGUE_VERSION,
  standardCapabilities,
} from "../src/lib/domain/capability-catalogue";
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
        create: {
          id: "application",
          financialDepartment: defaultFinancialDepartment,
        },
        update: {},
      });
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

/** Seed missing approved Domain records without inferring organizational membership. */
async function seedCapabilityCatalogue(tx: Transaction) {
  for (const [index, topic] of standardCapabilities.entries()) {
    let capability = await tx.capability.findUnique({
      where: { code: topic.code },
      include: { pillars: true },
    });
    if (!capability) {
      capability = await tx.capability.create({
        data: {
          id: `capability:${topic.code}`,
          code: topic.code,
          groupCode: topic.code.slice(0, 2),
          name: topic.name,
          description: topic.description,
          catalogue: CAPABILITY_CATALOGUE_VERSION,
          sortOrder: index,
        },
        include: { pillars: true },
      });
      await tx.changeEvent.create({
        data: {
          action: "catalogue.seeded",
          entityType: "Capability",
          entityId: capability.id,
          details: {
            code: topic.code,
            catalogue: CAPABILITY_CATALOGUE_VERSION,
          },
        },
      });
    }
  }
}
