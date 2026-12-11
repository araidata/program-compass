import { expect, test } from "@playwright/test";
import { randomUUID } from "node:crypto";
import { database } from "../scripts/database";

test("team BAU share sets one team allowance from the bulk bar and row shortcuts", async ({
  page,
}) => {
  const db = database();
  const name = `BAU team ${randomUUID()}`;
  let teamId = "";
  const ids: string[] = [];
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  const allowance = () =>
    db.bauWork.findMany({ where: { teamId, title: "Team BAU allowance" } });
  try {
    const pillar = await db.pillar.findFirstOrThrow();
    teamId = (
      await db.organizationalFunction.create({
        data: { name, pillarId: pillar.id },
      })
    ).id;
    for (let i = 0; i < 2; i++)
      ids.push(
        (
          await db.position.create({
            data: {
              title: `${name} analyst ${i}`,
              status: "filled",
              fte: 1,
              pillarId: pillar.id,
              teamId,
              productiveHours: 1000,
            },
          })
        ).id,
      );
    // Position BAU is kept; the allowance tops the team up to the share.
    await db.bauWork.create({
      data: {
        positionId: ids[0],
        title: "Patching",
        hoursPerYear: 100,
        notes: "",
        active: true,
      },
    });
    await page.setViewportSize({ width: 1280, height: 900 });
    await page.goto("/workforce?view=teams");
    await page.getByRole("checkbox", { name: `Select ${name}` }).check();
    const bulk = page.getByRole("region", {
      name: "Set BAU for selected teams",
    });
    await expect(bulk).toContainText("1 team selected");
    await bulk.getByRole("button", { name: "30%", exact: true }).click();
    await bulk.getByRole("button", { name: "Apply", exact: true }).click();
    await expect(page.getByRole("status").first()).toContainText(
      "BAU set to 30%",
    );
    await expect
      .poll(async () => (await allowance()).map((b) => Number(b.hoursPerYear)))
      .toEqual([500]);
    const row = page.getByRole("row").filter({ hasText: name });
    await expect(row).toContainText("30%");
    await row
      .getByRole("button", { name: `Set ${name} BAU to 10%`, exact: true })
      .click();
    await expect
      .poll(async () => (await allowance()).map((b) => Number(b.hoursPerYear)))
      .toEqual([100]);
    await expect(row).toContainText("10%");
    expect(errors).toEqual([]);
  } finally {
    await db.bauWork.deleteMany({
      where: { OR: [{ teamId }, { positionId: { in: ids } }] },
    });
    await db.position.deleteMany({ where: { id: { in: ids } } });
    if (teamId)
      await db.organizationalFunction.delete({ where: { id: teamId } });
    await db.$disconnect();
  }
});
