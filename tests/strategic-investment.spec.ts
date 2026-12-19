import { test, expect } from "@playwright/test";
import { randomUUID } from "node:crypto";
import { readFile } from "node:fs/promises";
import { database } from "../scripts/database";

test("Strategic Investment reconciles reports, scenarios and workforce separation", async ({
  page,
  request,
}, testInfo) => {
  test.setTimeout(180000);
  const client = database();
  const suffix = randomUUID();
  const financeIds: string[] = [];
  let initiativeId = "",
    positionId = "",
    technologyId = "";
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  async function create(kind: string, values: unknown) {
    const response = await request.post("/api/finance", {
      data: { kind, values },
    });
    expect(response.status(), await response.text()).toBe(201);
    const id = (await response.json()).data.id as string;
    financeIds.push(id);
    return id;
  }
  try {
    const methods = (await (await request.get("/api/methods")).json()).data;
    positionId = (
      await client.position.create({
        data: {
          title: `Synthetic proposed employee ${suffix}`,
          status: "proposed",
          fte: 1,
          annualCost: 10000000,
          currency: "USD",
          startYear: 2027,
        },
      })
    ).id;
    technologyId = (
      await client.technology.create({
        data: {
          title: `Synthetic baseline ${suffix}`,
          description: "Existing operation",
          vendor: "Synthetic",
          category: "Test",
          source: "Isolated",
          alternatives: "",
          state: "existing",
          annualLicenseCost: 1000000,
          annualOperatingCost: 1000000,
          currency: "USD",
        },
      })
    ).id;
    initiativeId = (
      await client.initiative.create({
        data: {
          title: `Synthetic purchased investment ${suffix}`,
          description: "Isolated strategic expenditure",
          justification: "Validate purchased investment",
          outcomes: "Strategic delivery",
          deferral: "Delayed delivery",
          status: "planned",
          investmentState: "approved",
          priority: 4,
          startDate: new Date("2026-10-01"),
          endDate: new Date("2027-06-30"),
          effortHours: 100,
          recurringHoursPerMonth: 10,
          oneTimeCost: 1000,
          recurringCost: 1200,
          currency: "USD",
          positions: { connect: { id: positionId } },
        },
      })
    ).id;
    const scenarios: string[] = [];
    for (const deferred of [false, true]) {
      const id = await create("scenario", {
        title: `Synthetic ${deferred ? "deferred" : "base"} investment ${suffix}`,
        kind: "alternative-funding",
        source: "Isolated strategic investment acceptance",
        methodVersionId: methods.id,
        startYear: 2027,
        fiscalStartMonth: 10,
        currency: "USD",
        active: true,
      });
      scenarios.push(id);
      await create("item", {
        title: "Selected strategic work",
        scenarioId: id,
        initiativeId,
        positionId: null,
        technologyId: null,
        included: true,
        startDate: deferred ? "2027-10-01" : null,
        endDate: null,
        source: "Isolated",
        deferral: "",
      });
    }
    await create("cost", {
      title: `Synthetic managed service ${suffix}`,
      identity: `additional:service:${suffix}`,
      initiativeId,
      positionId: null,
      technologyId: null,
      capabilityId: null,
      component: "additional",
      category: "managed-service",
      frequency: "annual",
      amount: "1200.00",
      currency: "USD",
      startDate: "2029-04-01",
      endDate: null,
      escalationPercent: 0,
      baseline: false,
      saving: false,
      source: "Purchased service",
      active: true,
    });
    await page.setViewportSize({ width: 1280, height: 1000 });
    await page.goto(
      `/reports?scenarios=${scenarios.join(",")}&focus=${scenarios[0]}`,
    );
    const cover = page.locator("#story-cover");
    const investment = cover.getByRole("region", {
      name: "Strategic Investment",
      exact: true,
    });
    await expect(
      investment.getByRole("row", { name: /Total three-year investment/ }),
    ).toContainText("USD 5,200.00");
    await expect(
      investment.getByRole("row", { name: /^FY2027/ }),
    ).toContainText("USD 2,200.00");
    await expect(
      investment.getByRole("row", { name: /^FY2029/ }),
    ).toContainText("USD 1,800.00");
    await expect(investment).toContainText("USD 2,400.00");
    await expect(investment.getByRole("row", { name: /^FY2030/ })).toHaveCount(
      0,
    );
    await expect(cover).not.toContainText("10,000,000");
    await cover.screenshot({
      path: testInfo.outputPath("reports-light-1280.png"),
    });
    await page.evaluate(() =>
      document.documentElement.setAttribute("data-theme", "dark"),
    );
    await cover.screenshot({
      path: testInfo.outputPath("reports-dark-1280.png"),
    });
    await page.goto(`/roadmap/plan?scenario=${scenarios[0]}&view=costs`);
    await expect(
      page
        .getByRole("region", { name: "Strategic Investment", exact: true })
        .getByRole("row", { name: /Total three-year investment/ }),
    ).toContainText("USD 5,200.00");
    await page.goto(
      `/roadmap/plan?view=compare&compare=${scenarios.join(",")}`,
    );
    const total = page.getByRole("row", {
      name: /Strategic Investment.*total three years/,
    });
    await expect(total).toContainText("USD 5,200.00");
    await expect(total).toContainText("USD 3,400.00");
    await expect(
      page.getByRole("row", { name: /Annual recurring commitment/ }),
    ).toContainText("USD 2,400.00");
    await page.screenshot({
      path: testInfo.outputPath("compare-1280.png"),
      fullPage: true,
    });
    await expect(
      page.getByRole("row", {
        name: /Proposed positions - workforce requirements/,
      }),
    ).toContainText(`Synthetic proposed employee ${suffix}`);
    await create("cost", {
      title: `Synthetic unpriced service ${suffix}`,
      identity: `additional:unpriced:${suffix}`,
      initiativeId,
      positionId: null,
      technologyId: null,
      capabilityId: null,
      component: "additional",
      category: "managed-service",
      frequency: "annual",
      amount: null,
      currency: "USD",
      startDate: "2026-10-01",
      endDate: null,
      escalationPercent: 0,
      baseline: false,
      saving: false,
      source: "Estimate not entered",
      active: true,
    });
    await page.goto(`/reports?scenarios=${scenarios[0]}`);
    const known = page
      .locator("#story-cover")
      .getByRole("region", { name: "Strategic Investment", exact: true });
    await expect(known).not.toContainText("Known subtotal");
    await expect(
      known.getByRole("row", { name: /Total three-year investment/ }),
    ).toContainText("USD 5,200.00");
    await expect(known).toContainText("Not available");
    await page.goto(
      `/roadmap/plan?view=compare&compare=${scenarios.join(",")}`,
    );
    await expect(page.getByText(/Known investment subtotals/)).toHaveCount(0);
    await expect(
      page.getByRole("row", { name: /Annual recurring commitment/ }),
    ).toContainText("Not available");
    await page.goto(`/roadmap/plan?scenario=${scenarios[0]}&view=costs`);
    const exported = page.waitForEvent("download");
    await page.getByRole("button", { name: /^More actions for/ }).click();
    await page.getByRole("menuitem", { name: "Export to spreadsheet" }).click();
    const download = await exported;
    const csv = await readFile((await download.path())!, "utf8");
    expect(
      csv
        .split(/\r?\n/)
        .find((line) => line.startsWith('"Total three-year investment"')),
    ).toContain("5200.00");
    expect(csv).not.toContain("Known subtotal");
    expect(csv).not.toContain("Completeness");
    await page.goto("/budgets");
    await expect(
      page.getByText(/Annual Budget totals include operational requests/),
    ).toBeVisible();
    await page.goto("/roadmap/capacity");
    await expect(page.locator("h1")).toBeVisible();
    expect(errors).toEqual([]);
    expect(
      await client.position.findUnique({ where: { id: positionId } }),
    ).toMatchObject({ annualCost: expect.anything(), status: "proposed" });
  } finally {
    // Every fixture is owned by this run in the loopback-only database.
    for (const id of financeIds.reverse()) {
      await client.scenarioItem.deleteMany({ where: { id } });
      await client.financialCost.deleteMany({ where: { id } });
      await client.planningScenario.deleteMany({ where: { id } });
    }
    if (initiativeId)
      await client.initiative.delete({ where: { id: initiativeId } });
    if (technologyId)
      await client.technology.delete({ where: { id: technologyId } });
    if (positionId) await client.position.delete({ where: { id: positionId } });
    await client.$disconnect();
  }
});
