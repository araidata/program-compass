import { expect, test, type APIRequestContext } from "@playwright/test";
import { randomUUID } from "node:crypto";
import { database } from "../scripts/database";
import { authenticationDisabled } from "../src/lib/auth-mode";
import { loginPage, signIn } from "./helpers";
import type { RenewalCycle, RenewalsData } from "../src/lib/domain/renewals";
import {
  newRenewal,
  renewalValues,
  shiftMonths,
} from "../src/lib/domain/renewal-tracker";

const obligation = {
  technologyId: null,
  coverage: "additional",
  currency: "USD",
} as const;
const today = () => new Date().toISOString().slice(0, 10);
const fyOf = (date: string) =>
  Number(date.slice(0, 4)) + (Number(date.slice(5, 7)) >= 10 ? 1 : 0);

async function load(request: APIRequestContext) {
  const r = await request.get("/api/renewals");
  expect(r.status()).toBe(200);
  return (await r.json()).data as RenewalsData;
}
function entry(vendor: string, product: string, date: string) {
  return {
    vendor,
    product,
    date,
    status: "NOT_STARTED" as const,
    current: null,
    amount: null,
    reseller: "Carahsoft",
    coOp: "NASPO ValuePoint",
    contract: "AR-1",
    expires: null,
    comments: "",
  };
}

test("the annual renewal spreadsheet edits in place, renews into next year once, alerts and records history", async ({
  page,
  request,
  browser,
}, testInfo) => {
  test.setTimeout(180000);
  if (!authenticationDisabled) {
    await loginPage(page);
    await signIn(request);
  }
  const db = database(),
    run = randomUUID().slice(0, 8),
    vendor = `Vendor ${run}`,
    product = `Platform ${run}`,
    year = fyOf(today()) + 4;
  const mine = async () =>
    (await load(request)).cycles
      .filter((c) => c.vendor === vendor)
      .sort((a, b) => a.periodStart.localeCompare(b.periodStart));
  const post = async (data: unknown, status = 201) => {
    const r = await request.post("/api/renewals", { data });
    expect(r.status(), await r.text()).toBe(status);
    return r;
  };
  const body = (c: RenewalCycle, patch = {}, extra = {}) => ({
    id: c.id,
    revision: c.revision,
    obligationId: c.obligationId,
    priorCycleId: c.priorCycleId,
    obligation,
    values: { ...renewalValues(c), ...patch },
    ...extra,
  });
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  try {
    // Last year's renewed record and this year's open one, linked as one expense.
    await post({
      id: null,
      obligationId: null,
      priorCycleId: null,
      obligation,
      values: {
        ...newRenewal(
          entry(vendor, product, `${year - 1}-01-15`),
          10,
          year - 1,
        ),
        confirmedCost: "1000.00",
        confirmedOn: today(),
        renewalStatus: "RENEWED",
      },
    });
    const [prior] = await mine();
    await post({
      id: null,
      obligationId: prior.obligationId,
      priorCycleId: prior.id,
      obligation,
      values: {
        ...newRenewal(entry(vendor, product, `${year}-01-15`), 10, year),
        estimatedCost: "1000.00",
      },
    });
    // A manual duplicate in the same fiscal year is refused.
    await post(
      {
        id: null,
        obligationId: null,
        priorCycleId: null,
        obligation,
        values: newRenewal(entry(vendor, product, `${year}-02-01`), 10, year),
      },
      409,
    );
    const current = (await mine())[1];

    await page.setViewportSize({ width: 1440, height: 1000 });
    await page.goto(`/renewals?renewal=${current.id}`);
    await page.waitForLoadState("networkidle");
    const drawer = page.getByRole("complementary", {
      name: `${vendor} renewal details`,
    });
    await expect(drawer).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(drawer).toHaveCount(0);

    // Real fiscal years in the headings; retired contract fields are gone.
    const head = page.locator(".rn-sheet thead");
    await expect(head).toContainText(`FY${year - 1}Invoiced`);
    await expect(head).toContainText(`FY${year}Invoiced`);
    await expect(head).toContainText("QuoteRequested");
    await expect(head).toContainText("QuoteReceived");
    for (const gone of [
      /Agreement terms/i,
      /Contract/i,
      /Completed/i,
      /Auto send/i,
    ])
      await expect(page.locator(".rn")).not.toContainText(gone);

    // Columns resize by dragging a header edge, persist per browser, and reset on double-click.
    const productHead = page.getByRole("columnheader", { name: "Product" });
    const grip = page.getByRole("separator", { name: "Resize product column" });
    const before = (await productHead.boundingBox())!.width;
    const box = (await grip.boundingBox())!;
    await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
    await page.mouse.down();
    await page.mouse.move(box.x + 80, box.y + box.height / 2, { steps: 4 });
    await page.mouse.up();
    await expect
      .poll(async () => Math.round((await productHead.boundingBox())!.width))
      .toBeGreaterThan(before + 40);
    await page.goto(`/renewals?renewal=${current.id}`);
    await page.waitForLoadState("networkidle");
    await page.keyboard.press("Escape");
    await expect(drawer).toHaveCount(0);
    await expect
      .poll(async () => Math.round((await productHead.boundingBox())!.width))
      .toBeGreaterThan(before + 40);
    await grip.dblclick();
    await expect
      .poll(async () => Math.round((await productHead.boundingBox())!.width))
      .toBeLessThan(before + 5);
    await grip.focus();
    await page.keyboard.press("ArrowRight");
    await expect
      .poll(async () => Math.round((await productHead.boundingBox())!.width))
      .toBeGreaterThan(before + 5);
    await page.keyboard.press("Home");

    // Vendor sorts A–Z then Z–A; Renewal date restores month groups.
    const vendorHead = page.getByRole("columnheader", { name: /^Vendor/ });
    await vendorHead.getByRole("button").click();
    await expect(vendorHead).toHaveAttribute("aria-sort", "ascending");
    await expect(page.locator("tr.group")).toHaveCount(0);
    await expect(page.getByLabel("Sort renewals")).toHaveValue("az");
    const names = async () =>
      page
        .locator("tr.row .vendor input.cell")
        .evaluateAll((els) =>
          els.map((e) => (e as HTMLInputElement).value.toLowerCase()),
        );
    const asc = await names();
    expect(asc.length).toBeGreaterThan(0);
    expect(asc).toEqual([...asc].sort());
    await vendorHead.getByRole("button").click();
    await expect(vendorHead).toHaveAttribute("aria-sort", "descending");
    expect(await names()).toEqual([...asc].sort().reverse());
    await page
      .getByRole("columnheader", { name: /^Renewal ?Date/ })
      .getByRole("button")
      .click();
    await expect(page.locator("tr.group").first()).toBeVisible();
    // The toolbar Sort dropdown does the same, including back to the schedule.
    await page.getByLabel("Sort renewals").selectOption("za");
    await expect(vendorHead).toHaveAttribute("aria-sort", "descending");
    await expect(page.locator("tr.group")).toHaveCount(0);
    await page.getByLabel("Sort renewals").selectOption("date");
    await expect(vendorHead).not.toHaveAttribute("aria-sort", /./);
    await expect(page.locator("tr.group").first()).toBeVisible();

    const row = page.locator("tr.row", {
      has: page.getByLabel(`Product for ${vendor}`),
    });
    await expect(row).toHaveCount(1);
    await expect(row.getByLabel(`Service start for ${vendor}`)).toHaveValue(
      `2/1/${String(year - 1).slice(2)}`,
    );
    // Previous year comes from last year's record, not re-entry.
    await expect(
      row.getByTitle(`From the FY${year - 1} renewal record`),
    ).toHaveText("$1,000");

    // Edit in place: invoiced amount, Yes/No progress, renewal date.
    await row.getByLabel(`FY${year} invoiced for ${vendor}`).fill("1,100");
    await row.getByLabel(`FY${year} invoiced for ${vendor}`).press("Tab");
    await expect
      .poll(async () => (await mine())[1].confirmedCost)
      .toBe("1100.00");
    await expect(row.locator(".dl")).toHaveText("+10.0%");
    await row.getByLabel(`Quote received for ${vendor}`).selectOption("Y");
    await expect.poll(async () => (await mine())[1].quoteReceived).toBe(true);
    await row
      .getByLabel(`Renewal date for ${vendor}`)
      .fill(`1/20/${String(year).slice(2)}`);
    await row.getByLabel(`Renewal date for ${vendor}`).press("Enter");
    await expect
      .poll(async () => (await mine())[1].renewalDate)
      .toBe(`${year}-01-20`);

    // Comments accumulate with author and time.
    await row.getByLabel(`Comments for ${vendor}: 0`).click();
    await page.getByLabel("New comment").fill("Quote in, 10% uplift.");
    await page.getByLabel("New comment").press("Enter");
    await expect(row.locator(".cm .txt")).toHaveText("Quote in, 10% uplift.");

    // Detail panel: procurement references, comments and change history.
    await row.getByRole("button", { name: `Open ${vendor} details` }).click();
    await drawer.getByLabel("Reseller").fill("SHI");
    await drawer.getByLabel("Reseller").press("Enter");
    await expect.poll(async () => (await mine())[1].reseller).toBe("SHI");
    await drawer.getByRole("tab", { name: /Comments/ }).click();
    await expect(drawer).toContainText("Quote in, 10% uplift.");
    // Comments can be corrected; the edit is marked and kept in history.
    await drawer
      .getByRole("button", { name: /^Edit comment from/ })
      .first()
      .click();
    await drawer.getByLabel("Edit comment").fill("Quote in, 12% uplift.");
    await drawer.getByLabel("Edit comment").press("Enter");
    await expect(drawer).toContainText("Quote in, 12% uplift.");
    await expect(drawer).toContainText("edited");
    await expect(drawer).not.toContainText("Quote in, 10% uplift.");
    await drawer.getByRole("tab", { name: /Change history/ }).click();
    await expect(drawer).toContainText("Quote received: No → Yes");
    await expect(drawer).toContainText("Reseller: Carahsoft → SHI");
    await expect(drawer).toContainText("Comment edited");
    // An entry can be removed from the history shown (the audit record is kept).
    const resellerEvent = drawer.locator(".ev", {
      hasText: "Reseller: Carahsoft → SHI",
    });
    await resellerEvent.hover();
    await resellerEvent
      .getByRole("button", { name: "Remove this entry from history" })
      .click();
    await resellerEvent.getByRole("button", { name: "Remove" }).click();
    await expect(drawer).not.toContainText("Reseller: Carahsoft → SHI");
    await expect(drawer).toContainText("Comment edited");
    const kept = await db.changeEvent.count({
      where: { action: "renewal.historyRemoved" },
    });
    expect(kept).toBeGreaterThan(0);

    // Move to another fiscal year, and back; dates and selection stay put.
    await drawer.getByRole("tab", { name: "Overview" }).click();
    await drawer
      .getByLabel("Move to fiscal year")
      .selectOption(String(year + 2));
    await expect
      .poll(async () => (await mine())[1].periodLabel)
      .toBe(`FY${year + 2}`);
    await expect(page.getByText(`moved to FY${year + 2}`)).toBeVisible();
    expect((await mine())[1].renewalDate).toBe(`${year}-01-20`);
    await drawer.getByLabel("Move to fiscal year").selectOption(String(year));
    await expect
      .poll(async () => (await mine())[1].periodLabel)
      .toBe(`FY${year}`);
    await page.keyboard.press("Escape");

    // Mark renewed and create next year: carried forward, progress reset.
    await row.getByRole("button", { name: `Mark ${vendor} renewed` }).click();
    await page
      .getByRole("button", { name: `Renew & create FY${year + 1}` })
      .click();
    await expect.poll(async () => (await mine()).length).toBe(3);
    const [, renewed, next] = await mine();
    expect(renewed).toMatchObject({
      renewalStatus: "RENEWED",
      confirmedCost: "1100.00",
      periodLabel: `FY${year}`,
    });
    expect(next).toMatchObject({
      priorCycleId: renewed.id,
      periodLabel: `FY${year + 1}`,
      renewalDate: `${year + 1}-01-20`,
      confirmedCost: null,
      estimatedCost: "1100.00",
      reseller: "SHI",
      quoteRequested: false,
      quoteReceived: false,
      reviewFinalized: false,
      reqRequested: false,
      renewalStatus: "NOT_STARTED",
    });
    // Asking again never creates a second next year.
    await post(body(renewed, {}, { createNext: true }), 409);
    await row.getByRole("button", { name: `Reopen ${vendor}` }).click();
    await expect
      .poll(async () => (await mine())[1].renewalStatus)
      .toBe("NOT_STARTED");
    await row.getByRole("button", { name: `Mark ${vendor} renewed` }).click();
    await expect(page.getByRole("dialog")).toContainText(
      `An FY${year + 1} renewal for this product already exists`,
    );
    await page
      .getByRole("button", { name: "Mark renewed", exact: true })
      .last()
      .click();
    await expect
      .poll(async () => (await mine())[1].renewalStatus)
      .toBe("RENEWED");
    expect(await mine()).toHaveLength(3);

    // Earlier, renewed records stay editable.
    await page.goto(`/renewals?renewal=${prior.id}`);
    await page.waitForLoadState("networkidle");
    await expect(drawer).toContainText(`${product} · FY${year - 1}`);
    await drawer.getByLabel(`FY${year - 1} invoiced`).fill("990");
    await drawer.getByLabel(`FY${year - 1} invoiced`).press("Enter");
    await expect
      .poll(async () => (await mine())[0].confirmedCost)
      .toBe("990.00");
    await page.keyboard.press("Escape");

    // Adding inline warns about a duplicate before saving.
    await page.getByRole("button", { name: "Next fiscal year" }).click();
    await page.getByRole("button", { name: "+ Add renewal" }).click();
    await page.getByLabel("New renewal vendor").fill(vendor);
    await page.getByLabel("New renewal product").fill(product);
    await expect(page.locator(".dup")).toContainText(
      `Already tracked in FY${year}`,
    );
    await expect(
      page.getByRole("button", { name: "Save", exact: true }),
    ).toBeDisabled();
    await page.getByLabel("New renewal product").fill(`${product} add-on`);
    await page
      .getByLabel("New renewal renewal date")
      .fill(`3/1/${String(year).slice(2)}`);
    await page.getByLabel("New renewal invoiced amount").fill("250");
    await page.getByRole("button", { name: "Save", exact: true }).click();
    await expect
      .poll(
        async () =>
          (await mine()).find((c) => c.productOrService === `${product} add-on`)
            ?.confirmedCost,
      )
      .toBe("250.00");

    // Alerts: a renewal two months out raises one alert; dismissing it is undoable.
    const soon = shiftMonths(today(), 2);
    await post({
      id: null,
      obligationId: null,
      priorCycleId: null,
      obligation,
      values: newRenewal(entry(vendor, `Alerted ${run}`, soon), 10, fyOf(soon)),
    });
    await page.goto("/renewals");
    await page.waitForLoadState("networkidle");
    if (fyOf(soon) !== fyOf(today()))
      await page.getByRole("button", { name: "Next fiscal year" }).click();
    const card = page.locator(".alist li", { hasText: `Alerted ${run}` });
    await expect(card).toContainText("2 months");
    await expect(card).toContainText("Quote request");
    await card.hover();
    await card.getByRole("button", { name: `Dismiss ${vendor} alert` }).click();
    await expect(card).toHaveCount(0);
    expect(
      (await load(request)).alerts?.some(
        (a) => a.action === "dismissed" && a.milestone === 2,
      ),
    ).toBe(true);
    await page.locator(".toast").getByRole("button", { name: "Undo" }).click();
    await expect(card).toHaveCount(1);

    // Minimum width in both themes, without page overflow.
    const ctx = await browser.newContext({
      viewport: { width: 1280, height: 900 },
      baseURL: testInfo.project.use.baseURL,
    });
    try {
      const view = await ctx.newPage();
      if (!authenticationDisabled) await loginPage(view);
      view.on("pageerror", (e) => errors.push(e.message));
      for (const theme of ["light", "dark"]) {
        await ctx.addCookies([
          {
            name: "pc-theme",
            value: theme,
            url: testInfo.project.use.baseURL!,
          },
        ]);
        await view.goto(`/renewals?renewal=${renewed.id}`);
        await view.waitForLoadState("networkidle");
        expect(
          await view.evaluate(
            () => document.documentElement.scrollWidth <= innerWidth,
          ),
        ).toBe(true);
        await view.screenshot({
          path: testInfo.outputPath(`renewals-${theme}.png`),
        });
      }
    } finally {
      await ctx.close();
    }
    expect(errors).toEqual([]);
  } finally {
    const cycles = await db.renewalCycle.findMany({ where: { vendor } });
    const ids = cycles.map((c) => c.id);
    await db.renewalAlertAck.deleteMany({ where: { cycleId: { in: ids } } });
    await db.renewalComment.deleteMany({ where: { cycleId: { in: ids } } });
    await db.renewalCycle.updateMany({
      where: { id: { in: ids } },
      data: { priorCycleId: null },
    });
    await db.renewalCycle.deleteMany({ where: { id: { in: ids } } });
    await db.renewalObligation.deleteMany({
      where: { id: { in: cycles.map((c) => c.obligationId) } },
    });
    await db.$disconnect();
  }
});
