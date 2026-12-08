import { expect, test } from "@playwright/test";
import { randomUUID } from "node:crypto";
import { database } from "../scripts/database";

test("timeline keeps dependency lines and shows chosen team capacity with optional detail", async ({
  page,
}, info) => {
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
        title: `Synthetic capacity analyst ${run}`,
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
      description: "Capacity strip",
      justification: "Capacity decision",
      outcomes: "Projected only",
      deferral: "",
      investmentState: "approved",
      status: "planned",
      priority: 3,
      teamId: team.id,
      oneTimeCost: 0,
      recurringCost: 0,
      currency: "USD",
    };
    const a = await db.initiative.create({
      data: {
        ...base,
        title: `Synthetic capacity foundation ${run}`,
        effortHours: 2400,
        startDate: new Date(`${year}-01-01`),
        endDate: new Date(`${year}-12-31`),
      },
    });
    ids.push(a.id);
    const b = await db.initiative.create({
      data: {
        ...base,
        title: `Synthetic capacity follow-on ${run}`,
        effortHours: 600,
        startDate: new Date(`${year + 1}-01-01`),
        endDate: new Date(`${year + 1}-06-30`),
        dependencies: { connect: { id: a.id } },
      },
    });
    ids.push(b.id);

    await page.setViewportSize({ width: 1440, height: 1000 });
    await page.goto(`/roadmap?mode=timeline&lanes=pillar&search=${run}`);
    const timeline = page.getByRole("region", {
      name: "Improvement roadmap",
      exact: true,
    });
    await expect(timeline).toBeVisible();
    await expect(page.locator(`[data-roadmap-id="${b.id}"]`)).toBeVisible();
    // Dependency arrows are still drawn between the bars.
    await expect(
      timeline.locator('svg path[marker-end*="roadmap-arrow"]'),
    ).toHaveCount(1);

    const strip = page.getByRole("region", { name: "Team capacity" });
    await expect(strip).toBeVisible();
    const row = strip.locator(`[data-capacity-team="${team.id}"]`);
    await expect(row).toBeVisible();
    // 2,400 h planned in the first year against one 1,500 h analyst plus the
    // team's existing capacity: the cell states hours, not colour alone.
    await expect(row.getByRole("img").first()).toHaveAttribute(
      "aria-label",
      /h planned of .* free/,
    );

    // Choose only this team, then confirm the choice survives a reload.
    await strip.getByRole("button", { name: /Teams/ }).click();
    const picker = page.getByRole("group", { name: "Teams to show" });
    await picker.getByRole("button", { name: "None", exact: true }).click();
    await expect(strip.getByText("No teams chosen")).toBeVisible();
    await picker
      .getByRole("checkbox", {
        name: new RegExp(team.name.split(" · ").pop()!),
      })
      .check();
    await page.keyboard.press("Escape");
    await expect(strip.locator("[data-capacity-team]")).toHaveCount(1);
    await page.reload();
    await expect(
      page
        .getByRole("region", { name: "Team capacity" })
        .locator("[data-capacity-team]"),
    ).toHaveCount(1);

    // Detail opens per team and lists each improvement's hours.
    const again = page.getByRole("region", { name: "Team capacity" });
    await again
      .locator(`[data-capacity-team="${team.id}"]`)
      .getByRole("button")
      .click();
    const detail = again.locator(`[data-capacity-detail="${team.id}"]`);
    await expect(detail).toBeVisible();
    await expect(detail.getByText("Free for improvements (h)")).toBeVisible();
    await expect(
      detail.getByText(`Synthetic capacity foundation ${run}`),
    ).toBeVisible();
    await again.getByRole("button", { name: "Show details" }).click();
    await expect(
      again.getByRole("button", { name: "Hide details" }),
    ).toHaveAttribute("aria-pressed", "true");

    // Hovering a team row fades bars that are not that team's work.
    await again.locator(`[data-capacity-team="${team.id}"]`).hover();
    await expect(page.locator(`[data-roadmap-id="${a.id}"]`)).not.toHaveClass(
      /opacity-25/,
    );

    await timeline.screenshot({ path: info.outputPath("plan-capacity.png") });
    expect(errors).toEqual([]);
  } finally {
    await page.evaluate(() => localStorage.clear()).catch(() => {});
    if (ids.length)
      await db.initiative.deleteMany({ where: { id: { in: ids } } });
    if (positionId) await db.position.delete({ where: { id: positionId } });
    await db.$disconnect();
  }
});
