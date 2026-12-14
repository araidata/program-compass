import { expect, test } from "@playwright/test";
import { randomUUID } from "node:crypto";
import { database } from "../scripts/database";
import {
  newRenewal,
  nextRenewal,
  renewalValues,
} from "../src/lib/domain/renewal-tracker";
import type { RenewalsData, RenewalCycle } from "../src/lib/domain/renewals";

test("completion retains FY history, generates one annual payment, and retirement stops recurrence", async ({
  page,
  request,
}, testInfo) => {
  test.setTimeout(120000);
  const vendor = `Recurring ${randomUUID().slice(0, 8)}`;
  const obligation = {
    technologyId: null,
    coverage: "additional",
    currency: "USD",
  };
  const load = async () =>
    (await (await request.get("/api/renewals")).json()).data as RenewalsData;
  const mine = async () =>
    (await load()).cycles
      .filter((c) => c.vendor === vendor)
      .sort((a, b) => a.periodStart.localeCompare(b.periodStart));
  const body = (c: RenewalCycle, patch = {}) => ({
    id: c.id,
    revision: c.revision,
    obligationId: c.obligationId,
    priorCycleId: c.priorCycleId,
    obligation,
    values: { ...renewalValues(c), ...patch },
  });
  try {
    const created = await request.post("/api/renewals", {
      data: {
        id: null,
        obligationId: null,
        priorCycleId: null,
        obligation,
        values: newRenewal(
          {
            vendor,
            product: "Annual three-year commitment",
            date: "2087-09-30",
            status: "NOT_STARTED",
            current: "100.00",
            amount: "120.25",
            reseller: "Reseller",
            coOp: "Agreement",
            contract: "Preserve underlying",
            expires: null,
            comments: "Historical notes",
            contractTermYears: 3,
            contractRenewalDate: "2089-09-30",
          },
          10,
        ),
      },
    });
    expect(created.status(), await created.text()).toBe(201);
    const original = (await mine())[0];
    const complete = body(original, { renewalStatus: "COMPLETE" });
    const saved = await request.post("/api/renewals", { data: complete });
    expect(saved.status(), await saved.text()).toBe(201);
    const records = await mine();
    expect(records).toHaveLength(2);
    const [historical, future] = records;
    expect(historical).toMatchObject({
      id: original.id,
      periodLabel: "FY2087",
      confirmedCost: "120.25",
      renewalStatus: "COMPLETE",
      notes: "Historical notes",
      coOpContractNumber: "Preserve underlying",
    });
    expect(historical.completedOn).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    expect(future).toMatchObject({
      priorCycleId: historical.id,
      periodLabel: "FY2088",
      renewalDate: "2088-09-30",
      contractRenewalDate: "2089-09-30",
      estimatedCost: "120.25",
      confirmedCost: null,
      completedOn: null,
      renewalStatus: "NOT_STARTED",
    });
    // Repeated and concurrent completion attempts cannot create another successor.
    const repeated = await Promise.all([
      request.post("/api/renewals", { data: complete }),
      request.post("/api/renewals", { data: complete }),
    ]);
    expect(repeated.every((r) => [201, 409].includes(r.status()))).toBe(true);
    expect(await mine()).toHaveLength(2);
    expect(
      (
        await request.post("/api/renewals", {
          data: body(historical, { renewalDate: "2088-10-01" }),
        })
      ).status(),
    ).toBe(409);
    expect(
      (
        await request.delete("/api/renewals", { data: { fiscalYear: 2087 } })
      ).status(),
    ).toBe(409);
    const edit = await request.post("/api/renewals", {
      data: body(future, { estimatedCost: "130.50" }),
    });
    expect(edit.status(), await edit.text()).toBe(201);
    expect((await mine())[0]).toEqual(historical);
    // A planned non-renewal remains reversible; actual retirement closes the agreement.
    const planning = await request.post("/api/renewals", {
      data: body((await mine())[1], { renewalStatus: "NON_RENEWAL_PLANNED" }),
    });
    expect(planning.status(), await planning.text()).toBe(201);
    expect(
      (await load()).obligations.find((o) => o.id === future.obligationId)
        ?.retiredOn,
    ).toBeNull();
    const reconsidered = await request.post("/api/renewals", {
      data: body((await mine())[1], { renewalStatus: "NOT_STARTED" }),
    });
    expect(reconsidered.status(), await reconsidered.text()).toBe(201);
    const errors: string[] = [];
    page.on("pageerror", (e) => errors.push(e.message));
    await page.setViewportSize({ width: 1280, height: 900 });
    await page.goto(`/renewals?renewal=${historical.id}`);
    await expect(
      page.getByRole("columnheader", { name: /Co-op contract/ }),
    ).toHaveCount(0);
    await expect(
      page
        .locator(`[data-renewal="${historical.id}"]`)
        .getByLabel(`Renewal amount for ${vendor}`),
    ).toBeDisabled();
    await page.getByRole("button", { name: "FY2088", exact: true }).click();
    await expect(page.locator(`[data-renewal="${future.id}"]`)).toBeVisible();
    await page
      .locator(`[data-renewal="${future.id}"]`)
      .getByLabel(`Renewal status for ${vendor}`)
      .selectOption("RETIRED");
    await expect
      .poll(async () => (await mine())[1].renewalStatus)
      .toBe("RETIRED");
    const retired = (await mine())[1];
    expect(
      (await load()).obligations.find((o) => o.id === retired.obligationId)
        ?.retiredOn,
    ).toBeTruthy();
    expect(
      (
        await request.post("/api/renewals", {
          data: body(retired, { renewalStatus: "COMPLETE" }),
        })
      ).status(),
    ).toBe(409);
    expect(await mine()).toHaveLength(2);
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
        if (view === "Spreadsheet") {
          const heights = await page
            .locator(".sheet tbody tr")
            .evaluateAll((rows) =>
              rows.map((row) => row.getBoundingClientRect().height),
            );
          expect(heights.length).toBeGreaterThan(0);
          expect(Math.max(...heights)).toBeLessThanOrEqual(40);
          await page
            .getByLabel(`Contract renewal for ${vendor}`)
            .scrollIntoViewIfNeeded();
          await page.screenshot({
            path: testInfo.outputPath(`compact-sheet-${theme}.png`),
          });
        }
        expect(
          await page.evaluate(
            () => document.documentElement.scrollWidth <= innerWidth,
          ),
        ).toBe(true);
      }
      await page.screenshot({
        path: testInfo.outputPath(`recurring-${theme}.png`),
      });
    }
    expect(errors).toEqual([]);
  } finally {
    const db = database();
    try {
      const cycles = await db.renewalCycle.findMany({ where: { vendor } });
      await db.renewalCycle.updateMany({
        where: { vendor },
        data: { priorCycleId: null },
      });
      await db.renewalCycle.deleteMany({ where: { vendor } });
      await db.renewalObligation.deleteMany({
        where: { id: { in: cycles.map((c) => c.obligationId) } },
      });
    } finally {
      await db.$disconnect();
    }
  }
});

test("completion reuses an independently edited future annual record", async ({
  request,
}) => {
  const vendor = `Existing future ${randomUUID().slice(0, 8)}`;
  const obligation = {
    technologyId: null,
    coverage: "additional",
    currency: "USD",
  };
  const load = async () =>
    (await (await request.get("/api/renewals")).json()).data as RenewalsData;
  const mine = async () =>
    (await load()).cycles
      .filter((c) => c.vendor === vendor)
      .sort((a, b) => a.periodStart.localeCompare(b.periodStart));
  try {
    const created = await request.post("/api/renewals", {
      data: {
        id: null,
        obligationId: null,
        priorCycleId: null,
        obligation,
        values: newRenewal(
          {
            vendor,
            product: "Independent future estimate",
            date: "2087-10-01",
            status: "NOT_STARTED",
            current: "100.00",
            amount: "125.00",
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
    expect(created.status(), await created.text()).toBe(201);
    const current = (await mine())[0];
    const added = await request.post("/api/renewals", {
      data: {
        id: null,
        obligationId: current.obligationId,
        priorCycleId: null,
        obligation,
        values: {
          ...nextRenewal(current, "2087-01-01"),
          estimatedCost: "177.77",
          notes: "Future notes",
        },
      },
    });
    expect(added.status(), await added.text()).toBe(201);
    const completed = await request.post("/api/renewals", {
      data: {
        id: current.id,
        revision: current.revision,
        obligationId: current.obligationId,
        priorCycleId: current.priorCycleId,
        obligation,
        values: { ...renewalValues(current), renewalStatus: "COMPLETE" },
      },
    });
    expect(completed.status(), await completed.text()).toBe(201);
    const records = await mine();
    expect(records).toHaveLength(2);
    expect(records[1]).toMatchObject({
      priorCycleId: current.id,
      estimatedCost: "177.77",
      notes: "Future notes",
      periodLabel: "FY2089",
    });
  } finally {
    const db = database();
    try {
      const cycles = await db.renewalCycle.findMany({ where: { vendor } });
      await db.renewalCycle.updateMany({
        where: { vendor },
        data: { priorCycleId: null },
      });
      await db.renewalCycle.deleteMany({ where: { vendor } });
      await db.renewalObligation.deleteMany({
        where: { id: { in: cycles.map((c) => c.obligationId) } },
      });
    } finally {
      await db.$disconnect();
    }
  }
});
