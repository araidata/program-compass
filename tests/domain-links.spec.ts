import { expect, test } from "@playwright/test";
import { randomUUID } from "node:crypto";
import { database } from "../scripts/database";

// Objective–Domain links are edited from either side through Initiatives and
// deficiencies; nothing else stores them.
test("objective and domain editors add and remove domain links both ways", async ({
  request,
}) => {
  const db = database(),
    run = randomUUID();
  const origin = { Origin: test.info().project.use.baseURL! };
  const [first, second] = await db.capability.findMany({
    orderBy: { code: "asc" },
    take: 2,
  });
  const objective = await db.businessObjective.create({
    data: { title: `Links ${run}`, rationale: "" },
  });
  const other = await db.businessObjective.create({
    data: { title: `Links other ${run}`, rationale: "" },
  });
  const initiative = await db.initiative.create({
    data: {
      title: `Links work ${run}`,
      description: "",
      justification: "why",
      outcomes: "",
      deferral: "",
      status: "planned",
      objectives: { connect: [{ id: objective.id }] },
    },
  });
  const deficiency = await db.planningIssue.create({
    data: {
      title: `Links gap ${run}`,
      description: "",
      source: "",
      consequence: "",
      openedDate: new Date("2027-01-01"),
      capabilities: { connect: [{ id: second.id }] },
    },
  });
  try {
    // Objective editor: associate the first domain and support the second.
    const saved = await request.patch(`/api/context/${objective.id}`, {
      headers: origin,
      data: {
        kind: "objective",
        revision: objective.updatedAt.toISOString(),
        values: {
          title: objective.title,
          rationale: "",
          desiredOutcome: "",
          completionStatement: "",
          responsibleTeamId: null,
          targetPeriod: null,
          lifecycleStatus: "not-started",
          outcomeConfirmation: "",
          priority: null,
          active: true,
          deficiencyIds: [],
          initiativeIds: [initiative.id],
        },
        initiativeDomains: [
          { initiativeId: initiative.id, capabilityId: first.id, linked: true },
        ],
        objectiveDeficiencies: [{ deficiencyId: deficiency.id, linked: true }],
      },
    });
    expect(saved.ok(), await saved.text()).toBeTruthy();
    const context = await (await request.get("/api/context")).json();
    const view = context.data.objectives.find(
      (o: { id: string }) => o.id === objective.id,
    );
    expect(view.capabilityIds).toEqual([first.id]);
    expect(view.deficiencyIds).toEqual([deficiency.id]);
    const link = await db.initiativeCapability.findUniqueOrThrow({
      where: {
        initiativeId_capabilityId: {
          initiativeId: initiative.id,
          capabilityId: first.id,
        },
      },
    });
    expect(link.rationale).toBe("why");

    // Domain editor: add the other objective through its initiative, then
    // remove this objective from both domains.
    await db.initiative.update({
      where: { id: initiative.id },
      data: { objectives: { connect: [{ id: other.id }] } },
    });
    const removed = await request.post("/api/domain-links", {
      headers: origin,
      data: {
        initiativeDomains: [
          {
            initiativeId: initiative.id,
            capabilityId: first.id,
            linked: false,
          },
        ],
        objectiveDeficiencies: [
          {
            objectiveId: objective.id,
            deficiencyId: deficiency.id,
            linked: false,
          },
        ],
      },
    });
    expect(removed.ok(), await removed.text()).toBeTruthy();
    expect(
      await db.initiativeCapability.count({
        where: { initiativeId: initiative.id },
      }),
    ).toBe(0);
    expect(
      await db.planningIssue.count({
        where: { id: deficiency.id, objectives: { some: {} } },
      }),
    ).toBe(0);
    expect(
      await db.changeEvent.count({
        where: {
          entityId: initiative.id,
          action: "initiative.domains.updated",
        },
      }),
    ).toBe(2);

    const missing = await request.post("/api/domain-links", {
      headers: origin,
      data: {
        initiativeDomains: [
          {
            initiativeId: initiative.id,
            capabilityId: randomUUID(),
            linked: true,
          },
        ],
      },
    });
    expect(missing.status()).toBe(400);
  } finally {
    await db.changeEvent.deleteMany({
      where: { entityId: { in: [initiative.id, objective.id, other.id] } },
    });
    await db.initiative.delete({ where: { id: initiative.id } });
    await db.planningIssue.delete({ where: { id: deficiency.id } });
    await db.businessObjective.deleteMany({
      where: { id: { in: [objective.id, other.id] } },
    });
    await db.$disconnect();
  }
});
