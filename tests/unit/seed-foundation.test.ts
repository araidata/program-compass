import test from "node:test";
import assert from "node:assert/strict";
import { seedFoundation } from "../../scripts/seed-foundation";
import { standardCapabilities } from "../../src/lib/domain/capability-catalogue";
import type { PrismaClient } from "../../src/generated/prisma/client";

test("foundation preserves saved organizations and existing unclassified Domains", async () => {
  const writes: string[] = [];
  const tx = {
    $executeRaw: async () => 0,
    organization: { upsert: async () => ({}) },
    applicationSettings: { upsert: async () => ({}) },
    planningMethodVersion: { upsert: async () => ({}) },
    workforceDepartment: { findUnique: async () => null },
    pillar: {
      findMany: async () => [{ id: "security", key: "secops" }],
      findUnique: async () => null,
      create: async () => {
        writes.push("pillar");
        return { id: "invented" };
      },
    },
    capability: {
      findUnique: async ({ where }: { where: { code: string } }) => ({
        id: where.code,
        pillars: [],
      }),
    },
    capabilityPillar: {
      createMany: async () => {
        writes.push("membership");
      },
    },
    changeEvent: { create: async () => ({}) },
  };
  await seedFoundation({
    $transaction: async (work: (client: typeof tx) => Promise<void>) =>
      work(tx),
  } as unknown as PrismaClient);
  assert.equal(standardCapabilities.length, 45);
  assert.deepEqual(writes, []);
});
