import { expect, test } from "@playwright/test";
import { randomUUID } from "node:crypto";
import { database } from "../scripts/database";

test("Domain and Objective execution relationships derive from Initiatives while legacy links and BAU stay preserved", async ({
  page,
  request,
}, info) => {
  test.setTimeout(120000);
  const db = database(),
    run = randomUUID();
  const prefix = `Relationships ${run}`;
  const ids: string[] = [];
  let cycleId = "";
  let teamId = "",
    positionId = "",
    objectiveId = "",
    initiativeId = "";
  const domains = await db.capability.findMany({
    take: 2,
    orderBy: { code: "asc" },
  });
  const before = domains[0];
  const originalEventIds = (
    await db.changeEvent.findMany({
      where: { entityId: before.id },
      select: { id: true },
    })
  ).map((e) => e.id);
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  try {
    const pillar = await db.pillar.findFirstOrThrow();
    teamId = (
      await db.organizationalFunction.create({
        data: { name: prefix, pillarId: pillar.id },
      })
    ).id;
    positionId = (
      await db.position.create({
        data: {
          title: prefix + " Engineer",
          status: "filled",
          fte: 1,
          teamId,
          pillarId: pillar.id,
          productiveHours: 1200,
        },
      })
    ).id;
    const bau = await db.bauWork.create({
      data: { positionId, title: prefix + " BAU", hoursPerYear: 300 },
    });
    ids.push(bau.id);
    await db.capability.update({
      where: { id: before.id },
      data: { ownerPositionId: positionId, accountableFunctionId: teamId },
    });
    objectiveId = (
      await db.businessObjective.create({
        data: {
          title: prefix + " Objective",
          rationale: "",
          ownerId: positionId,
          capabilities: { create: { capabilityId: domains[1].id } },
        },
      })
    ).id;
    initiativeId = (
      await db.initiative.create({
        data: {
          title: prefix + " Initiative",
          description: "",
          justification: "",
          outcomes: "",
          deferral: "",
          effortHours: 999,
          objectives: { connect: { id: objectiveId } },
          capabilities: { create: { capabilityId: before.id, rationale: "" } },
          teamEfforts: {
            create: {
              teamId,
              positionId,
              role: "Engineer",
              hours: 80,
              notes: "",
            },
          },
        },
      })
    ).id;
    const context = (await (await request.get("/api/context")).json()).data;
    const objective = context.objectives.find(
      (o: { id: string }) => o.id === objectiveId,
    );
    expect(objective.capabilityIds).toEqual([before.id]);
    expect(objective.ownerId).toBeNull();
    const { id, revision, ownerId, capabilityIds, ...values } = objective;
    void ownerId;
    void capabilityIds;
    for (const patch of [
      { ownerId: positionId },
      { capabilityIds: [domains[1].id] },
      { teamId },
      { roleId: "role" },
      { positionIds: [positionId] },
    ]) {
      expect(
        (
          await request.patch(`/api/context/${id}`, {
            data: {
              kind: "objective",
              revision,
              values: { ...values, ...patch },
            },
          })
        ).status(),
      ).toBe(400);
    }
    expect(
      (
        await request.patch(`/api/context/${id}`, {
          data: {
            kind: "objective",
            revision,
            values: { ...values, rationale: "Updated narrative" },
          },
        })
      ).status(),
    ).toBe(200);
    for (const patch of [
      { ownerPositionId: positionId },
      { accountableFunctionId: teamId },
      { roleId: "role" },
    ])
      expect(
        (
          await request.patch(`/api/capabilities/${before.id}`, { data: patch })
        ).status(),
      ).toBe(400);
    expect(
      (
        await request.patch(`/api/capabilities/${before.id}`, {
          data: { targetState: before.targetState ?? "Target state" },
        })
      ).status(),
    ).toBe(200);
    const retainedObjective = await db.businessObjective.findUniqueOrThrow({
      where: { id },
      include: { capabilities: true },
    });
    expect(retainedObjective.ownerId).toBe(positionId);
    expect(retainedObjective.capabilities.map((c) => c.capabilityId)).toEqual([
      domains[1].id,
    ]);
    const retainedDomain = await db.capability.findUniqueOrThrow({
      where: { id: before.id },
    });
    expect(retainedDomain.ownerPositionId).toBe(positionId);
    expect(retainedDomain.accountableFunctionId).toBe(teamId);
    expect(
      (
        await db.bauWork.findUniqueOrThrow({ where: { id: bau.id } })
      ).hoursPerYear.toString(),
    ).toBe("300");
    expect(await db.bauWork.count({ where: { positionId } })).toBe(1);
    expect(
      await db.initiativeTeamEffort.count({ where: { initiativeId } }),
    ).toBe(1);
    await page.setViewportSize({ width: 1280, height: 1000 });
    await page.goto(`/objectives?search=${run}`);
    await page
      .getByRole("button", { name: prefix + " Objective", exact: true })
      .click();
    const panel = page.getByRole("dialog");
    await panel.getByText("More detail", { exact: true }).click();
    await expect(panel).toContainText("80 known hours");
    await expect(panel).toContainText(prefix + " Engineer");
    await expect(
      panel.getByRole("link", { name: before.name, exact: true }),
    ).toBeVisible();
    await page.screenshot({
      path: info.outputPath("objective-derived-1280.png"),
      fullPage: true,
      animations: "disabled",
    });
    await panel
      .getByRole("button", { name: "Edit objective", exact: true })
      .click();
    await expect(
      page.getByRole("combobox", { name: "Accountable position", exact: true }),
    ).toHaveCount(0);
    await expect(
      page.getByRole("combobox", { name: "Supporting domains", exact: true }),
    ).toHaveCount(0);
    await page.getByRole("button", { name: "Cancel", exact: true }).click();
    const captured = await request.post("/api/cycles", {
      data: { name: prefix + " captured", notes: null },
    });
    expect(captured.status()).toBe(201);
    cycleId = (await captured.json()).data.id;
    const cycle = await db.planningCycle.findUniqueOrThrow({
      where: { id: cycleId },
    });
    const oldDataset = cycle.dataset as unknown as {
      workforce: { ownership: { positionIds?: string[] }[] };
    };
    for (const domain of oldDataset.workforce.ownership)
      delete domain.positionIds;
    await db.planningCycle.update({
      where: { id: cycleId },
      data: { dataset: oldDataset as never },
    });
    await page.goto(`/capabilities?topic=${before.id}&cycle=${cycleId}`);
    await page
      .getByRole("dialog")
      .locator("summary")
      .filter({ hasText: "Captured record history" })
      .click();
    await expect
      .soft(page.getByRole("dialog").locator("ol li").first())
      .toBeVisible();
    await page.goto(
      `/workforce?view=ownership&cycle=${cycleId}&position=${positionId}`,
    );
    await page
      .getByRole("button", { name: prefix + " Engineer", exact: true })
      .click();
    await page.getByText("Planning evidence", { exact: true }).click();
    await expect.soft(page.getByRole("dialog")).toContainText(before.name);
    await page.goto(`/capabilities?topic=${before.id}`);
    await expect(
      page.getByRole("combobox", { name: "Accountable position", exact: true }),
    ).toHaveCount(0);
    await expect(page.getByRole("dialog")).toContainText(before.name);
    await page
      .getByRole("dialog")
      .locator("summary")
      .filter({ hasText: "Responsibilities and technology" })
      .click();
    await expect(
      page.getByRole("link", { name: "Manage responsibilities", exact: true }),
    ).toHaveAttribute(
      "href",
      new RegExp(`capability=${encodeURIComponent(before.id)}`),
    );
    await expect(page.getByRole("dialog")).toContainText(
      "Contributing teams, positions and roles through initiatives",
    );
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    ).toBe(true);
    expect(errors).toEqual([]);
  } finally {
    if (cycleId) await db.planningCycle.deleteMany({ where: { id: cycleId } });
    if (initiativeId)
      await db.initiative.deleteMany({ where: { id: initiativeId } });
    if (objectiveId)
      await db.businessObjective.deleteMany({ where: { id: objectiveId } });
    await db.capability.update({
      where: { id: before.id },
      data: {
        ownerPositionId: before.ownerPositionId,
        accountableFunctionId: before.accountableFunctionId,
        targetState: before.targetState,
      },
    });
    if (ids.length) await db.bauWork.deleteMany({ where: { id: { in: ids } } });
    if (positionId) await db.position.deleteMany({ where: { id: positionId } });
    if (teamId)
      await db.organizationalFunction.deleteMany({ where: { id: teamId } });
    await db.changeEvent.deleteMany({
      where: {
        entityId: {
          in: [
            before.id,
            objectiveId,
            initiativeId,
            positionId,
            teamId,
            cycleId,
          ],
        },
        id: { notIn: originalEventIds },
      },
    });
    await db.$disconnect();
  }
});
