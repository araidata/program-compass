import { expect, test } from "@playwright/test";
import { randomUUID } from "node:crypto";
import { database } from "../scripts/database";

test("revised assessment distinguishes zero, persists independent dimensions and records deficiencies", async ({
  page,
  request,
}, testInfo) => {
  test.setTimeout(120000);
  const client = database();
  const run = randomUUID();
  let id = "";
  let objectiveId = "";
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  try {
    expect(
      await client.capability.count({
        where: { catalogue: "strategic-44-2026-12", archived: false },
      }),
    ).toBe(44);
    const pillar = await client.pillar.findUniqueOrThrow({
      where: { key: "sae" },
    });
    const c = await client.capability.create({
      data: {
        code: `TEST.${run}`,
        catalogue: "synthetic-test",
        groupCode: "PR",
        name: `Synthetic assessment ${run}`,
        description: "Synthetic strategic planning fixture.",
        pillars: { create: { pillarId: pillar.id } },
      },
    });
    id = c.id;
    const objective = await client.businessObjective.create({
      data: {
        title: `Synthetic objective ${run}`,
        rationale: "",
        priority: 3,
      },
    });
    objectiveId = objective.id;
    await page.setViewportSize({ width: 1280, height: 1000 });
    await page.goto(`/capabilities?topic=${id}`);
    const panel = page.getByRole("dialog");
    await expect(panel).toBeVisible();
    await expect(panel.getByText("Operational KPIs")).toHaveCount(0);
    const current = panel.getByRole("radiogroup", {
      name: "Current maturity",
      exact: true,
    });
    await current
      .getByRole("radio", { name: "0 Nonexistent", exact: true })
      .click();
    await expect(page.getByText("All changes saved")).toBeVisible({
      timeout: 30000,
    });
    await panel
      .getByRole("radiogroup", { name: "Target maturity", exact: true })
      .getByRole("radio", { name: "3 Defined", exact: true })
      .click();
    await expect(page.getByText("All changes saved")).toBeVisible({
      timeout: 30000,
    });
    await expect(panel.getByText("+3", { exact: true })).toBeVisible();
    await panel
      .getByRole("combobox", { name: "Coverage", exact: true })
      .selectOption("Complete");
    await panel
      .getByRole("combobox", { name: "Current Risk Exposure", exact: true })
      .selectOption("Moderate");
    await panel
      .getByRole("combobox", { name: "Planning Priority", exact: true })
      .selectOption("High");
    await panel
      .getByRole("combobox", { name: "Planning Decision", exact: true })
      .selectOption("Defer");
    await panel
      .getByRole("combobox", { name: "Functional owner", exact: true })
      .selectOption("Shared ownership");
    await panel
      .getByRole("region", { name: "Strategic assessment" })
      .getByRole("combobox", { name: "Accountable team", exact: true })
      .selectOption("SA&E");
    await panel
      .getByRole("combobox", { name: "Operational owner", exact: true })
      .selectOption("Security Engineering");
    await panel
      .getByRole("textbox", { name: "Business Rationale", exact: true })
      .fill("Protect architecture capacity before investment sequencing.");
    await panel
      .getByRole("textbox", { name: "Business Rationale", exact: true })
      .blur();
    await expect(page.getByText("All changes saved")).toBeVisible({
      timeout: 30000,
    });
    // The detail panel opens wide enough to edit at 1280 px.
    expect(
      await panel.evaluate((el) => el.getBoundingClientRect().width),
    ).toBeGreaterThan(1000);
    await expect(
      panel.getByRole("region", { name: "Optional component assessments" }),
    ).toHaveCount(0);
    const deficiencies = panel.getByRole("region", { name: "Deficiencies" });
    await deficiencies
      .getByRole("button", { name: "Add deficiency", exact: true })
      .click();
    // A new deficiency opens with its name ready to edit.
    const name = deficiencies.getByRole("textbox", {
      name: "Deficiency name",
      exact: true,
    });
    await name.fill("Draft name", { timeout: 30000 });
    await name.press("Enter");
    await expect(
      deficiencies.getByText("Draft name · Open", { exact: true }),
    ).toBeVisible({ timeout: 30000 });
    await expect(name).toHaveCount(0);
    // The pencil renames it later; Escape cancels without saving.
    await deficiencies
      .getByRole("button", { name: "Rename Draft name", exact: true })
      .click();
    await name.fill("Discarded");
    await name.press("Escape");
    await expect(
      deficiencies.getByText("Draft name · Open", { exact: true }),
    ).toBeVisible();
    await deficiencies
      .getByRole("button", { name: "Rename Draft name", exact: true })
      .click();
    await name.fill("Planning scope needs review");
    await name.press("Enter");
    await expect(
      deficiencies.getByText("Planning scope needs review · Open", {
        exact: true,
      }),
    ).toBeVisible({ timeout: 30000 });
    await deficiencies
      .getByRole("combobox", {
        name: "Status for Planning scope needs review",
        exact: true,
      })
      .selectOption("in-progress");
    await expect(
      deficiencies.getByRole("combobox", {
        name: "Status for Planning scope needs review",
        exact: true,
      }),
    ).toHaveValue("in-progress", { timeout: 30000 });
    await deficiencies
      .getByRole("combobox", {
        name: "Addressed by objectives for Planning scope needs review",
        exact: true,
      })
      .selectOption(objectiveId);
    await expect(
      deficiencies.getByRole("button", {
        name: `Remove Synthetic objective ${run} from Planning scope needs review`,
      }),
    ).toBeVisible({ timeout: 30000 });
    await page.reload();
    await expect(
      panel.getByRole("combobox", { name: "Planning Priority", exact: true }),
    ).toHaveValue("High");
    await expect(
      panel.getByRole("combobox", { name: "Coverage", exact: true }),
    ).toHaveValue("Complete");
    await panel
      .getByRole("region", { name: "Deficiencies" })
      .getByRole("button", {
        name: "Planning scope needs review · In progress",
        exact: true,
      })
      .click();
    await expect(
      panel.getByRole("region", { name: "Deficiencies" }).getByRole("button", {
        name: `Remove Synthetic objective ${run} from Planning scope needs review`,
      }),
    ).toBeVisible();
    const saved = await client.capability.findUniqueOrThrow({ where: { id } });
    expect(saved.currentLevel).toBe(0);
    expect(saved.targetLevel).toBe(3);
    expect(saved.riskExposure).toBe("Moderate");
    expect(saved.planningDecision).toBe("Defer");
    expect(saved.primaryFunction).toBe("SA&E");
    const issue = await client.planningIssue.findFirstOrThrow({
      where: { capabilities: { some: { id } } },
      include: { objectives: { select: { id: true } } },
    });
    expect(issue.title).toBe("Planning scope needs review");
    expect(issue.status).toBe("in-progress");
    expect(issue.objectives.map((o) => o.id)).toEqual([objectiveId]);
    await current
      .getByRole("radio", { name: "0 Nonexistent", exact: true })
      .focus();
    await page.keyboard.press("Delete");
    await expect(page.getByText("All changes saved")).toBeVisible({
      timeout: 30000,
    });
    expect(
      (await client.capability.findUniqueOrThrow({ where: { id } }))
        .currentLevel,
    ).toBeNull();
    await current
      .getByRole("radio", { name: "Not Assessed", exact: true })
      .focus();
    await page.keyboard.press("0");
    await expect(page.getByText("All changes saved")).toBeVisible({
      timeout: 30000,
    });
    await expect(
      current.getByRole("radio", { name: "0 Nonexistent", exact: true }),
    ).toHaveAttribute("aria-checked", "true");
    await page.screenshot({
      path: testInfo.outputPath("capability-detail-1280.png"),
    });
    await panel
      .getByRole("region", { name: "Deficiencies" })
      .scrollIntoViewIfNeeded();
    await page.screenshot({
      path: testInfo.outputPath("capability-deficiencies-1280.png"),
    });
    await page.goto("/capabilities");
    await page
      .getByRole("combobox", {
        name: `Target maturity for ${c.name}`,
        exact: true,
      })
      .selectOption("0");
    await expect(page.getByText("All changes saved")).toBeVisible({
      timeout: 30000,
    });
    expect(
      (await client.capability.findUniqueOrThrow({ where: { id } }))
        .targetLevel,
    ).toBe(0);
    await expect(
      page.getByRole("columnheader", { name: "Coverage", exact: true }),
    ).toBeVisible();
    await expect(page.getByRole("columnheader", { name: /KPI/ })).toHaveCount(
      0,
    );
    await expect(
      page.getByRole("tab", { name: "KPI performance" }),
    ).toHaveCount(0);
    await page.screenshot({
      path: testInfo.outputPath("capability-table-1280.png"),
    });
    expect(
      await page
        .getByRole("columnheader", {
          name: "Accountable · review",
          exact: true,
        })
        .evaluate((el) => {
          const table = el.closest("table")!;
          return (
            el.getBoundingClientRect().right <=
            table.parentElement!.getBoundingClientRect().right + 1
          );
        }),
    ).toBe(true);
    await page.setViewportSize({ width: 1440, height: 1000 });
    await page.screenshot({
      path: testInfo.outputPath("capability-table-1440.png"),
    });
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    ).toBe(true);
    const reports = await request.get("/api/reports?pack=management");
    expect(reports.status()).toBe(200);
    expect(errors).toEqual([]);
  } finally {
    if (id) {
      const issues = await client.planningIssue.findMany({
        where: { capabilities: { some: { id } } },
        select: { id: true },
      });
      await client.changeEvent.deleteMany({
        where: {
          OR: [
            { entityType: "Capability", entityId: id },
            {
              entityType: "planningIssue",
              entityId: { in: issues.map((v) => v.id) },
            },
          ],
        },
      });
      await client.planningIssue.deleteMany({
        where: { id: { in: issues.map((v) => v.id) } },
      });
      await client.capability.delete({ where: { id } });
    }
    if (objectiveId)
      await client.businessObjective.delete({ where: { id: objectiveId } });
    await client.$disconnect();
  }
});
