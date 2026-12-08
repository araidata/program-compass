import { test, expect } from "@playwright/test";
import { randomUUID } from "node:crypto";
import { database } from "../scripts/database";

test("manual capability assessments persist independently of completed improvements", async ({
  page,
  request,
}, info) => {
  test.setTimeout(120000);
  const db = database();
  const run = randomUUID();
  let capabilityId = "",
    improvementId = "";
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  try {
    const cap = await db.capability.create({
      data: {
        code: `TEST.${run}`,
        catalogue: "synthetic-test",
        groupCode: "GV",
        name: `Manual assessment ${run}`,
        currentLevel: 1,
        targetLevel: 4,
      },
    });
    capabilityId = cap.id;
    const work = await db.initiative.create({
      data: {
        title: `Completed improvement ${run}`,
        description: "Manual assessment remains authoritative",
        justification: "",
        outcomes: "Operational capability",
        deferral: "",
        status: "completed",
        investmentState: "approved",
        currency: "USD",
        expectedMaturity: 6,
        maturityRationale: "Historical preserved evidence",
        capabilities: {
          create: {
            capabilityId: cap.id,
            uplift: 4,
            rationale: "Historical evidence",
          },
        },
      },
    });
    improvementId = work.id;
    await page.setViewportSize({ width: 1280, height: 1000 });
    await page.goto(`/capabilities?topic=${cap.id}`);
    const dialog = page.getByRole("dialog");
    await dialog
      .getByRole("radiogroup", { name: "Current maturity", exact: true })
      .getByRole("radio", { name: "2 Developing", exact: true })
      .click();
    await expect(page.getByText("All changes saved")).toBeVisible();
    await page.reload();
    await expect(
      dialog
        .getByRole("radiogroup", { name: "Current maturity", exact: true })
        .getByRole("radio", { name: "2 Developing", exact: true }),
    ).toHaveAttribute("aria-checked", "true");
    await dialog.getByRole("tab", { name: /^Improvements/ }).click();
    await expect(
      page.getByLabel("Maturity planning scenario", { exact: true }),
    ).toHaveCount(0);
    const response = await request.get("/api/reports");
    expect(response.ok()).toBe(true);
    expect((await response.json()).data.maturity).toBeUndefined();
    await page.goto("/reports?pack=strategic&preset=five");
    await expect(
      page.locator("#strategic-capability-assessments"),
    ).toContainText(cap.name);
    await expect(page.locator("#strategic-forecast")).toHaveCount(0);
    await page.screenshot({
      path: info.outputPath("manual-assessments-1280.png"),
      fullPage: true,
    });
    const saved = await db.capability.findUniqueOrThrow({
      where: { id: cap.id },
    });
    expect(saved.currentLevel).toBe(2);
    expect(saved.targetLevel).toBe(4);
    expect(
      (await db.initiative.findUniqueOrThrow({ where: { id: work.id } }))
        .expectedMaturity,
    ).toBe(6);
    expect(errors).toEqual([]);
  } finally {
    if (improvementId)
      await db.initiative.delete({ where: { id: improvementId } });
    if (capabilityId)
      await db.capability.delete({ where: { id: capabilityId } });
    await db.changeEvent.deleteMany({
      where: { entityId: { in: [capabilityId, improvementId] } },
    });
    await db.$disconnect();
  }
});
