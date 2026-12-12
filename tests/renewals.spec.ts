import { expect, test } from "@playwright/test";
import { randomUUID } from "node:crypto";
import { database } from "../scripts/database";
import { authenticationDisabled } from "../src/lib/auth-mode";
import { loginPage, signIn } from "./helpers";
import { renewalAmount, type RenewalsData } from "../src/lib/domain/renewals";

test("renewals are added, edited in place, tracked, rolled forward and preserved", async ({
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
    year = new Date().getUTCFullYear() + 3;
  let captureId = "";
  async function load() {
    const r = await request.get("/api/renewals");
    expect(r.status()).toBe(200);
    return (await r.json()).data as RenewalsData;
  }
  const mine = async () =>
    (await load()).cycles
      .filter((c) => c.vendor === vendor)
      .sort((a, b) => a.renewalDate.localeCompare(b.renewalDate));
  const one = async () => (await mine())[0];
  const row = page.locator(".row", {
    has: page.locator(`[aria-label="Product for ${vendor}"]`),
  });
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  try {
    await page.setViewportSize({ width: 1440, height: 1000 });
    await page.goto("/renewals");
    await expect(
      page.getByRole("heading", {
        name: "Maintenance & Renewals",
        exact: true,
      }),
    ).toBeVisible();
    const form = page.getByRole("form", { name: "Add a renewal" });
    await expect(form).toHaveCount(0);
    // Spreadsheet is the default view; the tracked rows below use Track.
    await expect(
      page.getByRole("button", { name: "Spreadsheet", exact: true }),
    ).toHaveAttribute("aria-pressed", "true");
    await page.getByRole("button", { name: "Track", exact: true }).click();
    // This general lifecycle test adds dates across years; assignment tests select a year.
    await page
      .getByRole("group", { name: "Year", exact: true })
      .getByRole("button", { name: "All", exact: true })
      .click();

    // Add: the form only opens when asked for and fills the purchasing details.
    await page
      .getByRole("button", { name: "Add renewal", exact: true })
      .click();
    const add = async (product: string, date: string) => {
      await form.getByLabel("Vendor").fill(vendor);
      await form.getByLabel("Product").fill(product);
      await form.getByLabel("Renewal date").fill(date);
      await form.getByLabel("Current annual cost").fill("$1,200.50");
    };
    await add("First product", `${year}-11-12`);
    await form.getByLabel("Reseller").fill("Synthetic reseller");
    await form.getByLabel("Co-op agreement").fill(`CO-${run}`);
    await form.getByLabel("Co-op contract no.").fill("C-77");
    await form.getByLabel("Comments").fill("First comment");
    await form.getByLabel("Comments").press("Enter");
    await expect(row).toHaveCount(1);
    await expect(form.getByLabel("Vendor")).toHaveValue("");
    await expect(form.getByLabel("Vendor")).toBeFocused();
    await add("Second product", `${year}-12-01`);
    await expect(form.getByLabel("Reseller")).toHaveValue("Synthetic reseller");
    await expect(form.getByLabel("Co-op contract no.")).toHaveValue("C-77");
    await form.getByLabel("Current annual cost").press("Enter");
    await expect(row).toHaveCount(2);
    await form.getByRole("button", { name: "Paste from Excel" }).click();
    await form
      .getByLabel("Paste rows from Excel")
      .fill(
        `Vendor\tProduct\tRenewal Date\n${vendor}\tPasted product\t12/15/${year}\t\tPlanning\t$300\t$350`,
      );
    await form.getByRole("button", { name: "Add 1", exact: true }).click();
    await expect(row).toHaveCount(3);
    await expect(form).toHaveCount(0);
    await page
      .getByRole("group", { name: "Year", exact: true })
      .getByRole("button", { name: `FY${year + 1}`, exact: true })
      .click();
    expect((await mine())[2]).toMatchObject({
      renewalStatus: "PLANNING",
      estimatedCost: "350.00",
    });

    // Edit in place: leaving a field saves it; quick edits all persist.
    const first = row.first();
    await first.getByLabel("Renewal amount for").fill("1500");
    await first.getByLabel("Renewal amount for").press("Tab");
    await expect(first.getByLabel("Current annual cost for")).toBeFocused();
    await first.getByLabel("Current annual cost for").fill("1400.25");
    await first.getByLabel("Comments for").fill("Changed comment");
    await first.getByLabel("Comments for").press("Tab");
    await first
      .getByRole("combobox", { name: /^Renewal status/ })
      .selectOption("NEGOTIATING");
    await expect(first).toContainText("Up 7.1%");
    await expect
      .poll(async () => {
        const c = await one();
        return [c.estimatedCost, c.currentAnnualCost, c.notes, c.renewalStatus];
      })
      .toEqual(["1500.00", "1400.25", "Changed comment", "NEGOTIATING"]);
    await first.getByLabel("Comments for").fill("Abandoned");
    await first.getByLabel("Comments for").press("Escape");
    await expect(first.getByLabel("Comments for")).toHaveValue(
      "Changed comment",
    );
    await first.getByLabel("Renewal amount for").fill("about 5");
    await first.getByLabel("Renewal amount for").press("Tab");
    await expect(first.getByLabel("Renewal amount for")).toHaveValue("$1,500");

    // Co-op panel, and its warning.
    await first.getByRole("button", { name: /^Reseller and co-op/ }).click();
    const panel = page.getByRole("dialog", { name: "Reseller and co-op" });
    await panel.getByLabel("Co-op agreement exp. date").fill(`${year}-06-30`);
    await page.getByRole("heading", { name: "Maintenance & Renewals" }).click();
    await expect(panel).toHaveCount(0);
    await expect(first).toContainText("Co-op expires before renewal");
    await expect
      .poll(async () => (await one()).coOpAgreementExpirationDate)
      .toBe(`${year}-06-30`);

    // A refused save says so and shows what is really stored.
    await page.route("**/api/renewals", (route) =>
      route.request().method() === "POST"
        ? route.fulfill({
            status: 409,
            json: { error: { message: "Record changed" } },
          })
        : route.continue(),
    );
    await first.getByLabel("Comments for").fill("Never stored");
    await first.getByLabel("Comments for").blur();
    await expect(page.locator(".rn [role=alert]")).toContainText(
      "Not saved: Record changed",
    );
    await expect(first.getByLabel("Comments for")).toHaveValue(
      "Changed comment",
    );
    await page.unroute("**/api/renewals");

    // Remove and undo.
    await row.nth(2).hover();
    await row
      .nth(2)
      .getByRole("button", { name: /^Remove/ })
      .click();
    await expect(row).toHaveCount(2);
    await page.getByRole("button", { name: "Undo", exact: true }).click();
    await expect(row).toHaveCount(3);

    // Filters and the spreadsheet share the same records.
    await page.getByLabel("Search renewals").fill("Pasted product");
    await expect(row).toHaveCount(1);
    await page.getByLabel("Search renewals").fill(run);
    await page.getByRole("button", { name: /^Dec: / }).click();
    await expect(row).toHaveCount(2);
    await page.getByRole("button", { name: "Dec ×" }).click();
    await page
      .getByRole("button", { name: "Spreadsheet", exact: true })
      .click();
    await expect(page.getByRole("columnheader")).toHaveText([
      "Vendor",
      "Product",
      "Renewal date",
      "Days remaining",
      "Renewal status",
      "Current annual cost",
      "Renewal amount",
      "Reseller",
      "Co-op agreement",
      "Co-op contract no.",
      "Co-op exp. date",
      "Comments",
      "Remove",
    ]);
    const cell = page.getByLabel(`Product for ${vendor}`).first();
    await cell.fill("Renamed product");
    await cell.press("Enter");
    await expect(page.getByLabel(`Product for ${vendor}`).nth(1)).toBeFocused();
    await expect
      .poll(async () => (await one()).productOrService)
      .toBe("Renamed product");
    await page.getByRole("button", { name: "Track", exact: true }).click();

    // Finish one and start the next year from it. November falls in the next fiscal year.
    await first
      .getByRole("combobox", { name: /^Renewal status/ })
      .selectOption("COMPLETE");
    const done = row.filter({
      has: page.getByText(`Start FY${year + 2} renewal`),
    });
    await done
      .getByRole("button", { name: `Start FY${year + 2} renewal` })
      .click();
    await page.getByRole("button", { name: `See FY${year + 2}` }).click();
    await expect(row).toHaveCount(1);
    await expect(row.getByLabel("Renewal date for")).toHaveValue(
      `${year + 1}-11-12`,
    );
    const cycles = await mine();
    expect(cycles[3]).toMatchObject({
      priorCycleId: cycles[0].id,
      currentAnnualCost: "1500.00",
      estimatedCost: null,
      renewalStatus: "NOT_STARTED",
      coOpContractNumber: "C-77",
      notes: "",
    });
    // The finished year is now history.
    await page
      .getByRole("button", { name: `FY${year + 1}`, exact: true })
      .click();
    await page.getByLabel("Search renewals").fill("Renamed product");
    await expect(row.getByLabel("Renewal amount for")).toBeDisabled();

    // Server rules that protect financial identity.
    const prior = cycles[0],
      data = await load(),
      obligation = data.obligations.find((o) => o.id === prior.obligationId)!;
    const {
      id,
      revision,
      createdAt: _createdAt,
      obligationId,
      priorCycleId,
      ...values
    } = prior;
    void _createdAt;
    const body = {
      id,
      revision,
      obligationId,
      priorCycleId,
      obligation: {
        technologyId: obligation.technologyId,
        coverage: obligation.coverage,
        currency: obligation.currency,
      },
      values,
    };
    expect((await request.post("/api/renewals", { data: body })).status()).toBe(
      409,
    );
    expect(
      (
        await request.post("/api/renewals", {
          data: { ...body, id: cycles[1].id, revision: "stale" },
        })
      ).status(),
    ).toBe(409);
    expect(
      (
        await request.delete("/api/renewals", { data: { id, revision } })
      ).status(),
    ).toBe(409);
    const latest = (await mine())[1];
    expect(
      (
        await request.patch("/api/renewals", {
          data: { cycleId: latest.id, body: "Kept comment" },
        })
      ).status(),
    ).toBe(201);
    expect(
      (
        await request.delete("/api/renewals", {
          data: { id: latest.id, revision: latest.revision },
        })
      ).status(),
    ).toBe(409);
    expect(data.resolved![prior.id]).toEqual(renewalAmount(prior, data.asOf));

    // A capture opens read-only.
    const capture = await request.post("/api/cycles", {
      data: { name: `Renewal capture ${run}`, notes: "Synthetic" },
    });
    expect(capture.status(), await capture.text()).toBe(201);
    captureId = (await capture.json()).data.id;
    await page.goto(`/renewals?renewal=${prior.id}&cycle=${captureId}`);
    await page.getByRole("button", { name: "Track", exact: true }).click();
    await expect(row.first()).toBeVisible();
    await expect(page.getByRole("button", { name: /Add renewal/ })).toHaveCount(
      0,
    );
    await expect(row.first().getByLabel("Comments for")).toBeDisabled();

    // Layout holds at the minimum width in both themes, anywhere in the world.
    const far = await browser.newContext({
      timezoneId: "Pacific/Kiritimati",
      viewport: { width: 1280, height: 900 },
      baseURL: testInfo.project.use.baseURL,
    });
    try {
      const remote = await far.newPage();
      if (!authenticationDisabled) await loginPage(remote);
      remote.on("pageerror", (e) => errors.push(e.message));
      remote.on("console", (m) => {
        if (m.type() === "error") errors.push(m.text());
      });
      for (const theme of ["light", "dark"]) {
        await far.addCookies([
          {
            name: "pc-theme",
            value: theme,
            url: testInfo.project.use.baseURL!,
          },
        ]);
        await remote.goto(`/renewals?renewal=${prior.id}`);
        await remote.waitForLoadState("networkidle");
        for (const view of ["Spreadsheet", "Track"]) {
          await remote.getByRole("button", { name: view, exact: true }).click();
          expect(
            await remote.evaluate(
              () => document.documentElement.scrollWidth <= innerWidth,
            ),
          ).toBe(true);
        }
        await remote.evaluate(() => scrollTo(0, 0));
        await remote.screenshot({
          path: testInfo.outputPath(`renewals-${theme}.png`),
        });
      }
    } finally {
      await far.close();
    }
    expect(errors).toEqual([]);
  } finally {
    if (captureId) {
      await db.capabilitySnapshot.deleteMany({ where: { cycleId: captureId } });
      await db.planningCycle.delete({ where: { id: captureId } });
    }
    const cycles = await db.renewalCycle.findMany({ where: { vendor } });
    const ids = cycles.map((c) => c.id);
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
