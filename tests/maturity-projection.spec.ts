import { test, expect } from "@playwright/test";
import { randomUUID } from "node:crypto";
import { database } from "../scripts/database";

test("absolute maturity saves, waits for outcome prerequisites, compares funding scenarios and freezes historical results", async ({
  page,
  request,
}, info) => {
  test.setTimeout(180000);
  page.setDefaultTimeout(10000);
  const db = database(),
    run = randomUUID();
  const workIds: string[] = [],
    scenarioIds: string[] = [],
    cycleIds: string[] = [];
  let positionId = "",
    technologyId = "";
  const cap = await db.capability.findUniqueOrThrow({
    where: { code: "GV.01" },
  });
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  try {
    await db.capability.update({
      where: { id: cap.id },
      data: { currentLevel: 2, targetLevel: 4 },
    });
    const team = await db.organizationalFunction.findFirstOrThrow(),
      method = await db.planningMethodVersion.findFirstOrThrow({
        orderBy: { createdAt: "desc" },
      });
    const p = await db.position.create({
      data: {
        title: `Synthetic maturity resource ${run}`,
        teamId: team.id,
        pillarId: team.pillarId,
        status: "filled",
        fte: 1,
        productiveHours: 1200,
        annualCost: 100000,
        currency: "USD",
      },
    });
    positionId = p.id;
    const t = await db.technology.create({
      data: {
        title: `Synthetic maturity technology ${run}`,
        vendor: "Synthetic",
        category: "Synthetic",
        description: "Isolated",
        source: "",
        alternatives: "",
        state: "proposed",
        startDate: new Date("2027-01-01"),
        implementationCost: 100,
        annualLicenseCost: 0,
        annualOperatingCost: 0,
        currency: "USD",
      },
    });
    technologyId = t.id;
    const base = {
      description: "Isolated",
      justification: "Professional judgment",
      outcomes: "Unverified",
      deferral: "",
      investmentState: "approved",
      status: "planned",
      teamId: team.id,
      startDate: new Date("2027-01-01"),
      oneTimeCost: 0,
      recurringCost: 0,
      currency: "USD",
    };
    const a = await db.initiative.create({
      data: {
        ...base,
        title: `Synthetic maturity outcome ${run}`,
        priority: 5,
        effortHours: 100,
        capabilities: {
          create: {
            capabilityId: cap.id,
            uplift: 6,
            rationale: "Legacy must remain stored",
          },
        },
        technologies: { connect: { id: t.id } },
      },
    });
    workIds.push(a.id);
    const b = await db.initiative.create({
      data: {
        ...base,
        title: `Synthetic maturity prerequisite ${run}`,
        priority: 3,
        effortHours: 1200,
        capabilities: {
          create: { capabilityId: cap.id, uplift: 0, rationale: "" },
        },
      },
    });
    workIds.push(b.id);
    for (const funded of [true, false]) {
      const s = await db.planningScenario.create({
        data: {
          title: `Synthetic ${funded ? "funded" : "unfunded"} maturity ${run}`,
          kind: "alternative-funding",
          source: "Isolated",
          methodVersionId: method.id,
          startYear: 2027,
          fiscalStartMonth: 1,
          currency: "USD",
          items: {
            create: [
              {
                title: a.title,
                initiativeId: a.id,
                included: true,
                source: "",
                deferral: "",
              },
              {
                title: b.title,
                initiativeId: b.id,
                included: true,
                source: "",
                deferral: "",
              },
              {
                title: t.title,
                technologyId: t.id,
                included: true,
                startDate: new Date("2027-01-01"),
                source: "",
                deferral: "",
              },
            ],
          },
          budgets: {
            create: Array.from({ length: 5 }, (_, n) => ({
              title: "Synthetic limit",
              year: 2027 + n,
              amount: funded ? 200000 : 0,
              source: "",
            })),
          },
        },
      });
      scenarioIds.push(s.id);
    }
    await page.setViewportSize({ width: 1280, height: 1000 });
    await page.goto(`/roadmap?mode=timeline&search=${run}`);
    // Existing enterprise editor remains the sole authoritative improvement workflow.
    await page.getByRole("tab", { name: "List", exact: true }).click();
    await page.getByRole("button", { name: a.title, exact: true }).click();
    const dialog = page.getByRole("dialog");
    await expect(dialog.getByText(/assessed 2/)).toBeVisible();
    await dialog
      .getByRole("combobox", {
        name: "Maturity ambition",
        exact: true,
      })
      .selectOption("5");
    await dialog
      .getByRole("textbox", {
        name: "Maturity advancement rationale (optional)",
        exact: true,
      })
      .fill("Professional judgment: operationalized outcome");
    const prereqs = dialog.getByRole("combobox", {
      name: "Maturity advancement prerequisites",
      exact: true,
    });
    await prereqs.fill(b.title);
    await dialog.getByRole("option", { name: b.title, exact: true }).click();
    await page.keyboard.press("Escape");
    await dialog
      .getByRole("button", { name: "Save changes", exact: true })
      .click();
    await expect(dialog).toHaveCount(0);
    const saved = await db.initiative.findUniqueOrThrow({
      where: { id: a.id },
      include: { maturityPrerequisites: true },
    });
    expect(saved.expectedMaturity).toBe(5);
    expect(saved.maturityPrerequisites.map((r) => r.id)).toEqual([b.id]);
    const relation = await db.$queryRaw<
      { A: string; B: string }[]
    >`SELECT "A", "B" FROM "_MaturityPrerequisites" WHERE "B"=${a.id}`;
    expect(relation).toEqual([{ A: b.id, B: a.id }]);
    expect(
      (
        await db.initiativeCapability.findUniqueOrThrow({
          where: {
            initiativeId_capabilityId: {
              initiativeId: a.id,
              capabilityId: cap.id,
            },
          },
        })
      ).uplift,
    ).toBe(6);
    for (const theme of ["light", "dark"]) {
      await page.getByRole("button", { name: "Theme", exact: true }).click();
      await page
        .getByRole("menuitemradio", {
          name: theme === "light" ? "Light" : "Dark",
          exact: true,
        })
        .click();
      await page.keyboard.press("Escape");
      await page.getByRole("button", { name: a.title, exact: true }).click();
      await expect(
        dialog.getByRole("combobox", {
          name: "Maturity ambition",
          exact: true,
        }),
      ).toHaveValue("5");
      await page.screenshot({
        path: info.outputPath(`maturity-editor-${theme}-1280.png`),
        fullPage: true,
      });
      await page.keyboard.press("Escape");
    }
    await page.reload();
    await page.getByRole("button", { name: a.title, exact: true }).click();
    await expect(
      dialog.getByRole("combobox", {
        name: "Maturity ambition",
        exact: true,
      }),
    ).toHaveValue("5");
    await page.keyboard.press("Escape");
    await page
      .getByRole("button", { name: `Show details for ${a.title}`, exact: true })
      .click();
    const impact = page.getByRole("region", {
      name: "Maturity impact",
      exact: true,
    });
    await expect(impact.getByRole("img")).toHaveAttribute(
      "aria-label",
      /conditional expected level 5/,
    );
    await expect(
      page.getByRole("radiogroup", { name: "Expected uplift (levels)" }),
    ).toHaveCount(0);
    await page
      .getByRole("button", { name: "Configure maturity outcome", exact: true })
      .click();
    await expect(
      dialog.getByRole("combobox", {
        name: "Maturity ambition",
        exact: true,
      }),
    ).toHaveValue("5");
    await page.keyboard.press("Escape");
    await page.screenshot({
      path: info.outputPath("maturity-roadmap-detail-dark-1280.png"),
      fullPage: true,
    });
    const source = await request.get("/api/planning"),
      rows = (await source.json()).data.rows;
    const r = rows.find((r: { id: string }) => r.id === b.id);
    const cycle = await request.patch(`/api/planning/${b.id}`, {
      data: {
        kind: "initiative",
        revision: r.revision,
        values: { ...r.values, maturityPrerequisiteIds: [a.id] },
      },
    });
    expect(cycle.status()).toBe(400);
    expect(await cycle.text()).toContain("cycle");
    const self = await request.patch(`/api/planning/${b.id}`, {
      data: {
        kind: "initiative",
        revision: r.revision,
        values: { ...r.values, maturityPrerequisiteIds: [b.id] },
      },
    });
    expect(self.status()).toBe(400);
    await page.goto(`/roadmap/plan?scenario=${scenarioIds[0]}&view=outcomes`);
    const table = () =>
      page.getByRole("table", {
        name: "Scenario Maturity by planning year",
        exact: true,
      });
    const row = () =>
      table()
        .getByRole("row")
        .filter({
          has: page.getByRole("rowheader", {
            name: `${cap.code} · ${cap.name}`,
            exact: true,
          }),
        });
    await expect(row()).toContainText("2028-01-31");
    await expect(row()).toContainText("Target exceeded");
    const unassessed = await db.capability.count({
      where: { applicable: true, currentLevel: null },
    });
    const baselineOnly = await db.capability.count({
      where: {
        applicable: true,
        currentLevel: { not: null },
        id: { not: cap.id },
      },
    });
    await expect(
      page.getByText(
        new RegExp(
          `${baselineOnly} capabilities use baseline only at year 5; ${unassessed} are unassessed`,
        ),
      ),
    ).toBeVisible();
    const cells = row().getByRole("cell");
    await expect(cells.nth(1)).toHaveText("2");
    await expect(cells.nth(2)).toContainText("5");
    await page
      .getByText(`${cap.code}: maturity advancement evidence and constraints`, {
        exact: true,
      })
      .click();
    await expect(
      page.getByText(/1200|no expected maturity/).first(),
    ).toBeVisible();
    await page.getByRole("tab", { name: "Compare", exact: true }).click();
    const compare = page.getByRole("combobox", {
      name: "Scenarios to compare",
      exact: true,
    });
    await compare.fill(`Synthetic unfunded maturity ${run}`);
    await page
      .getByRole("option", {
        name: `Synthetic unfunded maturity ${run}`,
        exact: true,
      })
      .click();
    await page.keyboard.press("Escape");
    await page
      .getByText("Capability maturity by scenario", { exact: true })
      .click();
    await expect(
      page.getByRole("table", {
        name: "Projected capability maturity comparison",
        exact: true,
      }),
    ).toContainText("2028-01-31");
    // Funding never delays delivery: a zero funding limit is a comparison only, so the
    // unfunded scenario reaches the same maturity as the funded one.
    await page.goto(`/roadmap/plan?scenario=${scenarioIds[1]}&view=outcomes`);
    await expect(row().getByRole("cell").nth(2)).toContainText("5");
    await page.goto(`/capabilities?topic=${cap.id}`);
    await page
      .getByRole("dialog")
      .getByRole("tab", { name: /^Improvements/ })
      .click();
    await expect(
      page.getByRole("combobox", {
        name: "Maturity planning scenario",
        exact: true,
      }),
    ).toBeVisible();
    await page
      .getByLabel("Maturity planning scenario", { exact: true })
      .selectOption(scenarioIds[0]);
    await expect(table()).toContainText("2028-01-31");
    await page.goto(`/roadmap?scenario=${scenarioIds[0]}&mode=timeline`);
    const bar = page.locator(`[data-roadmap-id="${a.id}"]`);
    await bar.hover();
    await expect(page.getByText(/Maturity ambition: 5/)).toBeVisible();
    await expect(page.getByText(/recognition 2028-01-31/)).toBeVisible();
    await page.goto(`/roadmap/plan?scenario=${scenarioIds[0]}&view=outcomes`);
    for (const theme of ["light", "dark"]) {
      await page.getByRole("button", { name: "Theme", exact: true }).click();
      await page
        .getByRole("menuitemradio", {
          name: theme === "light" ? "Light" : "Dark",
          exact: true,
        })
        .click();
      await page.keyboard.press("Escape");
      await page.screenshot({
        path: info.outputPath(`maturity-${theme}-1280.png`),
        fullPage: true,
      });
      expect(
        await page.evaluate(
          () => document.documentElement.scrollWidth <= innerWidth,
        ),
      ).toBe(true);
    }
    await page
      .getByRole("button", { name: "Save snapshot for reporting", exact: true })
      .click();
    await expect(
      page.getByText("Saved historical results · read only", { exact: true }),
    ).toBeVisible();
    const cycleId = new URL(page.url()).searchParams.get("cycle")!;
    cycleIds.push(cycleId);
    const captured = await db.planningCycle.findUniqueOrThrow({
        where: { id: cycleId },
      }),
      frozen = JSON.stringify(captured.dataset);
    await db.initiative.update({
      where: { id: a.id },
      data: { expectedMaturity: 3 },
    });
    await db.position.update({
      where: { id: p.id },
      data: { productiveHours: 600 },
    });
    await page.reload();
    await expect(row()).toContainText("2028-01-31");
    expect(
      JSON.stringify(
        (await db.planningCycle.findUniqueOrThrow({ where: { id: cycleId } }))
          .dataset,
      ),
    ).toBe(frozen);
    const legacy = JSON.parse(frozen);
    for (const result of Object.values(legacy.scenarioSchedules) as {
      maturity?: unknown;
    }[])
      delete result.maturity;
    for (const r of legacy.planning.rows) {
      delete r.values.expectedMaturity;
      delete r.values.maturityRationale;
      delete r.values.maturityPrerequisiteIds;
    }
    const older = await db.planningCycle.create({
      data: {
        name: `Synthetic pre-7B ${run}`,
        asOf: captured.asOf,
        dataset: legacy,
      },
    });
    cycleIds.push(older.id);
    const olderJSON = JSON.stringify(older.dataset);
    await page.goto(
      `/roadmap/plan?scenario=${scenarioIds[0]}&view=outcomes&cycle=${older.id}`,
    );
    await expect(
      page.getByText(
        /Maturity mapping information is unavailable in this older capture/,
      ),
    ).toBeVisible();
    await expect(table()).toHaveCount(0);
    expect(
      JSON.stringify(
        (await db.planningCycle.findUniqueOrThrow({ where: { id: older.id } }))
          .dataset,
      ),
    ).toBe(olderJSON);
    expect(
      (await db.capability.findUniqueOrThrow({ where: { id: cap.id } }))
        .currentLevel,
    ).toBe(2);
    expect(
      (await db.capability.findUniqueOrThrow({ where: { id: cap.id } }))
        .targetLevel,
    ).toBe(4);
    expect(errors).toEqual([]);
  } finally {
    await db.capabilitySnapshot.deleteMany({
      where: { cycleId: { in: cycleIds } },
    });
    await db.planningCycle.deleteMany({ where: { id: { in: cycleIds } } });
    await db.scenarioItem.deleteMany({
      where: { scenarioId: { in: scenarioIds } },
    });
    await db.scenarioBudget.deleteMany({
      where: { scenarioId: { in: scenarioIds } },
    });
    await db.planningScenario.deleteMany({
      where: { id: { in: scenarioIds } },
    });
    await db.initiative.deleteMany({ where: { id: { in: workIds } } });
    if (technologyId)
      await db.technology.deleteMany({ where: { id: technologyId } });
    if (positionId) await db.position.deleteMany({ where: { id: positionId } });
    await db.capability.update({
      where: { id: cap.id },
      data: { currentLevel: cap.currentLevel, targetLevel: cap.targetLevel },
    });
    await db.changeEvent.deleteMany({
      where: {
        entityId: {
          in: [
            ...workIds,
            ...scenarioIds,
            ...cycleIds,
            positionId,
            technologyId,
          ].filter(Boolean),
        },
      },
    });
    await db.$disconnect();
  }
});
