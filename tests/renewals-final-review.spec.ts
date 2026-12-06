import { test, expect } from "@playwright/test";
import { randomUUID } from "node:crypto";
import { mkdirSync, writeFileSync } from "node:fs";
import { database } from "../scripts/database";
import { renewalFixture } from "./fixtures/renewal";
import { authenticationDisabled } from "../src/lib/auth-mode";
import { loginPage } from "./helpers";

test("current renewal metrics, quantity formatting and Dense desktop presentation", async ({
  page,
  browser,
}, testInfo) => {
  test.setTimeout(60000);
  if (!authenticationDisabled) await loginPage(page);
  const db = database(),
    run = randomUUID(),
    asOf = new Date().toISOString().slice(0, 10),
    year = Number(asOf.slice(0, 4));
  const position = await db.position.create({
    data: { title: "Security Operations Manager", fte: 1, status: "vacant" },
  });
  const obligationIds: string[] = [],
    cycleIds: string[] = [];
  const makeDate = (year: number, month = 1, day = 1) =>
    `${year}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
  try {
    for (const [vendor, product] of [
      ["Microsoft Corporation", "Microsoft Defender for Endpoint Plan 2"],
      ["Palo Alto Networks", "Cortex XDR Pro per Endpoint"],
    ]) {
      const o = await db.renewalObligation.create({
        data: { technologyId: null, coverage: "additional", currency: "USD" },
      });
      obligationIds.push(o.id);
      for (const offset of [-1, 0, 1]) {
        const {
          id,
          revision,
          createdAt,
          obligationId,
          priorCycleId,
          ...values
        } = renewalFixture;
        void id;
        void revision;
        void createdAt;
        void obligationId;
        void priorCycleId;
        const dates = Object.fromEntries(
          Object.entries(values).map(([k, v]) => [
            k,
            ["periodStart", "serviceStart", "renewalDate"].includes(k)
              ? new Date(makeDate(year + offset))
              : ["periodEnd", "serviceEnd"].includes(k)
                ? new Date(makeDate(year + offset, 12, 31))
                : k === "quoteValidUntil"
                  ? null
                  : v,
          ]),
        );
        const c = await db.renewalCycle.create({
          data: {
            ...dates,
            obligationId: o.id,
            vendor,
            productOrService: product,
            ownerId: position.id,
            periodLabel: `FY${year + offset}`,
            currentAnnualCost:
              offset === 0 ? "1200.00" : offset > 0 ? "4800.00" : "9000.00",
            estimatedCost: "1500.00",
            quotedCost: null,
            coOpAgreement: "Statewide cooperative purchasing agreement",
            notes: run,
          } as Parameters<typeof db.renewalCycle.create>[0]["data"],
        });
        cycleIds.push(c.id);
        if (offset === 0)
          await db.renewalProduct.create({
            data: {
              cycleId: c.id,
              technologyId: null,
              description: "Endpoint protection licenses",
              currentQuantity: "1500.0000",
              proposedQuantity: "1625.5000",
              action: "CHANGE",
            },
          });
      }
    }
    await page.setViewportSize({ width: 1440, height: 1000 });
    await page.goto("/renewals");
    await page.getByLabel("Search maintenance renewals").fill(run);
    await page.getByRole("button", { name: "Search", exact: true }).click();
    const metrics = page
      .getByRole("region", { name: "Renewal summary" })
      .locator(".grid.grid-cols-4");
    const cost = metrics
      .locator(":scope > div")
      .filter({ has: page.getByText("Current annual cost", { exact: true }) });
    await expect(cost).toContainText("$2,400.00");
    await expect(cost).not.toContainText("USD");
    await expect(cost).not.toContainText("0 unknown");
    await expect(
      metrics
        .locator(":scope > div")
        .filter({ has: page.getByText("Not yet complete", { exact: true }) })
        .locator(".text-xl"),
    ).toHaveText("2");
    const current = await db.renewalCycle.findFirstOrThrow({
      where: { id: { in: cycleIds }, serviceStart: new Date(makeDate(year)) },
    });
    await page
      .getByRole("row")
      .filter({ hasText: current.productOrService })
      .filter({ hasText: `Jan 01, ${year}` })
      .click();
    await expect(page.getByText(/Change · 1500 → 1625.5/)).toBeVisible();
    const heights = await page
      .locator("tbody tr")
      .evaluateAll((rows) => rows.map((r) => r.getBoundingClientRect().height));
    mkdirSync("outputs/phase4-final-review", { recursive: true });
    writeFileSync(
      "outputs/phase4-final-review/dense-heights.json",
      JSON.stringify(heights),
    );
    await page.evaluate(() => window.scrollTo(0, 0));
    await page.screenshot({
      path: testInfo.outputPath("dense-1440.png"),
      fullPage: true,
    });
    await page.setViewportSize({ width: 1280, height: 1000 });
    await page.screenshot({
      path: testInfo.outputPath("dense-1280.png"),
      fullPage: true,
    });
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    ).toBe(true);
    expect(Math.max(...heights)).toBeLessThanOrEqual(60);
    await page
      .getByRole("combobox", { name: "Table density" })
      .selectOption("comfortable");
    const comfortable = await page
      .locator("tbody tr")
      .first()
      .evaluate((r) => r.getBoundingClientRect().height);
    expect(comfortable).toBeGreaterThan(heights[0]);
    await page.screenshot({
      path: testInfo.outputPath("comfortable-1280.png"),
      fullPage: true,
    });
    // A viewer in another time zone must hydrate without a text mismatch.
    const elsewhere = await browser.newContext({
      timezoneId: "Pacific/Kiritimati",
      viewport: { width: 1100, height: 900 },
    });
    try {
      const remote = await elsewhere.newPage();
      if (!authenticationDisabled) await loginPage(remote);
      const hydrationErrors: string[] = [];
      remote.on("pageerror", (e) => hydrationErrors.push(e.message));
      remote.on("console", (m) => {
        if (m.type() === "error") hydrationErrors.push(m.text());
      });
      await remote.goto("/renewals");
      await expect(remote.getByText("Last Updated").first()).toBeVisible();
      await remote.waitForLoadState("networkidle");
      expect(hydrationErrors).toEqual([]);
      // Columns narrow well below their defaults and the table honours it.
      await remote
        .getByRole("button", { name: "Columns", exact: true })
        .click();
      const vendorWidth = remote.getByRole("slider", {
        name: "Vendor width",
        exact: true,
      });
      await expect(vendorWidth).toHaveAttribute("min", "64");
      const columnsButton = remote.getByRole("button", {
        name: "Columns",
        exact: true,
      });
      // The menu stays on-screen whether Columns wraps left or sits far right.
      for (const width of [1600, 1100]) {
        await remote.setViewportSize({ width, height: 900 });
        await columnsButton.click();
        await columnsButton.click();
        const menu = await vendorWidth.evaluate((e) => {
          const r = e.closest("div.absolute")!.getBoundingClientRect();
          return { left: r.left, right: r.right, inner: window.innerWidth };
        });
        expect(menu.left).toBeGreaterThanOrEqual(0);
        expect(menu.right).toBeLessThanOrEqual(menu.inner);
      }
      await vendorWidth.fill("64");
      await remote
        .getByRole("button", { name: "Columns", exact: true })
        .click();
      expect(
        await remote
          .getByRole("columnheader", { name: "Vendor", exact: true })
          .evaluate((e) => Math.round(e.getBoundingClientRect().width)),
      ).toBe(64);
      await expect(
        remote.getByRole("complementary", { name: "Renewal decision" }),
      ).toHaveCount(0);
      await remote.screenshot({
        path: testInfo.outputPath("narrow-vendor-1100.png"),
      });
    } finally {
      await elsewhere.close();
    }
  } finally {
    await db.renewalProduct.deleteMany({
      where: { cycleId: { in: cycleIds } },
    });
    await db.renewalCycle.deleteMany({ where: { id: { in: cycleIds } } });
    await db.renewalObligation.deleteMany({
      where: { id: { in: obligationIds } },
    });
    await db.position.delete({ where: { id: position.id } });
    await db.$disconnect();
  }
});
