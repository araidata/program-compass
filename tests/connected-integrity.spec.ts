import { test, expect } from "@playwright/test";
import { randomUUID } from "node:crypto";
import { database } from "../scripts/database";
import { newPlanningValues } from "../src/lib/domain/planning-defaults";
import { defaultMethodValues } from "../src/lib/domain/methods";
import { newFinanceDraft } from "../src/components/planning/finance-fields";
import { scenarioReport } from "../src/lib/domain/finance";
import { buildImprovementPlan } from "../src/lib/domain/improvement-plan";
import { quarterOf } from "../src/lib/domain/improvements";
import type { CapabilityView } from "../src/lib/domain/capabilities";
import { authenticationDisabled } from "../src/lib/auth-mode";
import { loginPage } from "./helpers";

test("Level 6 flows through assessment, shared improvements, scenario targets, projection and Roadmap", async ({
  page,
  request,
}, info) => {
  test.setTimeout(120000);
  if (!authenticationDisabled) await loginPage(page);
  const startedAt = new Date();
  const client = database(),
    run = randomUUID();
  const cap = await client.capability.findUniqueOrThrow({
    where: { code: "GV.01" },
  });
  const team = await client.organizationalFunction.findFirstOrThrow();
  const ids: string[] = [];
  let scenarioId = "";
  try {
    await page.setViewportSize({ width: 1280, height: 1000 });
    await page.goto("/capabilities?view=assessment");
    await expect(
      page.getByText(/Focus a rating and type 0–6 for current/),
    ).toBeVisible();
    const rating = page.getByRole("radiogroup", {
      name: `Current maturity for ${cap.name}`,
      exact: true,
    });
    await rating.locator('[tabindex="0"]').focus();
    await page.keyboard.press("6");
    await expect
      .poll(
        async () =>
          (await client.capability.findUniqueOrThrow({ where: { id: cap.id } }))
            .currentLevel,
      )
      .toBe(6);
    await rating.locator('[tabindex="0"]').focus();
    await page.keyboard.press("Shift+6");
    await expect
      .poll(
        async () =>
          (await client.capability.findUniqueOrThrow({ where: { id: cap.id } }))
            .targetLevel,
      )
      .toBe(6);
    await page.screenshot({
      path: info.outputPath("level6-assessment-1280.png"),
      fullPage: true,
    });
    await client.capability.update({
      where: { id: cap.id },
      data: { currentLevel: 5 },
    });
    const position = await client.position.create({
      data: {
        title: "Synthetic delivery role " + run,
        teamId: team.id,
        status: "filled",
        fte: 1,
        productiveHours: 1000,
        annualCost: 1200,
      },
    });
    ids.push(position.id);
    const parent = await client.initiative.create({
      data: {
        title: "Synthetic operational " + run,
        description: "",
        justification: "",
        outcomes: "",
        deferral: "",
        status: "completed",
        teamId: team.id,
        recurringHoursPerMonth: 10,
        startDate: new Date("2027-01-01"),
        endDate: new Date("2027-02-01"),
      },
    });
    ids.push(parent.id);
    const values = {
      ...newPlanningValues("initiative", defaultMethodValues, "2026-12-05"),
      title: "Synthetic pioneering " + run,
      expectedMaturity: 6,
      status: "planned",
      investmentState: "approved",
      teamId: team.id,
      capabilityIds: [cap.id],
      dependencyIds: [parent.id],
      startDate: "2027-02-02",
      endDate: "2027-06-30",
      effortHours: 999,
      oneTimeCost: 0,
      recurringCost: 0,
      recurringHoursPerMonth: 5,
    };
    const created = await request.post("/api/planning", {
      data: {
        kind: "initiative",
        values,
        teamEfforts: [
          {
            teamId: team.id,
            positionId: position.id,
            role: "",
            hours: 120,
            startDate: null,
            endDate: null,
            notes: "",
          },
        ],
      },
    });
    expect(created.status(), await created.text()).toBe(201);
    const id = (await created.json()).data.id;
    ids.push(id);
    const planning = (await (await request.get("/api/planning")).json()).data;
    const row = planning.rows.find((r: { id: string }) => r.id === id);
    expect(row.values.effortHours).toBe(120);
    const uplift = await request.patch(`/api/planning/${id}/uplift`, {
      data: {
        capabilityId: cap.id,
        uplift: 6,
        rationale: "Synthetic validated contribution",
        revision: row.revision,
      },
    });
    expect(uplift.status()).toBe(200);
    const methods = (await (await request.get("/api/methods")).json()).data;
    expect(methods.values.levels[6].name).toBe("Pioneering");
    const draft = newFinanceDraft("scenario", methods, "");
    draft.values.title = "Synthetic integration " + run;
    draft.values.startYear = 2027;
    const scenario = await request.post("/api/finance", { data: draft });
    expect(scenario.status()).toBe(201);
    scenarioId = (await scenario.json()).data.id;
    const member = newFinanceDraft("item", methods, scenarioId);
    Object.assign(member.values, {
      title: "Work",
      initiativeId: id,
      included: true,
    });
    expect(
      (await request.post("/api/finance", { data: member })).status(),
    ).toBe(201);
    const target = newFinanceDraft("target", methods, scenarioId);
    Object.assign(target.values, {
      title: "Pioneering",
      year: 2027,
      capabilityId: cap.id,
      level: 6,
    });
    expect(
      (await request.post("/api/finance", { data: target })).status(),
    ).toBe(201);
    const report = (
      await (await request.get(`/api/finance?scenario=${scenarioId}`)).json()
    ).data;
    const updatedPlanning = (await (await request.get("/api/planning")).json())
      .data;
    const workforce = (await (await request.get("/api/workforce")).json()).data;
    const capacity = buildImprovementPlan(
      updatedPlanning,
      workforce,
      methods,
      "2027-01-01",
    ).teams.find((t) => t.id === team.id)!;
    expect(capacity.quarterCapacity).toBe(220);
    // FY2027 runs October 2026 – September 2027: 10 h × 12 months of completed
    // upkeep plus 5 h × 3 months (July – September) once the new work finishes.
    expect(capacity.years[0].recurring).toBe(135);
    expect(capacity.years[0].available).toBe(865);
    const projected = scenarioReport(
      report,
      updatedPlanning,
      workforce,
      [
        {
          ...cap,
          currentLevel: 5,
          targetLevel: 6,
        } as unknown as CapabilityView,
      ],
      report.rows.find((r: { id: string }) => r.id === scenarioId),
    );
    expect(projected.annual[0].gaps[0].projected).toBe(6);
    expect(projected.annual[0].gaps[0].target).toBe(6);
    expect(
      (await client.capability.findUniqueOrThrow({ where: { id: cap.id } }))
        .currentLevel,
    ).toBe(5);
    const leadership = (
      await (
        await request.get(`/api/reports?pack=management&scenario=${scenarioId}`)
      ).json()
    ).data;
    expect(JSON.stringify(leadership)).toContain("Pioneering");
    await page.goto(`/roadmap?mode=timeline&search=${run}`);
    await expect(
      page.getByRole("heading", { name: "Improvement roadmap", exact: true }),
    ).toBeVisible();
    await expect(page.locator(`[data-roadmap-id="${id}"]`)).toBeVisible();
    await expect(
      page.getByText("Maturity mappings", { exact: true }),
    ).toBeVisible();
    await page.locator(`[data-roadmap-id="${id}"]`).hover();
    await expect(page.getByText(/Maturity ambition: 6/)).toBeVisible();
    await expect(
      page.getByText(/^Intended target-gap closure by/).locator(".."),
    ).toContainText(
      new RegExp(
        `\\+1\\s*of ${updatedPlanning.options.capabilities
          .filter((c: { applicable: boolean }) => c.applicable)
          .reduce(
            (
              sum: number,
              c: { current: number | null; target: number | null },
            ) =>
              sum +
              (c.current === null || c.target === null
                ? 0
                : Math.max(0, c.target - c.current)),
            0,
          )} levels`,
      ),
    );
    await expect(
      page.getByText(/Expected maturity is an absolute level/),
    ).toBeVisible();
    await expect(
      page.getByText(/Capacity uses a rolling current-fiscal-year window:/),
    ).toContainText(
      `The timeline uses the configured planning horizon: ${methods.values.planStartYear}–${methods.values.planStartYear + 4}.`,
    );
    const firstFy = Math.floor(
      quarterOf(
        new Date().toISOString().slice(0, 10),
        methods.values.fiscalStartMonth,
      ) / 4,
    );
    for (let fy = firstFy; fy < firstFy + 5; fy++) {
      await expect(
        page.getByRole("columnheader", {
          name: `FY${fy} Selected demand Total team shortfall`,
          exact: true,
        }),
      ).toBeVisible();
    }
    await expect(
      page.getByRole("columnheader", {
        name: "Base capacity / yr",
        exact: true,
      }),
    ).toBeVisible();
    await expect(
      page.locator('path[marker-end^="url(#roadmap-arrow-"]'),
    ).toHaveCount(1);
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    ).toBe(true);
    await page.screenshot({
      path: info.outputPath("connected-roadmap-1280.png"),
      fullPage: true,
    });
    await page.goto(`/capabilities?topic=${cap.id}`);
    await page
      .getByRole("dialog")
      .getByRole("tab", { name: /^Improvements/ })
      .click();
    await page
      .getByRole("button", { name: `Details for ${values.title}`, exact: true })
      .click();
    await expect(
      page.getByRole("dialog").getByText("Total effort 120 h"),
    ).toBeVisible();
    await page.setViewportSize({ width: 1440, height: 1000 });
    await page.screenshot({
      path: info.outputPath("improvement-1440.png"),
      fullPage: true,
    });
    const operationalTeam = page.getByRole("combobox", {
      name: "Operational team",
      exact: true,
    });
    await operationalTeam.scrollIntoViewIfNeeded();
    await expect(operationalTeam).toHaveValue(team.id);
    await page.screenshot({
      path: info.outputPath("operational-team-1440.png"),
      fullPage: true,
    });
    await page
      .context()
      .addCookies([
        { name: "pc-theme", value: "dark", url: "http://127.0.0.1:3100" },
      ]);
    await page.goto(`/roadmap?mode=gaps&capability=${cap.id}`);
    await page.screenshot({
      path: info.outputPath("level6-gap-dark-1440.png"),
      fullPage: true,
    });
  } finally {
    if (scenarioId) {
      await client.scenarioItem.deleteMany({ where: { scenarioId } });
      await client.annualCapabilityTarget.deleteMany({ where: { scenarioId } });
      await client.scenarioBudget.deleteMany({ where: { scenarioId } });
      await client.planningScenario.delete({ where: { id: scenarioId } });
    }
    await client.initiative.deleteMany({ where: { id: { in: ids } } });
    await client.position.deleteMany({ where: { id: { in: ids } } });
    await client.capability.update({
      where: { id: cap.id },
      data: {
        currentLevel: cap.currentLevel,
        targetLevel: cap.targetLevel,
        assessedAt: cap.assessedAt,
        assessedById: cap.assessedById,
        updatedAt: cap.updatedAt,
      },
    });
    await client.changeEvent.deleteMany({
      where: {
        OR: [
          { entityId: { in: [...ids, scenarioId] } },
          {
            entityId: cap.id,
            action: { not: "catalogue.seeded" },
            createdAt: { gte: startedAt },
          },
        ],
      },
    });
    await client.$disconnect();
  }
});
