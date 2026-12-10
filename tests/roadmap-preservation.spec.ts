import { expect, test } from "@playwright/test";
import { randomUUID } from "node:crypto";
import { database } from "../scripts/database";

test("enterprise timeline retains editing, dependencies, lanes and horizons when switching calculated scenarios", async ({
  page,
}, info) => {
  test.setTimeout(120000);
  page.setDefaultTimeout(10000);
  const db = database(),
    run = randomUUID();
  const ids: string[] = [];
  let positionId = "",
    scenarioId = "";
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  try {
    const method = await db.planningMethodVersion.findFirstOrThrow({
      orderBy: { createdAt: "desc" },
    });
    const year = (method.values as { planStartYear: number }).planStartYear;
    const team = await db.organizationalFunction.findFirstOrThrow();
    const p = await db.position.create({
      data: {
        title: `Synthetic timeline resource ${run}`,
        status: "filled",
        fte: 1,
        teamId: team.id,
        pillarId: team.pillarId,
        productiveHours: 1500,
        annualCost: 100000,
        currency: "USD",
      },
    });
    positionId = p.id;
    const base = {
      description: "Timeline preservation",
      justification: "Strategic capacity decision",
      outcomes: "Projected only",
      deferral: "",
      investmentState: "approved",
      status: "planned",
      priority: 4,
      teamId: team.id,
      effortHours: 150,
      oneTimeCost: 0,
      recurringCost: 0,
      currency: "USD",
    };
    const a = await db.initiative.create({
      data: {
        ...base,
        title: `Synthetic timeline prerequisite ${run}`,
        startDate: new Date(`${year}-01-01`),
        endDate: new Date(`${year}-06-30`),
      },
    });
    ids.push(a.id);
    const b = await db.initiative.create({
      data: {
        ...base,
        title: `Synthetic timeline dependent ${run}`,
        startDate: new Date(`${year}-01-01`),
        endDate: new Date(`${year}-03-31`),
        dependencies: { connect: { id: a.id } },
      },
    });
    ids.push(b.id);
    await page.setViewportSize({ width: 1280, height: 1000 });
    await page.goto(`/roadmap?basis=planned&mode=timeline&search=${run}`);
    const timeline = page.getByRole("region", {
      name: "Initiative roadmap",
      exact: true,
    });
    await expect(timeline).toBeVisible();
    const abar = () => page.locator(`[data-roadmap-id="${a.id}"]`),
      bbar = () => page.locator(`[data-roadmap-id="${b.id}"]`);
    await expect(abar()).toBeVisible();
    await expect(bbar()).toBeVisible();
    await expect(
      page.getByText(
        /starts before a prerequisite finishes|improvements start before a prerequisite finishes/,
      ),
    ).toBeVisible();
    await bbar().hover();
    await expect(
      page
        .getByRole("definition")
        .filter({ hasText: /^Planned$/ })
        .first(),
    ).toBeVisible();
    await expect(timeline.getByText("Committed", { exact: true })).toHaveCount(
      0,
    );
    await expect(
      page.getByRole("term").filter({ hasText: "Depends on" }),
    ).toBeVisible();
    // The hover card paints above every timeline bar it overlaps.
    expect(
      await page
        .getByRole("term")
        .filter({ hasText: "Depends on" })
        .evaluate((term) => {
          const card = term.closest("[data-side]") ?? term.parentElement!;
          const r = card.getBoundingClientRect();
          const points = [0.25, 0.5, 0.75].flatMap((x) =>
            [0.25, 0.5, 0.75].map((y) => [
              r.left + r.width * x,
              r.top + r.height * y,
            ]),
          );
          return points.every(([x, y]) =>
            card.contains(document.elementFromPoint(x, y)),
          );
        }),
    ).toBe(true);
    await page.mouse.move(260, 100);
    // Existing native dependency-date adoption remains an explicit enterprise write.
    await page.getByRole("button", { name: /^Move to/ }).click();
    await expect(
      page.getByText("Moved after its prerequisite", { exact: true }),
    ).toBeVisible();
    const moved = await db.initiative.findUniqueOrThrow({
      where: { id: b.id },
    });
    expect(moved.startDate!.getTime()).toBeGreaterThan(a.endDate!.getTime());
    await abar().focus();
    await page.keyboard.press("Enter");
    const dialog = page.getByRole("dialog");
    await expect(
      dialog.getByRole("heading", { name: a.title, exact: true }),
    ).toBeVisible();
    await expect(dialog.getByRole("textbox")).toHaveCount(0);
    await dialog
      .getByRole("button", { name: "Edit initiative", exact: true })
      .click();
    await expect(
      dialog.getByRole("heading", { name: "Edit initiative", exact: true }),
    ).toBeVisible();
    await expect(
      dialog.getByLabel("Committed start", { exact: true }),
    ).toHaveValue(`${year}-01-01`);
    await expect(
      dialog.getByLabel("Committed completion", { exact: true }),
    ).toHaveValue(`${year}-06-30`);
    await dialog
      .getByRole("textbox", { name: "Description", exact: true })
      .fill("Timeline editor remains available after Phase 7");
    await dialog
      .getByRole("button", { name: "Save changes", exact: true })
      .click();
    // Saving returns to the overview in the same panel.
    await expect(
      dialog.getByRole("heading", { name: "Edit initiative", exact: true }),
    ).toHaveCount(0);
    await page.keyboard.press("Escape");
    await expect(dialog).toHaveCount(0);
    expect(
      (await db.initiative.findUniqueOrThrow({ where: { id: a.id } }))
        .description,
    ).toBe("Timeline editor remains available after Phase 7");
    const spans = page.getByRole("radiogroup", {
      name: "Timeline span",
      exact: true,
    });
    await spans.getByRole("radio", { name: "3 years", exact: true }).click();
    await expect(
      spans.getByRole("radio", { name: "3 years", exact: true }),
    ).toHaveAttribute("aria-checked", "true");
    await spans.getByRole("radio", { name: String(year), exact: true }).click();
    await expect(timeline.getByText("Q1", { exact: true })).toBeVisible();
    await spans.getByRole("radio", { name: "5 years", exact: true }).click();
    await page
      .getByRole("radiogroup", { name: "Group lanes by" })
      .getByRole("radio", { name: "Pillar", exact: true })
      .click();
    const lane = timeline
      .getByRole("button", { expanded: true })
      .filter({ hasText: /Security|Cross-cutting/ })
      .first();
    await lane.click();
    await expect(abar()).toHaveCount(0);
    await timeline.getByRole("button", { expanded: false }).first().click();
    await expect(abar()).toBeVisible();
    await expect(
      page.getByRole("button", { name: "Export CSV", exact: true }),
    ).toBeVisible();
    await expect(
      page.getByRole("button", { name: "Print", exact: true }),
    ).toBeVisible();
    await expect(
      page.getByRole("button", { name: "Add initiative", exact: true }),
    ).toBeVisible();
    const dates = await db.initiative.findMany({
      where: { id: { in: ids } },
      select: { id: true, startDate: true, endDate: true },
      orderBy: { id: "asc" },
    });
    const beforeBox = await abar().boundingBox();
    const s = await db.planningScenario.create({
      data: {
        title: `Synthetic timeline scenario ${run}`,
        kind: "alternative-funding",
        source: "Isolated",
        methodVersionId: method.id,
        startYear: year,
        fiscalStartMonth: 1,
        currency: "USD",
        items: {
          create: [
            {
              title: a.title,
              initiativeId: a.id,
              included: true,
              startDate: new Date(`${year + 1}-01-01`),
              endDate: new Date(`${year + 1}-06-30`),
              source: "Scenario only",
              deferral: "",
            },
            {
              title: b.title,
              initiativeId: b.id,
              included: true,
              startDate: new Date(`${year + 1}-07-01`),
              endDate: new Date(`${year + 1}-09-30`),
              source: "Scenario only",
              deferral: "",
            },
          ],
        },
      },
    });
    scenarioId = s.id;
    await page.reload();
    await page
      .getByLabel("Schedule", { exact: true })
      .selectOption(`scenario:${s.id}`);
    await expect(
      page.getByRole("region", { name: "Initiative roadmap", exact: true }),
    ).toBeVisible();
    await expect(abar()).toHaveAccessibleName(new RegExp(`${year + 1}`));
    await expect(
      page.getByText("Funding scenario schedule", { exact: true }),
    ).toBeVisible();
    await expect(page.getByRole("button", { name: /^Move to/ })).toHaveCount(0);
    // The scenario's capacity strip uses the schedule's own allocations,
    // down to positions.
    const scenarioStrip = page.getByRole("region", { name: "Team capacity" });
    await expect(scenarioStrip).toBeVisible();
    await scenarioStrip.getByRole("button", { name: "Show details" }).click();
    await expect(
      scenarioStrip.getByText("Positions · planned / free (h)").first(),
    ).toBeVisible();
    await expect(
      scenarioStrip.getByText(`Synthetic timeline resource ${run}`),
    ).toBeVisible();
    await spans.getByRole("radio", { name: "3 years", exact: true }).click();
    await spans.getByRole("radio", { name: "5 years", exact: true }).click();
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
        path: info.outputPath(`calculated-timeline-${theme}-1280.png`),
        fullPage: true,
      });
      await page.getByLabel("Schedule", { exact: true }).selectOption("");
      await expect(timeline).toBeVisible();
      await expect(abar()).toHaveAccessibleName(/Planned/);
      await page.screenshot({
        path: info.outputPath(`enterprise-timeline-${theme}-1280.png`),
        fullPage: true,
      });
      expect(
        await page.evaluate(
          () => document.documentElement.scrollWidth <= innerWidth,
        ),
      ).toBe(true);
      await page
        .getByLabel("Schedule", { exact: true })
        .selectOption(`scenario:${s.id}`);
    }
    expect(
      await db.initiative.findMany({
        where: { id: { in: ids } },
        select: { id: true, startDate: true, endDate: true },
        orderBy: { id: "asc" },
      }),
    ).toEqual(dates);
    await page.getByLabel("Schedule", { exact: true }).selectOption("");
    const afterBox = await abar().boundingBox();
    expect(afterBox?.x).toBeCloseTo(beforeBox!.x, 0);
    expect(afterBox?.width).toBeCloseTo(beforeBox!.width, 0);
    await abar().click();
    await expect(
      dialog.getByRole("heading", { name: a.title, exact: true }),
    ).toBeVisible();
    await expect(dialog.getByRole("textbox")).toHaveCount(0);
    await page.keyboard.press("Escape");
    await page.getByRole("tab", { name: "List", exact: true }).click();
    await expect(timeline).toHaveCount(0);
    await page.getByRole("tab", { name: "Timeline", exact: true }).click();
    await expect(abar()).toBeVisible();
    expect(errors).toEqual([]);
  } finally {
    if (scenarioId) {
      await db.scenarioItem.deleteMany({ where: { scenarioId } });
      await db.planningScenario.deleteMany({ where: { id: scenarioId } });
    }
    await db.initiative.deleteMany({ where: { id: { in: ids } } });
    if (positionId) await db.position.deleteMany({ where: { id: positionId } });
    await db.changeEvent.deleteMany({
      where: {
        entityId: { in: [...ids, positionId, scenarioId].filter(Boolean) },
      },
    });
    await db.$disconnect();
  }
});
