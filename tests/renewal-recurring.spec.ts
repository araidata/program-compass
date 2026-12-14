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
    const correction = await request.post("/api/renewals", {
      data: body(historical, {
        confirmedCost: "125.75",
        completedOn: "2087-09-29",
        notes: "Corrected historical actual",
      }),
    });
    expect(correction.status(), await correction.text()).toBe(201);
    const corrected = (await mine())[0];
    expect(corrected).toMatchObject({
      confirmedCost: "125.75",
      completedOn: "2087-09-29",
      notes: "Corrected historical actual",
      renewalStatus: "COMPLETE",
    });
    expect((await mine())[1]).toEqual(future);
    const edit = await request.post("/api/renewals", {
      data: body(future, { estimatedCost: "130.50" }),
    });
    expect(edit.status(), await edit.text()).toBe(201);
    expect((await mine())[0]).toEqual(corrected);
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
    ).toBeEnabled();
    await page
      .getByRole("button", { name: "Spreadsheet", exact: true })
      .click();
    const historyRow = page.locator(`[data-renewal="${historical.id}"]`);
    await historyRow
      .getByLabel(`Completion date for ${vendor}`)
      .fill("2087-09-28");
    await historyRow.getByLabel(`Completion date for ${vendor}`).blur();
    await expect
      .poll(async () => (await mine())[0].completedOn)
      .toBe("2087-09-28");
    await historyRow.getByLabel(`Renewal amount for ${vendor}`).click();
    await historyRow.getByLabel(`Renewal amount for ${vendor}`).fill("127.50");
    await historyRow.getByLabel(`Renewal amount for ${vendor}`).blur();
    await expect
      .poll(async () => (await mine())[0].confirmedCost)
      .toBe("127.50");
    await historyRow
      .getByLabel(`Renewal date for ${vendor}`)
      .fill("2087-09-29");
    await historyRow.getByLabel(`Renewal date for ${vendor}`).blur();
    await expect
      .poll(async () => (await mine())[0].renewalDate)
      .toBe("2087-09-29");
    expect((await mine())[0].serviceEnd).toBe(historical.serviceEnd);
    expect((await mine())[1].estimatedCost).toBe("130.50");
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
          data: body(retired, {
            estimatedCost: "140.00",
            notes: "Retirement corrected",
          }),
        })
      ).status(),
    ).toBe(201);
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
    // Deleting completed history keeps the next annual payment intact. Undo
    // restores the same row, children and recurrence link without another year.
    const comment = await request.patch("/api/renewals", {
      data: { cycleId: historical.id, body: "Historical receipt" },
    });
    expect(comment.status(), await comment.text()).toBe(201);
    const db = database();
    try {
      await db.renewalProduct.create({
        data: {
          id: randomUUID(),
          cycleId: historical.id,
          description: "Historical scope",
          currentQuantity: 3,
          proposedQuantity: 4,
          action: "KEEP",
        },
      });
    } finally {
      await db.$disconnect();
    }
    const beforeDelete = (await mine())[0];
    const nextBeforeDelete = (await mine())[1];
    const removed = await request.delete("/api/renewals", {
      data: { id: beforeDelete.id, revision: beforeDelete.revision },
    });
    expect(removed.status(), await removed.text()).toBe(200);
    const restoreEventId = (await removed.json()).data.restoreEventId;
    expect(await mine()).toHaveLength(1);
    expect((await mine())[0]).toMatchObject({
      ...nextBeforeDelete,
      priorCycleId: null,
      revision: expect.any(String),
    });
    const restored = await request.post("/api/renewals", {
      data: { ...body(beforeDelete), id: null, restoreEventId },
    });
    expect(restored.status(), await restored.text()).toBe(201);
    expect((await mine())[0]).toEqual({
      ...beforeDelete,
      revision: expect.any(String),
    });
    expect((await mine())[1]).toMatchObject({
      ...nextBeforeDelete,
      revision: expect.any(String),
    });
    const restoredData = await load();
    expect(
      restoredData.comments.some(
        (c) => c.cycleId === historical.id && c.body === "Historical receipt",
      ),
    ).toBe(true);
    expect(
      (restoredData.products ?? []).some(
        (p) =>
          p.cycleId === historical.id && p.description === "Historical scope",
      ),
    ).toBe(true);
    // Done years can also be deleted as a group; later retirement stays intact.
    const deletedYear = await request.delete("/api/renewals", {
      data: { fiscalYear: 2087 },
    });
    expect(deletedYear.status(), await deletedYear.text()).toBe(200);
    expect(await mine()).toHaveLength(1);
    const last = (await mine())[0];
    const reopen = await request.post("/api/renewals", {
      data: body(last, { renewalStatus: "NOT_STARTED" }),
    });
    expect(reopen.status(), await reopen.text()).toBe(201);
    expect(
      (await load()).obligations.find((o) => o.id === last.obligationId)
        ?.retiredOn,
    ).toBeNull();
    const finish = await request.post("/api/renewals", {
      data: body((await mine())[0], { renewalStatus: "COMPLETE" }),
    });
    expect(finish.status(), await finish.text()).toBe(201);
    expect(await mine()).toHaveLength(2);
    const next = (await mine())[1];
    expect(
      (
        await request.delete("/api/renewals", {
          data: { id: next.id, revision: next.revision },
        })
      ).status(),
    ).toBe(200);
    const editDone = await request.post("/api/renewals", {
      data: body((await mine())[0], { notes: "Keep deleted future deleted" }),
    });
    expect(editDone.status(), await editDone.text()).toBe(201);
    expect(await mine()).toHaveLength(1);
    expect(errors).toEqual([]);
  } finally {
    const db = database();
    try {
      const cycles = await db.renewalCycle.findMany({ where: { vendor } });
      await db.renewalCycle.updateMany({
        where: { vendor },
        data: { priorCycleId: null },
      });
      await db.renewalComment.deleteMany({
        where: { cycleId: { in: cycles.map((c) => c.id) } },
      });
      await db.renewalProduct.deleteMany({
        where: { cycleId: { in: cycles.map((c) => c.id) } },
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
