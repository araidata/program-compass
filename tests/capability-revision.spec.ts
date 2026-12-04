import { expect, test } from "@playwright/test";
import { randomUUID } from "node:crypto";
import { database } from "../scripts/database";

test("revised assessment distinguishes zero, persists independent dimensions and edits optional components", async ({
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
        components: [
          {
            id: "first",
            name: "First component",
            description: null,
            status: "Not Assessed",
            notes: null,
          },
          {
            id: "second",
            name: "Second component",
            description: null,
            status: "Not Assessed",
            notes: null,
          },
        ],
      },
    });
    id = c.id;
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
      .getByRole("combobox", { name: "Primary accountable function" })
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
    await panel
      .getByText("First component · Not Assessed", { exact: true })
      .click();
    await panel
      .getByRole("combobox", {
        name: "Status for First component",
        exact: true,
      })
      .selectOption("Needs Improvement");
    await panel
      .getByRole("textbox", {
        name: "Deficiency or assessment notes (optional)",
        exact: true,
      })
      .fill("Planning scope needs review.");
    await panel
      .getByRole("textbox", {
        name: "Deficiency or assessment notes (optional)",
        exact: true,
      })
      .blur();
    await expect(page.getByText("All changes saved")).toBeVisible({
      timeout: 30000,
    });
    await panel
      .getByRole("button", { name: "Move First component down", exact: true })
      .click();
    await expect(page.getByText("All changes saved")).toBeVisible({
      timeout: 30000,
    });
    await panel
      .getByRole("button", { name: "Add component", exact: true })
      .click();
    await expect(page.getByText("All changes saved")).toBeVisible({
      timeout: 30000,
    });
    await panel
      .getByText("New component · Not Assessed", { exact: true })
      .click();
    await panel
      .getByRole("button", { name: "Remove New component", exact: true })
      .click();
    await expect(page.getByText("All changes saved")).toBeVisible({
      timeout: 30000,
    });
    await page.reload();
    await expect(
      panel.getByRole("combobox", { name: "Planning Priority", exact: true }),
    ).toHaveValue("High");
    await expect(
      panel.getByRole("combobox", { name: "Coverage", exact: true }),
    ).toHaveValue("Complete");
    await expect(
      panel.getByText("First component · Needs Improvement", { exact: true }),
    ).toBeVisible();
    const saved = await client.capability.findUniqueOrThrow({ where: { id } });
    expect(saved.currentLevel).toBe(0);
    expect(saved.targetLevel).toBe(3);
    expect(saved.riskExposure).toBe("Moderate");
    expect(saved.planningDecision).toBe("Defer");
    expect(saved.primaryFunction).toBe("SA&E");
    expect(
      (saved.components as { id: string; notes: string | null }[]).map(
        (c) => c.id,
      ),
    ).toEqual(["second", "first"]);
    expect(
      (saved.components as { id: string; notes: string | null }[])[1].notes,
    ).toBe("Planning scope needs review.");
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
      .getByRole("region", { name: "Optional component assessments" })
      .scrollIntoViewIfNeeded();
    await panel
      .getByText("First component · Needs Improvement", { exact: true })
      .click();
    await page.screenshot({
      path: testInfo.outputPath("capability-components-1280.png"),
    });
    await page.goto("/capabilities");
    await page
      .getByRole("combobox", {
        name: `Target maturity for ${c.code} ${c.name}`,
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
      await client.changeEvent.deleteMany({
        where: { entityType: "Capability", entityId: id },
      });
      await client.capability.delete({ where: { id } });
    }
    await client.$disconnect();
  }
});
