import { expect, test } from "@playwright/test";
import { randomUUID } from "node:crypto";
import { database } from "../scripts/database";
import { navigation } from "../src/lib/navigation";

test("investment tabs disclose costs and effort, retain choices and notes, and reconcile funding", async ({
  page,
  request,
}, testInfo) => {
  test.setTimeout(180000);
  const db = database();
  const run = randomUUID();
  const ids: string[] = [];
  let scenarioId = "";
  let technologyId = "";
  let initiativeId = "";
  let teamId = "";
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  try {
    const pillar = await db.pillar.findFirstOrThrow();
    const team = await db.organizationalFunction.create({
      data: {
        name: `Synthetic planning team ${run}`,
        pillarId: pillar.id,
        description: "Investment chooser test",
      },
    });
    teamId = team.id;
    const position = await db.position.create({
      data: {
        title: `Synthetic planning analyst ${run}`,
        teamId,
        status: "proposed",
        fte: 0.5,
        productiveHours: 1600,
        annualCost: 12000,
        startYear: 2027,
      },
    });
    ids.push(position.id);
    const filled = await db.position.create({
      data: {
        title: `Synthetic baseline analyst ${run}`,
        teamId,
        status: "filled",
        fte: 1,
        annualCost: 2000,
      },
    });
    ids.push(filled.id);
    const technology = await db.technology.create({
      data: {
        title: `Synthetic planning platform ${run}`,
        vendor: "Example",
        category: "Security",
        description: "Shared technology supporting the improvement",
        source: "Synthetic quote",
        alternatives: "",
        startDate: new Date("2027-01-01"),
        implementationCost: 99999,
        annualLicenseCost: 99999,
        annualOperatingCost: 99999,
        selectedOption: "Chosen product",
        productOptions: [
          {
            name: "Chosen product",
            oneTimeCost: 3000,
            annualCost: 600,
            notes: "",
          },
          {
            name: "Other product",
            oneTimeCost: 88888,
            annualCost: 88888,
            notes: "",
          },
        ],
      },
    });
    technologyId = technology.id;
    const initiative = await db.initiative.create({
      data: {
        title: `Synthetic planning improvement ${run}`,
        description: "Deploy monitoring and improve security coverage",
        justification: "Capability improvement",
        outcomes: "Improved coverage",
        deferral: "",
        teamId,
        effortHours: 999,
        oneTimeCost: 1000,
        recurringCost: 0,
        startDate: new Date("2027-01-01"),
        endDate: new Date("2027-06-30"),
        targetPeriod: "Q2 2027",
        technologies: { connect: { id: technologyId } },
        positions: { connect: { id: position.id } },
        teamEfforts: {
          create: { teamId, positionId: position.id, hours: 120 },
        },
      },
    });
    initiativeId = initiative.id;
    const method = await db.planningMethodVersion.findFirstOrThrow();
    const scenario = await db.planningScenario.create({
      data: {
        title: `Synthetic investment plan ${run}`,
        kind: "baseline",
        source: "Synthetic test",
        methodVersionId: method.id,
        startYear: 2027,
        fiscalStartMonth: 1,
        currency: "USD",
      },
    });
    scenarioId = scenario.id;
    await page.setViewportSize({ width: 1440, height: 1000 });
    await page.goto(`/roadmap/plan?view=builder&step=2&scenario=${scenarioId}`);
    await expect(
      page.getByRole("heading", { name: "Planning & Funding", exact: true }),
    ).toBeVisible();
    const search = page.getByRole("searchbox", { name: "Search investments" });
    await search.fill(run);
    const improvementRow = page.getByRole("row").filter({
      has: page.getByRole("checkbox", {
        name: `Include ${initiative.title}`,
        exact: true,
      }),
    });
    await expect(improvementRow).toContainText("120 h");
    await expect(improvementRow).not.toContainText("999 h");
    await expect(improvementRow).toContainText("USD 1,000.00");
    await page
      .getByRole("checkbox", {
        name: `Include ${initiative.title}`,
        exact: true,
      })
      .check();
    await page
      .getByRole("button", {
        name: `Details for ${initiative.title}`,
        exact: true,
      })
      .click();
    await expect(
      page.getByText(`${technology.title} · Excluded`, { exact: true }),
    ).toBeVisible();
    await expect(
      page.getByText(`${position.title} · Excluded`, { exact: true }),
    ).toBeVisible();
    await page
      .getByLabel(
        `Consequence of exclusion or deferral for ${initiative.title}`,
        { exact: true },
      )
      .fill("Coverage gap remains open");
    await expect(improvementRow).toBeVisible();
    await page.screenshot({
      path: testInfo.outputPath("improvements-1440.png"),
      fullPage: true,
    });
    // Tabs support arrow-key navigation without submitting the parent form.
    await page.getByRole("tab", { name: /^Improvements/ }).focus();
    await page.keyboard.press("ArrowRight");
    await expect(page.getByRole("tab", { name: /^Technology/ })).toBeFocused();
    const techRow = page.getByRole("row").filter({
      has: page.getByRole("checkbox", {
        name: `Include ${technology.title}`,
        exact: true,
      }),
    });
    await expect(techRow).toContainText("USD 3,000.00");
    await expect(techRow).toContainText("USD 600.00");
    await expect(techRow).not.toContainText("99,999");
    await page
      .getByRole("checkbox", {
        name: `Include ${technology.title}`,
        exact: true,
      })
      .check();
    await page
      .getByRole("button", {
        name: `Details for ${technology.title}`,
        exact: true,
      })
      .click();
    await expect(
      page.getByText(/Selected product: Chosen product/),
    ).toBeVisible();
    await page.setViewportSize({ width: 1280, height: 960 });
    await page.screenshot({
      path: testInfo.outputPath("technology-1280.png"),
      fullPage: true,
    });
    await page.getByRole("tab", { name: /^Staff/ }).click();
    const staffRow = page.getByRole("row").filter({
      has: page.getByRole("checkbox", {
        name: `Include ${position.title}`,
        exact: true,
      }),
    });
    await expect(staffRow).toContainText("0.5 FTE");
    await expect(staffRow).toContainText("800 productive h/year");
    await expect(staffRow).toContainText("Compensation hidden");
    await expect(
      page.getByRole("checkbox", {
        name: `Include ${filled.title}`,
        exact: true,
      }),
    ).toBeChecked();
    await expect(staffRow).not.toContainText("12,000");
    await page
      .getByRole("checkbox", { name: `Include ${position.title}`, exact: true })
      .check();
    await page
      .getByRole("checkbox", { name: "Show compensation details", exact: true })
      .click();
    await expect(staffRow).toContainText("USD 12,000.00");
    await page.screenshot({
      path: testInfo.outputPath("staff-1280.png"),
      fullPage: true,
    });
    await page
      .getByRole("combobox", { name: "Investment selection" })
      .selectOption("excluded");
    await expect(
      page.getByText("No matching investments", { exact: true }),
    ).toBeVisible();
    await page
      .getByRole("combobox", { name: "Investment selection" })
      .selectOption("");
    await page.getByRole("tab", { name: /^Improvements/ }).click();
    await page
      .getByRole("button", {
        name: `Details for ${initiative.title}`,
        exact: true,
      })
      .click();
    await expect(
      page.getByLabel(
        `Consequence of exclusion or deferral for ${initiative.title}`,
        { exact: true },
      ),
    ).toHaveValue("Coverage gap remains open");
    await expect(
      page.getByText(`${technology.title} · Included`, { exact: true }),
    ).toBeVisible();
    await page.evaluate(() => {
      document.documentElement.dataset.theme = "dark";
    });
    await page.screenshot({
      path: testInfo.outputPath("improvements-dark-1280.png"),
      fullPage: true,
    });
    await page
      .getByRole("button", { name: "Save step and continue", exact: true })
      .click();
    await expect(
      page.getByRole("heading", { name: "Sequence delivery", exact: true }),
    ).toBeVisible();
    const items = await db.scenarioItem.findMany({ where: { scenarioId } });
    expect(items).toHaveLength(3);
    expect(items.every((i) => i.included)).toBe(true);
    expect(items.find((i) => i.initiativeId === initiativeId)?.deferral).toBe(
      "Coverage gap remains open",
    );
    await page.goto(`/roadmap/plan?view=builder&step=2&scenario=${scenarioId}`);
    await page.getByRole("searchbox", { name: "Search investments" }).fill(run);
    await expect(
      page.getByRole("checkbox", {
        name: `Include ${initiative.title}`,
        exact: true,
      }),
    ).toBeChecked();
    await page.getByRole("tab", { name: /^Staff/ }).click();
    await expect(
      page.getByRole("row").filter({
        has: page.getByRole("checkbox", {
          name: `Include ${position.title}`,
          exact: true,
        }),
      }),
    ).toContainText("Compensation hidden");
    const report = (
      await (
        await request.get(`/api/reports?pack=executive&scenario=${scenarioId}`)
      ).json()
    ).data;
    // The test database has only these position/cost fixtures; resource links add no extra cost.
    expect(report.financial.annual[0].total).toBe("18600.00");
    expect(
      await db.initiative.findUniqueOrThrow({ where: { id: initiativeId } }),
    ).toMatchObject({ description: initiative.description });
    for (const item of navigation) {
      const response = await page.goto(item.href);
      expect(response?.status(), item.href).toBe(200);
      await expect(
        page
          .getByRole("navigation", { name: "Main navigation" })
          .getByRole("link", { name: item.title, exact: true }),
      ).toHaveAttribute("aria-current", "page");
      expect(
        await page.evaluate(
          () => document.documentElement.scrollWidth <= innerWidth,
        ),
        item.href,
      ).toBe(true);
    }
    expect(errors).toEqual([]);
  } finally {
    if (scenarioId) {
      await db.scenarioItem.deleteMany({ where: { scenarioId } });
      await db.planningScenario.delete({ where: { id: scenarioId } });
    }
    if (initiativeId)
      await db.initiative.delete({ where: { id: initiativeId } });
    if (technologyId)
      await db.technology.delete({ where: { id: technologyId } });
    await db.position.deleteMany({ where: { id: { in: ids } } });
    if (teamId)
      await db.organizationalFunction.delete({ where: { id: teamId } });
    await db.changeEvent.deleteMany({
      where: {
        entityId: { in: [scenarioId, initiativeId, technologyId, ...ids] },
      },
    });
    await db.$disconnect();
  }
});
