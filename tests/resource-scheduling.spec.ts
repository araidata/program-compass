import { test, expect } from "@playwright/test";
import { randomUUID } from "node:crypto";
import { database } from "../scripts/database";

test("resource scenarios save assumptions, calculate capacity, preserve enterprise dates and freeze schedules", async ({
  page,
  request,
}, info) => {
  test.setTimeout(180000);
  page.setDefaultTimeout(10000);
  const db = database(),
    run = randomUUID();
  let positionId = "",
    bauId = "",
    improvementId = "",
    scenarioId = "",
    cycleId = "";
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  try {
    const team = await db.organizationalFunction.findFirstOrThrow();
    const method = await db.planningMethodVersion.findFirstOrThrow({
      orderBy: { createdAt: "desc" },
    });
    const p = await db.position.create({
      data: {
        title: `Synthetic scheduler ${run}`,
        status: "filled",
        teamId: team.id,
        fte: 1,
        productiveHours: 1200,
        annualCost: 100000,
        currency: "USD",
      },
    });
    positionId = p.id;
    const b = await db.bauWork.create({
      data: {
        title: `Synthetic operations ${run}`,
        positionId: p.id,
        hoursPerYear: 600,
        active: true,
        startDate: new Date("2027-01-01"),
      },
    });
    bauId = b.id;
    const i = await db.initiative.create({
      data: {
        title: `Synthetic scheduled improvement ${run}`,
        description: "Isolated",
        justification: "Strategic capacity decision",
        outcomes: "Projected only",
        deferral: "",
        status: "planned",
        priority: 4,
        investmentState: "approved",
        teamId: team.id,
        effortHours: 100,
        oneTimeCost: 0,
        recurringCost: 0,
        currency: "USD",
        teamEfforts: {
          create: { teamId: team.id, positionId: p.id, hours: 100 },
        },
      },
    });
    improvementId = i.id;
    const s = await db.planningScenario.create({
      data: {
        title: `Synthetic capacity scenario ${run}`,
        kind: "alternative-funding",
        source: "Isolated",
        methodVersionId: method.id,
        startYear: 2027,
        fiscalStartMonth: 1,
        currency: "USD",
        items: {
          create: {
            title: i.title,
            initiativeId: i.id,
            included: true,
            source: "Isolated",
            deferral: "",
          },
        },
      },
    });
    scenarioId = s.id;
    await page.setViewportSize({ width: 1280, height: 1000 });
    await page.goto(`/roadmap/plan?scenario=${s.id}`);
    await expect(
      page.getByRole("heading", { name: "Resource capacity", exact: true }),
    ).toBeVisible();
    const schedule = page.getByLabel("Resource-constrained schedule", {
      exact: true,
    });
    const work = () =>
      schedule.getByRole("row").filter({
        has: page.getByRole("rowheader", { name: i.title, exact: false }),
      });
    await expect(work()).toContainText("2027-02-28");
    await page
      .getByText("Staffing and scheduling assumptions", { exact: true })
      .click();
    await page
      .getByLabel("Productive annual hours per FTE", { exact: true })
      .fill("600");
    await expect(work()).toContainText("Beyond horizon / unverified");
    await page
      .getByRole("button", { name: "Save changes", exact: true })
      .click();
    await expect(
      page.getByText(
        "Scenario decisions saved. Shared records are unchanged.",
        { exact: true },
      ),
    ).toBeVisible();
    expect(
      JSON.parse(
        (await db.planningScenario.findUniqueOrThrow({ where: { id: s.id } }))
          .assumptions,
      ).scheduling.productiveHours,
    ).toBe(600);
    expect(
      Number(
        (await db.position.findUniqueOrThrow({ where: { id: p.id } }))
          .productiveHours,
      ),
    ).toBe(1200);
    await page.reload();
    await page
      .getByText("Staffing and scheduling assumptions", { exact: true })
      .click();
    await expect(
      page.getByLabel("Productive annual hours per FTE", { exact: true }),
    ).toHaveValue("600");
    await page
      .getByLabel("Productive annual hours per FTE", { exact: true })
      .fill("1200");
    await page
      .getByRole("button", { name: "Save changes", exact: true })
      .click();
    await expect(
      page.getByText(
        "Scenario decisions saved. Shared records are unchanged.",
        { exact: true },
      ),
    ).toBeVisible();
    await expect(work()).toContainText("2027-02-28");
    await page
      .getByRole("link", { name: "Calculated scenario Roadmap", exact: true })
      .click();
    await expect(
      page.getByRole("combobox", {
        name: "Roadmap planning scenario",
        exact: true,
      }),
    ).toHaveValue(s.id);
    await expect(
      page.getByRole("heading", {
        name: "Calculated improvement schedule",
        exact: true,
      }),
    ).toBeVisible();
    await page
      .getByLabel("Capacity quarter", { exact: true })
      .selectOption("0");
    await page
      .getByLabel("Capacity grouping", { exact: true })
      .selectOption("team");
    for (const theme of ["light", "dark"]) {
      await page.getByRole("button", { name: "Theme", exact: true }).click();
      await page
        .getByRole("menuitemradio", {
          name: theme === "light" ? "Light" : "Dark",
          exact: true,
        })
        .click();
      await page.keyboard.press("Escape");
      await page.screenshot({
        path: info.outputPath(`schedule-${theme}-1280.png`),
        fullPage: true,
      });
      expect(
        await page.evaluate(
          () => document.documentElement.scrollWidth <= innerWidth,
        ),
      ).toBe(true);
    }
    await page
      .getByLabel("Roadmap planning scenario", { exact: true })
      .selectOption("");
    await expect(
      page.getByRole("heading", {
        name: "Calculated improvement schedule",
        exact: true,
      }),
    ).toHaveCount(0);
    expect(
      (await db.initiative.findUniqueOrThrow({ where: { id: i.id } }))
        .startDate,
    ).toBeNull();
    await page.goto(`/roadmap/plan?scenario=${s.id}`);
    await page
      .getByRole("button", { name: "Save snapshot", exact: true })
      .click();
    await expect(
      page.getByText("Saved historical results · read only", { exact: true }),
    ).toBeVisible();
    cycleId = new URL(page.url()).searchParams.get("cycle")!;
    const capture = await db.planningCycle.findUniqueOrThrow({
      where: { id: cycleId },
    });
    const frozen = JSON.stringify(capture.dataset);
    expect(
      (
        capture.dataset as unknown as {
          scenarioSchedules: Record<string, unknown>;
        }
      ).scenarioSchedules[s.id],
    ).toBeTruthy();
    await db.position.update({
      where: { id: p.id },
      data: { productiveHours: 600 },
    });
    await page.reload();
    await expect(work()).toContainText("2027-02-28");
    expect(
      JSON.stringify(
        (await db.planningCycle.findUniqueOrThrow({ where: { id: cycleId } }))
          .dataset,
      ),
    ).toBe(frozen);
    await page.goto(`/roadmap?scenario=${s.id}&cycle=${cycleId}`);
    await expect(
      page
        .getByLabel("Resource-constrained schedule", { exact: true })
        .getByRole("row")
        .filter({
          has: page.getByRole("rowheader", { name: i.title, exact: false }),
        }),
    ).toContainText("2027-02-28");
    const malformed = await request.patch(`/api/workforce/${b.id}`, {
      data: {
        kind: "bau",
        revision: b.updatedAt.toISOString(),
        values: {
          positionId: p.id,
          title: b.title,
          hoursPerYear: 600,
          notes: "",
          active: true,
          startDate: "2028-01-01",
          endDate: "2027-01-01",
        },
      },
    });
    expect(malformed.status()).toBe(400);
    expect(errors).toEqual([]);
  } finally {
    if (cycleId) {
      await db.capabilitySnapshot.deleteMany({ where: { cycleId } });
      await db.planningCycle.deleteMany({ where: { id: cycleId } });
    }
    if (scenarioId) {
      await db.scenarioItem.deleteMany({ where: { scenarioId } });
      await db.scenarioBudget.deleteMany({ where: { scenarioId } });
      await db.planningScenario.deleteMany({ where: { id: scenarioId } });
    }
    if (improvementId)
      await db.initiative.deleteMany({ where: { id: improvementId } });
    if (bauId) await db.bauWork.deleteMany({ where: { id: bauId } });
    if (positionId) await db.position.deleteMany({ where: { id: positionId } });
    await db.changeEvent.deleteMany({
      where: {
        entityId: {
          in: [positionId, bauId, improvementId, scenarioId, cycleId].filter(
            Boolean,
          ),
        },
      },
    });
    await db.$disconnect();
  }
});

test("recurring volume estimates save annual hours and applicability through the existing BAU editor", async ({
  page,
}, info) => {
  test.setTimeout(60000);
  page.setDefaultTimeout(10000);
  const db = database(),
    run = randomUUID();
  let positionId = "",
    bauId = "";
  try {
    const team = await db.organizationalFunction.findFirstOrThrow();
    const p = await db.position.create({
      data: {
        title: `Synthetic BAU ${run}`,
        teamId: team.id,
        pillarId: team.pillarId,
        status: "filled",
        fte: 1,
        productiveHours: 1500,
      },
    });
    positionId = p.id;
    await page.setViewportSize({ width: 1280, height: 1000 });
    await page.goto("/workforce?view=teams");
    await page
      .getByRole("button", { name: `Expand ${team.name}`, exact: true })
      .click();
    await page
      .getByRole("row")
      .filter({ has: page.getByRole("button", { name: p.title, exact: true }) })
      .getByRole("button", { name: "+ Add BAU work", exact: true })
      .click();
    const dialog = page.getByRole("dialog");
    await dialog
      .getByLabel("Work", { exact: true })
      .fill(`Synthetic vendor reviews ${run}`);
    await dialog
      .getByText("Estimate recurring effort", { exact: true })
      .click();
    await dialog.getByLabel("Frequency", { exact: true }).selectOption("1");
    await dialog
      .getByLabel("Occurrences per period", { exact: true })
      .fill("75");
    await dialog.getByLabel("Hours per occurrence", { exact: true }).fill("6");
    await dialog
      .getByRole("button", { name: "Use 450 annual hours", exact: true })
      .click();
    await dialog
      .getByLabel("Operational workload start", { exact: true })
      .fill("2027-07-01");
    await dialog
      .getByLabel("Operational workload end", { exact: true })
      .fill("2029-06-30");
    await page.screenshot({
      path: info.outputPath("operational-estimate-1280.png"),
      fullPage: true,
    });
    await dialog.getByRole("button", { name: "Save", exact: true }).click();
    await expect(dialog).toHaveCount(0);
    const b = await db.bauWork.findFirstOrThrow({
      where: { positionId: p.id },
    });
    bauId = b.id;
    expect(Number(b.hoursPerYear)).toBe(450);
    expect(b.notes).toContain("75 occurrences × 6 hours × 1 periods/year");
    expect(b.startDate?.toISOString().slice(0, 10)).toBe("2027-07-01");
    expect(b.endDate?.toISOString().slice(0, 10)).toBe("2029-06-30");
    await page.reload();
    await page
      .getByRole("button", { name: `Expand ${team.name}`, exact: true })
      .click();
    await expect(
      page.getByRole("button", { name: b.title, exact: true }),
    ).toBeVisible();
  } finally {
    if (bauId) await db.bauWork.deleteMany({ where: { id: bauId } });
    if (positionId) await db.position.deleteMany({ where: { id: positionId } });
    await db.changeEvent.deleteMany({
      where: { entityId: { in: [positionId, bauId].filter(Boolean) } },
    });
    await db.$disconnect();
  }
});
