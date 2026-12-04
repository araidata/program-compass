import { api, input, json } from "@/lib/server/api";
import { db } from "@/lib/server/db";
import { HttpError } from "@/lib/server/access";
import { cycleInput } from "@/lib/domain/workforce";
export async function GET(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  return api(request, "read", async () => {
    const cycle = await db().planningCycle.findUnique({
      where: { id: (await params).id },
      include: { snapshots: true },
    });
    if (!cycle) throw new HttpError(404, "Cycle not found");
    return json(cycle);
  });
}
/** Rename a captured cycle or change its notes; the captured data is untouched. */
export async function PATCH(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  return api(request, "write", async (user) => {
    const id = (await params).id;
    const values = await input(request, cycleInput);
    return json(
      await db().$transaction(async (tx) => {
        const before = await tx.planningCycle.findUnique({
          where: { id },
          omit: { dataset: true, summary: true },
        });
        if (!before) throw new HttpError(404, "Cycle not found");
        await tx.planningCycle.update({ where: { id }, data: values });
        await tx.changeEvent.create({
          data: {
            actorId: user.id,
            entityType: "PlanningCycle",
            entityId: id,
            action: "cycle.renamed",
            details: { before: before.name, after: values.name },
          },
        });
        return { id };
      }),
    );
  });
}
/** Delete a captured cycle and its snapshots. Live records are unaffected. */
export async function DELETE(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  return api(request, "write", async (user) => {
    const id = (await params).id;
    return json(
      await db().$transaction(async (tx) => {
        const before = await tx.planningCycle.findUnique({
          where: { id },
          omit: { dataset: true, summary: true },
        });
        if (!before) throw new HttpError(404, "Cycle not found");
        await tx.planningCycle.delete({ where: { id } });
        await tx.changeEvent.create({
          data: {
            actorId: user.id,
            entityType: "PlanningCycle",
            entityId: id,
            action: "cycle.deleted",
            details: { name: before.name, asOf: before.asOf.toISOString() },
          },
        });
        return { id };
      }),
    );
  });
}
