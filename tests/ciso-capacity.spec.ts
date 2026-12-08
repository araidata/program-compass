import { expect, test } from "@playwright/test";
import { randomUUID } from "node:crypto";
import { database } from "../scripts/database";
import { Prisma } from "../src/generated/prisma/client";
import {
  emptyWorkforceConfiguration,
  workforceConfigurationSchema,
} from "../src/lib/domain/workforce-configuration";

test("CISO inherits productive hours, deducts BAU and retains visible unscheduled work", async ({
  page,
}, info) => {
  const db = database(),
    run = randomUUID();
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  let teamId = "",
    positionId = "";
  const ids: string[] = [];
  const settings = await db.applicationSettings.findUniqueOrThrow({
    where: { id: "application" },
  });
  try {
    await db.applicationSettings.update({
      where: { id: "application" },
      data: {
        workforceConfiguration: {
          ...workforceConfigurationSchema.parse(
            settings.workforceConfiguration ?? emptyWorkforceConfiguration,
          ),
          capacity: {
            gross_hours: 2080,
            holidays: 96,
            vacation: 120,
            sick: 64,
            training: 80,
            administration: 220,
          },
          defaultPlanningBoundary: { kind: "enterprise" },
        } as Prisma.InputJsonObject,
      },
    });
    const pillar = await db.pillar.findFirstOrThrow({
      where: { key: "secops" },
    });
    const team = await db.organizationalFunction.create({
      data: { name: `Synthetic leadership ${run}`, pillarId: pillar.id },
    });
    teamId = team.id;
    const position = await db.position.create({
      data: {
        title: "CISO",
        status: "filled",
        fte: 1,
        teamId,
        pillarId: pillar.id,
      },
    });
    positionId = position.id;
    await db.bauWork.create({
      data: { positionId, title: "Synthetic BAU", hoursPerYear: 1000 },
    });
    const base = {
      description: "",
      justification: "",
      outcomes: "",
      deferral: "",
      investmentState: "approved",
      status: "planned",
      priority: 4,
      teamId,
      effortHours: 1,
      oneTimeCost: 0,
      recurringCost: 0,
      currency: "USD",
    };
    const scheduled = await db.initiative.create({
      data: { ...base, title: `Synthetic CISO scheduled ${run}` },
    });
    ids.push(scheduled.id);
    const blocked = await db.initiative.create({
      data: {
        ...base,
        effortHours: 100000,
        title: `Synthetic CISO horizon ${run}`,
      },
    });
    ids.push(blocked.id);
    await page.setViewportSize({ width: 1280, height: 1000 });
    await page.goto(`/workforce?view=teams`);
    const row = page.getByRole("row").filter({ hasText: team.name });
    await expect(row).toBeVisible();
    await expect(row).toContainText("1,500");
    await expect(row).toContainText("1,000");
    await expect(row).toContainText("500");
    await page.goto(`/roadmap?mode=timeline&search=${run}`);
    await expect(
      page.locator(`[data-roadmap-id="${scheduled.id}"]`),
    ).toBeVisible();
    const capacityRow = page.locator(`[data-capacity-team="${teamId}"]`);
    const firstYear = capacityRow.getByRole("img").first();
    await expect(firstYear).toHaveAttribute(
      "aria-label",
      `${team.name}, 2027: 1 h planned of 500 h free, light`,
    );
    await expect(firstYear).toHaveText("0.2%");
    await expect(capacityRow).toContainText("1 h planned / 500 h free");
    const spans = page.getByRole("radiogroup", {
      name: "Timeline span",
      exact: true,
    });
    await spans.getByRole("radio", { name: "2027", exact: true }).click();
    await expect(firstYear).toHaveAttribute(
      "aria-label",
      `${team.name}, Q1: 1 h planned of 125 h free, light`,
    );
    await expect(firstYear).toHaveText("0.8%");
    await spans.getByRole("radio", { name: "5 years", exact: true }).click();
    await expect(firstYear).toHaveText("0.2%");
    await spans.getByRole("radio", { name: "3 years", exact: true }).click();
    const tray = page.getByRole("region", {
      name: "Initiatives outside the timeline",
      exact: true,
    });
    await expect(tray).toBeVisible();
    await expect(tray).toContainText(blocked.title);
    await expect(tray).toContainText(team.name);
    await expect(tray).not.toContainText("Needs dates");
    await expect(tray).toContainText(/horizon|capacity|five.year/i);
    for (const theme of ["light", "dark"]) {
      await page
        .context()
        .addCookies([
          { name: "pc-theme", value: theme, url: "http://127.0.0.1:3100" },
        ]);
      await page.reload();
      await expect(tray).toBeVisible();
      await tray.scrollIntoViewIfNeeded();
      await page.screenshot({
        path: info.outputPath(`ciso-${theme}-1280.png`),
        fullPage: true,
      });
    }
    await tray.getByRole("button", { name: new RegExp(blocked.title) }).click();
    await expect(page.getByRole("dialog")).toBeVisible();
    expect(await db.position.findUnique({ where: { id: positionId } })).toEqual(
      position,
    );
    const unchanged = await db.initiative.findMany({
      where: { id: { in: ids } },
    });
    expect(
      unchanged.every((i) => i.teamId === teamId && !i.startDate && !i.endDate),
    ).toBe(true);
    expect(errors).toEqual([]);
  } finally {
    await db.applicationSettings.update({
      where: { id: "application" },
      data: {
        workforceConfiguration:
          settings.workforceConfiguration ?? Prisma.DbNull,
      },
    });
    await db.initiative.deleteMany({ where: { id: { in: ids } } });
    if (positionId) await db.position.deleteMany({ where: { id: positionId } });
    if (teamId)
      await db.organizationalFunction.deleteMany({ where: { id: teamId } });
    await db.$disconnect();
  }
});
