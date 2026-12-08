import { test, expect } from "@playwright/test";
import { randomUUID } from "node:crypto";
import { database } from "../scripts/database";

test("Org Chart explores native units, reporting, collapse, search and viewport without mutating records", async ({
  page,
}) => {
  const db = database(),
    run = randomUUID();
  let departmentId = "",
    pillarId = "",
    teamId = "";
  const ids: string[] = [];
  try {
    const department = await db.workforceDepartment.create({
      data: { name: `Chart department ${run}` },
    });
    departmentId = department.id;
    const pillar = await db.pillar.create({
      data: { name: `Chart courts ${run}`, key: `chart-${run}`, departmentId },
    });
    pillarId = pillar.id;
    const team = await db.organizationalFunction.create({
      data: { name: `Chart applications ${run}`, pillarId },
    });
    teamId = team.id;
    const lead = await db.position.create({
      data: {
        title: `Chart manager ${run}`,
        status: "filled",
        fte: 1,
        pillarId,
        teamId,
      },
    });
    ids.push(lead.id);
    await db.organizationalFunction.update({
      where: { id: teamId },
      data: { leadPositionId: lead.id },
    });
    for (let i = 0; i < 13; i++) {
      const p = await db.position.create({
        data: {
          title: `Chart engineer ${i} ${run}`,
          status: i === 12 ? "vacant" : "filled",
          fte: 1,
          pillarId,
          teamId,
          managerPositionId: lead.id,
        },
      });
      ids.push(p.id);
    }
    const before = await db.position.findMany({
      where: { id: { in: ids } },
      orderBy: { id: "asc" },
    });
    const errors: string[] = [];
    page.on("pageerror", (e) => errors.push(e.message));
    await page.setViewportSize({ width: 1280, height: 1000 });
    await page.goto("/workforce?view=chart");
    await expect(
      page.getByRole("tab", { name: "Org Chart", exact: true }),
    ).toHaveAttribute("aria-selected", "true");
    await expect(
      page.getByRole("heading", { name: "The organization, at a glance" }),
    ).toBeVisible();
    await expect(page.locator(".org-chart-position")).toHaveCount(0);
    await page
      .getByLabel("Explore organization")
      .selectOption(`pillar:${pillarId}`);
    await expect(
      page.getByRole("heading", { name: pillar.name, exact: true }),
    ).toBeVisible();
    await page
      .getByLabel("Explore organization")
      .selectOption(`team:${teamId}`);
    await expect(page.locator(".org-chart-position")).toHaveCount(13);
    await page
      .getByRole("button", { name: `Collapse ${team.name}`, exact: true })
      .click();
    await expect(page.locator(".org-chart-position")).toHaveCount(0);
    await page
      .getByRole("button", { name: `Expand ${team.name}`, exact: true })
      .click();
    await expect(page.locator(".org-chart-position")).toHaveCount(13);
    const zoom = await page.getByLabel("Zoom level").textContent();
    await page.getByRole("button", { name: "Zoom in", exact: true }).click();
    await expect(page.getByLabel("Zoom level")).not.toHaveText(zoom!);
    await page.getByRole("button", { name: "Fit chart", exact: true }).click();
    const canvas = page.getByRole("region", {
      name: "Organization chart canvas",
    });
    await expect
      .poll(async () =>
        canvas.evaluate((element) => {
          const viewport = element.getBoundingClientRect();
          return Array.from(
            element.querySelectorAll(".org-chart-unit, .org-chart-position"),
          ).every((node) => {
            const box = node.getBoundingClientRect();
            return (
              box.left >= viewport.left &&
              box.top >= viewport.top &&
              box.right <= viewport.right &&
              box.bottom <= viewport.bottom
            );
          });
        }),
      )
      .toBe(true);
    for (let i = 0; i < 3; i++)
      await page.getByRole("button", { name: "Zoom in", exact: true }).click();
    await canvas.focus();
    await page.keyboard.press("ArrowDown");
    expect(await canvas.evaluate((e) => e.scrollTop)).toBeGreaterThan(0);
    const beforeDrag = await canvas.evaluate((e) => e.scrollTop);
    const box = await canvas.boundingBox();
    expect(box).not.toBeNull();
    await page.mouse.move(box!.x + 20, box!.y + 200);
    await page.mouse.down();
    await page.mouse.move(box!.x + 20, box!.y + 100, { steps: 4 });
    await page.mouse.up();
    expect(await canvas.evaluate((e) => e.scrollTop)).toBeGreaterThan(
      beforeDrag,
    );
    await page
      .getByLabel("Find a team or position")
      .fill(`Chart engineer 0 ${run}`);
    await page
      .locator(".org-chart-results")
      .getByRole("button", { name: `Chart engineer 0 ${run}`, exact: false })
      .click();
    await expect(
      page.getByRole("complementary", { name: "Position details" }),
    ).toContainText(lead.title);
    await expect(page.locator(".org-chart-reporting")).toHaveCount(1);
    await page
      .getByRole("button", { name: "Close position details", exact: true })
      .click();
    await page.getByRole("button", { name: "Theme", exact: true }).click();
    await page.getByText("Dark", { exact: true }).click();
    await page.keyboard.press("Escape");
    await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth > innerWidth,
      ),
    ).toBe(false);
    expect(errors).toEqual([]);
    expect(
      await db.position.findMany({
        where: { id: { in: ids } },
        orderBy: { id: "asc" },
      }),
    ).toEqual(before);
    await page.getByRole("tab", { name: "Organization", exact: true }).click();
    await expect(
      page.getByRole("table", { name: "Workforce organization", exact: true }),
    ).toBeVisible();
  } finally {
    if (teamId)
      await db.organizationalFunction.update({
        where: { id: teamId },
        data: { leadPositionId: null },
      });
    if (ids.length) {
      await db.position.updateMany({
        where: { id: { in: ids } },
        data: { managerPositionId: null },
      });
      await db.position.deleteMany({ where: { id: { in: ids } } });
    }
    if (teamId)
      await db.organizationalFunction.delete({ where: { id: teamId } });
    if (pillarId) await db.pillar.delete({ where: { id: pillarId } });
    if (departmentId)
      await db.workforceDepartment.delete({ where: { id: departmentId } });
    await db.$disconnect();
  }
});
