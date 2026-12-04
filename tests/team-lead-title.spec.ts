import { expect, test } from "@playwright/test";
import { randomUUID } from "node:crypto";
import { database } from "../scripts/database";
import { navigation } from "../src/lib/navigation";

test("position team leads and accountable titles persist across editors", async ({
  page,
  request,
}, testInfo) => {
  test.setTimeout(180000);
  const db = database();
  const run = randomUUID();
  const teamName = `Lead team ${run}`;
  const initiativeName = `Title initiative ${run}`;
  const ids: string[] = [];
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  let teamId = "",
    personId = "",
    initiativeId = "";
  try {
    const pillar = await db.pillar.findFirstOrThrow();
    personId = (
      await db.person.create({
        data: { name: `Previous lead ${run}`, title: "Manager" },
      })
    ).id;
    const team = await db.organizationalFunction.create({
      data: { name: teamName, pillarId: pillar.id, leadPersonId: personId },
    });
    teamId = team.id;
    for (const status of ["filled", "vacant", "eliminated"] as const)
      ids.push(
        (
          await db.position.create({
            data: {
              title: `Lead role ${run}`,
              status,
              fte: 1,
              pillarId: pillar.id,
            },
          })
        ).id,
      );
    initiativeId = (
      await db.initiative.create({
        data: {
          title: initiativeName,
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
      .getByRole("button", { name: `Edit ${teamName}`, exact: true })
      .click();
    const dialog = page.getByRole("dialog");
    const lead = dialog.getByRole("combobox", {
      name: "Team lead",
      exact: true,
    });
    await expect(lead.locator("option:checked")).toContainText(
      "previous person assignment",
    );
    await dialog.getByRole("button", { name: "Save", exact: true }).click();
    await expect(dialog).not.toBeVisible();
    expect(
      (
        await db.organizationalFunction.findUniqueOrThrow({
          where: { id: teamId },
        })
      ).leadPersonId,
    ).toBe(personId);
    await page
      .getByRole("button", { name: `Edit ${teamName}`, exact: true })
      .click();
    await expect(lead.locator(`option[value="${ids[2]}"]`)).toHaveCount(0);
    await lead.selectOption(ids[0]);
    await dialog.getByRole("button", { name: "Save", exact: true }).click();
    await expect(dialog).not.toBeVisible();
    await page.reload();
    await expect(
      page.getByRole("row").filter({ hasText: teamName }).first(),
    ).toContainText("Filled");
    expect(
      (
        await db.organizationalFunction.findUniqueOrThrow({
          where: { id: teamId },
        })
      ).leadPersonId,
    ).toBeNull();
    await page.goto("/settings?tab=teams");
    const settingsLead = page.getByRole("combobox", {
      name: `Team lead for ${teamName}`,
      exact: true,
    });
    await expect(settingsLead).toHaveValue(ids[0]);
    await settingsLead.selectOption(ids[1]);
    await page
      .getByRole("button", { name: `Save ${teamName}`, exact: true })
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
      .toBe(ids[1]);
    const current = await db.organizationalFunction.findUniqueOrThrow({
      where: { id: teamId },
    });
    const bad = await request.patch(`/api/workforce/${teamId}`, {
      data: {
        kind: "team",
        revision: current.updatedAt.toISOString(),
        values: {
          name: teamName,
          pillarId: pillar.id,
          leadPositionId: "missing-position",
          description: "",
          active: true,
        },
      },
    });
    expect(bad.status()).toBe(400);
    await page.goto(`/roadmap?search=${encodeURIComponent(initiativeName)}`);
    await page
      .getByRole("button", { name: `Edit ${initiativeName}`, exact: true })
      .click();
    await dialog
      .getByRole("textbox", { name: "Accountable title", exact: true })
      .fill("Security Operations Manager");
    await dialog.getByRole("button", { name: "Save", exact: true }).click();
    await expect(dialog).not.toBeVisible();
    await page.reload();
    await expect(
      page.getByRole("row").filter({ hasText: initiativeName }).first(),
    ).toContainText("Security Operations Manager");
    await page
      .getByRole("button", { name: `Edit ${initiativeName}`, exact: true })
      .click();
    await expect(
      dialog.getByRole("textbox", { name: "Accountable title", exact: true }),
    ).toHaveValue("Security Operations Manager");
    await dialog
      .getByRole("combobox", { name: "Accountable person", exact: true })
      .selectOption(personId);
    await dialog.getByRole("button", { name: "Save", exact: true }).click();
    await expect(dialog).not.toBeVisible();
    const record = await db.initiative.findUniqueOrThrow({
      where: { id: initiativeId },
    });
    expect(record.ownerId).toBe(personId);
    expect(record.accountableTitle).toBe("Security Operations Manager");
    await page.screenshot({
      path: testInfo.outputPath("accountability-1280.png"),
      fullPage: true,
    });
    await page.goto("/reports?pack=management&scenario=none");
    await expect(page.locator("#report-initiatives")).toContainText(
      "Security Operations Manager",
    );
    const downloading = page.waitForEvent("download");
    await page.getByRole("button", { name: "Export report CSV" }).click();
    const stream = await (await downloading).createReadStream();
    let csv = "";
    for await (const chunk of stream!) csv += chunk.toString();
    expect(csv).toContain("Security Operations Manager");
    await page.emulateMedia({ media: "print" });
    await page.locator("#report-initiatives").screenshot({
      path: testInfo.outputPath("accountability-report-print.png"),
    });
    await page.emulateMedia({ media: "screen" });
    await db.position.delete({ where: { id: ids[1] } });
    expect(
      (
        await db.organizationalFunction.findUniqueOrThrow({
          where: { id: teamId },
        })
      ).leadPositionId,
    ).toBeNull();
    for (const item of navigation) {
      const response = await page.goto(item.href);
      expect(response?.status(), item.href).toBe(200);
      await expect(page.locator("h1")).toBeVisible();
      await expect
        .poll(
          () =>
            page.evaluate(
              () => document.documentElement.scrollWidth <= innerWidth,
            ),
          { message: item.href },
        )
        .toBe(true);
    }
    expect(errors).toEqual([]);
  } finally {
    if (initiativeId)
      await db.initiative.deleteMany({ where: { id: initiativeId } });
    if (teamId)
      await db.organizationalFunction.deleteMany({ where: { id: teamId } });
    await db.position.deleteMany({ where: { id: { in: ids } } });
    if (personId) await db.person.deleteMany({ where: { id: personId } });
    await db.changeEvent.deleteMany({
      where: { entityId: { in: [teamId, initiativeId, personId, ...ids] } },
    });
    await db.$disconnect();
  }
});
