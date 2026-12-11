import { expect, test } from "@playwright/test";
import { randomUUID } from "node:crypto";
import { database } from "../scripts/database";

test("Resources uses native pooled operational work and retires separate capacity writes", async ({
  page,
  request,
}, testInfo) => {
  test.setTimeout(120000);
  const client = database(),
    run = randomUUID(),
    name = `Pooled operations ${run}`;
  let teamId = "",
    workId = "";
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  try {
    const pillar = await client.pillar.findFirstOrThrow();
    const team = await client.organizationalFunction.create({
      data: { name, pillarId: pillar.id },
    });
    teamId = team.id;
    await page.goto("/workforce");
    await expect(
      page.getByRole("tab", { name: "Teams & workload", exact: true }),
    ).toBeVisible();
    await expect(
      page.getByRole("tab", { name: "Skills", exact: true }),
    ).toHaveCount(0);
    await page
      .getByRole("button", { name: `Expand ${name}`, exact: true })
      .click();
    await page
      .getByRole("button", { name: "Add team work", exact: true })
      .click();
    await page.getByLabel("Work", { exact: true }).fill("Existing operations");
    await page.getByLabel("Hours per year", { exact: true }).fill("1200");
    await page.getByRole("button", { name: "Save", exact: true }).click();
    await expect(page.getByRole("status")).toContainText("saved");
    const work = await client.bauWork.findFirstOrThrow({ where: { teamId } });
    workId = work.id;
    expect(work.positionId).toBeNull();
    expect(Number(work.hoursPerYear)).toBe(1200);
    await page.reload();
    await page
      .getByRole("button", { name: `Expand ${name}`, exact: true })
      .click();
    await expect(
      page.getByText("Existing operations", { exact: true }),
    ).toBeVisible();
    await expect(
      page.getByRole("columnheader", { name: "FTE needed", exact: true }),
    ).toHaveCount(0);
    await page.screenshot({
      path: testInfo.outputPath("resources-1280-light.png"),
      fullPage: true,
    });
    await page.evaluate(() =>
      document.documentElement.setAttribute("data-theme", "dark"),
    );
    await page.screenshot({
      path: testInfo.outputPath("resources-1280-dark.png"),
      fullPage: true,
    });
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= window.innerWidth,
      ),
    ).toBe(true);
    await page.goto("/workforce/planning?view=skills");
    await expect(page).toHaveURL(/\/workforce\?view=teams$/);
    expect((await request.post("/api/capacity", { data: {} })).status()).toBe(
      410,
    );
    expect(
      (await request.patch("/api/capacity/retired", { data: {} })).status(),
    ).toBe(410);
    expect(
      (await request.delete("/api/capacity/retired", { data: {} })).status(),
    ).toBe(410);
    expect(errors).toEqual([]);
  } finally {
    if (workId) await client.bauWork.delete({ where: { id: workId } });
    if (teamId) {
      await client.bauWork.deleteMany({ where: { teamId } });
      await client.organizationalFunction.delete({ where: { id: teamId } });
    }
    await client.$disconnect();
  }
});
