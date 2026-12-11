import { test, expect } from "@playwright/test";
import { randomUUID } from "node:crypto";
import { database } from "../scripts/database";

test("Org chart shows every unit at once with lenses, search, zoom and team editing without mutating records", async ({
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
    await page.goto("/workforce");
    await expect(
      page.getByRole("tab", { name: "Org chart", exact: true }),
    ).toHaveAttribute("aria-selected", "true");
    const chart = page.getByRole("region", { name: "Organization chart" });
    // Department, pillar and team are all visible without any clicks.
    await expect(
      chart.getByText(department.name, { exact: true }),
    ).toBeVisible();
    await expect(chart.getByText(pillar.name, { exact: true })).toBeVisible();
    const card = chart.getByRole("button", {
      name: new RegExp(`^${team.name}: 13 filled, 1 open`),
    });
    await expect(card).toBeVisible();
    await expect(card.locator(".wf-dots i.f")).toHaveCount(13);
    await expect(card.locator(".wf-dots i.v")).toHaveCount(1);
    await expect(card).toContainText(`Lead: ${lead.title}`);
    // Hover lists the team's roles.
    await card.hover();
    await expect(page.getByRole("tooltip")).toContainText(
      `Chart engineer 0 ${run}`,
    );
    // Lenses and search highlight matching teams.
    await chart.getByRole("button", { name: /^Open roles/ }).click();
    await expect(card).toHaveClass(/is-hit/);
    await chart.getByRole("button", { name: /^No lead/ }).click();
    await expect(card).not.toHaveClass(/is-hit/);
    await chart.getByRole("button", { name: "Everyone", exact: true }).click();
    await page
      .getByLabel("Find a team, lead or position")
      .fill(`Chart engineer 0 ${run}`);
    await expect(card).toHaveClass(/is-hit/);
    await page.getByLabel("Find a team, lead or position").fill("");
    // Zoom changes the stage scale; Fit returns it.
    const stage = chart.locator(".wf-stage");
    const fitted = await stage.evaluate((e) => e.style.transform);
    await chart.getByRole("button", { name: "Zoom in", exact: true }).click();
    await expect(stage).not.toHaveAttribute("style", `transform: ${fitted};`);
    await chart.getByRole("button", { name: "Fit", exact: true }).click();
    await expect
      .poll(() => stage.evaluate((e) => e.style.transform))
      .toBe(fitted);
    // A team card opens the team editor.
    await card.click();
    await expect(page.getByRole("dialog").getByLabel("Team name")).toHaveValue(
      team.name,
    );
    await page.keyboard.press("Escape");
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
