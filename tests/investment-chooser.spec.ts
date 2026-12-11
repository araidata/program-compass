import { expect, test } from "@playwright/test";
import { expectCurrentPage } from "./helpers";
import { randomUUID } from "node:crypto";
import { database } from "../scripts/database";
import { navigation } from "../src/lib/navigation";

test("adding an objective brings its initiatives, derives technology and positions, and keeps notes", async ({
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
  let objectiveId = "";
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
        description: "Shared technology supporting the initiative",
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
        title: `Synthetic planning initiative ${run}`,
        description: "Deploy monitoring and improve security coverage",
        justification: "Domain initiative",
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
    const objective = await db.businessObjective.create({
      data: {
        title: `Synthetic objective ${run}`,
        rationale: "",
        priority: 5,
        targetPeriod: "Q2 2027",
        initiatives: { connect: { id: initiativeId } },
      },
    });
    objectiveId = objective.id;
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
    await page.goto(`/roadmap/plan?view=investments&scenario=${scenarioId}`);
    await expect(
      page.getByRole("heading", { name: "Planning & Funding", exact: true }),
    ).toBeVisible();
    const saved = () =>
      expect(
        page.getByText("All changes saved", { exact: true }),
      ).toBeVisible();
    await page.getByRole("searchbox", { name: "Search objectives" }).fill(run);
    const add = page.getByRole("checkbox", { name: `Add ${objective.title}` });
    const chooser = page.getByRole("region", { name: "Objectives" });
    await expect(chooser).toContainText("1 initiative, 120 hours");
    await expect(chooser).not.toContainText("999");
    await add.check();
    await saved();
    const result = page.getByRole("region", { name: "Scenario result" });
    await expect(result).toContainText(objective.title);
    // The objective needs 120 hours of a team whose only person is proposed.
    await expect(result).toContainText(/objective/);
    await page
      .getByRole("button", { name: `Do ${objective.title} first` })
      .click();
    await saved();
    await page.screenshot({
      path: testInfo.outputPath("objectives-1440.png"),
    });
    await page.getByRole("button", { name: "Initiatives and dates" }).click();
    await page
      .getByRole("button", { name: `Settings for ${initiative.title}` })
      .click();
    const impact = page.getByLabel("If we leave this out");
    await impact.fill("Coverage gap remains open");
    await impact.blur();
    await saved();
    // Another person with an existing title joins this scenario only.
    await page.getByRole("button", { name: "Staff and funding" }).click();
    await page
      .getByRole("button", { name: "Add a person", exact: true })
      .click();
    const dialog = page.getByRole("dialog", { name: "Add a person" });
    await expect(
      dialog.getByRole("combobox", { name: "Title", exact: true }),
    ).toBeDisabled();
    await dialog
      .getByRole("combobox", { name: "Pillar", exact: true })
      .selectOption(pillar.name);
    await dialog
      .getByRole("combobox", { name: "Title", exact: true })
      .selectOption(filled.id);
    await dialog.getByRole("button", { name: "Add", exact: true }).click();
    await expect(page.getByText(/With this person/)).toBeVisible();
    await saved();
    expect(
      JSON.parse(
        (
          await db.planningScenario.findUniqueOrThrow({
            where: { id: scenarioId },
          })
        ).assumptions,
      ),
    ).toMatchObject({
      firstObjectives: [objectiveId],
      addedPeople: [{ positionId: filled.id, count: 1 }],
    });
    expect(await db.position.count({ where: { title: filled.title } })).toBe(1);
    await page.getByRole("button", { name: /^Remove added/ }).click();
    await saved();
    await page.setViewportSize({ width: 1280, height: 960 });
    await page.evaluate(() => {
      document.documentElement.dataset.theme = "dark";
    });
    await page.screenshot({
      path: testInfo.outputPath("staff-dark-1280.png"),
    });
    // Only the chosen improvement is saved; its technology and position are derived.
    const items = await db.scenarioItem.findMany({ where: { scenarioId } });
    expect(items).toHaveLength(1);
    expect(items[0]).toMatchObject({
      initiativeId,
      included: true,
      deferral: "Coverage gap remains open",
    });
    await page.goto(`/roadmap/plan?view=investments&scenario=${scenarioId}`);
    await expect(add).toBeChecked();
    const report = (
      await (
        await request.get(`/api/reports?pack=executive&scenario=${scenarioId}`)
      ).json()
    ).data;
    // Improvement 1,000 + selected product 3,000 + 600 + new position 12,000 + current staff 2,000.
    expect(report.financial.annual[0].total).toBe("18600.00");
    expect(
      await db.initiative.findUniqueOrThrow({ where: { id: initiativeId } }),
    ).toMatchObject({ description: initiative.description });
    for (const item of navigation) {
      const response = await page.goto(item.href);
      expect(response?.status(), item.href).toBe(200);
      await expectCurrentPage(page, item);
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
    if (objectiveId)
      await db.businessObjective.delete({ where: { id: objectiveId } });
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
