import { expect, test } from "@playwright/test";
import { randomUUID } from "node:crypto";
import { database } from "../scripts/database";
import { navigation } from "../src/lib/navigation";

test("positions filter and group by pillar/team and add in the selected context", async ({
  page,
}, testInfo) => {
  test.setTimeout(120_000);
  const db = database();
  const run = randomUUID();
  const title = `Position ${run}`;
  const teamIds: string[] = [];
  const positionIds: string[] = [];
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  try {
    const pillars = await db.pillar.findMany({
      orderBy: { sortOrder: "asc" },
      take: 2,
    });
    expect(pillars).toHaveLength(2);
    for (const [index, pillar] of pillars.entries()) {
      const team = await db.organizationalFunction.create({
        data: {
          name: `Position team ${index} ${run}`,
          pillarId: pillar.id,
          active: index === 0,
        },
      });
      teamIds.push(team.id);
    }
    for (const values of [
      { pillarId: pillars[0].id, teamId: teamIds[0], status: "filled" },
      { pillarId: pillars[0].id, teamId: teamIds[0], status: "vacant" },
      { pillarId: pillars[1].id, teamId: teamIds[1], status: "proposed" },
      { pillarId: null, teamId: null, status: "conditional" },
    ] as const) {
      const p = await db.position.create({
        data: { ...values, title, fte: 1 },
      });
      positionIds.push(p.id);
    }
    await page.setViewportSize({ width: 1280, height: 1000 });
    await page.goto(`/workforce?view=positions&search=${run}`);
    const table = page.getByRole("table", { name: "Positions", exact: true });
    const positionButtons = table.getByRole("button", {
      name: title,
      exact: true,
    });
    await expect(positionButtons).toHaveCount(4);
    const pillarFilter = page.getByRole("combobox", {
      name: "Pillar",
      exact: true,
    });
    const teamFilter = page.getByRole("combobox", {
      name: "Team",
      exact: true,
    });
    const statusFilter = page.getByRole("combobox", {
      name: "Status",
      exact: true,
    });
    const grouping = page.getByRole("combobox", {
      name: "Group positions",
      exact: true,
    });
    await expect(grouping).toHaveValue("team");
    await teamFilter.selectOption(teamIds[0]);
    await expect(positionButtons).toHaveCount(2);
    const authorizedFte = page
      .getByText("Authorized FTE", { exact: true })
      .locator("..")
      .locator(".text-metric");
    await expect(authorizedFte).toHaveText("2.00");
    await page.reload();
    await expect(teamFilter).toHaveValue(teamIds[0]);
    await expect(positionButtons).toHaveCount(2);
    await statusFilter.selectOption("vacant");
    await expect(positionButtons).toHaveCount(1);
    await expect(authorizedFte).toHaveText("2.00");
    await expect(page.getByText("1 shown", { exact: true })).toBeVisible();
    await statusFilter.selectOption("");
    await pillarFilter.selectOption(pillars[1].id);
    await expect(teamFilter).toHaveValue("");
    await expect(
      teamFilter.locator(`option[value="${teamIds[0]}"]`),
    ).toHaveCount(0);
    await expect(positionButtons).toHaveCount(1);
    await teamFilter.selectOption(teamIds[1]);
    await page
      .getByRole("button", { name: "Add position", exact: true })
      .click();
    const dialog = page.getByRole("dialog");
    await expect(
      dialog.getByRole("combobox", { name: "Pillar", exact: true }),
    ).toHaveValue(pillars[1].id);
    await expect(
      dialog.getByRole("combobox", { name: "Team", exact: true }),
    ).toHaveValue(teamIds[1]);
    await dialog.getByRole("button", { name: "Cancel", exact: true }).click();

    await pillarFilter.selectOption(pillars[0].id);
    await teamFilter.selectOption(teamIds[0]);
    await grouping.selectOption("pillar");
    await page
      .getByRole("button", {
        name: `Add position to ${pillars[0].name}`,
        exact: true,
      })
      .click();
    await expect(
      dialog.getByRole("combobox", { name: "Team", exact: true }),
    ).toHaveValue(teamIds[0]);
    await dialog
      .getByRole("textbox", { name: "Position title", exact: true })
      .fill(`New ${title}`);
    await dialog.getByRole("button", { name: "Save", exact: true }).click();
    await expect(dialog).not.toBeVisible();
    const created = await db.position.findFirstOrThrow({
      where: { title: `New ${title}` },
    });
    positionIds.push(created.id);
    expect(created.pillarId).toBe(pillars[0].id);
    expect(created.teamId).toBe(teamIds[0]);
    expect(created.status).toBe("proposed");
    await page.reload();
    await expect(
      table.getByRole("button", { name: `New ${title}`, exact: true }),
    ).toBeVisible();
    await grouping.selectOption("team");
    const toggle = table
      .locator("button[aria-expanded]")
      .filter({ hasText: `Position team 0 ${run}` });
    await toggle.focus();
    await toggle.press("Enter");
    await expect(toggle).toHaveAttribute("aria-expanded", "false");
    await expect(positionButtons.first()).not.toBeVisible();
    await page.emulateMedia({ media: "print" });
    await expect(positionButtons.first()).toBeVisible();
    await page.emulateMedia({ media: "screen" });
    await expect(positionButtons.first()).not.toBeVisible();
    const downloadPromise = page.waitForEvent("download");
    await page.getByRole("button", { name: "Export CSV", exact: true }).click();
    const download = await downloadPromise;
    const stream = await download.createReadStream();
    let csv = "";
    for await (const chunk of stream!) csv += chunk.toString();
    expect(csv).toContain('"Team"');
    expect(csv).toContain(`Position team 0 ${run}`);
    expect(csv).not.toContain(`Position team 1 ${run}`);
    await page.getByRole("button", { name: "Expand all", exact: true }).click();
    await expect(positionButtons.first()).toBeVisible();
    await page
      .getByRole("button", { name: "Collapse all", exact: true })
      .click();
    await expect(positionButtons.first()).not.toBeVisible();
    await grouping.selectOption("none");
    await expect(positionButtons).toHaveCount(2);
    await expect(positionButtons.first()).toBeVisible();
    await expect(
      table.getByRole("button", { name: /^(Expand|Collapse) / }),
    ).toHaveCount(0);
    await page
      .getByRole("button", { name: "Clear filters", exact: true })
      .click();
    await page
      .getByRole("searchbox", { name: "Search", exact: true })
      .fill(run);
    await pillarFilter.selectOption("__none");
    await teamFilter.selectOption("__none");
    await expect(positionButtons).toHaveCount(1);
    await page
      .getByRole("button", { name: "Add position", exact: true })
      .click();
    await expect(
      dialog.getByRole("combobox", { name: "Pillar", exact: true }),
    ).toHaveValue("");
    await expect(
      dialog.getByRole("combobox", { name: "Team", exact: true }),
    ).toHaveValue("");
    await dialog.getByRole("button", { name: "Cancel", exact: true }).click();
    await pillarFilter.selectOption(pillars[0].id);
    await teamFilter.selectOption(teamIds[0]);
    await page
      .getByRole("searchbox", { name: "Search", exact: true })
      .fill(`no-match-${run}`);
    await expect(
      table.getByText("No matching positions", { exact: true }),
    ).toBeVisible();
    await page
      .getByRole("button", { name: "Add position", exact: true })
      .click();
    await expect(
      dialog.getByRole("combobox", { name: "Pillar", exact: true }),
    ).toHaveValue(pillars[0].id);
    await expect(
      dialog.getByRole("combobox", { name: "Team", exact: true }),
    ).toHaveValue(teamIds[0]);
    await dialog.getByRole("button", { name: "Cancel", exact: true }).click();
    await page
      .getByRole("searchbox", { name: "Search", exact: true })
      .fill(run);
    await grouping.selectOption("team");
    await page.getByRole("button", { name: "Expand all", exact: true }).click();
    await expect(positionButtons.first()).toBeVisible();
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    ).toBe(true);
    await page.screenshot({
      path: testInfo.outputPath("positions-1280.png"),
      fullPage: true,
    });
    await page.setViewportSize({ width: 1440, height: 1000 });
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    ).toBe(true);
    await page.screenshot({
      path: testInfo.outputPath("positions-1440.png"),
      fullPage: true,
    });
    for (const item of navigation) {
      const response = await page.goto(item.href);
      expect(response?.status(), item.href).toBe(200);
      expect(
        await page.evaluate(
          () => document.documentElement.scrollWidth <= innerWidth,
        ),
        item.href,
      ).toBe(true);
    }
    expect(errors).toEqual([]);
  } finally {
    await db.position.deleteMany({ where: { id: { in: positionIds } } });
    await db.organizationalFunction.deleteMany({
      where: { id: { in: teamIds } },
    });
    await db.$disconnect();
  }
});
