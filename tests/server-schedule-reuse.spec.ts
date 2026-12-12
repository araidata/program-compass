import { expect, test, type Page } from "@playwright/test";
import { randomUUID } from "node:crypto";
import { database } from "../scripts/database";

// The server sends the base capacity schedule it computed for the requested
// horizon and start rule. Changing either in the browser must recalculate:
// the result has to match a fresh server render of the same settings.
test("changing horizon or start rule in the browser recalculates the schedule", async ({
  page,
}) => {
  test.setTimeout(180000);
  page.setDefaultTimeout(20000);
  const db = database(),
    run = randomUUID();
  const ids: string[] = [];
  let positionId = "";
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  try {
    const method = await db.planningMethodVersion.findFirstOrThrow({
      orderBy: { createdAt: "desc" },
    });
    const year = (method.values as { planStartYear: number }).planStartYear;
    const team = await db.organizationalFunction.findFirstOrThrow({
      orderBy: { name: "asc" },
    });
    const position = await db.position.create({
      data: {
        title: `Synthetic scheduler ${run}`,
        status: "filled",
        fte: 1,
        teamId: team.id,
        pillarId: team.pillarId,
        productiveHours: 1500,
        annualCost: 100000,
        currency: "USD",
      },
    });
    positionId = position.id;
    // More work than one person delivers in three years, so the horizon matters.
    for (const [i, hours] of [6000, 4000].entries()) {
      const initiative = await db.initiative.create({
        data: {
          title: `Synthetic horizon ${i} ${run}`,
          description: "Schedule reuse",
          justification: "Schedule reuse",
          outcomes: "Projected only",
          deferral: "",
          investmentState: "approved",
          status: "planned",
          priority: 5 - i,
          teamId: team.id,
          effortHours: hours,
          oneTimeCost: 0,
          recurringCost: 0,
          currency: "USD",
          startDate: new Date(`${year}-01-01`),
          endDate: new Date(`${year}-12-31`),
          teamEfforts: {
            create: { teamId: team.id, positionId: position.id, hours },
          },
        },
      });
      ids.push(initiative.id);
    }

    await page.setViewportSize({ width: 1440, height: 1000 });
    const regions = async (p: Page) =>
      [
        await p.getByRole("region", { name: "Team staffing" }).innerText(),
        await p.getByRole("region", { name: "Delivery impact" }).innerText(),
      ].join("\n");
    const serverRender = async (url: string) => {
      const fresh = await page.context().newPage();
      await fresh.setViewportSize({ width: 1440, height: 1000 });
      await fresh.goto(url);
      await expect(
        fresh.getByRole("region", { name: "Delivery impact" }),
      ).toBeVisible();
      const text = await regions(fresh);
      await fresh.close();
      return text;
    };

    // Horizon: server sent the 3-year schedule; 5 years must be recomputed.
    await page.goto("/roadmap/capacity");
    await expect(
      page.getByRole("region", { name: "Delivery impact" }),
    ).toBeVisible();
    const three = await regions(page);
    await page.getByRole("radio", { name: "5 years" }).click();
    await expect(page).toHaveURL(/years=5/);
    const fiveServer = await serverRender("/roadmap/capacity?years=5");
    expect(fiveServer).not.toEqual(three);
    await expect.poll(() => regions(page)).toEqual(fiveServer);
    await page.getByRole("radio", { name: "3 years" }).click();
    await expect(page).not.toHaveURL(/years=5/);
    await expect.poll(() => regions(page)).toEqual(three);

    // Start rule on the Roadmap's capacity schedule.
    const roadmap = `/roadmap?mode=timeline&lanes=pillar&search=${run}`;
    const bars = async (p: Page) =>
      Promise.all(
        ids.map(async (id) =>
          p
            .locator(`[data-roadmap-id="${id}"]`)
            .first()
            .getAttribute("aria-label"),
        ),
      );
    await page.goto(roadmap);
    await expect(page.locator(`[data-roadmap-id="${ids[0]}"]`)).toBeVisible();
    const start = page.getByLabel("Initiatives start");
    const option = await start.locator("option").nth(1).getAttribute("value");
    expect(option).toBeTruthy();
    await start.selectOption(option!);
    await expect(page).toHaveURL(new RegExp(`wait=${option}`));
    await expect(start).toHaveValue(option!);
    const fresh = await page.context().newPage();
    await fresh.setViewportSize({ width: 1440, height: 1000 });
    await fresh.goto(`${roadmap}&wait=${option}`);
    await expect(fresh.locator(`[data-roadmap-id="${ids[0]}"]`)).toBeVisible();
    const waitServer = await bars(fresh);
    await fresh.close();
    await expect.poll(() => bars(page)).toEqual(waitServer);
    expect(errors).toEqual([]);
  } finally {
    if (ids.length)
      await db.initiative.deleteMany({ where: { id: { in: ids } } });
    if (positionId) await db.position.deleteMany({ where: { id: positionId } });
    await db.$disconnect();
  }
});
