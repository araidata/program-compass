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
    const team = await client.organizationalFunction.findFirstOrThrow({
      where: { pillarId: pillar.id },
    });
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
      .getByRole("combobox", { name: "Responsible team", exact: true })
      .selectOption(team.id);
    await panel
      .getByRole("combobox", { name: "Operational owner", exact: true })
      .selectOption("Security Engineering");
    await panel
      .getByRole("combobox", { name: "Desired target period", exact: true })
      .selectOption("FY2029");
    // Less frequent fields stay available behind a disclosure.
    await panel.locator("summary", { hasText: "More details" }).click();
    await panel
      .getByRole("combobox", { name: "Planning Decision", exact: true })
      .selectOption("Defer");
    const currentState = panel.getByRole("textbox", {
      name: "Current state",
      exact: true,
    });
    await currentState.fill(
      "Protect architecture capacity before investment sequencing.",
    );
    await currentState.blur();
    await expect(page.getByText("All changes saved")).toBeVisible({
      timeout: 30000,
    });
    // The detail panel opens wide enough to edit at 1280 px.
    expect(
      await panel.evaluate((el) => el.getBoundingClientRect().width),
    ).toBeGreaterThan(1000);

    // Deficiencies tab: quick-add, inline rename (Escape cancels), risk, status.
    await panel.getByRole("tab", { name: /^Deficiencies/ }).click();
    const deficiencies = panel.getByRole("region", { name: "Deficiencies" });
    const add = deficiencies.getByRole("textbox", {
      name: "New deficiency",
      exact: true,
    });
    await add.fill("Draft name");
    await add.press("Enter");
    const draftName = deficiencies.getByRole("textbox", {
      name: "Name of Draft name",
      exact: true,
    });
    await expect(draftName).toHaveValue("Draft name", { timeout: 30000 });
    await draftName.fill("Discarded");
    await draftName.press("Escape");
    await expect(draftName).toHaveValue("Draft name");
    await draftName.fill("Planning scope needs review");
    await draftName.press("Enter");
    const defName = "Planning scope needs review";
    await expect(
      deficiencies.getByRole("combobox", {
        name: `Status for ${defName}`,
        exact: true,
      }),
    ).toBeVisible({ timeout: 30000 });
    await deficiencies
      .getByRole("combobox", { name: `Risk for ${defName}`, exact: true })
      .selectOption("High");
    await deficiencies
      .getByRole("combobox", { name: `Status for ${defName}`, exact: true })
      .selectOption("in-progress");
    await expect(page.getByText("All changes saved")).toBeVisible({
      timeout: 30000,
    });
    await expect(panel.getByRole("tab", { name: /^Deficiencies/ })).toHaveText(
      /1/,
    );

    // Creating an improvement from the deficiency links it and opens it.
    await deficiencies
      .getByRole("button", {
        name: `Create an improvement for ${defName}`,
        exact: true,
      })
      .click();
    const improvements = panel.getByRole("region", { name: "Improvements" });
    await expect(improvements).toBeVisible({ timeout: 30000 });
    const hours = improvements.getByRole("textbox", {
      name: `Estimated hours for ${defName}`,
      exact: true,
    });
    await expect(hours).toBeVisible({ timeout: 30000 });
    await hours.fill("120");
    await hours.press("Enter");
    await expect(page.getByText("All changes saved")).toBeVisible({
      timeout: 30000,
    });
    // The selected tab stays selected after reload-free navigation and the
    // summary reflects the estimate.
    await expect(panel.getByText(/120 h/).first()).toBeVisible();

    await page.reload();
    await expect(
      panel.getByRole("combobox", { name: "Planning Priority", exact: true }),
    ).toHaveValue("High");
    await expect(
      panel.getByRole("combobox", { name: "Coverage", exact: true }),
    ).toHaveValue("Complete");
    const saved = await client.capability.findUniqueOrThrow({ where: { id } });
    expect(saved.currentLevel).toBe(0);
    expect(saved.targetLevel).toBe(3);
    expect(saved.riskExposure).toBe("Moderate");
    expect(saved.planningDecision).toBe("Defer");
    expect(saved.accountableFunctionId).toBe(team.id);
    expect(saved.targetPeriod).toBe("FY2029");
    expect(saved.rationale).toBe(
      "Protect architecture capacity before investment sequencing.",
    );
    const issue = await client.planningIssue.findFirstOrThrow({
      where: { capabilities: { some: { id } } },
      include: { initiatives: { select: { id: true } } },
    });
    expect(issue.title).toBe(defName);
    expect(issue.status).toBe("in-progress");
    expect(issue.risk).toBe("High");
    const improvement = await client.initiative.findFirstOrThrow({
      where: { capabilities: { some: { capabilityId: id } } },
    });
    expect(issue.initiatives.map((o) => o.id)).toEqual([improvement.id]);
    expect(improvement.teamId).toBe(team.id);
    expect(improvement.targetPeriod).toBe("FY2029");
    expect(Number(improvement.effortHours)).toBe(120);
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
    await panel.getByRole("tab", { name: /^Deficiencies/ }).click();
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
      await client.initiative.deleteMany({
        where: { capabilities: { some: { capabilityId: id } } },
      });
      await client.capability.delete({ where: { id } });
    }
    await client.$disconnect();
  }
});
