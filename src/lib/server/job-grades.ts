import "server-only";
import { z } from "zod";
import { jobGradeInput, positionCompensation } from "@/lib/domain/compensation";
import { db } from "./db";
import { HttpError } from "./errors";

export const scheduleInput = z
  .object({
    grades: z
      .array(jobGradeInput.extend({ revision: z.string().nullable() }))
      .max(1000),
    removed: z
      .array(
        z
          .object({ code: jobGradeInput.shape.code, revision: z.string() })
          .strict(),
      )
      .max(1000),
  })
  .strict()
  .superRefine((v, ctx) => {
    const codes = [...v.grades, ...v.removed].map((g) => g.code);
    if (new Set(codes).size !== codes.length)
      ctx.addIssue({
        code: "custom",
        message: "Job grade codes must be unique",
      });
  });

export async function saveJobGrades(
  actorId: string | null,
  input: z.infer<typeof scheduleInput>,
) {
  return db().$transaction(
    async (tx) => {
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(731245, 1)`;
      let affectedPositions = 0;
      for (const row of [...input.grades, ...input.removed]) {
        const before = await tx.jobGrade.findUnique({
          where: { code: row.code },
        });
        if ((before?.updatedAt.toISOString() ?? null) !== row.revision)
          throw new HttpError(
            409,
            "Job grades changed. Reload before saving; entered values are retained.",
          );
      }
      for (const row of input.removed) {
        if (await tx.position.count({ where: { jobGradeCode: row.code } }))
          throw new HttpError(
            409,
            "Cannot delete a job grade used by a position",
          );
        const before = await tx.jobGrade.delete({ where: { code: row.code } });
        await tx.changeEvent.create({
          data: {
            actorId,
            entityType: "JobGrade",
            entityId: row.code,
            action: "jobGrade.deleted",
            details: { before: JSON.parse(JSON.stringify(before)) },
          },
        });
      }
      for (const { revision, ...row } of input.grades) {
        const before = await tx.jobGrade.findUnique({
          where: { code: row.code },
        });
        if (
          before &&
          Number(before.annualSalary) === row.annualSalary &&
          before.sortOrder === row.sortOrder
        )
          continue;
        const updatedAt = new Date(
          Math.max(Date.now(), (before?.updatedAt.getTime() ?? 0) + 1),
        );
        const saved = await tx.jobGrade.upsert({
          where: { code: row.code },
          create: { ...row, updatedAt },
          update: {
            annualSalary: row.annualSalary,
            sortOrder: row.sortOrder,
            updatedAt,
          },
        });
        const positions = await tx.position.findMany({
          where: { jobGradeCode: row.code },
        });
        for (const p of positions) {
          const annualCost = positionCompensation(
            row.annualSalary,
            p.fte.toString(),
          ).annualCost;
          const after = await tx.position.update({
            where: { id: p.id },
            data: {
              annualSalary: row.annualSalary,
              annualCost,
              benefitsRate: null,
              currency: "USD",
              updatedAt: new Date(
                Math.max(Date.now(), p.updatedAt.getTime() + 1),
              ),
            },
          });
          await tx.changeEvent.create({
            data: {
              actorId,
              entityType: "Position",
              entityId: p.id,
              action: "position.compensation.updated",
              details: {
                before: {
                  annualSalary: p.annualSalary?.toString() ?? null,
                  annualCost: p.annualCost?.toString() ?? null,
                },
                after: {
                  jobGradeCode: row.code,
                  annualSalary: after.annualSalary?.toString() ?? null,
                  annualCost,
                },
              },
            },
          });
        }
        affectedPositions += positions.length;
        await tx.changeEvent.create({
          data: {
            actorId,
            entityType: "JobGrade",
            entityId: row.code,
            action: `jobGrade.${revision ? "updated" : "created"}`,
            details: {
              before: before ? JSON.parse(JSON.stringify(before)) : null,
              after: JSON.parse(JSON.stringify(saved)),
              affectedPositions: positions.length,
            },
          },
        });
      }
      return { affectedPositions };
    },
    { timeout: 30000 },
  );
}
