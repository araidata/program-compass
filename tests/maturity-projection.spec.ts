import { test, expect } from "@playwright/test";
import { randomUUID } from "node:crypto";
import { database } from "../scripts/database";

test("initiative editing omits retired maturity configuration and preserves historical mappings", async ({
  page,
}) => {
  test.setTimeout(120000);
  const db = database();
  const run = randomUUID();
  let improvementId = "";
  try {
    const cap = await db.capability.findUniqueOrThrow({
      where: { code: "GV.01" },
    });
    const beforeAssessment = {
      currentLevel: cap.currentLevel,
      targetLevel: cap.targetLevel,
    };
    const work = await db.initiative.create({
      data: {
        title: `Historical mapping ${run}`,
        description: "Original description",
        justification: "",
        outcomes: "Meaningful outcome",
        deferral: "",
        status: "planned",
        investmentState: "proposed",
        currency: "USD",
        expectedMaturity: 5,
        maturityRationale: "Historical rationale",
        capabilities: {
          create: {
            capabilityId: cap.id,
            uplift: 3,
            rationale: "Preserved legacy mapping",
            expectedMaturity: 5,
          },
        },
      },
    });
    improvementId = work.id;
    await page.goto(`/roadmap?mode=list&search=${run}`);
    await page.getByRole("button", { name: work.title, exact: true }).click();
    const overview = page.getByRole("dialog");
    await expect(overview).toContainText("Meaningful outcome");
    await overview
      .getByRole("button", { name: "Edit initiative", exact: true })
      .click();
    const editor = page.getByRole("dialog");
    for (const name of [
      "Maturity ambition",
      "Maturity advancement prerequisites",
      "Maturity advancement rationale (optional)",
    ])
      await expect(editor.getByLabel(name, { exact: true })).toHaveCount(0);
    await editor
      .getByRole("textbox", { name: "Description", exact: true })
      .fill("Refined description");
    await editor
      .getByRole("button", { name: "Save changes", exact: true })
      .click();
    // Saving returns to the overview in the same panel.
    await expect(
      editor.getByRole("heading", { name: "Edit initiative", exact: true }),
    ).toHaveCount(0);
    await page.keyboard.press("Escape");
    await expect(editor).toHaveCount(0);
    const saved = await db.initiative.findUniqueOrThrow({
      where: { id: work.id },
      include: { capabilities: true },
    });
    expect(saved.description).toBe("Refined description");
    expect(saved.expectedMaturity).toBe(5);
    expect(saved.maturityRationale).toBe("Historical rationale");
    expect(saved.capabilities[0].uplift).toBe(3);
    expect(saved.capabilities[0].expectedMaturity).toBe(5);
    const assessed = await db.capability.findUniqueOrThrow({
      where: { id: cap.id },
    });
    expect({
      currentLevel: assessed.currentLevel,
      targetLevel: assessed.targetLevel,
    }).toEqual(beforeAssessment);
  } finally {
    if (improvementId)
      await db.initiative.delete({ where: { id: improvementId } });
    await db.changeEvent.deleteMany({ where: { entityId: improvementId } });
    await db.$disconnect();
  }
});
