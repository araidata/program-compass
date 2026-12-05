import { expect, test } from "@playwright/test";
import { randomUUID } from "node:crypto";
import { database } from "../scripts/database";

test("position leadership and initiative ownership persist without employee records", async ({
  page,
  request,
}, testInfo) => {
  test.setTimeout(120000);
  const db = database(),
    run = randomUUID();
  let teamId = "",
    initiativeId = "";
  const positions: string[] = [];
  try {
    const pillar = await db.pillar.findFirstOrThrow();
    teamId = (
      await db.organizationalFunction.create({
        data: { name: `Ownership team ${run}`, pillarId: pillar.id },
      })
    ).id;
    for (const status of ["filled", "vacant"] as const)
      positions.push(
        (
          await db.position.create({
            data: {
              title: `Architect ${run}`,
              status,
              fte: 1,
              teamId,
              pillarId: pillar.id,
              productiveHours: 1000,
            },
          })
        ).id,
      );
    initiativeId = (
      await db.initiative.create({
        data: {
          title: `Ownership improvement ${run}`,
          description: "",
          justification: "",
          outcomes: "",
          deferral: "",
        },
      })
    ).id;
    await page.setViewportSize({ width: 1280, height: 1000 });
    await page.goto("/workforce");
    await page
      .getByRole("button", { name: `Edit Ownership team ${run}`, exact: true })
      .click();
    const dialog = page.getByRole("dialog");
    await dialog
      .getByRole("combobox", { name: "Team lead", exact: true })
      .selectOption(positions[1]);
    await dialog.getByRole("button", { name: "Save", exact: true }).click();
    await expect(dialog).not.toBeVisible();
    await expect(
      page
        .getByRole("row")
        .filter({
          has: page.getByText(`Ownership team ${run}`, { exact: true }),
        })
        .getByRole("cell")
        .nth(1),
    ).toHaveText(`Architect ${run}`);
    // An assigned lead widens the table. Offscreen accessible labels must stay
    // inside its scroll container instead of extending the document viewport.
    await expect(
      page.getByRole("table", {
        name: "Teams, BAU load and remaining capacity",
      }),
    ).toBeVisible();
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    ).toBe(true);
    await page.goto("/settings?tab=teams");
    const lead = page.getByRole("combobox", {
      name: `Team lead for Ownership team ${run}`,
      exact: true,
    });
    await expect(lead).toHaveValue(positions[1]);
    await lead.selectOption(positions[0]);
    await page
      .getByRole("button", { name: `Save Ownership team ${run}`, exact: true })
      .click();
    await expect
      .poll(
        async () =>
          (
            await db.organizationalFunction.findUniqueOrThrow({
              where: { id: teamId },
            })
          ).leadPositionId,
      )
      .toBe(positions[0]);
    await page.goto(
      `/roadmap?search=${encodeURIComponent(`Ownership improvement ${run}`)}`,
    );
    await page
      .getByRole("button", {
        name: `Edit Ownership improvement ${run}`,
        exact: true,
      })
      .click();
    const owner = dialog.getByRole("combobox", {
      name: "Accountable position",
      exact: true,
    });
    await expect(
      owner.locator("option").filter({ hasText: `Architect ${run}` }),
    ).toHaveCount(2);
    await owner.selectOption(positions[0]);
    await expect(
      dialog.getByRole("textbox", { name: "Accountable title", exact: true }),
    ).toHaveCount(0);
    await dialog
      .getByRole("button", { name: "Save changes", exact: true })
      .click();
    await expect(dialog).not.toBeVisible();
    await page.reload();
    expect(
      (await db.initiative.findUniqueOrThrow({ where: { id: initiativeId } }))
        .ownerId,
    ).toBe(positions[0]);
    await page.goto("/reports?pack=management&scenario=none");
    await expect(page.locator("#report-initiatives")).toContainText(
      `Architect ${run}`,
    );
    await page.screenshot({
      path: testInfo.outputPath("position-ownership-1280.png"),
      fullPage: true,
    });
    const bad = await request.post("/api/workforce", {
      data: {
        kind: "person",
        values: {
          name: "Employee",
          title: "Architect",
          managerId: null,
          active: true,
        },
      },
    });
    expect(bad.status()).toBe(400);
  } finally {
    if (initiativeId)
      await db.initiative.deleteMany({ where: { id: initiativeId } });
    if (teamId)
      await db.organizationalFunction.update({
        where: { id: teamId },
        data: { leadPositionId: null },
      });
    await db.position.deleteMany({ where: { id: { in: positions } } });
    if (teamId)
      await db.organizationalFunction.delete({ where: { id: teamId } });
    await db.changeEvent.deleteMany({
      where: { entityId: { in: [...positions, teamId, initiativeId] } },
    });
    await db.$disconnect();
  }
});
