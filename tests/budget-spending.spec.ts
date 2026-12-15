import ExcelJS from "exceljs";
import { test, expect } from "@playwright/test";
import { database } from "../scripts/database";
import {
  emptyDetails,
  newBudgetLine,
  type BudgetsData,
} from "../src/lib/domain/budgets";
import type { SpendingData } from "../src/lib/domain/budget-spending";

test("annual budget spending: log, overspend, move funds, undo, edit and export", async ({
  page,
  request,
}) => {
  test.setTimeout(180000);
  const db = database();
  let planId = "";
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  const spending = async () =>
    (await (await request.get("/api/budgets/spending")).json())
      .data as SpendingData;
  async function budget(body: unknown) {
    const r = await request.post("/api/budgets", { data: body });
    expect(r.status(), await r.text()).toBe(200);
    return (await r.json()).data as BudgetsData & { id: string };
  }
  try {
    planId = (await budget({ operation: "plan", startYear: 2093 })).id;
    const endpoint = (
      await budget({
        operation: "save",
        values: {
          ...newBudgetLine(planId, "Software and SaaS", "budget-63256"),
          title: "Endpoint suite",
          vendor: "Acme",
          requested: "10000.00",
        },
      })
    ).id;
    await budget({
      operation: "save",
      values: {
        ...newBudgetLine(planId, "Training", "budget-62460"),
        title: "Cloud course",
        details: {
          ...emptyDetails("Training"),
          training: "Cloud course",
          quantity: 2,
          costCents: 150000,
        },
      },
    });

    await page.setViewportSize({ width: 1440, height: 1000 });
    await page.goto(`/budgets?fy=${planId}&view=spending`);
    const view = page.getByRole("group", { name: "View" });
    await expect(view.getByRole("button")).toHaveText([
      "Budget",
      "Spending",
      "Positions",
    ]);
    await expect(
      view.getByRole("button", { name: "Spending" }),
    ).toHaveAttribute("aria-pressed", "true");
    const hero = page.locator(".spd-hero");
    await expect(hero.locator(".big")).toContainText("$13,000");
    const row = (name: string) =>
      page.locator(".cats tbody tr", { hasText: name });

    // Log a purchase larger than the category: it is allowed and shown as over.
    // The N shortcut works once the page has hydrated.
    const sheet = page.getByRole("dialog", { name: "Log expenditure" });
    await expect(async () => {
      await page.keyboard.press("n");
      await expect(sheet).toBeVisible({ timeout: 1000 });
    }).toPass();
    await sheet.getByLabel("Amount").fill("12,000");
    await sheet.getByRole("radio", { name: /Software and SaaS/ }).click();
    await sheet.getByLabel(/Planned item/).selectOption(endpoint);
    await expect(sheet.getByLabel("Description")).toHaveValue("Endpoint suite");
    await expect(sheet.locator(".impact")).toContainText(
      "This puts Software and SaaS $2,000 over",
    );
    await sheet.getByLabel(/Reference/).fill("PO 1001");
    await sheet.getByRole("button", { name: "Log expenditure" }).click();
    await expect(sheet).toHaveCount(0);
    await expect(page.locator(".toast")).toContainText(
      "Software and SaaS is $2,000 over",
    );
    await expect(row("Software and SaaS")).toContainText("Over by $2,000");
    await expect(hero.locator(".big")).toContainText("$1,000");

    // Cover the overage from the category panel; the overall total is unchanged.
    await row("Software and SaaS").click();
    const panel = page.getByRole("dialog", {
      name: "Software and SaaS spending",
    });
    await expect(panel).toContainText("$2,000 above plan");
    await panel
      .getByRole("button", { name: /Cover the \$2,000 overage/ })
      .click();
    const move = page.getByRole("dialog", { name: "Move funds" });
    await expect(move.getByLabel("Amount")).toHaveValue("2000.00");
    await expect(
      move
        .getByRole("radiogroup", { name: "From category" })
        .getByRole("radio", {
          name: /Training/,
        }),
    ).toHaveAttribute("aria-checked", "true");
    await expect(move.getByLabel("Reason")).toHaveValue(
      "Cover Software and SaaS overage",
    );
    await expect(move.locator(".impact")).toContainText(
      "Covers the Software and SaaS overage",
    );
    await move.getByRole("button", { name: "Move funds" }).click();
    await expect(move).toHaveCount(0);
    await expect(row("Software and SaaS")).toContainText("+$2,000");
    await expect(row("Software and SaaS")).toContainText("Fully used");
    await expect(row("Training")).toContainText("−$2,000");
    await expect(row("Training")).toContainText("$1,000");
    await expect(hero.locator(".big")).toContainText("$1,000");
    await expect(page.locator(".cats tfoot")).toContainText("$13,000");

    // Undo returns the money; the category is over again.
    await page.locator(".toast").getByRole("button", { name: "Undo" }).click();
    await expect(row("Software and SaaS")).toContainText("Over by $2,000");
    expect(
      (await spending()).transfers.filter((t) => t.planId === planId),
    ).toEqual([]);

    // The server refuses to move money that is not available, or dates outside the year.
    const tooMuch = await request.post("/api/budgets/spending", {
      data: {
        operation: "transfer",
        values: {
          planId,
          fromWorksheet: "Training",
          toWorksheet: "Software and SaaS",
          amount: "3000.01",
          movedOn: "2093-11-01",
          reason: "Too much",
        },
      },
    });
    expect(tooMuch.status()).toBe(422);
    const outside = await request.post("/api/budgets/spending", {
      data: {
        operation: "spend",
        values: {
          planId,
          worksheet: "Training",
          lineId: null,
          spentOn: "2093-09-30",
          description: "Before the year",
          vendor: "",
          reference: "",
          amount: "1.00",
          status: "Spent",
        },
      },
    });
    expect(outside.status()).toBe(422);

    // Edit: an order not yet paid becomes Committed.
    await page
      .getByRole("group", { name: "Activity" })
      .getByRole("button", { name: "Expenditures" })
      .click();
    await page
      .locator(".ledger tbody tr", { hasText: "Endpoint suite" })
      .click();
    const edit = page.getByRole("dialog", { name: "Edit expenditure" });
    await edit.getByRole("radio", { name: /Committed/ }).click();
    await edit.getByRole("button", { name: "Save changes" }).click();
    await expect(edit).toHaveCount(0);
    await expect(row("Software and SaaS")).toContainText("$12,000");
    const saved = (await spending()).spends.filter((s) => s.planId === planId);
    expect(saved).toMatchObject([
      {
        worksheet: "Software and SaaS",
        amount: "12000.00",
        status: "Committed",
        reference: "PO 1001",
        spentOn: "2093-10-01",
      },
    ]);
    expect(saved[0].lineId).toBeTruthy();

    // Fund moves tab lists moves; a real move feeds the export.
    const partial = await request.post("/api/budgets/spending", {
      data: {
        operation: "transfer",
        values: {
          planId,
          fromWorksheet: "Training",
          toWorksheet: "Software and SaaS",
          amount: "500.00",
          movedOn: "2093-11-01",
          reason: "Partial cover",
        },
      },
    });
    expect(partial.status()).toBe(200);
    const response = await request.get(`/api/budgets/export?plan=${planId}`);
    expect(response.status()).toBe(200);
    const book = new ExcelJS.Workbook();
    await book.xlsx.load(new Uint8Array(await response.body()).buffer);
    const summary = book.getWorksheet("Spending Summary")!;
    expect(summary.getRow(1).values).toEqual([
      undefined,
      "Category",
      "Budget",
      "Moved",
      "Funding",
      "Spent",
      "Committed",
      "Available",
    ]);
    const total = summary.getRow(summary.rowCount).values as unknown[];
    expect(total.slice(1)).toEqual(["Total", 13000, 0, 13000, 0, 12000, 1000]);
    expect(book.getWorksheet("Expenditures")!.getCell("I2").value).toBe(12000);
    expect(book.getWorksheet("Fund Moves")!.getCell("D2").value).toBe(
      "Partial cover",
    );

    // The Budget view and its section tabs are unchanged.
    await view.getByRole("button", { name: "Budget" }).click();
    await expect(
      page.getByRole("tablist", { name: "Budget sections" }).getByRole("tab"),
    ).toHaveCount(8);
    expect(errors).toEqual([]);

    // Deleting the year removes its spending with it, recorded in the change history.
    const current = (await (await request.get("/api/budgets")).json())
      .data as BudgetsData;
    await budget({
      operation: "delete-plan",
      id: planId,
      revision: current.plans.find((p) => p.id === planId)!.revision,
    });
    const after = await spending();
    expect(after.spends.filter((s) => s.planId === planId)).toEqual([]);
    expect(after.transfers.filter((t) => t.planId === planId)).toEqual([]);
    planId = "";
  } finally {
    if (planId) {
      const where = { planId };
      await db.annualBudgetSpend.deleteMany({ where });
      await db.annualBudgetTransfer.deleteMany({ where });
      await db.annualBudgetLine.deleteMany({ where });
      await db.annualBudgetPlan.deleteMany({ where: { id: planId } });
    }
    await db.changeEvent.deleteMany({
      where: { entityType: { startsWith: "annualBudget" } },
    });
    await db.$disconnect();
  }
});
