import { expect, test } from "@playwright/test";
import { randomUUID } from "node:crypto";
import { database } from "../scripts/database";

test("capacity plan schedules by priority and team time and re-plans with added headcount", async ({
  page,
}) => {
  test.setTimeout(120000);
  page.setDefaultTimeout(10000);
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
    const p = await db.position.create({
      data: {
        title: `Synthetic planner ${run}`,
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
      description: "Capacity plan",
      justification: "Capacity plan",
      outcomes: "Projected only",
      deferral: "",
      investmentState: "approved",
      status: "planned",
      teamId: team.id,
      effortHours: 1500,
      oneTimeCost: 0,
      recurringCost: 0,
      currency: "USD",
    };
    // Entered dates put the low-priority work first; the capacity plan must not.
    const low = await db.initiative.create({
      data: {
        ...base,
        title: `Synthetic low priority ${run}`,
        priority: 1,
        startDate: new Date(`${year}-01-01`),
        endDate: new Date(`${year}-06-30`),
      },
    });
    ids.push(low.id);
    const high = await db.initiative.create({
      data: {
        ...base,
        title: `Synthetic high priority ${run}`,
        priority: 5,
        startDate: new Date(`${year + 2}-01-01`),
        endDate: new Date(`${year + 2}-06-30`),
      },
    });
    ids.push(high.id);

    await page.setViewportSize({ width: 1440, height: 1000 });
    await page.goto(
      `/roadmap/capacity?mode=timeline&lanes=pillar&search=${run}`,
    );
    await expect(
      page.getByText("Scheduled by priority and capacity", { exact: true }),
    ).toBeVisible();
    const bar = (id: string) => page.locator(`[data-roadmap-id="${id}"]`);
    await expect(bar(high.id)).toBeVisible();
    await expect(bar(low.id)).toBeVisible();
    const highBox = (await bar(high.id).boundingBox())!;
    const lowBox = (await bar(low.id).boundingBox())!;
    expect(highBox.x).toBeLessThan(lowBox.x);

    const requirements = page.getByRole("table", {
      name: "Complete plan resource requirements",
      exact: true,
    });
    await expect(requirements).toBeVisible();
    await expect(
      requirements.getByRole("row").filter({ hasText: team.name }),
    ).toBeVisible();
    await expect(
      page.getByRole("heading", {
        name: "Resource requirements � 3 years",
        exact: true,
      }),
    ).toBeVisible();
    const planner = page.getByRole("region", { name: "Add headcount" });
    await expect(planner).toBeVisible();
    const add = planner.getByRole("button", {
      name: new RegExp(`^Add a .+ to ${team.name}$`),
    });
    if (!(await add.count()))
      await planner
        .getByLabel("Add headcount to another team", { exact: true })
        .selectOption({ label: team.name });
    else await add.first().click();
    await expect(page).toHaveURL(/add=/);
    await expect(planner.getByText(/^With 1 more person/)).toBeVisible();
    await expect(bar(low.id)).toBeVisible();
    await planner.getByRole("button", { name: "Reset", exact: true }).click();
    await expect(page).not.toHaveURL(/add=/);

    // The Roadmap keeps the entered dates.
    await page.goto(`/roadmap?mode=timeline&lanes=pillar&search=${run}`);
    await expect(
      page.getByRole("region", { name: "Add headcount" }),
    ).toHaveCount(0);
    await expect(bar(low.id)).toHaveAccessibleName(new RegExp(`${year}`));
    await expect(
      page.getByRole("table", {
        name: "Complete plan resource requirements",
        exact: true,
      }),
    ).toBeVisible();
    expect(errors).toEqual([]);
  } finally {
    if (ids.length)
      await db.initiative.deleteMany({ where: { id: { in: ids } } });
    if (positionId) await db.position.delete({ where: { id: positionId } });
    await db.$disconnect();
  }
});
