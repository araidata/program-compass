import { expect, test } from "@playwright/test";
import { randomUUID } from "node:crypto";
import { database } from "../scripts/database";

test("pillar leader labor saves without a team and remains editable through both initiative editors", async ({
  page,
  request,
}, testInfo) => {
  test.setTimeout(90000);
  page.setDefaultTimeout(12000);
  const db = database();
  const run = randomUUID();
  const title = `Pillar labor ${run}`;
  const positions: string[] = [];
  let teamId = "",
    capabilityId = "",
    initiativeId = "";
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  try {
    const pillar = await db.pillar.findUniqueOrThrow({ where: { key: "sae" } });
    teamId = (
      await db.organizationalFunction.create({
        data: { name: `Labor team ${run}`, pillarId: pillar.id },
      })
    ).id;
    for (const placement of [{ teamId: null }, { teamId }])
      positions.push(
        (
          await db.position.create({
            data: {
              ...placement,
              pillarId: pillar.id,
              title: placement.teamId
                ? `Team member ${run}`
                : `Pillar leader ${run}`,
              status: "filled",
              fte: 1,
              productiveHours: 1200,
            },
          })
        ).id,
      );
    capabilityId = (
      await db.capability.create({
        data: {
          code: `LABOR.${run}`,
          name: title,
          catalogue: "synthetic-test",
          groupCode: "PR",
          pillars: { create: { pillarId: pillar.id } },
        },
      })
    ).id;
    await page.setViewportSize({ width: 1280, height: 1000 });
    await page.goto(`/capabilities?topic=${capabilityId}`);
    const panel = page.getByRole("dialog");
    await panel.getByRole("tab", { name: /^Initiatives/ }).click();
    await panel
      .getByRole("textbox", { name: "New initiative", exact: true })
      .fill(title);
    await panel
      .getByRole("textbox", { name: "New initiative", exact: true })
      .press("Enter");
    await panel
      .getByRole("button", { name: `Details for ${title}`, exact: true })
      .click();
    initiativeId = (await db.initiative.findFirstOrThrow({ where: { title } }))
      .id;
    await panel
      .getByRole("button", { name: "Add labor breakdown", exact: true })
      .click();
    await panel
      .getByRole("combobox", { name: "Labor level", exact: true })
      .selectOption("pillar");
    await panel
      .getByRole("combobox", { name: "Labor pillar", exact: true })
      .selectOption(pillar.id);
    const picker = panel.getByRole("combobox", {
      name: "Position (optional)",
      exact: true,
    });
    await expect(picker.locator(`option[value="${positions[1]}"]`)).toHaveCount(
      1,
    );
    await picker.selectOption(positions[1]);
    await expect(
      panel.getByRole("combobox", { name: "Labor level", exact: true }),
    ).toHaveValue("team");
    await expect(
      panel.getByRole("combobox", { name: "Labor team", exact: true }),
    ).toHaveValue(teamId);
    await picker.selectOption(positions[0]);
    await expect(
      panel.getByRole("combobox", { name: "Labor level", exact: true }),
    ).toHaveValue("pillar");
    await expect(
      panel.getByRole("combobox", { name: "Labor pillar", exact: true }),
    ).toHaveValue(pillar.id);
    await panel
      .getByRole("spinbutton", { name: "Labor hours", exact: true })
      .fill("80");
    await page.screenshot({
      path: testInfo.outputPath("pillar-leader-labor-1280.png"),
      fullPage: true,
    });
    await panel
      .getByRole("button", { name: "Add labor line", exact: true })
      .click();
    await expect
      .poll(
        async () =>
          (await db.initiativeTeamEffort.findFirst({ where: { initiativeId } }))
            ?.positionId,
      )
      .toBe(positions[0]);
    expect(
      await db.initiativeTeamEffort.findFirstOrThrow({
        where: { initiativeId },
      }),
    ).toMatchObject({
      teamId: null,
      pillarId: pillar.id,
      positionId: positions[0],
    });
    await page.goto(`/roadmap?mode=list&search=${encodeURIComponent(title)}`);
    await page
      .getByRole("button", { name: `Edit ${title}`, exact: true })
      .click();
    await panel
      .getByRole("button", { name: "Edit labor line 1", exact: true })
      .click();
    await expect(
      panel.getByRole("combobox", { name: "Labor level", exact: true }),
    ).toHaveValue("pillar");
    await expect(
      panel.getByRole("combobox", { name: "Labor pillar", exact: true }),
    ).toHaveValue(pillar.id);
    await expect(
      panel.getByRole("combobox", { name: "Position (optional)", exact: true }),
    ).toHaveValue(positions[0]);
    await panel
      .getByRole("spinbutton", { name: "Labor hours", exact: true })
      .fill("90");
    await panel
      .getByRole("button", { name: "Save labor line", exact: true })
      .click();
    await panel
      .getByRole("button", { name: "Save changes", exact: true })
      .click();
    await expect(panel).not.toBeVisible();
    await expect
      .poll(async () =>
        Number(
          (
            await db.initiativeTeamEffort.findFirstOrThrow({
              where: { initiativeId },
            })
          ).hours,
        ),
      )
      .toBe(90);
    const payload = (await (await request.get("/api/planning")).json()).data;
    const saved = payload.rows.find(
      (r: { id: string }) => r.id === initiativeId,
    );
    const bad = await request.patch(`/api/planning/${initiativeId}`, {
      data: {
        kind: "initiative",
        revision: saved.revision,
        values: saved.values,
        teamEfforts: [{ ...saved.teamEfforts[0], positionId: positions[1] }],
      },
    });
    expect(bad.status()).toBe(400);
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth > innerWidth,
      ),
    ).toBe(false);
    expect(errors).toEqual([]);
  } finally {
    if (initiativeId)
      await db.initiative.deleteMany({ where: { id: initiativeId } });
    if (capabilityId)
      await db.capability.deleteMany({ where: { id: capabilityId } });
    await db.position.deleteMany({ where: { id: { in: positions } } });
    if (teamId)
      await db.organizationalFunction.delete({ where: { id: teamId } });
    await db.changeEvent.deleteMany({
      where: {
        entityId: { in: [...positions, teamId, capabilityId, initiativeId] },
      },
    });
    await db.$disconnect();
  }
});
