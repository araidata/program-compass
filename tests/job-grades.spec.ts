import {
  expect,
  test,
  type APIRequestContext,
  type Page,
} from "@playwright/test";
import { randomUUID } from "node:crypto";
import { readFile } from "node:fs/promises";
import { database } from "../scripts/database";
import { initialJobGrades } from "../src/lib/domain/job-grade-schedule";
import { navigationGroups } from "../src/lib/navigation";

test.use({ actionTimeout: 15000 });

async function workforce(request: APIRequestContext) {
  const r = await request.get("/api/workforce");
  expect(r.status(), await r.text()).toBe(200);
  return (await r.json()).data;
}
async function csvDownload(page: Page, button: string) {
  const waiting = page.waitForEvent("download");
  await page.getByRole("button", { name: button }).click();
  const path = await (await waiting).path();
  return readFile(path!, "utf8");
}

test("grade saves derive authoritative costs, update atomically, preserve captures and protect revisions", async ({
  request,
}) => {
  test.setTimeout(180000);
  const client = database();
  const code = `T${randomUUID().replaceAll("-", "").slice(0, 10).toUpperCase()}`;
  const ids: string[] = [];
  let cycleId = "";
  const schedule = async (data: unknown) =>
    request.patch("/api/workforce/job-grades", { data });
  try {
    const original = await workforce(request);
    for (const grade of initialJobGrades)
      expect(
        original.jobGrades.find((g: { code: string }) => g.code === grade.code),
      ).toMatchObject(grade);
    const created = await schedule({
      grades: [{ code, annualSalary: 100000, sortOrder: 100, revision: null }],
      removed: [],
    });
    expect(created.status(), await created.text()).toBe(200);
    const base = {
      title: `Synthetic grade ${code}`,
      pillarId: null,
      status: "proposed",
      fte: 0.5,
      annualCost: 1,
      annualSalary: 1,
      benefitsRate: 1,
      currency: "EUR",
      startYear: 2027,
      justification: "Synthetic staffing decision",
    };
    const r = await request.post("/api/workforce", {
      data: { kind: "position", values: { ...base, jobGradeCode: code } },
    });
    expect(r.status(), await r.text()).toBe(201);
    const id = (await r.json()).data.id;
    ids.push(id);
    let p = (await workforce(request)).positions.find(
      (p: { id: string }) => p.id === id,
    );
    expect(p).toMatchObject({
      annualSalary: 100000,
      annualCost: 65225,
      benefitsRate: null,
      currency: "USD",
      jobGradeCode: code,
    });
    const bad = await request.post("/api/workforce", {
      data: { kind: "position", values: { ...base, jobGradeCode: "UNKNOWN" } },
    });
    expect(bad.status()).toBe(400);
    const fresh = await request.post("/api/workforce", {
      data: { kind: "position", values: base },
    });
    expect(fresh.status()).toBe(201);
    const freshId = (await fresh.json()).data.id;
    ids.push(freshId);
    expect(
      (await workforce(request)).positions.find(
        (p: { id: string }) => p.id === freshId,
      ),
    ).toMatchObject({ annualCost: null, annualSalary: null });
    const legacy = await client.position.create({
      data: {
        title: `Synthetic legacy ${code}`,
        fte: 1,
        status: "filled",
        annualSalary: 185000,
        benefitsRate: 0.3,
        annualCost: 240500,
      },
    });
    ids.push(legacy.id);
    const legacySaved = await request.patch(`/api/workforce/${legacy.id}`, {
      data: {
        kind: "position",
        revision: legacy.updatedAt.toISOString(),
        values: {
          ...base,
          fte: 1,
          title: legacy.title,
          annualSalary: 1,
          annualCost: 1,
        },
      },
    });
    expect(legacySaved.status(), await legacySaved.text()).toBe(200);
    expect(
      (await workforce(request)).positions.find(
        (p: { id: string }) => p.id === legacy.id,
      ),
    ).toMatchObject({
      annualSalary: 185000,
      benefitsRate: 0.3,
      annualCost: 240500,
    });
    const capture = await request.post("/api/cycles", {
      data: { name: `Synthetic grade capture ${code}`, notes: null },
    });
    expect(capture.status(), await capture.text()).toBe(201);
    cycleId = (await capture.json()).data.id;
    const before = await client.planningCycle.findUniqueOrThrow({
      where: { id: cycleId },
    });
    const captured = JSON.stringify(before.dataset);
    const g = (await workforce(request)).jobGrades.find(
      (g: { code: string }) => g.code === code,
    );
    const updated = await schedule({
      grades: [
        {
          code,
          annualSalary: 120000,
          sortOrder: g.sortOrder,
          revision: g.revision,
        },
      ],
      removed: [],
    });
    expect(updated.status(), await updated.text()).toBe(200);
    expect((await updated.json()).data.affectedPositions).toBe(1);
    p = (await workforce(request)).positions.find(
      (p: { id: string }) => p.id === id,
    );
    expect(p).toMatchObject({ annualSalary: 120000, annualCost: 77290 });
    expect(
      JSON.stringify(
        (
          await client.planningCycle.findUniqueOrThrow({
            where: { id: cycleId },
          })
        ).dataset,
      ),
    ).toBe(captured);
    expect(
      JSON.parse(captured).workforce.jobGrades.find(
        (g: { code: string }) => g.code === code,
      ).annualSalary,
    ).toBe(100000);
    const stale = await schedule({
      grades: [
        { code, annualSalary: 1, sortOrder: g.sortOrder, revision: g.revision },
      ],
      removed: [],
    });
    expect(stale.status()).toBe(409);
    const stalePosition = await request.patch(`/api/workforce/${id}`, {
      data: {
        kind: "position",
        revision: "stale",
        values: { ...base, jobGradeCode: code },
      },
    });
    expect(stalePosition.status()).toBe(409);
    const current = (await workforce(request)).jobGrades.find(
      (g: { code: string }) => g.code === code,
    );
    const unused = `${code}U`;
    expect(
      (
        await schedule({
          grades: [
            { code: unused, annualSalary: 10, sortOrder: 101, revision: null },
          ],
          removed: [],
        })
      ).status(),
    ).toBe(200);
    const unusedGrade = (await workforce(request)).jobGrades.find(
      (g: { code: string }) => g.code === unused,
    );
    const blocked = await schedule({
      grades: [],
      removed: [
        { code: unused, revision: unusedGrade.revision },
        { code, revision: current.revision },
      ],
    });
    expect(blocked.status()).toBe(409);
    expect(
      await client.jobGrade.findUnique({ where: { code: unused } }),
    ).not.toBeNull();
    await schedule({
      grades: [],
      removed: [{ code: unused, revision: unusedGrade.revision }],
    });
    const { id: omitId, revision, statusReview, ...values } = p;
    void omitId;
    void statusReview;
    const cleared = await request.patch(`/api/workforce/${id}`, {
      data: {
        kind: "position",
        revision,
        values: { ...values, jobGradeCode: null },
      },
    });
    expect(cleared.status(), await cleared.text()).toBe(200);
    expect(
      (await workforce(request)).positions.find(
        (p: { id: string }) => p.id === id,
      ),
    ).toMatchObject({
      annualSalary: null,
      annualCost: null,
      benefitsRate: null,
      jobGradeCode: null,
    });
  } finally {
    if (cycleId) {
      await client.capabilitySnapshot.deleteMany({ where: { cycleId } });
      await client.planningCycle.delete({ where: { id: cycleId } });
    }
    await client.position.deleteMany({ where: { id: { in: ids } } });
    await client.jobGrade.deleteMany({ where: { code: { startsWith: code } } });
    await client.changeEvent.deleteMany({
      where: {
        OR: [{ entityId: { in: [...ids, code, `${code}U`, cycleId] } }],
      },
    });
    await client.$disconnect();
  }
});

test("desktop compensation is hidden until revealed in editor, CSV, funding, reports and print", async ({
  page,
  request,
}, testInfo) => {
  test.setTimeout(180000);
  const client = database();
  const run = randomUUID();
  let id = "",
    costId = "",
    scenarioId = "";
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  try {
    const r = await request.post("/api/workforce", {
      data: {
        kind: "position",
        values: {
          title: `Synthetic compensation ${run}`,
          pillarId: null,
          status: "filled",
          fte: 1,
          annualCost: null,
          jobGradeCode: "IT1",
          currency: "USD",
          startYear: 2027,
          justification: "Synthetic staffing decision",
        },
      },
    });
    expect(r.status(), await r.text()).toBe(201);
    id = (await r.json()).data.id;
    const methods = (await (await request.get("/api/methods")).json()).data;
    const scenario = await request.post("/api/finance", {
      data: {
        kind: "scenario",
        values: {
          title: `Synthetic compensation plan ${run}`,
          kind: "existing-funding",
          methodVersionId: methods.id,
          startYear: 2027,
          fiscalStartMonth: 1,
          currency: "USD",
          active: true,
          source: "Synthetic test",
        },
      },
    });
    expect(scenario.status(), await scenario.text()).toBe(201);
    scenarioId = (await scenario.json()).data.id;
    await page.setViewportSize({ width: 1280, height: 900 });
    await page.goto(`/workforce?view=positions&search=${run}`);
    const toggle = () =>
      page.getByRole("checkbox", { name: "Show compensation details" }).first();
    await expect(toggle()).not.toBeChecked();
    await expect(
      page.getByRole("columnheader", { name: "Annual cost", exact: true }),
    ).toHaveCount(0);
    const hiddenCsv = await csvDownload(page, "Export CSV");
    expect(hiddenCsv).not.toContain("Annual cost");
    expect(hiddenCsv).not.toContain("99040.8");
    await page
      .getByRole("button", {
        name: `Synthetic compensation ${run}`,
        exact: true,
      })
      .click();
    const dialog = page.getByRole("dialog");
    await expect(
      dialog.getByRole("combobox", { name: "Job grade", exact: true }),
    ).toHaveCount(0);
    await dialog
      .getByRole("checkbox", { name: "Show compensation details" })
      .check();
    await expect(
      dialog.getByRole("combobox", { name: "Job grade", exact: true }),
    ).toHaveValue("IT1");
    await expect(dialog.getByText("$99,040.80", { exact: true })).toBeVisible();
    await dialog.getByLabel("Position FTE", { exact: true }).fill("0.5");
    await expect(dialog.getByText("$49,520.40", { exact: true })).toBeVisible();
    await dialog
      .getByRole("combobox", { name: "Job grade", exact: true })
      .selectOption("IT2");
    await expect(dialog.getByText("$52,119.78", { exact: true })).toBeVisible();
    await dialog
      .getByRole("combobox", { name: "Job grade", exact: true })
      .selectOption("IT1");
    await expect(dialog.getByText("$49,520.40", { exact: true })).toBeVisible();
    await dialog
      .getByText("Fully Burdened Annual Cost", { exact: true })
      .scrollIntoViewIfNeeded();
    await page.screenshot({
      path: testInfo.outputPath("position-compensation-1280.png"),
      fullPage: false,
    });
    await dialog.getByRole("button", { name: "Save", exact: true }).click();
    await expect(dialog).not.toBeVisible();
    expect(
      (await workforce(request)).positions.find(
        (p: { id: string }) => p.id === id,
      ).annualCost,
    ).toBe(49520.4);
    const shownCsv = await csvDownload(page, "Export CSV");
    expect(shownCsv).toContain("Job grade");
    expect(shownCsv).toContain("49520.4");
    await toggle().uncheck();
    await page.emulateMedia({ media: "print" });
    await expect(
      page.getByRole("columnheader", { name: "Annual cost", exact: true }),
    ).toHaveCount(0);
    await page.emulateMedia({ media: "screen" });
    await page.evaluate(() => window.scrollTo({ left: 0, top: 0 }));
    // Print media resets the shell margin; wait for its screen transition to finish.
    await expect
      .poll(
        async () =>
          (
            await page
              .getByRole("heading", { name: "Workforce", exact: true })
              .boundingBox()
          )?.x ?? 0,
      )
      .toBeGreaterThanOrEqual(271);
    await page.screenshot({
      path: testInfo.outputPath("workforce-hidden-1280.png"),
      fullPage: true,
    });
    await toggle().focus();
    await page.keyboard.press("Space");
    await expect(toggle()).toBeChecked();
    await page.reload();
    await expect(toggle()).not.toBeChecked();
    await page.goto("/settings?tab=workforce");
    await expect(toggle()).not.toBeChecked();
    await expect(
      page.getByRole("table", { name: "Job grade salary schedule" }),
    ).toHaveCount(0);
    await toggle().check();
    await expect(
      page.getByRole("textbox", { name: "Grade code row 1", exact: true }),
    ).toHaveValue("IT1");
    await page.screenshot({
      path: testInfo.outputPath("grades-revealed-1280.png"),
      fullPage: false,
    });
    const salaryInput = page.getByRole("spinbutton", {
      name: "Annual salary IT1",
      exact: true,
    });
    const originalSalary = Number(await salaryInput.inputValue());
    const affected = await client.position.count({
      where: { jobGradeCode: "IT1" },
    });
    try {
      await salaryInput.fill(String(originalSalary + 100));
      await expect(
        page.getByText(
          `${affected} live positions will be recalculated. Referenced grades cannot be removed.`,
        ),
      ).toBeVisible();
      await page
        .getByRole("button", { name: "Save salary schedule", exact: true })
        .click();
      await expect(
        page.getByRole("status").filter({ hasText: "Salary schedule saved" }),
      ).toContainText(
        `Salary schedule saved; ${affected} positions recalculated.`,
      );
      expect(
        (await workforce(request)).positions.find(
          (p: { id: string }) => p.id === id,
        ).annualSalary,
      ).toBe(originalSalary + 100);
    } finally {
      const grade = (await workforce(request)).jobGrades.find(
        (g: { code: string }) => g.code === "IT1",
      );
      const reset = await request.patch("/api/workforce/job-grades", {
        data: {
          grades: [
            {
              code: "IT1",
              annualSalary: originalSalary,
              sortOrder: grade.sortOrder,
              revision: grade.revision,
            },
          ],
          removed: [],
        },
      });
      expect(reset.status(), await reset.text()).toBe(200);
    }
    await page.goto(`/roadmap/plan?scenario=${scenarioId}&view=costs`);
    await expect(toggle()).not.toBeChecked();
    const line = page.getByRole("row").filter({
      has: page.getByRole("button", {
        name: `Synthetic compensation ${run}`,
        exact: true,
      }),
    });
    await expect(line).toContainText("Hidden");
    const hiddenPlanningCsv = await csvDownload(page, "Export planning CSV");
    const hiddenPositionRow = hiddenPlanningCsv
      .split("\n")
      .find((row) => row.includes(`position:${id}:resource-recurring`));
    expect(hiddenPositionRow).toContain("Hidden");
    expect(hiddenPositionRow).not.toContain("49520.4");
    await toggle().check();
    await expect(line).toContainText("49520.4");
    await page
      .getByRole("button", {
        name: `Synthetic compensation ${run}`,
        exact: true,
      })
      .click();
    await expect(
      page.getByRole("dialog").getByLabel("Amount", { exact: false }),
    ).toBeVisible();
    await page
      .getByRole("dialog")
      .getByRole("checkbox", { name: "Show compensation details" })
      .uncheck();
    await expect(
      page.getByRole("dialog").getByLabel("Amount", { exact: false }),
    ).toHaveCount(0);
    await page
      .getByRole("dialog")
      .getByRole("checkbox", { name: "Show compensation details" })
      .check();
    await page
      .getByRole("dialog")
      .getByRole("button", { name: "Create", exact: true })
      .click();
    await expect(page.getByRole("dialog")).not.toBeVisible();
    costId = (
      await client.financialCost.findFirstOrThrow({ where: { positionId: id } })
    ).id;
    await page.reload();
    await page
      .getByRole("button", {
        name: `Synthetic compensation ${run}`,
        exact: true,
      })
      .click();
    await page
      .getByRole("dialog")
      .getByText("Assessment history", { exact: true })
      .click();
    await expect(page.getByRole("dialog").locator("pre")).toContainText(
      "Compensation history hidden",
    );
    await page
      .getByRole("dialog")
      .getByRole("checkbox", { name: "Show compensation details" })
      .check();
    await expect(page.getByRole("dialog").locator("pre")).toContainText(
      "49520.4",
    );
    await page
      .getByRole("dialog")
      .getByRole("button", { name: "Cancel", exact: true })
      .click();
    await page.goto(`/roadmap/plan?scenario=${scenarioId}&view=builder&step=2`);
    await expect(toggle()).not.toBeChecked();
    await toggle().check();
    await page.goto(`/reports?pack=management&scenario=${scenarioId}`);
    await expect(toggle()).not.toBeChecked();
    const reportLine = page
      .getByRole("row")
      .filter({ hasText: `position:${id}` });
    await expect(reportLine.first()).toContainText("Hidden");
    const hiddenReportCsv = await csvDownload(page, "Export report CSV");
    expect(
      hiddenReportCsv
        .split("\n")
        .find((row) => row.includes(`position:${id}:resource-recurring`)),
    ).toContain("Hidden");
    await toggle().check();
    await expect(reportLine.first()).not.toContainText("Hidden");
    const shownReportCsv = await csvDownload(page, "Export report CSV");
    expect(
      shownReportCsv
        .split("\n")
        .find((row) => row.includes(`position:${id}:resource-recurring`)),
    ).toContain("49520.4");
    await toggle().uncheck();
    await page.emulateMedia({ media: "print" });
    await expect(reportLine.first()).toContainText("Hidden");
    await page.emulateMedia({ media: "screen" });
    await toggle().check();
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.screenshot({
      path: testInfo.outputPath("reports-revealed-1440.png"),
      fullPage: false,
    });
    await client.position.update({
      where: { id },
      data: { status: "proposed" },
    });
    await page.goto("/workforce/planning?view=justifications");
    const staffingCase = page.locator(`#position-${id}`);
    await expect(toggle()).not.toBeChecked();
    await expect(staffingCase).toContainText("Hidden");
    await toggle().check();
    await expect(staffingCase).not.toContainText("Hidden");
    await client.position.update({ where: { id }, data: { status: "filled" } });
    for (const { href } of navigationGroups.flatMap((g) => g.items)) {
      const response = await page.goto(href);
      expect(response?.status(), href).toBe(200);
      expect(
        await page.evaluate(
          () => document.documentElement.scrollWidth <= innerWidth,
        ),
        href,
      ).toBe(true);
    }
    expect(errors).toEqual([]);
  } finally {
    if (costId) await client.financialCost.delete({ where: { id: costId } });
    if (scenarioId)
      await client.planningScenario.delete({ where: { id: scenarioId } });
    if (id) await client.position.delete({ where: { id } });
    await client.changeEvent.deleteMany({
      where: { entityId: { in: [id, scenarioId, costId] } },
    });
    await client.$disconnect();
  }
});
