import assert from "node:assert/strict";
import { updateCapability } from "../../../src/lib/server/capabilities";
import type { Prisma } from "../../../src/generated/prisma/client";

const saved = [{ id: "saved-custom", key: "custom", sortOrder: 0 }];
const writes: { kind: string; data?: unknown }[] = [];
const record = {
  id: "domain",
  updatedAt: new Date("2026-12-01T00:00:00Z"),
  currentLevel: null,
  riskExposure: "Not Assessed",
  assessedAt: null,
  planningIssues: [],
  initiatives: [],
  indicators: [],
  pillars: [{ pillar: saved[0] }],
};
const tx = {
  $executeRaw: async () => 0,
  planningMethodVersion: { findFirst: async () => null },
  pillar: {
    findMany: async ({ where }: { where: { key: { in: string[] } } }) =>
      saved.filter((p) => where.key.in.includes(p.key)),
  },
  capability: {
    findUnique: async () => record,
    findUniqueOrThrow: async () => record,
    update: async () => {
      writes.push({ kind: "domain" });
      return record;
    },
  },
  capabilityPillar: {
    deleteMany: async () => {
      writes.push({ kind: "delete" });
    },
    createMany: async ({ data }: { data: unknown }) => {
      writes.push({ kind: "membership", data });
    },
  },
  changeEvent: {
    create: async () => {
      writes.push({ kind: "audit" });
    },
  },
} as unknown as Prisma.TransactionClient;
await assert.rejects(
  () =>
    updateCapability(null, "domain", { pillarKeys: ["custom", "missing"] }, tx),
  /Unknown pillar membership/,
);
assert.equal(writes.length, 0);
const result = await updateCapability(
  null,
  "domain",
  { pillarKeys: ["custom"] },
  tx,
);
assert.deepEqual(result.pillarKeys, ["custom"]);
assert.deepEqual(writes.find((w) => w.kind === "membership")?.data, [
  { capabilityId: "domain", pillarId: "saved-custom" },
]);
