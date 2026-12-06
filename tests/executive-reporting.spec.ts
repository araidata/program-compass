import { test, expect } from "@playwright/test";
import { randomUUID } from "node:crypto";
import { execFileSync } from "node:child_process";
import { database } from "../scripts/database";

test("executive context, strategic reports and historical evidence reconcile without modifying authoritative plans", async ({
  page,
  request,
}) => {
  test.setTimeout(180000);
  page.setDefaultTimeout(15000);
  const db = database(),
    run = randomUUID();
  const caps = await db.capability.findMany({
    take: 3,
    orderBy: { code: "asc" },
  });
  const workIds: string[] = [],
    scenarioIds: string[] = [],
    cycleIds: string[] = [];
  let positionId = "",
    technologyId = "",
    objectiveId = "";
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  try {
    for (const c of caps)
      await db.capability.update({
        where: { id: c.id },
        data: { currentLevel: 2, targetLevel: 4 },
      });
    const team = await db.organizationalFunction.findFirstOrThrow();
    const method = await db.planningMethodVersion.findFirstOrThrow({
      orderBy: { createdAt: "desc" },
    });
    const p = await db.position.create({
      data: {
        title: `Executive analyst ${run}`,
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
    const o = await db.businessObjective.create({
      data: {
        title: `Executive objective ${run}`,
        rationale: "Provide a dependable strategic service",
        desiredOutcome: "Owner-verified security capability",
        targetPeriod: "FY2029",
        lifecycleStatus: "in-progress",
        capabilities: { create: caps.map((c) => ({ capabilityId: c.id })) },
      },
    });
    objectiveId = o.id;
    const t = await db.technology.create({
      data: {
        title: `Executive investment ${run}`,
        vendor: "Synthetic",
        category: "Synthetic",
        description: "Business rationale entered by owner",
        source: "Isolated test",
        alternatives: "Retain existing tooling",
        state: "proposed",
        startDate: new Date("2027-01-01"),
        implementationCost: 100,
        annualLicenseCost: 20,
        annualOperatingCost: 0,
        currency: "USD",
        capabilities: { connect: [{ id: caps[0].id }] },
      },
    });
    technologyId = t.id;
    for (let n = 0; n < 6; n++) {
      const i = await db.initiative.create({
        data: {
          title: `Executive improvement ${n + 1} ${run}`,
          description: "Strategic service modernization",
          justification: "Support the desired strategic outcome",
          outcomes: "Unverified professional judgment",
          deferral:
            "Target capability remains below the desired level until delivery and verification",
          investmentState: "approved",
          status: "planned",
          teamId: team.id,
          priority: 5 - (n % 3),
          effortHours: 100,
          startDate: new Date(`202${7 + (n % 3)}-01-01`),
          endDate: new Date(`202${7 + (n % 3)}-12-31`),
          oneTimeCost: 0,
          recurringCost: 0,
          currency: "USD",
          expectedMaturity: 4 + (n % 2),
          maturityRationale:
            "Expected capability on completion; assessment still required",
          capabilities: {
            create: [
              { capabilityId: caps[n % 3].id, uplift: 0, rationale: "" },
            ],
          },
          objectives: { connect: { id: o.id } },
          technologies: n === 0 ? { connect: { id: t.id } } : undefined,
        },
      });
      workIds.push(i.id);
    }
    for (const funded of [true, false]) {
      const s = await db.planningScenario.create({
        data: {
          title: `Executive ${funded ? "funded" : "constrained"} ${run}`,
          kind: "alternative-funding",
          source: "Isolated executive test",
          methodVersionId: method.id,
          startYear: 2027,
          fiscalStartMonth: 1,
          currency: "USD",
          assumptions: JSON.stringify({ scheduling: {} }),
          items: {
            create: [
              ...workIds.map((id) => ({
                title: "Selected improvement",
                initiativeId: id,
                included: true,
                source: "",
                deferral: "",
              })),
              {
                title: "Selected technology",
                technologyId: t.id,
                included: true,
                startDate: new Date("2027-01-01"),
                source: "",
                deferral: "",
              },
            ],
          },
          budgets: {
            create: [2027, 2028, 2029, 2030, 2031].map((year) => ({
              title: "Hypothetical annual limit",
              year,
              amount: funded ? 10000000 : 0,
              source: "",
            })),
          },
        },
      });
      scenarioIds.push(s.id);
    }
    const before = JSON.stringify(
      await db.initiative.findMany({
        where: { id: { in: workIds } },
        orderBy: { id: "asc" },
      }),
    );
    await page.setViewportSize({ width: 1280, height: 1000 });
    await page.goto(`/?scenario=${scenarioIds[0]}&horizon=5`);
    await expect(
      page.getByRole("heading", { name: "Executive planning outlook" }),
    ).toBeVisible();
    await expect(page.locator("#strategic-executive-summary")).toContainText(
      "2027–2031",
    );
    await page.getByRole("tab", { name: "Maturity", exact: true }).click();
    await expect(page.locator("#strategic-forecast")).toContainText(
      "Year 5 · 2031",
    );
    await page
      .getByText("Capability matrix filters and sorting", { exact: true })
      .click();
    await page.getByLabel("Capability", { exact: true }).fill(caps[0].name);
    await expect(page.locator("#strategic-forecast tbody tr")).toHaveCount(1);
    await page.getByLabel("Capability", { exact: true }).fill("");
    await page.getByLabel("Sort maturity matrix").selectOption("gap");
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
        path: `outputs/phase8/maturity-${theme}.png`,
        fullPage: true,
      });
      expect(
        await page.evaluate(
          () => document.documentElement.scrollWidth <= innerWidth,
        ),
      ).toBe(true);
    }
    for (const theme of ["light", "dark"]) {
      await page.getByRole("button", { name: "Theme", exact: true }).click();
      await page
        .getByRole("menuitemradio", {
          name: theme === "light" ? "Light" : "Dark",
          exact: true,
        })
        .click();
      await page.keyboard.press("Escape");
      for (const tab of ["Summary", "Finance", "Resources", "Comparison"]) {
        await page.getByRole("tab", { name: tab, exact: true }).click();
        await page.screenshot({
          path: `outputs/phase8/${tab.toLowerCase()}-${theme}.png`,
        });
        expect(
          await page.evaluate(
            () => document.documentElement.scrollWidth <= innerWidth,
          ),
        ).toBe(true);
      }
    }
    for (const [tab, section] of [
      ["Finance", "financial-outlook"],
      ["Resources", "resources-executive"],
      ["Objectives", "objectives-executive"],
      ["Investments", "investment-outcomes"],
    ]) {
      await page.getByRole("tab", { name: tab, exact: true }).click();
      await expect(page.locator(`#strategic-${section}`)).toBeVisible();
      expect(
        await page.evaluate(
          () => document.documentElement.scrollWidth <= innerWidth,
        ),
      ).toBe(true);
    }
    await page.getByRole("tab", { name: "Comparison", exact: true }).click();
    await page.getByLabel("Alternative scenario").selectOption(scenarioIds[1]);
    await expect(page.locator("#strategic-scenario-comparison")).toContainText(
      "Difference",
    );
    await page.goto(
      `/reports?pack=strategic&preset=five&scenario=${scenarioIds[0]}&compare=${scenarioIds[1]}`,
    );
    await expect(
      page.getByRole("heading", {
        name: "Five-Year Strategic Plan",
        exact: true,
      }),
    ).toBeVisible();
    await expect(
      page.locator("#strategic-financial-outlook tbody tr"),
    ).toHaveCount(5);
    await expect(
      page.getByRole("heading", { name: "Strategic Roadmap", exact: true }),
    ).toBeVisible();
    await page
      .getByText("Report title, optional narrative and sections", {
        exact: true,
      })
      .click();
    await page
      .getByLabel("Optional executive narrative")
      .fill(
        "Leadership discussion: evaluate staffing and acquisition timing under the stated assumptions.",
      );
    for (const theme of ["light", "dark"]) {
      await page.getByRole("button", { name: "Theme", exact: true }).click();
      await page
        .getByRole("menuitemradio", {
          name: theme === "light" ? "Light" : "Dark",
          exact: true,
        })
        .click();
      await page.keyboard.press("Escape");
      await page.screenshot({ path: `outputs/phase8/report-${theme}.png` });
      expect(
        await page.evaluate(
          () => document.documentElement.scrollWidth <= innerWidth,
        ),
      ).toBe(true);
    }
    const downloadPromise = page.waitForEvent("download");
    await page.getByRole("button", { name: "Export strategic CSV" }).click();
    await (
      await downloadPromise
    ).saveAs("outputs/phase8/strategic-five-year.csv");
    for (const preset of [
      "staffing",
      "investment",
      "comparison",
      "three",
      "summary",
    ]) {
      await page
        .getByRole("combobox", { name: "Strategic report", exact: true })
        .selectOption(preset);
      await expect(page.locator("#strategic-executive-summary")).toBeVisible();
    }
    const capture = await request.post("/api/cycles", {
      data: {
        name: `Executive frozen ${run}`,
        notes: "Isolated executive verification",
      },
    });
    expect(capture.ok()).toBe(true);
    const body = await capture.json();
    const cycleId = body.data.id;
    cycleIds.push(cycleId);
    await db.technology.update({
      where: { id: t.id },
      data: { implementationCost: 999999 },
    });
    await page.goto(
      `/reports?pack=strategic&preset=five&scenario=${scenarioIds[0]}&cycle=${cycleId}`,
    );
    await expect(
      page.getByText(/Frozen historical capture/).first(),
    ).toBeVisible();
    await expect(
      page.locator("#strategic-financial-outlook"),
    ).not.toContainText("999999");
    expect(
      JSON.stringify(
        await db.initiative.findMany({
          where: { id: { in: workIds } },
          orderBy: { id: "asc" },
        }),
      ),
    ).toBe(before);
    expect(errors).toEqual([]);
    await page.goto(`/?scenario=unavailable-${run}`);
    await expect(
      page.getByText(
        "Requested scenario unavailable in this dataset. No alternative scenario was substituted.",
        { exact: true },
      ),
    ).toBeVisible();
    await expect(
      page.getByRole("combobox", { name: "Planning context", exact: true }),
    ).toHaveValue("none");
    await page.goto(
      `/reports?pack=strategic&preset=five&scenario=${scenarioIds[0]}&cycle=${cycleId}`,
    );
    await page
      .getByText("Report title, optional narrative and sections", {
        exact: true,
      })
      .click();
    await page
      .getByLabel("Optional executive narrative")
      .fill(
        "Leadership discussion: evaluate staffing and acquisition timing under the stated assumptions.",
      );
    await page.pdf({
      path: "outputs/phase8/strategic-five-year.pdf",
      preferCSSPageSize: true,
      printBackground: true,
      displayHeaderFooter: true,
      headerTemplate: "<span></span>",
      footerTemplate:
        '<div style="font-size:9px;width:100%;text-align:center">Program Compass · <span class="pageNumber"></span> / <span class="totalPages"></span></div>',
    });
    const pdf = JSON.parse(
      execFileSync(
        "python",
        [
          "-c",
          "import json,sys;from pypdf import PdfReader;r=PdfReader(sys.argv[1]);t=[p.extract_text() or '' for p in r.pages];print(json.dumps({'pages':len(t),'minimumText':min(map(len,t)),'text':' '.join(t)}))",
          "outputs/phase8/strategic-five-year.pdf",
        ],
        { encoding: "utf8" },
      ),
    );
    expect(pdf.pages).toBeGreaterThan(1);
    expect(pdf.minimumText).toBeGreaterThan(50);
    expect(pdf.text).toContain("Strategic Roadmap");
    expect(pdf.text).toContain("2031");
    expect(pdf.text).toContain("Leadership discussion");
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
    await db.initiativeCapability.deleteMany({
      where: { initiativeId: { in: workIds } },
    });
    await db.initiative.deleteMany({ where: { id: { in: workIds } } });
    if (technologyId)
      await db.technology.delete({ where: { id: technologyId } });
    if (objectiveId)
      await db.businessObjective.delete({ where: { id: objectiveId } });
    if (positionId) await db.position.delete({ where: { id: positionId } });
    for (const c of caps)
      await db.capability.update({
        where: { id: c.id },
        data: { currentLevel: c.currentLevel, targetLevel: c.targetLevel },
      });
    await db.$disconnect();
  }
});
