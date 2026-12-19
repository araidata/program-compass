import { expect, test } from "@playwright/test";
import { randomUUID } from "node:crypto";
import { database } from "../scripts/database";
import { authenticationDisabled } from "../src/lib/auth-mode";
import { loginPage, signIn } from "./helpers";
import type { RenewalsData } from "../src/lib/domain/renewals";
import { newRenewal } from "../src/lib/domain/renewal-tracker";

const obligation = {
  technologyId: null,
  coverage: "additional",
  currency: "USD",
} as const;
const today = () => new Date().toISOString().slice(0, 10);
const fyOf = (date: string) =>
  Number(date.slice(0, 4)) + (Number(date.slice(5, 7)) >= 10 ? 1 : 0);

test("renewals under budget free funds that can be assigned to Annual Budget spending with their source", async ({
  page,
  request,
}, testInfo) => {
  test.setTimeout(120000);
  if (!authenticationDisabled) {
    await loginPage(page);
    await signIn(request);
  }
  const db = database(),
    run = randomUUID().slice(0, 8),
    vendor = `Saver ${run}`,
    year = fyOf(today()) + 7;
  let planId = "";
  const add = async (product: string, values: Record<string, unknown>) => {
    const r = await request.post("/api/renewals", {
      data: {
        id: null,
        obligationId: null,
        priorCycleId: null,
        obligation,
        values: {
          ...newRenewal(
            {
              vendor,
              product,
              date: `${year}-02-15`,
              status: "NOT_STARTED",
              current: null,
              amount: null,
              reseller: "",
              coOp: "",
              contract: "",
              expires: null,
              comments: "",
            },
            10,
            year,
          ),
          ...values,
        },
      },
    });
    expect(r.status(), await r.text()).toBe(201);
  };
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  try {
    const plan = await request.post("/api/budgets", {
      data: { operation: "plan", startYear: year - 1 },
    });
    expect(plan.status(), await plan.text()).toBe(200);
    planId = (await plan.json()).data.id;

    // Renewed $500 under budget; another still open and projected $500 under.
    await add("Analytics", {
      budgetedCost: "12000.00",
      confirmedCost: "11500.00",
      confirmedOn: today(),
      renewalStatus: "RENEWED",
    });
    await add("Backup", { budgetedCost: "2000.00", estimatedCost: "1500.00" });
    const mine = (
      (await (await request.get("/api/renewals")).json()).data as RenewalsData
    ).cycles.filter((c) => c.vendor === vendor);
    expect(mine.map((c) => c.budgetedCost).sort()).toEqual([
      "12000.00",
      "2000.00",
    ]);

    // Assigning more than the renewed savings is refused.
    const over = await request.post("/api/renewals/savings", {
      data: {
        fiscalYear: year,
        toWorksheet: "Training",
        amount: "600.00",
        reason: "Too much",
      },
    });
    expect(over.status()).toBe(422);

    await page.setViewportSize({ width: 1600, height: 1000 });
    const analytics = mine.find((c) => c.productOrService === "Analytics")!;
    await page.goto(`/renewals?renewal=${analytics.id}`);
    await page.getByRole("button", { name: "Close details" }).click();
    await expect(
      page.getByRole("columnheader", { name: `FY${year} Budgeted` }),
    ).toBeVisible();
    const health = page.getByRole("region", {
      name: `FY${year} renewal budget`,
    });
    await expect(health).toContainText("Available to spend");
    await expect(health.locator(".big")).toHaveText("$500");
    const rowOf = (product: string) =>
      page.getByRole("row").filter({
        has: page.getByRole("textbox", { name: `Vendor for ${product}` }),
      });
    const row = rowOf("Analytics");
    await expect(row.locator(".bal.pos")).toHaveText("+$500");
    await expect(rowOf("Backup").locator(".bal.proj")).toHaveText("+$500");

    // Assign $300 to Training; the panel lists where it came from.
    await health.getByRole("button", { name: "Use funds" }).click();
    const panel = page.getByRole("complementary", {
      name: `FY${year} renewal savings`,
    });
    await panel.getByLabel("What it's for").fill("Cloud course seats");
    await panel.getByLabel("Spending category").selectOption("Training");
    await panel.getByLabel("Amount").fill("300");
    await panel.getByRole("button", { name: "Assign to spending" }).click();
    await expect(panel.locator(".use")).toContainText("Cloud course seats");
    await expect(panel.locator(".use .chip")).toContainText(`♻ ${vendor} $300`);
    await expect(health.locator(".big")).toHaveText("$200");
    for (const theme of ["light", "dark"]) {
      await page.evaluate(
        (t) => (document.documentElement.dataset.theme = t),
        theme,
      );
      await page.screenshot({
        path: testInfo.outputPath(`renewal-savings-${theme}.png`),
      });
    }
    await page.keyboard.press("Escape");

    // Not renewing Backup frees its whole $2,000 budget.
    await page.keyboard.press("Escape");
    await rowOf("Backup")
      .getByRole("button", { name: /details/ })
      .first()
      .click();
    await page.getByRole("button", { name: "Not renewing" }).click();
    await expect(
      page.getByText("+$2,000 added to available funds."),
    ).toBeVisible();
    await page.getByRole("button", { name: "Close details" }).click();
    await expect(rowOf("Backup").locator(".bal.pos")).toHaveText("+$2,000");
    await expect(health.locator(".big")).toHaveText("$2,200");

    // Annual Budget Spending counts it as Training funding, with its source.
    await page.goto(`/budgets?fy=${planId}&view=spending`);
    const savings = page.getByRole("region", { name: /Renewal savings/ });
    await expect(savings).toContainText("Cloud course seats");
    await expect(savings).toContainText(`${vendor} $300`);
    await expect(
      page.getByRole("row").filter({ hasText: "Training" }).first(),
    ).toContainText("♻ +$300");
    await page.screenshot({
      path: testInfo.outputPath("renewal-savings-spending.png"),
    });

    // Returning it restores the available funds.
    const id = (
      await db.renewalSavingsAllocation.findFirstOrThrow({ where: { planId } })
    ).id;
    const back = await request.delete("/api/renewals/savings", {
      data: { id },
    });
    expect(back.status(), await back.text()).toBe(200);
    expect(
      await db.changeEvent.count({
        where: { entityId: id, entityType: "renewalSavingsAllocation" },
      }),
    ).toBe(2);
    // Deleting the budget year returns any savings still assigned to it.
    await request.post("/api/renewals/savings", {
      data: {
        fiscalYear: year,
        toWorksheet: "Hardware",
        amount: "100.00",
        reason: "Docks",
      },
    });
    const live = (await (await request.get("/api/budgets")).json()).data;
    const del = await request.post("/api/budgets", {
      data: {
        operation: "delete-plan",
        id: planId,
        revision: live.plans.find((p: { id: string }) => p.id === planId)
          .revision,
      },
    });
    expect(del.status(), await del.text()).toBe(200);
    expect(await db.renewalSavingsAllocation.count({ where: { planId } })).toBe(
      0,
    );
    planId = "";
    expect(errors).toEqual([]);
  } finally {
    const cycles = await db.renewalCycle.findMany({ where: { vendor } });
    if (planId) {
      await db.renewalSavingsAllocation.deleteMany({ where: { planId } });
      await db.annualBudgetPlan.deleteMany({ where: { id: planId } });
    }
    await db.renewalCycle.deleteMany({
      where: { id: { in: cycles.map((c) => c.id) } },
    });
    await db.renewalObligation.deleteMany({
      where: { id: { in: cycles.map((c) => c.obligationId) } },
    });
    await db.$disconnect();
  }
});
