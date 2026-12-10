import { test, expect } from "@playwright/test";
import { newPlanningValues } from "../src/lib/domain/planning-defaults";
import { defaultMethodValues } from "../src/lib/domain/methods";
import { database } from "../scripts/database";

test("ordinary initiative edits preserve retired maturity mappings, labor and assessment history", async ({
  page,
  request,
}, info) => {
  test.setTimeout(180000);
  page.setDefaultTimeout(10000);
  const source = (await (await request.get("/api/planning")).json()).data;
  const caps = source.options.capabilities.slice(0, 2);
  const team = (source.options.teams ?? source.options.functions)[0];
  expect(caps).toHaveLength(2);
  expect(team).toBeTruthy();
  const title = `Synthetic integrity ${Date.now()}`;
  const editedTitle = `${title} refined`;
  const narrative =
    "Validated implementation approach and delivery responsibilities.";
  const response = await request.post("/api/planning", {
    data: {
      kind: "initiative",
      values: {
        ...newPlanningValues("initiative", defaultMethodValues, "2027-01-01"),
        title,
        effortHours: 100,
        capabilityIds: caps.map((c: { id: string }) => c.id),
        expectedMaturity: 6,
        capabilityOutcomes: caps.map((c: { id: string }, index: number) => ({
          capabilityId: c.id,
          expectedMaturity: index + 3,
          rationale: `Historical outcome evidence ${index + 1}`,
        })),
      },
      teamEfforts: [
        {
          teamId: team.id,
          positionId: null,
          hours: 100,
          role: "Delivery",
          startDate: null,
          endDate: null,
          notes: "Preserved implementation estimate",
        },
      ],
    },
  });
  expect(response.ok()).toBeTruthy();
  const saved = (await response.json()).data;
  const db = database();
  const capIds = caps.map((c: { id: string }) => c.id);
  const assessmentState = () =>
    db.capability.findMany({
      where: { id: { in: capIds } },
      select: {
        id: true,
        currentLevel: true,
        targetLevel: true,
        updatedAt: true,
      },
      orderBy: { id: "asc" },
    });
  const capturedState = () =>
    db.capabilitySnapshot.findMany({
      where: { capabilityId: { in: capIds } },
      orderBy: [{ cycleId: "asc" }, { capabilityId: "asc" }],
    });
  const laborState = () =>
    db.initiativeTeamEffort.findMany({
      where: { initiativeId: saved.id },
      select: {
        teamId: true,
        pillarId: true,
        positionId: true,
        hours: true,
        role: true,
        startDate: true,
        endDate: true,
        notes: true,
      },
    });
  const mappingState = () =>
    db.initiativeCapability.findMany({
      where: { initiativeId: saved.id },
      orderBy: { capabilityId: "asc" },
    });
  try {
    const [assessments, captures, labor, mappings, history] = await Promise.all(
      [
        assessmentState(),
        capturedState(),
        laborState(),
        mappingState(),
        db.changeEvent.findMany({
          where: { entityId: saved.id },
          orderBy: { id: "asc" },
        }),
      ],
    );
    expect(history.length).toBeGreaterThan(0);
    await page.setViewportSize({ width: 1280, height: 1000 });
    await page.goto(`/roadmap?search=${encodeURIComponent(title)}`);
    await page.getByRole("tab", { name: "List", exact: true }).click();
    await page.getByRole("button", { name: title, exact: true }).click();
    const dialog = page.getByRole("dialog");
    await expect(
      dialog.getByRole("heading", { name: title, exact: true }),
    ).toBeVisible();
    await expect(dialog.getByRole("textbox")).toHaveCount(0);
    await dialog
      .getByRole("button", { name: "Edit initiative", exact: true })
      .click();
    await expect(
      dialog.getByRole("heading", { name: "Edit initiative", exact: true }),
    ).toBeVisible();
    await expect(
      dialog.getByLabel(
        /expected maturity|outcome evidence|maturity ambition|maturity prerequisite/i,
      ),
    ).toHaveCount(0);
    await dialog
      .getByRole("textbox", { name: "Title", exact: true })
      .fill(editedTitle);
    await dialog
      .getByRole("textbox", { name: "Expected outcomes", exact: true })
      .fill(narrative);
    await dialog
      .getByRole("button", { name: "Save changes", exact: true })
      .click();
    // Saving returns to the overview in the same panel.
    await expect(
      dialog.getByRole("heading", { name: "Edit initiative", exact: true }),
    ).toHaveCount(0);
    await page.keyboard.press("Escape");
    await expect(dialog).toHaveCount(0);
    await page.goto(
      `/roadmap?search=${encodeURIComponent(editedTitle)}&mode=list`,
    );
    await page.getByRole("button", { name: editedTitle, exact: true }).click();
    await expect(dialog.getByText(narrative, { exact: true })).toBeVisible();
    await expect(dialog.getByRole("textbox")).toHaveCount(0);
    await dialog
      .getByRole("button", { name: "Edit initiative", exact: true })
      .click();
    await expect(
      dialog.getByRole("textbox", { name: "Title", exact: true }),
    ).toHaveValue(editedTitle);
    await expect(
      dialog.getByRole("textbox", { name: "Expected outcomes", exact: true }),
    ).toHaveValue(narrative);
    await expect(
      dialog.getByLabel(
        /expected maturity|outcome evidence|maturity ambition|maturity prerequisite/i,
      ),
    ).toHaveCount(0);
    await page.screenshot({
      path: info.outputPath("simplified-improvement-editor-1280.png"),
      fullPage: false,
    });
    const record = await db.initiative.findUniqueOrThrow({
      where: { id: saved.id },
    });
    expect(record.title).toBe(editedTitle);
    expect(record.outcomes).toBe(narrative);
    expect(Number(record.effortHours)).toBe(100);
    expect(record.expectedMaturity).toBe(6);
    const [
      afterAssessments,
      afterCaptures,
      afterLabor,
      afterMappings,
      afterHistory,
    ] = await Promise.all([
      assessmentState(),
      capturedState(),
      laborState(),
      mappingState(),
      db.changeEvent.findMany({
        where: { entityId: saved.id },
        orderBy: { id: "asc" },
      }),
    ]);
    expect(afterAssessments).toEqual(assessments);
    expect(afterCaptures).toEqual(captures);
    expect(afterLabor).toEqual(labor);
    expect(afterMappings).toEqual(mappings);
    expect(afterHistory.length).toBeGreaterThan(history.length);
    for (const event of history)
      expect(afterHistory.find((e) => e.id === event.id)).toEqual(event);
  } finally {
    await db.initiativeCapability.deleteMany({
      where: { initiativeId: saved.id },
    });
    await db.initiative.delete({ where: { id: saved.id } });
    await db.$disconnect();
  }
});
