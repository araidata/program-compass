import "server-only";
import { z } from "zod";
import type { Prisma } from "@/generated/prisma/client";
import { db } from "./db";
import { HttpError } from "./errors";
import {
  canvasSchema,
  docSchema,
  emptyCanvas,
  emptyDoc,
  pageKinds,
  selectedOption,
  inLayer,
  type CanvasContent,
  type TechRef,
} from "@/lib/domain/solution-design";
import {
  exampleSocCanvas,
  exampleSocDoc,
} from "@/lib/domain/solution-design-example";
import { technologyCost } from "@/lib/domain/improvements";
import {
  legacyTechnologyFields,
  lifecycleLabel,
  technologyLifecycle,
} from "@/lib/domain/technology";

const title = z.string().trim().min(1).max(120);
const colors = [
  "teal",
  "violet",
  "amber",
  "blue",
  "rose",
  "green",
  "slate",
] as const;

export const createInput = z.discriminatedUnion("type", [
  z
    .object({
      type: z.literal("notebook"),
      title,
      example: z.boolean().default(false),
    })
    .strict(),
  z
    .object({ type: z.literal("section"), notebookId: z.string(), title })
    .strict(),
  z
    .object({
      type: z.literal("page"),
      sectionId: z.string(),
      title,
      kind: z.enum(pageKinds),
    })
    .strict(),
]);
export const renameInput = z
  .object({
    type: z.enum(["notebook", "section", "page"]),
    id: z.string(),
    title: title.optional(),
    color: z.enum(colors).optional(),
  })
  .strict();
export const deleteInput = z
  .object({ type: z.enum(["notebook", "section", "page"]), id: z.string() })
  .strict();
export const saveInput = z
  .object({ revision: z.number().int().min(1), content: z.unknown() })
  .strict();

export type DesignTree = {
  id: string;
  title: string;
  color: string;
  sections: {
    id: string;
    title: string;
    color: string;
    pages: { id: string; title: string; kind: string; updatedAt: string }[];
  }[];
}[];

export async function loadDesignTree(): Promise<DesignTree> {
  const rows = await db().designNotebook.findMany({
    orderBy: [{ position: "asc" }, { createdAt: "asc" }],
    select: {
      id: true,
      title: true,
      color: true,
      sections: {
        orderBy: [{ position: "asc" }, { createdAt: "asc" }],
        select: {
          id: true,
          title: true,
          color: true,
          pages: {
            orderBy: [{ position: "asc" }, { createdAt: "asc" }],
            select: { id: true, title: true, kind: true, updatedAt: true },
          },
        },
      },
    },
  });
  return rows.map((n) => ({
    ...n,
    sections: n.sections.map((s) => ({
      ...s,
      pages: s.pages.map((p) => ({
        ...p,
        updatedAt: p.updatedAt.toISOString(),
      })),
    })),
  }));
}

const FTE_HOURS_PER_MONTH = 2080 / 12;
const num = (v: unknown) =>
  v == null || Number.isNaN(Number(v)) ? null : Number(v);

/** Read-only Technology references a design may link to. */
export async function loadTechRefs(): Promise<TechRef[]> {
  const rows = await db().technology.findMany({
    orderBy: { title: "asc" },
    select: {
      id: true,
      title: true,
      vendor: true,
      lifecycle: true,
      state: true,
      decision: true,
      deploymentState: true,
      procurementStatus: true,
      implementationCost: true,
      annualLicenseCost: true,
      annualOperatingCost: true,
      productOptions: true,
      selectedOption: true,
      maintenanceHoursPerMonth: true,
    },
  });
  return rows.map((t) => {
    const values = Object.fromEntries(
      Object.entries(t).map(([k, v]) => [
        k,
        v == null
          ? null
          : typeof v === "object" && !Array.isArray(v) && "toNumber" in v
            ? Number(v)
            : v,
      ]),
    ) as Record<string, never>;
    const lifecycle = technologyLifecycle(values);
    // Costs as if adopted: in-use records are excluded from new spend separately.
    const cost = technologyCost({ ...values, state: "proposed" });
    const hours = num(t.maintenanceHoursPerMonth);
    return {
      id: t.id,
      title: t.title,
      vendor: t.vendor,
      lifecycle,
      lifecycleLabel: lifecycleLabel(lifecycle),
      oneTimeCost: cost.oneTime,
      annualCost: cost.annual,
      opsFte:
        hours == null
          ? null
          : Math.round((hours / FTE_HOURS_PER_MONTH) * 100) / 100,
      inUse: lifecycle === "operational" || lifecycle === "retiring",
    };
  });
}

function parseContent(kind: string, content: unknown) {
  if (kind === "canvas") return canvasSchema.parse(content);
  if (kind === "doc") return docSchema.parse(content);
  throw new HttpError(400, "Unknown page kind");
}

export async function loadDesignPage(id: string) {
  const page = await db().designPage.findUnique({
    where: { id },
    select: {
      id: true,
      title: true,
      kind: true,
      content: true,
      revision: true,
      updatedAt: true,
      section: {
        select: {
          id: true,
          title: true,
          notebook: { select: { id: true, title: true } },
        },
      },
    },
  });
  if (!page) throw new HttpError(404, "Page not found");
  const safe = (kind: string, c: unknown) => {
    try {
      return parseContent(kind, c);
    } catch {
      return kind === "canvas" ? emptyCanvas() : emptyDoc();
    }
  };
  return {
    ...page,
    content: safe(page.kind, page.content),
    updatedAt: page.updatedAt.toISOString(),
  };
}
export type DesignPageView = Awaited<ReturnType<typeof loadDesignPage>>;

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

export async function createDesignItem(
  actorId: string | null,
  body: z.infer<typeof createInput>,
) {
  return db().$transaction(async (tx) => {
    if (body.type === "notebook") {
      const position = await tx.designNotebook.count();
      const notebook = await tx.designNotebook.create({
        data: { title: body.title, position },
      });
      const section = await tx.designSection.create({
        data: {
          notebookId: notebook.id,
          title: body.example ? "SIEM & SOC" : "General",
        },
      });
      const page = await tx.designPage.create({
        data: {
          sectionId: section.id,
          title: body.example ? "Target architecture" : "Architecture",
          kind: "canvas",
          content: (body.example
            ? exampleSocCanvas()
            : emptyCanvas()) as Prisma.InputJsonObject,
        },
      });
      if (body.example)
        await tx.designPage.create({
          data: {
            sectionId: section.id,
            title: "Requirements & notes",
            kind: "doc",
            position: 1,
            content: exampleSocDoc() as Prisma.InputJsonObject,
          },
        });
      await event(
        tx,
        actorId,
        "DesignNotebook",
        notebook.id,
        "design.notebook.create",
        { title: body.title },
      );
      return { notebookId: notebook.id, pageId: page.id };
    }
    if (body.type === "section") {
      const position = await tx.designSection.count({
        where: { notebookId: body.notebookId },
      });
      const section = await tx.designSection.create({
        data: { notebookId: body.notebookId, title: body.title, position },
      });
      return { sectionId: section.id };
    }
    const position = await tx.designPage.count({
      where: { sectionId: body.sectionId },
    });
    const page = await tx.designPage.create({
      data: {
        sectionId: body.sectionId,
        title: body.title,
        kind: body.kind,
        position,
        content: (body.kind === "canvas"
          ? emptyCanvas()
          : emptyDoc()) as Prisma.InputJsonObject,
      },
    });
    return { pageId: page.id };
  });
}

export async function renameDesignItem(body: z.infer<typeof renameInput>) {
  const data = {
    ...(body.title ? { title: body.title } : {}),
    ...(body.color && body.type !== "page" ? { color: body.color } : {}),
  };
  const where = { id: body.id };
  if (body.type === "notebook")
    await db().designNotebook.update({ where, data });
  else if (body.type === "section")
    await db().designSection.update({ where, data });
  else
    await db().designPage.update({
      where,
      data: body.title ? { title: body.title } : {},
    });
  return { ok: true };
}

export async function deleteDesignItem(
  actorId: string | null,
  body: z.infer<typeof deleteInput>,
) {
  return db().$transaction(async (tx) => {
    const where = { id: body.id };
    const removed =
      body.type === "notebook"
        ? await tx.designNotebook.delete({ where, select: { title: true } })
        : body.type === "section"
          ? await tx.designSection.delete({ where, select: { title: true } })
          : await tx.designPage.delete({ where, select: { title: true } });
    await event(
      tx,
      actorId,
      `Design${body.type[0].toUpperCase()}${body.type.slice(1)}`,
      body.id,
      `design.${body.type}.delete`,
      { title: removed.title },
    );
    return { ok: true };
  });
}

/** Optimistic save: a stale revision is a 409, never a silent overwrite. */
export async function saveDesignPage(
  id: string,
  revision: number,
  content: unknown,
) {
  const page = await db().designPage.findUnique({
    where: { id },
    select: { kind: true },
  });
  if (!page) throw new HttpError(404, "Page not found");
  const parsed = parseContent(page.kind, content);
  const result = await db().designPage.updateMany({
    where: { id, revision },
    data: {
      content: parsed as Prisma.InputJsonObject,
      revision: { increment: 1 },
    },
  });
  if (result.count !== 1)
    throw new HttpError(
      409,
      "This page changed elsewhere. Reload to see the latest version.",
    );
  return { revision: revision + 1 };
}

export const promoteInput = z
  .object({
    revision: z.number().int().min(1),
    combinationId: z.string(),
    componentIds: z.array(z.string()).min(1).max(50),
  })
  .strict();

/**
 * The only path from the sandbox into the portfolio: selected new products
 * become Technology candidates (not in any scenario, budget or roadmap) and the
 * design option is linked to the new record.
 */
export async function promoteDesign(
  actorId: string | null,
  pageId: string,
  body: z.infer<typeof promoteInput>,
) {
  return db().$transaction(async (tx) => {
    const page = await tx.designPage.findUnique({ where: { id: pageId } });
    if (!page || page.kind !== "canvas")
      throw new HttpError(404, "Page not found");
    if (page.revision !== body.revision)
      throw new HttpError(
        409,
        "This page changed elsewhere. Reload to see the latest version.",
      );
    const doc: CanvasContent = canvasSchema.parse(page.content);
    const combo = doc.combinations.find((c) => c.id === body.combinationId);
    if (!combo) throw new HttpError(400, "Unknown combination");
    const created: { id: string; title: string }[] = [];
    for (const c of doc.components) {
      if (!body.componentIds.includes(c.id) || !inLayer(c.layer, "target"))
        continue;
      const o = selectedOption(c, combo);
      if (!o || o.technologyId || o.keepsCurrent) continue;
      const record = await tx.technology.create({
        data: {
          title: o.name,
          vendor: o.vendor,
          category: c.label,
          description: [c.purpose, o.notes].filter(Boolean).join("\n\n"),
          source: `Solution Design: ${page.title}`,
          alternatives: c.options
            .filter((x) => x.id !== o.id)
            .map((x) => x.name)
            .join(", "),
          lifecycle: "candidate",
          ...legacyTechnologyFields("candidate", {}),
          implementationCost:
            (o.oneTimeCost ?? 0) + (o.servicesCost ?? 0) || null,
          annualLicenseCost: o.annualCost,
        },
        select: { id: true, title: true },
      });
      o.technologyId = record.id;
      created.push(record);
      await event(tx, actorId, "Technology", record.id, "design.promote", {
        page: page.title,
        component: c.label,
      });
    }
    const updated = await tx.designPage.update({
      where: { id: pageId },
      data: {
        content: doc as Prisma.InputJsonObject,
        revision: { increment: 1 },
      },
      select: { revision: true },
    });
    return { created, revision: updated.revision, content: doc };
  });
}
