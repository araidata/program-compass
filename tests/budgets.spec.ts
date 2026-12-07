import ExcelJS from "exceljs";
import { test, expect } from "@playwright/test";
import { database } from "../scripts/database";
import { newBudgetLine, type BudgetsData } from "../src/lib/domain/budgets";
import { execFileSync } from "node:child_process";
import { mkdirSync, writeFileSync } from "node:fs";

test("annual budget worksheets, editing, identity, history, release and export", async ({
  page,
  request,
}) => {
  test.setTimeout(180000);
  const db = database();
  let captureId = "",
    obligationId = "";
  const planIds: string[] = [],
    techIds: string[] = [];
  async function load() {
    const r = await request.get("/api/budgets");
    expect(r.status()).toBe(200);
    return (await r.json()).data as BudgetsData;
  }
  async function write(body: unknown, status = 200) {
    const r = await request.post("/api/budgets", { data: body });
    expect(r.status(), await r.text()).toBe(status);
    return r.status() === 200
      ? ((await r.json()).data as BudgetsData & { id: string })
      : null;
  }
  try {
    const created = await write({ operation: "plan", startYear: 2087 });
    const planId = created!.id;
    planIds.push(planId);
    const plan = created!.plans.find((p) => p.id === planId)!;
    const tech = await db.technology.create({
      data: {
        title: "Email security platform",
        vendor: "Acme Security",
        category: "Security",
        description: "Proposed platform",
        source: "Isolated test",
        alternatives: "",
        state: "proposed",
        implementationCost: 1200,
        annualLicenseCost: 600,
        annualOperatingCost: 300,
      },
    });
    techIds.push(tech.id);
    await db.financialCost.create({
      data: {
        identity: `technology:${tech.id}:resource-once`,
        title: "Confirmed planning estimate adjustment",
        technologyId: tech.id,
        component: "resource-once",
        category: "implementation",
        frequency: "once",
        amount: 1100,
        currency: "USD",
        baseline: false,
        saving: false,
        source: "Isolated enterprise estimate adjustment",
        active: true,
      },
    });

    const obligation = await db.renewalObligation.create({
      data: {
        technologyId: tech.id,
        coverage: "resource-license",
        currency: "USD",
      },
    });
    obligationId = obligation.id;
    await db.renewalCycle.create({
      data: {
        obligationId,
        vendor: "Acme Security",
        productOrService: "Email security licensing",
        periodStart: new Date(plan.periodStart),
        periodEnd: new Date(plan.periodEnd),
        periodLabel: plan.label,
        serviceStart: new Date(plan.periodStart),
        serviceEnd: new Date(plan.periodEnd),
        renewalDate: new Date(plan.periodStart),
        currentAnnualCost: 1500,
      },
    });
    await page.setViewportSize({ width: 1440, height: 1000 });
    await page.goto(`/budgets?fy=${planId}`);
    const tabs = page.getByRole("tablist", { name: "Budget worksheets" });
    await expect(tabs.getByRole("tab")).toHaveText([
      "Summary",
      "Software",
      "Training",
      "Hardware",
      "Conferences",
      "Travel",
      "Organizational Dues",
      "Professional Services",
    ]);
    for (const tab of [
      "Software",
      "Training",
      "Hardware",
      "Conferences",
      "Travel",
      "Organizational Dues",
      "Professional Services",
    ]) {
      await tabs.getByRole("tab", { name: tab, exact: true }).click();
      await expect(
        page.getByRole("button", { name: "Add Row", exact: true }),
      ).toBeVisible();
    }
    await tabs.getByRole("tab", { name: "Training", exact: true }).click();
    await page.getByRole("button", { name: "Add Row", exact: true }).click();
    await page
      .getByLabel("Training", { exact: true })
      .fill("Security engineering course");
    await page.getByLabel("Count amount").fill("3");
    await page.getByLabel("Training cost").fill("1250.25");
    await page.getByRole("button", { name: "Save Row", exact: true }).click();
    await expect(
      page.getByRole("button", { name: "Save Row", exact: true }),
    ).toHaveCount(0);
    await expect(page.getByText("$3,750.75").first()).toBeVisible();
    await page.reload();
    await expect(
      page.getByText("Security engineering course", { exact: true }),
    ).toBeVisible();
    const persisted = (await load()).lines.find((l) => l.planId === planId)!;
    expect(persisted.requested).toBe("3750.75");
    await page.getByRole("button", { name: /Duplicate / }).click();
    await page.getByRole("button", { name: "Cancel", exact: true }).click();
    await page.getByRole("button", { name: /Open details for / }).click();
    const detail = page.getByRole("dialog");
    await detail
      .getByLabel("Business justification", { exact: true })
      .fill("Build security engineering capability");
    await detail
      .getByLabel("Row-level account override", { exact: true })
      .selectOption("budget-62050");
    await detail.getByRole("button", { name: "Close", exact: true }).click();
    await page.getByRole("button", { name: "Save Row", exact: true }).click();
    await expect(
      page.getByRole("button", { name: "Save Row", exact: true }),
    ).toHaveCount(0);
    await page.reload();
    expect(
      (await load()).lines.find((l) => l.id === persisted.id)!.justification,
    ).toBe("Build security engineering capability");
    await tabs.getByRole("tab", { name: "Software", exact: true }).click();
    await page.getByRole("button", { name: "Add Row", exact: true }).click();
    await page
      .getByText("Budget row references and fiscal amounts", { exact: true })
      .click();
    await page
      .getByRole("combobox", { name: "Proposed Technology", exact: true })
      .selectOption(tech.id);
    await expect(
      page.getByLabel("Budget amount for Email security platform", {
        exact: true,
      }),
    ).toHaveValue("1100");
    await page
      .getByLabel("Budget amount for Email security platform", { exact: true })
      .fill("1300.00");
    await page.getByLabel("Approved amount", { exact: true }).fill("0.00");
    await page.getByRole("button", { name: "Save Row", exact: true }).click();
    await expect(
      page.getByRole("button", { name: "Save Row", exact: true }),
    ).toHaveCount(0);
    await page.getByRole("button", { name: "Add Row", exact: true }).click();
    await page
      .getByText("Budget row references and fiscal amounts", { exact: true })
      .click();
    await page
      .getByRole("combobox", {
        name: "Existing obligation reference",
        exact: true,
      })
      .selectOption(obligationId);
    await expect(
      page.getByLabel("Budget amount for Email security licensing", {
        exact: true,
      }),
    ).toHaveValue("1500");
    await page.getByRole("button", { name: "Cancel", exact: true }).click();
    const competing = await write({
      operation: "save",
      values: {
        ...newBudgetLine(planId, "Software and SaaS", "budget-62094"),
        technologyId: tech.id,
        component: "resource-license",
        recurrence: "Recurring",
        title: "Preliminary licensing request",
        requested: "600.00",
      },
    });
    await write(
      {
        operation: "save",
        values: {
          ...newBudgetLine(planId, "Software and SaaS", "budget-62094"),
          obligationId,
          component: "resource-license",
          recurrence: "Recurring",
          title: "Duplicate renewal request",
          requested: "1500.00",
        },
      },
      409,
    );
    const temporary = competing!.lines.find((l) => l.id === competing!.id)!;
    await write({
      operation: "delete",
      id: temporary.id,
      revision: temporary.revision,
    });
    let data = await load();
    const linked = data.lines.find((l) => l.technologyId === tech.id)!;
    const values = Object.fromEntries(
      Object.entries(linked).filter(
        ([key]) => !["expenditureId", "attribution"].includes(key),
      ),
    );
    await write({
      operation: "save",
      values: { ...values, requested: "1400.00" },
    });
    await write(
      { operation: "save", values: { ...values, requested: "1500.00" } },
      409,
    );
    await write(
      {
        operation: "save",
        values: {
          ...newBudgetLine(planId, "Software and SaaS", "budget-62094"),
          title: "Duplicate claim",
          technologyId: tech.id,
          requested: "1300.00",
        },
      },
      409,
    );
    const extra = await write({
      operation: "save",
      values: {
        ...newBudgetLine(planId, "Training", "budget-62460"),
        additionalExpense: true,
        technologyId: tech.id,
        title: "Email security administrator training",
        details: {
          training: "Administrator training",
          quantity: 1,
          costCents: 50000,
        },
      },
    });
    expect(
      extra!.lines.find(
        (l) => l.title === "Email security administrator training",
      )!.expenditureId,
    ).toMatch(/^budget:/);
    await db.technology.update({
      where: { id: tech.id },
      data: { implementationCost: 9000 },
    });
    data = await load();
    expect(data.lines.find((l) => l.id === linked.id)!.requested).toBe(
      "1400.00",
    );
    expect(
      await db.renewalObligation.count({ where: { technologyId: tech.id } }),
    ).toBe(1);
    const p = data.plans.find((p) => p.id === planId)!;
    await write({
      operation: "release",
      id: planId,
      revision: p.revision,
      status: "Submitted",
    });
    data = await load();
    const frozen = data.lines.find((l) => l.id === linked.id)!;
    const frozenValues = Object.fromEntries(
      Object.entries(frozen).filter(
        ([key]) => !["expenditureId", "attribution"].includes(key),
      ),
    );
    await write(
      { operation: "save", values: { ...frozenValues, requested: "1600.00" } },
      409,
    );
    const exportResponse = await request.get(
      `/api/budgets/export?plan=${planId}`,
    );
    expect(exportResponse.status()).toBe(200);
    expect((await exportResponse.body()).length).toBeGreaterThan(5000);
    await page.goto(`/budgets?fy=${planId}`);
    await tabs.getByRole("tab", { name: "Software", exact: true }).click();
    await expect(
      page.getByRole("button", { name: "Add Row", exact: true }),
    ).toHaveCount(0);
    mkdirSync("outputs/phase5", { recursive: true });
    await page.screenshot({
      path: "outputs/phase5/native-software-1440.png",
      fullPage: true,
    });
    await page.setViewportSize({ width: 1280, height: 1000 });
    await page.screenshot({
      path: "outputs/phase5/native-software-1280.png",
      fullPage: true,
    });
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    ).toBe(true);
    const submittedRelease = data.releases!.find(
      (r) => r.planId === planId && r.status === "Submitted",
    )!;
    await write({
      operation: "release",
      id: planId,
      revision: data.plans.find((p) => p.id === planId)!.revision,
      status: "Draft",
    });
    const capture = await request.post("/api/cycles", {
      data: {
        name: "Annual budget preservation",
        notes: "Isolated frozen fiscal data",
      },
    });
    expect(capture.status()).toBe(201);
    captureId = (await capture.json()).data.id;
    await write({
      operation: "save",
      values: { ...frozenValues, requested: "1600.00" },
    });
    await page.goto(`/budgets?fy=${planId}&release=${submittedRelease.id}`);
    await page.getByRole("tab", { name: "Software", exact: true }).click();
    await expect(page.getByText("$1,400.00").first()).toBeVisible();
    await expect(
      page.getByRole("button", { name: "Add Row", exact: true }),
    ).toHaveCount(0);
    for (const suffix of [
      `release=${submittedRelease.id}`,
      `cycle=${captureId}`,
    ]) {
      const response = await request.get(
        `/api/budgets/export?plan=${planId}&${suffix}`,
      );
      expect(response.status()).toBe(200);
      const workbook = new ExcelJS.Workbook();
      await workbook.xlsx.load(new Uint8Array(await response.body()).buffer);
      expect(workbook.getWorksheet("Software")!.getCell("E5").value).toBe(1400);
    }
    await page.goto(`/budgets?fy=${planId}&cycle=${captureId}`);
    await page.getByRole("tab", { name: "Software", exact: true }).click();
    await expect(page.getByText("$1,400.00").first()).toBeVisible();
    const restored = execFileSync(
      process.execPath,
      [
        "--conditions=react-server",
        "--import",
        "tsx",
        "tests/relational-restore.mts",
      ],
      { env: process.env, encoding: "utf8", timeout: 90000 },
    );
    expect(restored).toContain('"result":"passed"');
    expect(plan.periodEnd > plan.periodStart).toBe(true);
  } finally {
    if (captureId) {
      await db.capabilitySnapshot.deleteMany({ where: { cycleId: captureId } });
      await db.planningCycle.delete({ where: { id: captureId } });
      await db.changeEvent.deleteMany({ where: { entityId: captureId } });
    }
    const lines = await db.annualBudgetLine.findMany({
      where: { planId: { in: planIds } },
      select: { id: true },
    });
    await db.annualBudgetRelease.deleteMany({
      where: { planId: { in: planIds } },
    });
    await db.annualBudgetLine.deleteMany({
      where: { planId: { in: planIds } },
    });
    await db.annualBudgetPlan.deleteMany({ where: { id: { in: planIds } } });
    await db.changeEvent.deleteMany({
      where: { entityId: { in: [...planIds, ...lines.map((l) => l.id)] } },
    });
    if (obligationId) {
      await db.renewalCycle.deleteMany({ where: { obligationId } });
      await db.renewalObligation.delete({ where: { id: obligationId } });
    }
    await db.financialCost.deleteMany({
      where: { technologyId: { in: techIds } },
    });
    await db.technology.deleteMany({ where: { id: { in: techIds } } });
    await db.$disconnect();
  }
});

test("all source worksheets retain desktop structure with representative data and relational restore", async ({
  page,
  request,
}) => {
  test.setTimeout(180000);
  const db = database();
  let planId = "",
    otherPlanId = "";
  const ownerIds: string[] = [];
  try {
    const created = await request.post("/api/budgets", {
      data: { operation: "plan", startYear: 2088 },
    });
    expect(created.status()).toBe(200);
    planId = (await created.json()).data.id;
    for (const title of [
      "Security platform rollout",
      "Detection engineering uplift",
    ])
      ownerIds.push(
        (
          await db.initiative.create({
            data: {
              title,
              description: "Isolated implementation",
              justification: "Improve security service",
              outcomes: "",
              deferral: "",
              oneTimeCost: 8000,
            },
          })
        ).id,
      );
    const fixtures = [
      {
        worksheet: "Software and SaaS",
        title: "Email security acquisition",
        requested: "12500.00",
        details: {
          reseller: "Direct",
          requestType: "New",
          replaces: "",
          notes: "New platform acquisition",
        },
      },
      {
        worksheet: "Training",
        title: "Security engineering course",
        details: {
          training: "Security engineering course",
          quantity: 3,
          costCents: 125025,
        },
      },
      {
        worksheet: "Hardware",
        title: "Network security appliances",
        details: {
          equipment: "Network security appliances",
          vendor: "Acme Security",
          quantity: 2,
          unitCostCents: 450000,
          installationCents: 0,
          maintenanceCents: 0,
          replacementOrNew: "New",
          replaces: "",
        },
      },
      {
        worksheet: "Conferences",
        title: "Security leadership forum",
        details: {
          conference: "Security leadership forum",
          attendees: 2,
          registrationFeeCents: 89500,
        },
      },
      {
        worksheet: "Travel",
        title: "Security leadership forum travel",
        details: {
          conferenceOrTrip: "Security leadership forum travel",
          attendees: 2,
          airfareCents: 35000,
          hotelCents: 60000,
          perDiemCents: 15000,
          luggageCents: 6000,
          parkingCents: 4500,
          taxiUberCents: 10000,
        },
      },
      {
        worksheet: "Organizational Dues",
        title: "Security professional membership",
        details: {
          employee: "",
          organization: "Security professional association",
          certification: "Annual certification",
          peopleCount: 4,
          annualFeeCents: 12500,
        },
      },
      {
        worksheet: "Professional Services",
        title: "Security platform implementation",
        initiativeId: ownerIds[0],
        improvementIds: ownerIds,
        details: {
          vendor: "Acme Security",
          productOrEmployee: "Security platform implementation",
          amount: 40,
          rateCents: 20000,
        },
      },
    ] as const;
    for (const f of fixtures) {
      const loaded = (await (await request.get("/api/budgets")).json())
        .data as BudgetsData;
      const a = loaded.accounts.find((a) => a.worksheet === f.worksheet)!;
      const response = await request.post("/api/budgets", {
        data: {
          operation: "save",
          values: {
            ...newBudgetLine(planId, f.worksheet, a.id),
            vendor: "Acme Security",
            notes: "Upcoming fiscal-year request",
            ...f,
          },
        },
      });
      expect(response.status(), await response.text()).toBe(200);
    }
    const native = (await (await request.get("/api/budgets")).json())
      .data as BudgetsData;
    const lines = native.lines.filter((l) => l.planId === planId),
      plan = native.plans.find((p) => p.id === planId)!;
    expect(
      lines.find((l) => l.initiativeId === ownerIds[0])!.improvementIds,
    ).toHaveLength(2);
    execFileSync(
      process.execPath,
      [
        "--conditions=react-server",
        "--import",
        "tsx",
        "tests/relational-restore.mts",
      ],
      { env: process.env, stdio: "pipe", timeout: 90000 },
    );
    const zeros = Object.fromEntries(
      [
        "priorApprovedAmountCents",
        "currentApprovedAmountCents",
        "baseAmountCents",
        "approvedAmountCents",
        "revisedApprovedAmountCents",
        "forecastAmountCents",
        "encumberedAmountCents",
        "actualAmountCents",
        "unitCostCents",
        "oneTimeAmountCents",
        "recurringAmountCents",
        "savingsAmountCents",
        "costAvoidanceAmountCents",
      ].map((k) => [k, 0]),
    );
    const source = {
      fiscalYears: [
        {
          id: plan.id,
          label: plan.label,
          startsOn: plan.periodStart,
          endsOn: plan.periodEnd,
        },
      ],
      accounts: native.accounts.map((a) => ({
        ...a,
        defaultWorksheet: a.worksheet,
      })),
      plans: [
        {
          id: plan.id,
          fiscalYearId: plan.id,
          fiscalYear: plan.label,
          name: plan.label,
          status: "Draft",
          version: "Draft",
          planningOwner: "",
          submissionDueDate: "",
          createdAt: "",
          updatedAt: "",
          assumptions: "",
          executiveNarrative: "",
        },
      ],
      items: lines.map((l) => ({
        id: l.id,
        name: l.title,
        description: l.description,
        vendorId: l.vendor,
        owner: "",
        strategicProgramArea: "",
        active: true,
      })),
      annualFinancials: lines.map((l) => ({
        ...zeros,
        id: l.id,
        budgetPlanId: plan.id,
        scenarioId: "",
        fiscalYear: plan.label,
        budgetItemId: l.id,
        accountId: l.accountId,
        worksheet: l.worksheet,
        sortOrder: l.sortOrder,
        requestedAmountCents: Number(l.requested) * 100,
        proposedAmountCents: Number(l.requested) * 100,
        quantity: 1,
        fundingStatus: "Requested",
        recurrence: l.recurrence,
        reviewState: "Updated",
        isNewRequest: true,
        isRecurring: false,
        isOneTime: true,
        isRetired: false,
        comments: l.notes,
        businessJustification: l.justification,
        riskIfNotFunded: l.risk,
        owner: "",
      })),
      maintenanceRenewals: [],
      savingsRecords: [],
      personnelDetails: [],
      ...Object.fromEntries(
        [
          ["softwareDetails", "Software and SaaS"],
          ["trainingDetails", "Training"],
          ["hardwareDetails", "Hardware"],
          ["conferenceDetails", "Conferences"],
          ["travelDetails", "Travel"],
          ["membershipDetails", "Organizational Dues"],
          ["professionalServicesDetails", "Professional Services"],
        ].map(([key, w]) => [
          key,
          lines
            .filter((l) => l.worksheet === w)
            .map((l) => ({ annualFinancialId: l.id, ...l.details })),
        ]),
      ),
    };
    mkdirSync("outputs/phase5", { recursive: true });
    writeFileSync(
      "outputs/phase5/budget-fixture.json",
      JSON.stringify(source, null, 2),
    );
    await page.goto(`/budgets?fy=${planId}`);
    const tabs = [
      "Summary",
      "Software",
      "Training",
      "Hardware",
      "Conferences",
      "Travel",
      "Organizational Dues",
      "Professional Services",
    ];
    const structures: Record<string, unknown> = {};
    for (const width of [1440, 1280]) {
      await page.setViewportSize({ width, height: 1000 });
      for (const name of tabs) {
        await page.getByRole("tab", { name, exact: true }).click();
        await page.screenshot({
          path: `outputs/phase5/native-${name.replaceAll(" ", "-")}-${width}.png`,
          fullPage: true,
        });
        structures[`${name}-${width}`] = await page
          .locator("main table")
          .evaluateAll((tables) =>
            tables.map((t) => ({
              headers: [...t.querySelectorAll("th")].map((h) => h.textContent),
              rowHeights: [...t.querySelectorAll("tbody tr")].map(
                (r) => r.getBoundingClientRect().height,
              ),
            })),
          );
        expect(
          await page.evaluate(
            () => document.documentElement.scrollWidth <= innerWidth,
          ),
        ).toBe(true);
      }
    }
    await page.getByRole("tab", { name: "Summary", exact: true }).focus();
    await page.keyboard.press("ArrowRight");
    await expect(
      page.getByRole("tab", { name: "Software", exact: true }),
    ).toHaveAttribute("aria-selected", "true");
    await page
      .context()
      .addCookies([
        { name: "pc-theme", value: "dark", url: "http://127.0.0.1:3100" },
      ]);
    await page.reload();
    await page.screenshot({
      path: "outputs/phase5/native-dark-1280.png",
      fullPage: true,
    });
    await page
      .context()
      .addCookies([
        { name: "pc-theme", value: "light", url: "http://127.0.0.1:3100" },
      ]);
    await page.reload();
    writeFileSync(
      "outputs/phase5/native-structures.json",
      JSON.stringify(structures, null, 2),
    );
    otherPlanId = (
      await db.annualBudgetPlan.create({
        data: {
          label: "FY2089 (EUR)", // The API plan for 2088 is FY2089 under the October fiscal year.
          periodStart: new Date("2089-01-01"),
          periodEnd: new Date("2089-12-31"),
          currency: "EUR",
        },
      })
    ).id;
    const extraPlan = await request.post("/api/budgets", {
      data: {
        operation: "save",
        values: {
          ...newBudgetLine(otherPlanId, "Software and SaaS", "budget-62094"),
          title: "Euro-denominated service",
          requested: "100.00",
        },
      },
    });
    expect(extraPlan.status()).toBe(200);
    await page.goto("/budgets?fy=all");
    await expect(
      page.getByText("These fiscal years contain multiple currencies.", {
        exact: false,
      }),
    ).toBeVisible();
    await expect(
      page.getByRole("button", { name: "Add Row", exact: true }),
    ).toHaveCount(0);
    await page.goto(`/budgets?fy=${planId}`);
    await page.getByRole("tab", { name: "Training", exact: true }).click();
    await page
      .getByRole("button", {
        name: "Edit Security engineering course",
        exact: true,
      })
      .click();
    await page.screenshot({
      path: "outputs/phase5/native-editor-1280.png",
      fullPage: true,
    });
    await page.getByRole("button", { name: "Cancel", exact: true }).click();
    await page
      .getByRole("button", {
        name: "Duplicate Security engineering course",
        exact: true,
      })
      .click();
    await page.getByRole("button", { name: "Save Row", exact: true }).click();
    await expect(
      page.getByRole("button", { name: "Save Row", exact: true }),
    ).toHaveCount(0);
    await expect(
      page.getByRole("button", {
        name: "Delete Security engineering course (copy)",
        exact: true,
      }),
    ).toBeVisible();
    await page
      .getByRole("button", {
        name: "Delete Security engineering course (copy)",
        exact: true,
      })
      .click();
    await page
      .getByRole("button", {
        name: "Confirm delete Security engineering course (copy)",
        exact: true,
      })
      .click();
    await expect(
      page.getByRole("button", {
        name: "Delete Security engineering course (copy)",
        exact: true,
      }),
    ).toHaveCount(0);
  } finally {
    const lines = await db.annualBudgetLine.findMany({
      where: { planId },
      select: { id: true },
    });
    await db.annualBudgetRelease.deleteMany({ where: { planId } });
    await db.annualBudgetLine.deleteMany({ where: { planId } });
    await db.annualBudgetPlan.deleteMany({ where: { id: planId } });
    await db.changeEvent.deleteMany({
      where: { entityId: { in: [planId, ...lines.map((l) => l.id)] } },
    });
    await db.initiative.deleteMany({ where: { id: { in: ownerIds } } });
    if (otherPlanId) {
      await db.annualBudgetLine.deleteMany({ where: { planId: otherPlanId } });
      await db.annualBudgetPlan.delete({ where: { id: otherPlanId } });
    }
    await db.$disconnect();
  }
});
