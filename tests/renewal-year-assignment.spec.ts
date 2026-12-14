import { expect, test } from "@playwright/test";
import { randomUUID } from "node:crypto";
import { database } from "../scripts/database";
import { newRenewal } from "../src/lib/domain/renewal-tracker";
import type { RenewalsData } from "../src/lib/domain/renewals";

test("renewals stay in the selected fiscal year until explicitly sent", async ({
  page,
  request,
}, testInfo) => {
  test.setTimeout(120000);
  const vendor = `Year assignment ${randomUUID().slice(0, 8)}`;
  try {
    const response = await request.post("/api/renewals", {
      data: {
        id: null,
        obligationId: null,
        priorCycleId: null,
        obligation: {
          technologyId: null,
          coverage: "additional",
          currency: "USD",
        },
        values: newRenewal(
          {
            vendor,
            product: "Existing entry",
            date: "2081-06-15",
            current: "100.00",
            amount: "120.00",
            status: "NOT_STARTED",
            reseller: "",
            coOp: "",
            contract: "",
            expires: null,
            comments: "",
          },
          10,
        ),
      },
    });
    expect(response.status(), await response.text()).toBe(201);
    const id = (await response.json()).data.id;
    const errors: string[] = [];
    page.on("pageerror", (e) => errors.push(e.message));
    await page.setViewportSize({ width: 1280, height: 900 });
    await page.goto(`/renewals?renewal=${id}`);
    const years = page.getByRole("group", { name: "Year", exact: true });
    const selected = years.getByRole("button", { name: "FY2081", exact: true });
    const load = async () =>
      (await (await request.get("/api/renewals")).json()).data as RenewalsData;
    await expect(selected).toHaveAttribute("aria-pressed", "true");
    const sheetTop = (await page.locator(".sheet").boundingBox())!.y;
    await page
      .getByRole("button", { name: "Hide summary", exact: true })
      .click();
    await expect(page.locator("#renewal-summary")).toBeHidden();
    expect((await page.locator(".sheet").boundingBox())!.y).toBeLessThan(
      sheetTop - 150,
    );
    await page.screenshot({
      path: testInfo.outputPath("collapsed-summary.png"),
    });
    await years.getByRole("button", { name: "All", exact: true }).click();
    await selected.click();
    await expect(page.locator("#renewal-summary")).toBeHidden();
    await page
      .getByRole("button", { name: "Show summary", exact: true })
      .click();
    await expect(page.locator("#renewal-summary")).toBeVisible();

    await page
      .getByRole("button", { name: "Add renewal", exact: true })
      .click();
    const form = page.getByRole("form", { name: "Add a renewal" });
    await form.getByLabel("Vendor", { exact: true }).fill(vendor);
    await form.getByLabel("Product", { exact: true }).fill("New entry");
    await form.getByLabel("Renewal date", { exact: true }).fill("2081-11-12");
    await expect(
      form.getByLabel("Service start date", { exact: true }),
    ).toHaveValue("2080-12-01");
    await form
      .getByLabel("Service start date", { exact: true })
      .fill("2081-04-01");
    await page.screenshot({
      path: testInfo.outputPath("service-start-form.png"),
    });
    await form
      .getByRole("button", { name: "Add renewal", exact: true })
      .click();
    await expect
      .poll(
        async () =>
          (await load()).cycles.filter((c) => c.vendor === vendor).length,
      )
      .toBe(2);
    await expect
      .poll(
        async () =>
          (await load()).cycles.find(
            (c) => c.vendor === vendor && c.productOrService === "New entry",
          )?.serviceStart,
      )
      .toBe("2081-04-01");
    await page.keyboard.press("Escape");
    await expect(selected).toHaveAttribute("aria-pressed", "true");
    const rows = page.locator(".sheet tbody tr");
    await expect(
      rows.filter({
        has: page.getByRole("button", { name: "Send to FY2082", exact: true }),
      }),
    ).toHaveClass("year-mismatch");
    await page.reload();
    const created = (await load()).cycles.find(
      (c) => c.vendor === vendor && c.productOrService === "New entry",
    )!;
    await expect(
      page
        .locator(`[data-renewal="${created.id}"]`)
        .getByLabel(`Service start date for ${vendor}`),
    ).toHaveValue("2081-04-01");
    await expect(selected).toHaveAttribute("aria-pressed", "true");
    await expect(
      page.getByRole("button", { name: "Send to FY2082", exact: true }),
    ).toHaveCount(1);
    const existing = page.locator(`[data-renewal="${id}"]`);
    await existing.getByLabel(`Renewal date for ${vendor}`).fill("2081-10-01");
    await existing.getByLabel(`Renewal date for ${vendor}`).blur();
    await expect
      .poll(
        async () => (await load()).cycles.find((c) => c.id === id)?.renewalDate,
      )
      .toBe("2081-10-01");
    await expect(selected).toHaveAttribute("aria-pressed", "true");
    await expect(
      page.getByRole("button", { name: "Send to FY2082", exact: true }),
    ).toHaveCount(2);
    for (const theme of ["light", "dark"]) {
      await page.context().addCookies([
        {
          name: "pc-theme",
          value: theme,
          url: testInfo.project.use.baseURL!,
        },
      ]);
      await page.reload();
      for (const view of ["Spreadsheet", "Track"]) {
        await page.getByRole("button", { name: view, exact: true }).click();
        await expect(
          page.getByText("Renewal date is in FY2082", { exact: true }),
        ).toHaveCount(2);
        expect(
          await page.evaluate(
            () => document.documentElement.scrollWidth <= innerWidth,
          ),
        ).toBe(true);
        await page.screenshot({
          path: testInfo.outputPath(`${theme}-${view}.png`),
        });
      }
    }
    await existing
      .getByRole("button", { name: "Send to FY2082", exact: true })
      .click();
    await expect(existing).toHaveCount(0);
    await expect(selected).toHaveAttribute("aria-pressed", "true");
    await expect
      .poll(
        async () => (await load()).cycles.find((c) => c.id === id)?.periodLabel,
      )
      .toBe("FY2082");
    await page.reload();
    // A deep link opens the entry's new assigned year; ordinary edits never switch years.
    await expect(
      years.getByRole("button", { name: "FY2082", exact: true }),
    ).toHaveAttribute("aria-pressed", "true");
    await expect(page.locator(`[data-renewal="${id}"]`)).toBeVisible();
    await selected.click();
    await page
      .getByRole("button", { name: "Delete FY2081", exact: true })
      .click();
    await page
      .getByRole("dialog")
      .getByRole("button", { name: "Delete FY2081", exact: true })
      .click();
    await expect
      .poll(
        async () =>
          (await load()).cycles.filter((c) => c.vendor === vendor).length,
      )
      .toBe(1);
    expect((await load()).cycles.find((c) => c.id === id)?.periodLabel).toBe(
      "FY2082",
    );
    expect(errors).toEqual([]);
  } finally {
    const db = database();
    try {
      const cycles = await db.renewalCycle.findMany({ where: { vendor } });
      await db.renewalCycle.deleteMany({ where: { vendor } });
      await db.renewalObligation.deleteMany({
        where: { id: { in: cycles.map((c) => c.obligationId) } },
      });
    } finally {
      await db.$disconnect();
    }
  }
});
