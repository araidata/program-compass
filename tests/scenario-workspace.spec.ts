import { expect, test } from "@playwright/test";
import { randomUUID } from "node:crypto";
import { database } from "../scripts/database";
import { scenarioReport } from "../src/lib/domain/finance";

test("Scenario Workspace saves isolated selections, timing and funding; duplicates, compares and freezes results", async ({
  page,
  request,
}, testInfo) => {
  test.setTimeout(240000);
  page.setDefaultTimeout(10000);
  const db = database(),
    run = randomUUID();
  const scenarioIds: string[] = [],
    cycleIds: string[] = [];
  let improvementId = "",
    technologyId = "",
    positionId = "",
    budgetId = "",
    budgetLineId = "";
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  const title = `Synthetic scenario ${run}`;
  async function save() {
    await page
      .getByRole("button", { name: "Save changes", exact: true })
      .click();
    await expect(
      page.getByText(
        "Scenario decisions saved. Shared records are unchanged.",
        { exact: true },
      ),
    ).toBeVisible();
  }
  try {
    const cap = await db.capability.findUniqueOrThrow({
      where: { code: "GV.01" },
    });
    const p = await db.position.create({
      data: {
        title: `Synthetic position ${run}`,
        status: "proposed",
        fte: 0.5,
        annualCost: 12000,
        currency: "USD",
        startYear: 2027,
      },
    });
    positionId = p.id;
    const t = await db.technology.create({
      data: {
        title: `Synthetic technology ${run}`,
        vendor: "Synthetic",
        category: "Synthetic",
        description: "Required investment",
        source: "Isolated",
        alternatives: "",
        state: "proposed",
        implementationCost: 200,
        annualLicenseCost: 1200,
        annualOperatingCost: 0,
        currency: "USD",
        startDate: new Date("2027-01-01"),
      },
    });
    technologyId = t.id;
    const i = await db.initiative.create({
      data: {
        title: `Synthetic improvement ${run}`,
        description: "Workspace acceptance",
        justification: "Isolated",
        outcomes: "Planned only",
        deferral: "Gap remains",
        investmentState: "approved",
        status: "planned",
        startDate: new Date("2027-01-01"),
        endDate: new Date("2027-06-30"),
        oneTimeCost: 100,
        recurringCost: 0,
        currency: "USD",
        technologies: { connect: { id: t.id } },
        positions: { connect: { id: p.id } },
        capabilities: {
          create: { capabilityId: cap.id, uplift: 1, rationale: "Isolated" },
        },
      },
    });
    improvementId = i.id;
    const account = await db.annualBudgetAccount.findFirstOrThrow({
      where: { worksheet: "Software and SaaS" },
    });
    const plan = await db.annualBudgetPlan.create({
      data: {
        label: `Synthetic FY2027 ${run}`,
        // FY2028 (Oct 2027 – Sep 2028): the scenario's first fiscal year.
        periodStart: new Date("2027-10-01"),
        periodEnd: new Date("2028-09-30"),
        status: "Submitted",
        currency: "USD",
      },
    });
    budgetId = plan.id;
    const b = await db.annualBudgetLine.create({
      data: {
        planId: plan.id,
        accountId: account.id,
        title: `Synthetic request ${run}`,
        worksheet: "Software and SaaS",
        component: "resource-license",
        expenditureId: `technology:${t.id}`,
        technologyId: t.id,
        requested: 1500,
        approved: 1400,
        recurrence: "Recurring",
        details: { reseller: "", requestType: "New", replaces: "", notes: "" },
        attribution: {},
      },
    });
    budgetLineId = b.id;
    await page.setViewportSize({ width: 1280, height: 1000 });
    await page.goto("/roadmap/plan");
    await page
      .getByRole("button", { name: "Create scenario", exact: true })
      .click();
    await page.getByLabel("Scenario name", { exact: true }).fill(title);
    await page.getByLabel("Starting fiscal year", { exact: true }).fill("2028");
    await page
      .getByRole("button", { name: "Save scenario", exact: true })
      .click();
    await expect(page.getByRole("dialog")).toHaveCount(0);
    const first = await db.planningScenario.findFirstOrThrow({
      where: { title },
    });
    scenarioIds.push(first.id);
    await expect(page.getByLabel("Funding limit FY 2028")).toHaveValue("");
    await page.getByRole("tab", { name: "Plan", exact: true }).click();
    await page
      .getByRole("searchbox", { name: "Search improvements" })
      .fill(run);
    await page
      .getByRole("checkbox", { name: `Include ${i.title}`, exact: true })
      .check();
    await page
      .getByRole("button", { name: `Details for ${i.title}`, exact: true })
      .click();
    // Its technology and position are added automatically, never selected.
    await expect(
      page.getByRole("region", { name: "Added for this plan" }),
    ).toContainText(t.title);
    await page
      .getByLabel(`Scenario start for ${i.title}`, { exact: true })
      .fill("2028-01-01");
    await page
      .getByLabel(`Scenario end for ${i.title}`, { exact: true })
      .fill("2028-06-30");
    // Annual Budget requests are matched automatically; there is nothing to select.
    await expect(
      page.getByRole("checkbox", { name: `Include request ${b.title}` }),
    ).toHaveCount(0);
    await page.getByRole("tab", { name: "Plan", exact: true }).click();
    await page.getByLabel("Funding limit FY 2028").fill("1000.10");
    await page
      .getByRole("button", {
        name: "Apply first-year funding to all plan years",
        exact: true,
      })
      .click();
    await page.route(
      `**/api/finance/scenarios/${first.id}/decisions`,
      (route) =>
        route.fulfill({
          status: 503,
          contentType: "application/json",
          body: JSON.stringify({
            error: { message: "Synthetic temporary save failure" },
          }),
        }),
    );
    await page
      .getByRole("button", { name: "Save changes", exact: true })
      .click();
    await expect(
      page.getByText("Synthetic temporary save failure", { exact: true }),
    ).toBeVisible();
    await expect(page.getByLabel("Funding limit FY 2028")).toHaveValue(
      "1000.10",
    );
    await page.unroute(`**/api/finance/scenarios/${first.id}/decisions`);
    await save();
    await page.reload();
    await expect(page.getByLabel("Funding limit FY 2032")).toHaveValue(
      "1000.1",
    );
    await expect(
      page.getByRole("row").filter({
        has: page.getByRole("rowheader", {
          name: "Requested, awaiting approval",
          exact: true,
        }),
      }),
    ).toContainText("USD 1,500.00");
    const finance = (await (await request.get("/api/finance")).json()).data;
    const planning = (await (await request.get("/api/planning")).json()).data;
    const workforce = (await (await request.get("/api/workforce")).json()).data;
    const selected = finance.rows.find(
      (r: { id: string }) => r.id === first.id,
    );
    const report = scenarioReport(finance, planning, workforce, [], selected);
    // Year 1: derived position from the improvement's start (9 of 12 months) 9,000
    // + improvement 100 + technology implementation 200 (its pre-plan start moves to
    // the plan start, then with the improvement) + the submitted request (1,500) in
    // place of the licence estimate. Year 2 has no Annual Budget plan: position
    // 12,000 + licence 1,200.
    expect(report.annual[0].total).toBe("10800.00");
    expect(report.annual[0].coverage.submitted).toBe("1500.00");
    expect(report.annual[1].total).toBe("13200.00");
    expect(report.annual[1].coverage.notRequested).toBe("1200.00");
    expect(report.annual[0].budget).toBe("1000.1");
    expect(report.annual[0].overBudget).toBe(true);
    const stale = await request.patch(
      `/api/finance/scenarios/${first.id}/decisions`,
      {
        data: {
          revision: first.updatedAt.toISOString(),
          assumptions: selected.values.assumptions,
          items: [],
          budgets: [],
        },
      },
    );
    expect(stale.status(), await stale.text()).toBe(409);
    const member = finance.rows.find(
      (r: {
        kind: string;
        values: { scenarioId: string; initiativeId: string };
      }) =>
        r.kind === "item" &&
        r.values.scenarioId === first.id &&
        r.values.initiativeId === i.id,
    );
    const rejected = await request.patch(
      `/api/finance/scenarios/${first.id}/decisions`,
      {
        data: {
          revision: selected.revision,
          assumptions: selected.values.assumptions,
          items: [{ ...member.values, included: false }],
          budgets: [
            {
              title: "Invalid year",
              scenarioId: first.id,
              year: 2040,
              amount: "1.00",
              source: "Atomic rollback test",
            },
          ],
        },
      },
    );
    expect(rejected.status(), await rejected.text()).toBe(400);
    expect(
      (
        await db.scenarioItem.findFirstOrThrow({
          where: { scenarioId: first.id, initiativeId: i.id },
        })
      ).included,
    ).toBe(true);
    expect(
      (
        await db.planningScenario.findUniqueOrThrow({ where: { id: first.id } })
      ).updatedAt.toISOString(),
    ).toBe(selected.revision);
    expect(
      (
        await db.initiative.findUniqueOrThrow({ where: { id: i.id } })
      ).startDate?.toISOString(),
    ).toBe(i.startDate?.toISOString());
    expect(
      (await db.position.findUniqueOrThrow({ where: { id: p.id } }))
        .effectiveDate,
    ).toBe(p.effectiveDate);
    expect(
      (
        await db.annualBudgetLine.findUniqueOrThrow({ where: { id: b.id } })
      ).requested?.toString(),
    ).toBe("1500");
    await page.getByRole("tab", { name: "Outcomes", exact: true }).click();
    await expect(
      page.getByRole("heading", { name: "Scenario Maturity", exact: true }),
    ).toBeVisible();
    await expect(
      page.getByText(
        /Resource-constrained projected contribution under stated scenario assumptions/,
      ),
    ).toBeVisible();
    await page.getByRole("button", { name: "Duplicate", exact: true }).click();
    await page
      .getByLabel("Scenario name", { exact: true })
      .fill(`${title} copy`);
    await page
      .getByRole("button", { name: "Save scenario", exact: true })
      .click();
    await expect(page.getByRole("dialog")).toHaveCount(0);
    const duplicate = await db.planningScenario.findFirstOrThrow({
      where: { title: `${title} copy` },
    });
    scenarioIds.push(duplicate.id);
    expect(
      await db.scenarioItem.count({ where: { scenarioId: duplicate.id } }),
    ).toBe(await db.scenarioItem.count({ where: { scenarioId: first.id } }));
    await page.getByRole("tab", { name: "Plan", exact: true }).click();
    await page
      .getByRole("checkbox", { name: `Include ${i.title}`, exact: true })
      .uncheck();
    await save();
    expect(
      (
        await db.scenarioItem.findFirstOrThrow({
          where: { scenarioId: first.id, initiativeId: i.id },
        })
      ).included,
    ).toBe(true);
    await page.getByRole("tab", { name: "Compare", exact: true }).click();
    const compare = page.getByRole("combobox", {
      name: "Scenarios to compare",
      exact: true,
    });
    await compare.fill(title);
    await page.getByRole("option", { name: title, exact: true }).click();
    await page.keyboard.press("Escape");
    await expect(
      page.getByRole("rowheader", { name: new RegExp(title) }),
    ).toHaveCount(2);
    for (const theme of ["light", "dark"]) {
      await page.getByRole("button", { name: "Theme", exact: true }).click();
      await page
        .getByRole("menuitemradio", {
          name: theme === "dark" ? "Dark" : "Light",
          exact: true,
        })
        .click();
      await page.keyboard.press("Escape");
      for (const view of [
        "Plan",
        "Timeline and capacity",
        "Outcomes",
        "Compare",
      ]) {
        await page.getByRole("tab", { name: view, exact: true }).click();
        await page.screenshot({
          path: testInfo.outputPath(
            `scenario-${view.toLowerCase().replaceAll(" ", "-")}-${theme}-1280.png`,
          ),
          fullPage: true,
        });
        expect(
          await page.evaluate(
            () => document.documentElement.scrollWidth <= innerWidth,
          ),
        ).toBe(true);
      }
    }
    await page
      .getByRole("button", { name: "Save snapshot for reporting", exact: true })
      .click();
    await expect(
      page.getByText("Saved historical results · read only", { exact: true }),
    ).toBeVisible();
    const cycleId = new URL(page.url()).searchParams.get("cycle")!;
    cycleIds.push(cycleId);
    const capture = await db.planningCycle.findUniqueOrThrow({
      where: { id: cycleId },
    });
    const captured = JSON.stringify(capture.dataset);
    await db.technology.update({
      where: { id: t.id },
      data: { annualLicenseCost: 99999 },
    });
    await page.reload();
    await page.getByRole("tab", { name: "Plan", exact: true }).click();
    // Without its improvement the duplicate carries no derived technology or position
    // and no Annual Budget request applies; the frozen snapshot ignores the later edit.
    const frozenTotal = page.getByRole("row").filter({
      has: page.getByRole("rowheader", {
        name: "Total program budget (known)",
        exact: true,
      }),
    });
    await expect(frozenTotal).toContainText("USD 0.00");
    await expect(frozenTotal).not.toContainText("99,999");
    expect(
      JSON.stringify(
        (await db.planningCycle.findUniqueOrThrow({ where: { id: cycleId } }))
          .dataset,
      ),
    ).toBe(captured);
    await page.getByRole("tab", { name: "Plan", exact: true }).click();
    await page
      .getByRole("button", { name: `Details for ${i.title}`, exact: true })
      .click();
    await expect(
      page.getByLabel(`Scenario start for ${i.title}`, { exact: true }),
    ).toBeDisabled();
    await expect(
      page.getByRole("button", { name: "Save changes", exact: true }),
    ).toHaveCount(0);
    await page.goto(`/roadmap/plan?scenario=${duplicate.id}`);
    await page.getByText("Manage scenario", { exact: true }).click();
    await page.getByRole("menuitem", { name: "Rename", exact: true }).click();
    await page
      .getByLabel("Scenario name", { exact: true })
      .fill(`${title} renamed`);
    await page
      .getByRole("button", { name: "Save scenario", exact: true })
      .click();
    await expect(page.getByRole("dialog")).toHaveCount(0);
    await page.getByText("Manage scenario", { exact: true }).click();
    await page
      .getByRole("menuitem", { name: "Set as default", exact: true })
      .click();
    await expect(
      page.getByRole("combobox", { name: "Working scenario", exact: true }),
    ).toHaveValue(`${title} renamed · Default`);
    await page.getByText("Manage scenario", { exact: true }).click();
    await page.getByRole("menuitem", { name: "Archive", exact: true }).click();
    await expect(
      page.getByRole("combobox", { name: "Working scenario", exact: true }),
    ).toHaveValue(`${title} renamed · Archived`);
    await page.getByText("Manage scenario", { exact: true }).click();
    await page.getByRole("menuitem", { name: "Delete", exact: true }).click();
    await page
      .getByRole("button", { name: "Delete scenario", exact: true })
      .click();
    await expect
      .poll(() => db.planningScenario.count({ where: { id: duplicate.id } }))
      .toBe(0);
    expect(errors).toEqual([]);
  } finally {
    const ownCaptures = await db.planningCycle.findMany({
      where: { name: { contains: run } },
      select: { id: true },
    });
    for (const c of ownCaptures)
      if (!cycleIds.includes(c.id)) cycleIds.push(c.id);
    await db.capabilitySnapshot.deleteMany({
      where: { cycleId: { in: cycleIds } },
    });
    await db.planningCycle.deleteMany({ where: { id: { in: cycleIds } } });
    const items = await db.scenarioItem.findMany({
        where: { scenarioId: { in: scenarioIds } },
        select: { id: true },
      }),
      budgets = await db.scenarioBudget.findMany({
        where: { scenarioId: { in: scenarioIds } },
        select: { id: true },
      });
    await db.changeEvent.deleteMany({
      where: {
        entityId: {
          in: [
            ...scenarioIds,
            ...cycleIds,
            ...items.map((i) => i.id),
            ...budgets.map((i) => i.id),
          ],
        },
      },
    });
    await db.scenarioItem.deleteMany({
      where: { scenarioId: { in: scenarioIds } },
    });
    await db.scenarioBudget.deleteMany({
      where: { scenarioId: { in: scenarioIds } },
    });
    await db.annualCapabilityTarget.deleteMany({
      where: { scenarioId: { in: scenarioIds } },
    });
    await db.planningScenario.deleteMany({
      where: { id: { in: scenarioIds } },
    });
    if (budgetLineId)
      await db.annualBudgetLine.deleteMany({ where: { id: budgetLineId } });
    if (budgetId)
      await db.annualBudgetPlan.deleteMany({ where: { id: budgetId } });
    if (improvementId)
      await db.initiative.deleteMany({ where: { id: improvementId } });
    if (technologyId)
      await db.technology.deleteMany({ where: { id: technologyId } });
    if (positionId) await db.position.deleteMany({ where: { id: positionId } });
    await db.$disconnect();
  }
});
