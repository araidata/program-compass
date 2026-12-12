import "server-only";
import { z } from "zod";
import type { Prisma } from "@/generated/prisma/client";
import { db } from "./db";
import { HttpError } from "./errors";

const name = z.string().trim().min(1).max(120);
export const functionInput = z.object({ name }).strict();
export const functionRename = z.object({ id: z.string(), name }).strict();
export const functionDelete = z.object({ id: z.string() }).strict();
export const findingKinds = [
  "product",
  "alternative",
  "emerging",
  "functionality",
] as const;
const source = z.object({
  url: z.url({ protocol: /^https?$/ }).max(2000),
  title: z.string().max(300),
});
export const findingInput = z
  .object({
    findings: z
      .array(
        z
          .object({
            category: name,
            query: z.string().trim().max(300).default(""),
            kind: z.enum(findingKinds),
            name: z.string().trim().min(1).max(200),
            vendor: z.string().trim().max(150).default(""),
            summary: z.string().trim().max(4000),
            fit: z.string().trim().max(2000).default(""),
            sources: z.array(source).max(12),
            technologyId: z.string().nullable().default(null),
          })
          .strict(),
      )
      .min(1)
      .max(20),
  })
  .strict();
export type FindingView = {
  id: string;
  category: string;
  query: string;
  kind: (typeof findingKinds)[number];
  name: string;
  vendor: string;
  summary: string;
  fit: string;
  sources: { url: string; title: string }[];
  technologyId: string | null;
  createdAt: string;
};

export async function loadTechnologyFindings(): Promise<FindingView[]> {
  const rows = await db().technologyFinding.findMany({
    orderBy: [{ category: "asc" }, { createdAt: "desc" }],
  });
  return rows.map((r) => ({
    ...r,
    kind: r.kind as FindingView["kind"],
    sources: r.sources as FindingView["sources"],
    createdAt: r.createdAt.toISOString(),
  }));
}

function event(
  tx: Prisma.TransactionClient,
  actorId: string | null,
  entityType: string,
  entityId: string,
  action: string,
  details: Prisma.InputJsonObject,
) {
  return tx.changeEvent.create({
    data: { actorId, entityType, entityId, action, details },
  });
}

export async function createTechnologyFunction(
  actorId: string | null,
  n: string,
) {
  return db().$transaction(async (tx) => {
    if (
      await tx.technologyFunction.findFirst({
        where: { name: { equals: n, mode: "insensitive" } },
      })
    )
      throw new HttpError(409, "That function already exists");
    const f = await tx.technologyFunction.create({ data: { name: n } });
    await event(
      tx,
      actorId,
      "technologyFunction",
      f.id,
      "technologyFunction.created",
      { name: n },
    );
    return { id: f.id, label: f.name };
  });
}

export async function renameTechnologyFunction(
  actorId: string | null,
  id: string,
  n: string,
) {
  return db().$transaction(async (tx) => {
    const before = await tx.technologyFunction.findUnique({ where: { id } });
    if (!before) throw new HttpError(404, "Function not found");
    if (
      await tx.technologyFunction.findFirst({
        where: { name: { equals: n, mode: "insensitive" }, id: { not: id } },
      })
    )
      throw new HttpError(409, "That function already exists");
    const f = await tx.technologyFunction.update({
      where: { id },
      data: { name: n },
    });
    await event(
      tx,
      actorId,
      "technologyFunction",
      id,
      "technologyFunction.updated",
      {
        before: before.name,
        after: n,
      },
    );
    return { id: f.id, label: f.name };
  });
}

/** Removes the function from every product that carries it; the products remain. */
export async function deleteTechnologyFunction(
  actorId: string | null,
  id: string,
) {
  return db().$transaction(async (tx) => {
    const before = await tx.technologyFunction.findUnique({
      where: { id },
      include: { technologies: { select: { id: true } } },
    });
    if (!before) throw new HttpError(404, "Function not found");
    await tx.technologyFunction.delete({ where: { id } });
    await event(
      tx,
      actorId,
      "technologyFunction",
      id,
      "technologyFunction.deleted",
      {
        name: before.name,
        removedFrom: before.technologies.map((t) => t.id),
      },
    );
    return { id };
  });
}

export async function saveTechnologyFindings(
  actorId: string | null,
  findings: z.infer<typeof findingInput>["findings"],
) {
  return db().$transaction(async (tx) => {
    const ids = [
      ...new Set(
        findings.flatMap((f) => (f.technologyId ? [f.technologyId] : [])),
      ),
    ];
    if (
      (await tx.technology.count({ where: { id: { in: ids } } })) !== ids.length
    )
      throw new HttpError(400, "Technology not found");
    const saved = [];
    for (const f of findings) {
      const row = await tx.technologyFinding.create({ data: f });
      await event(
        tx,
        actorId,
        "technologyFinding",
        row.id,
        "technologyFinding.created",
        {
          name: f.name,
          category: f.category,
          technologyId: f.technologyId,
        },
      );
      saved.push(row.id);
    }
    return { ids: saved };
  });
}

export async function deleteTechnologyFinding(
  actorId: string | null,
  id: string,
) {
  return db().$transaction(async (tx) => {
    const before = await tx.technologyFinding.findUnique({ where: { id } });
    if (!before) throw new HttpError(404, "Finding not found");
    await tx.technologyFinding.delete({ where: { id } });
    await event(
      tx,
      actorId,
      "technologyFinding",
      id,
      "technologyFinding.deleted",
      {
        name: before.name,
        category: before.category,
      },
    );
    return { id };
  });
}
