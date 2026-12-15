import ExcelJS from "exceljs";
import { test, expect } from "@playwright/test";
import { database } from "../scripts/database";
import { newBudgetLine, type BudgetsData } from "../src/lib/domain/budgets";

test("annual budget entry, next-year planning, positions, reclass, captures and export", async ({
  page,
  request,
}) => {
  test.setTimeout(180000);
  const db = database();
  const planIds: string[] = [];
  let captureId = "";
  const load = async () =>
    (await (await request.get("/api/budgets")).json()).data as BudgetsData;
  async function write(body: unknown, status = 200) {
    const r = await request.post("/api/budgets", { data: body });
    expect(r.status(), await r.text()).toBe(status);
    return status === 200
      ? ((await r.json()).data as BudgetsData & { id: string })
      : null;
  }
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  try {
    const planId = (await write({ operation: "plan", startYear: 2087 }))!.id;
    planIds.push(planId);
    const label = (await load()).plans.find((p) => p.id === planId)!.label;
    await page.setViewportSize({ width: 1440, height: 1000 });
    await page.goto(`/budgets?fy=${planId}`);
    const tabs = page.getByRole("tablist", { name: "Budget sections" });
    await expect(tabs.getByRole("tab")).toHaveText([
      /^Overview/,
      /^Software and SaaS/,
      /^Training/,
      /^Hardware/,
      /^Conferences/,
      /^Travel/,
      /^Organizational Dues/,
      /^Professional Services/,
    ]);
    for (const code of [
      "62094",
      "63256",
      "62460",
      "62093",
      "62050",
      "62026",
      "62081",
      "62225",
    ])
      await expect(page.locator(".code", { hasText: code })).toBeVisible();

    // Typing into the waiting row creates the item without losing the cursor.
    await tabs.getByRole("tab", { name: /^Training/ }).click();
    await page.getByLabel("New item: Training").fill("Engineering course");
    await page.keyboard.press("Tab");
    await expect(page.getByLabel("Engineering course: Quantity")).toBeFocused();
    await page.keyboard.type("3");
    await page.keyboard.press("Tab");
    await page.keyboard.type("1,250.25");
    await page.keyboard.press("Enter");
    await expect(page.getByLabel("New item: Unit cost")).toBeFocused();
    await expect(page.getByText("Saved", { exact: true })).toBeVisible();
    await page.reload();
    await expect(page.getByLabel("Engineering course: Quantity")).toHaveValue(
      "3",
    );
    expect((await load()).lines.find((l) => l.planId === planId)).toMatchObject(
      { title: "Engineering course", requested: "3750.75" },
    );

    // Vendor and reseller are separate, amounts accept math, bad numbers revert.
    await tabs.getByRole("tab", { name: /^Software/ }).click();
    await page.getByLabel("New item: Item").fill("Log storage");
    await page.keyboard.press("Tab");
    await page.getByLabel("Log storage: Vendor").fill("Acme");
    await page.getByLabel("Log storage: Reseller").fill("Bolt");
    await page.getByLabel("Log storage: Account").selectOption("budget-63256");
    const amount = page.getByLabel(`Log storage: ${label} amount`);
    await amount.fill("12*4.5k");
    await amount.press("Enter");
    await expect(amount).toHaveValue("$54,000");
    await amount.fill("abc");
    await amount.press("Enter");
    await expect(amount).toHaveValue("$54,000");
    // Enter moves down a row; let that land before pasting elsewhere.
    await expect(page.getByLabel(`New item: ${label} amount`)).toBeFocused();
    // Paste several rows from a spreadsheet.
    await page.getByLabel("New item: Item").focus();
    await page.evaluate(() => {
      const clipboardData = new DataTransfer();
      clipboardData.setData(
        "text",
        "Scanner\t62094\tCorp\tDirect\tNew\t\t$1,200\tQuote\nEmail\t62094\tMail Co\t\t\t\t900\n",
      );
      document.activeElement!.dispatchEvent(
        new ClipboardEvent("paste", { clipboardData, bubbles: true }),
      );
    });
    await expect(page.getByLabel(`Scanner: ${label} amount`)).toHaveValue(
      "$1,200",
    );
    await page.getByRole("button", { name: "Remove Email" }).click();
    await expect(page.getByLabel("Email: Vendor")).toHaveCount(0);
    await page.getByRole("button", { name: "Undo" }).click();
    await expect(page.getByLabel("Email: Vendor")).toHaveValue("Mail Co");
    await expect(page.getByText("Saved", { exact: true })).toBeVisible();
    let lines = (await load()).lines.filter((l) => l.planId === planId);
    expect(lines.find((l) => l.title === "Log storage")).toMatchObject({
      vendor: "Acme",
      accountId: "budget-63256",
      requested: "54000.00",
      details: { reseller: "Bolt" },
    });
    expect(lines.map((l) => l.title).sort()).toEqual([
      "Email",
      "Engineering course",
      "Log storage",
      "Scanner",
    ]);

    // Amount columns sit in the same place on every category tab, which show
    // this year's amount only; the Overview alone compares with the prior year.
    const places = new Set<number>();
    for (const tab of await tabs.getByRole("tab").all()) {
      if (/^Overview/.test((await tab.textContent()) ?? "")) continue;
      await tab.click();
      await expect(page.locator("th", { hasText: /^Change$/ })).toHaveCount(0);
      const box = await page.locator("th.now").boundingBox();
      places.add(Math.round(box!.x + box!.width));
    }
    expect(places.size).toBe(1);
    await tabs.getByRole("tab", { name: /^Software/ }).click();
    const handle = page.getByRole("separator", { name: "Resize Vendor" });
    const width = async () =>
      (await page.locator("th", { hasText: "Vendor" }).boundingBox())!.width;
    const start = await width(),
      grip = (await handle.boundingBox())!;
    await page.mouse.move(grip.x + grip.width / 2, grip.y + 20);
    await page.mouse.down();
    await page.mouse.move(grip.x + grip.width / 2 + 60, grip.y + 20, {
      steps: 5,
    });
    await page.mouse.up();
    expect(Math.abs((await width()) - start - 60)).toBeLessThan(3);
    await page.reload();
    expect(Math.abs((await width()) - start - 60)).toBeLessThan(3);
    await handle.dblclick();
    expect(Math.abs((await width()) - start)).toBeLessThan(3);

    // Positions and reclass.
    await page.getByRole("button", { name: "Positions", exact: true }).click();
    const positions = page.getByRole("region", { name: "New positions" });
    for (const name of ["Analyst", "Engineer"]) {
      await positions.getByLabel("New position: Position name").fill(name);
      await page.keyboard.press("Tab");
      await positions.getByLabel(`${name}: Description`).fill(`${name} work`);
      await positions.getByLabel(`${name}: Job code`).fill("4412");
      await positions.getByLabel(`${name}: Grade`).fill("24");
      await positions.getByLabel(`${name}: Department`).fill("Operations");
    }
    const reclass = page.getByRole("region", { name: "Reclass" });
    await reclass.getByLabel("New reclass: Current title").fill("Analyst I");
    await page.keyboard.press("Tab");
    await reclass.getByLabel("Analyst I: Current grade").fill("21");
    await reclass.getByLabel("Analyst I: Requested title").fill("Analyst II");
    await reclass.getByLabel("Analyst I: Requested grade").fill("24");
    await reclass.getByLabel("Analyst I: Requested grade").blur();
    await positions.getByRole("button", { name: /^Priority 2/ }).focus();
    await page.keyboard.press("ArrowUp");
    await expect(
      positions.getByRole("button", { name: /^Priority 1, Engineer/ }),
    ).toBeFocused();
    await positions
      .getByRole("button", { name: /^Priority 1/ })
      .dragTo(positions.getByLabel("Analyst: Job code"), {
        targetPosition: { x: 10, y: 24 },
      });
    await expect(
      positions.getByRole("button", { name: /^Priority 1, Analyst/ }),
    ).toBeVisible();
    await expect(page.getByText("Saved", { exact: true })).toBeVisible();
    await page.reload();
    await expect(
      positions.getByRole("button", { name: /^Priority 2, Engineer/ }),
    ).toBeVisible();
    expect(
      (await load()).reclasses!.find((r) => r.planId === planId),
    ).toMatchObject({
      currentTitle: "Analyst I",
      currentGrade: "21",
      requestedTitle: "Analyst II",
      requestedGrade: "24",
    });

    // Plan next year from this one, 10% higher.
    await page.getByRole("button", { name: /^Plan FY/ }).click();
    const dialog = page.getByRole("dialog");
    await dialog.getByRole("spinbutton").fill("10");
    await dialog.getByRole("button", { name: /^Create FY/ }).click();
    await page.getByRole("button", { name: "Budget", exact: true }).click();
    await expect(page.getByText(/more than FY/)).toBeVisible();
    const after = await load();
    const nextId = after.plans.find((p) =>
      p.periodStart.startsWith("2088"),
    )!.id;
    planIds.push(nextId);
    lines = after.lines.filter((l) => l.planId === nextId);
    expect(
      Object.fromEntries(lines.map((l) => [l.title, l.requested])),
    ).toEqual({
      "Engineering course": "4125.00",
      "Log storage": "59400.00",
      Scanner: "1320.00",
      Email: "990.00",
    });
    await page.getByRole("tab", { name: /^Software/ }).click();
    await expect(
      page
        .getByRole("row")
        .filter({ has: page.getByLabel("Log storage: Vendor") }),
    ).not.toContainText("+$5,400");

    // A request moves to another year.
    await page.goto(`/budgets?fy=${planId}&view=positions`);
    await positions.getByLabel("Move Engineer to another year").selectOption({
      label: after.plans.find((p) => p.id === nextId)!.label,
    });
    await expect(page.getByText("Saved", { exact: true })).toBeVisible();
    expect(
      (await load()).positions!.find((p) => p.name === "Engineer")!.planId,
    ).toBe(nextId);

    // Server rules, unchanged by the simpler page.
    const line = (await load()).lines.find((l) => l.planId === planId)!;
    await write(
      {
        operation: "delete",
        id: line.id,
        revision: "2020-01-01T00:00:00.000Z",
      },
      409,
    );
    await write(
      {
        operation: "save",
        values: {
          ...newBudgetLine(planId, "Training", "budget-62460"),
          details: { wrong: true },
        },
      },
      400,
    );
    await write({ operation: "plan", startYear: 2087 }, 409);

    const capture = await request.post("/api/cycles", {
      data: { name: "Annual budget capture", notes: "Isolated" },
    });
    expect(capture.status()).toBe(201);
    captureId = (await capture.json()).data.id;
    await write({
      operation: "staffing-delete",
      kind: "position",
      id: (await load()).positions!.find((p) => p.planId === planId)!.id,
    });
    await page.goto(`/budgets?fy=${planId}&cycle=${captureId}&view=positions`);
    await expect(positions.getByLabel("Analyst: Job code")).toHaveValue("4412");
    await expect(
      positions.getByLabel("New position: Position name"),
    ).toHaveCount(0);
    for (const [suffix, people] of [
      ["", 0],
      [`&cycle=${captureId}`, 1],
    ] as const) {
      const response = await request.get(
        `/api/budgets/export?plan=${planId}${suffix}`,
      );
      expect(response.status()).toBe(200);
      const book = new ExcelJS.Workbook();
      await book.xlsx.load(new Uint8Array(await response.body()).buffer);
      expect(book.getWorksheet("Positions")!.rowCount).toBe(1 + people);
      expect(book.getWorksheet("Reclass")!.getCell("D2").value).toBe(
        "Analyst II",
      );
    }
    expect(errors).toEqual([]);
  } finally {
    if (captureId) {
      await db.capabilitySnapshot.deleteMany({ where: { cycleId: captureId } });
      await db.planningCycle.delete({ where: { id: captureId } });
    }
    const where = { planId: { in: planIds } };
    await db.annualBudgetPosition.deleteMany({ where });
    await db.annualBudgetReclass.deleteMany({ where });
    await db.annualBudgetLine.deleteMany({ where });
    await db.annualBudgetPlan.deleteMany({ where: { id: { in: planIds } } });
    await db.changeEvent.deleteMany({
      where: { entityType: { startsWith: "annualBudget" } },
    });
    await db.$disconnect();
  }
});
