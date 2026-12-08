import { expect, test } from "@playwright/test";
import { randomUUID } from "node:crypto";
import { database } from "../scripts/database";
import { newFinanceDraft } from "../src/components/planning/finance-fields";
import { defaultMethods } from "../src/lib/domain/methods";
import { navigation } from "../src/lib/navigation";

test("five role lines persist and connect to roadmap, reports and explicit funding", async ({
  page,
  request,
}, testInfo) => {
  test.setTimeout(240000);
  page.setDefaultTimeout(15000);
  const db = database();
  const run = randomUUID();
  const title = `Connected improvement ${run}`;
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  let capabilityId = "",
    improvementId = "",
    scenarioId = "",
    positionId = "",
    cycleId = "";
  const teamIds: string[] = [];
  const rolePositionIds: string[] = [];
  try {
    const pillar = await db.pillar.findUniqueOrThrow({ where: { key: "sae" } });
    for (const name of ["Architecture", "Engineering"]) {
      const t = await db.organizationalFunction.create({
        data: { name: `Repair ${name} ${run}`, pillarId: pillar.id },
      });
      teamIds.push(t.id);
    }
    positionId = (
      await db.position.create({
        data: {
          title: "Repair filled capacity",
          status: "filled",
          teamId: teamIds[0],
          pillarId: pillar.id,
          fte: 1,
          productiveHours: 1500,
          annualCost: 0,
        },
      })
    ).id;
    for (let i = 0; i < 5; i++)
      rolePositionIds.push(
        (
          await db.position.create({
            data: {
              title: `Role ${i + 1}`,
              fte: 1,
              status: "vacant",
              teamId: teamIds[i < 3 ? 0 : 1],
              pillarId: pillar.id,
            },
          })
        ).id,
      );
    capabilityId = (
      await db.capability.create({
        data: {
          code: `REPAIR.${run}`,
          name: `Repair capability ${run}`,
          catalogue: "synthetic-test",
          groupCode: "PR",
          pillars: { create: { pillarId: pillar.id } },
        },
      })
    ).id;
    await page.setViewportSize({ width: 1280, height: 1000 });
    await page.goto(`/capabilities?topic=${capabilityId}`);
    const panel = page.getByRole("dialog");
    await panel.getByRole("tab", { name: /^Improvements/ }).click();
    await panel
      .getByRole("textbox", { name: "New improvement", exact: true })
      .fill(title);
    await panel
      .getByRole("textbox", { name: "New improvement", exact: true })
      .press("Enter");
    await expect(
      panel.getByRole("button", { name: `Details for ${title}`, exact: true }),
    ).toBeVisible();
    improvementId = (await db.initiative.findFirstOrThrow({ where: { title } }))
      .id;
    await panel
      .getByRole("button", { name: `Details for ${title}`, exact: true })
      .click();
    for (let i = 0; i < 5; i++) {
      await panel
        .getByRole("button", {
          name: i ? "Add team or role" : "Add labor breakdown",
          exact: true,
        })
        .click();
      await panel
        .getByRole("combobox", { name: "Labor team", exact: true })
        .selectOption(teamIds[i < 3 ? 0 : 1]);
      await panel
        .getByRole("combobox", { name: "Position (optional)", exact: true })
        .selectOption(rolePositionIds[i]);
      await panel
        .getByRole("spinbutton", { name: "Labor hours", exact: true })
        .fill(String((i + 1) * 10));
      await panel
        .getByRole("button", { name: "Add labor line", exact: true })
        .click();
    }
    await expect
      .poll(() =>
        db.initiativeTeamEffort.count({
          where: { initiativeId: improvementId },
        }),
      )
      .toBe(5);
    await panel
      .getByRole("button", { name: "Add team or role", exact: true })
      .click();
    await panel
      .getByRole("combobox", { name: "Labor team", exact: true })
      .selectOption(teamIds[0]);
    await panel
      .getByRole("combobox", { name: "Position (optional)", exact: true })
      .selectOption(rolePositionIds[0]);
    await panel
      .getByRole("spinbutton", { name: "Labor hours", exact: true })
      .fill("10");
    await panel
      .getByRole("button", { name: "Add labor line", exact: true })
      .click();
    await expect(panel.getByRole("alert")).toContainText(
      "Each position or whole-team estimate can appear once",
    );
    await panel
      .getByRole("button", { name: "Cancel labor edit", exact: true })
      .click();
    await panel
      .getByRole("button", { name: "Edit labor line 3", exact: true })
      .click();
    await panel
      .getByRole("spinbutton", { name: "Labor hours", exact: true })
      .fill("35");
    await panel
      .getByRole("button", { name: "Save labor line", exact: true })
      .click();
    await panel
      .getByRole("button", { name: "Remove labor line 5", exact: true })
      .click();
    await panel
      .getByRole("button", { name: "Add team or role", exact: true })
      .click();
    await panel
      .getByRole("combobox", { name: "Labor team", exact: true })
      .selectOption(teamIds[1]);
    await panel
      .getByRole("combobox", { name: "Position (optional)", exact: true })
      .selectOption(rolePositionIds[4]);
    await panel
      .getByRole("spinbutton", { name: "Labor hours", exact: true })
      .fill("50");
    await panel
      .getByRole("button", { name: "Add labor line", exact: true })
      .click();
    await expect
      .poll(async () =>
        Number(
          (
            await db.initiative.findUniqueOrThrow({
              where: { id: improvementId },
            })
          ).effortHours,
        ),
      )
      .toBe(155);

    // A rejected write keeps the value and later edits; retry resumes against fresh revisions.
    let fail = true;
    await page.route(`**/api/planning/${improvementId}`, async (route) => {
      if (route.request().method() === "PATCH" && fail) {
        fail = false;
        await route.fulfill({
          status: 503,
          json: { error: { message: "Temporary test save failure" } },
        });
      } else await route.continue();
    });
    await panel
      .getByRole("combobox", {
        name: `Target period for ${title}`,
        exact: true,
      })
      .selectOption({ index: 2 });
    await expect(
      panel.getByRole("button", { name: "Retry unsaved changes" }),
    ).toBeVisible();
    await panel
      .getByRole("combobox", { name: `Status for ${title}`, exact: true })
      .selectOption("planned");
    await panel.getByRole("button", { name: "Retry unsaved changes" }).click();
    await expect
      .poll(
        async () =>
          (
            await db.initiative.findUniqueOrThrow({
              where: { id: improvementId },
            })
          ).status,
      )
      .toBe("planned");
    await page.unroute(`**/api/planning/${improvementId}`);

    for (const width of [1280, 1440, 1920]) {
      await page.setViewportSize({ width, height: 1100 });
      for (const wide of [false, true]) {
        const widen = panel.getByRole("button", {
          name: "Widen the panel",
          exact: true,
        });
        const narrow = panel.getByRole("button", {
          name: "Narrow the panel",
          exact: true,
        });
        if (wide && (await widen.count())) await widen.click();
        if (!wide && (await narrow.count())) await narrow.click();
        expect(
          await panel.evaluate((el) => el.scrollWidth <= el.clientWidth + 1),
        ).toBe(true);
        const labor = panel.getByRole("region", {
          name: "Team and role effort",
        });
        await labor.scrollIntoViewIfNeeded();
        await page.screenshot({
          path: testInfo.outputPath(
            `labor-${width}-${wide ? "wide" : "normal"}.png`,
          ),
        });
      }
    }
    await page.reload();
    await panel.getByRole("tab", { name: /^Improvements/ }).click();
    await panel
      .getByRole("button", { name: `Details for ${title}`, exact: true })
      .click();
    await expect(panel.getByText("Total effort 155 h")).toBeVisible();

    const planning = (await (await request.get("/api/planning")).json()).data;
    const row = planning.rows.find(
      (r: { id: string }) => r.id === improvementId,
    );
    const saved = await request.patch(`/api/planning/${improvementId}`, {
      data: {
        kind: "initiative",
        revision: row.revision,
        values: {
          ...row.values,
          targetPeriod: "Q2 2027",
          oneTimeCost: 1200,
          recurringCost: 0,
        },
      },
    });
    expect(saved.ok()).toBe(true);
    await page.goto(`/roadmap?mode=list&search=${encodeURIComponent(title)}`);
    const forecastRow = page
      .getByRole("table", { name: "Improvement forecast" })
      .getByRole("row")
      .filter({ hasText: title });
    await expect(
      forecastRow.getByRole("cell", { name: "Q2 2027", exact: true }).first(),
    ).toBeVisible();
    await expect(forecastRow.getByRole("cell").last()).not.toHaveText("—");
    await page
      .getByRole("button", { name: "Edit " + title, exact: true })
      .click();
    const roadmapEditor = page.getByRole("dialog");
    await expect(roadmapEditor.getByText("Total effort 155 h")).toBeVisible();
    await roadmapEditor
      .getByRole("button", { name: "Add team or role", exact: true })
      .click();
    await expect(
      roadmapEditor.getByRole("button", { name: "Save changes", exact: true }),
    ).toBeDisabled();
    await roadmapEditor
      .getByRole("spinbutton", { name: "Labor hours", exact: true })
      .fill("123");
    await roadmapEditor
      .getByRole("spinbutton", { name: "Labor hours", exact: true })
      .press("Escape");
    await expect(roadmapEditor).toBeVisible();
    await expect(
      roadmapEditor.getByRole("button", { name: "Save changes", exact: true }),
    ).toBeEnabled();
    await roadmapEditor
      .getByRole("button", { name: "Save changes", exact: true })
      .click();
    await expect(roadmapEditor).not.toBeVisible();
    await page.getByRole("tab", { name: "Timeline", exact: true }).click();
    await expect(
      page.getByRole("heading", { name: "Improvement roadmap", exact: true }),
    ).toBeVisible();
    await expect(
      forecastRow.getByRole("cell", { name: "Q2 2027", exact: true }).first(),
    ).toBeVisible();
    const workforce = (await (await request.get("/api/workforce")).json()).data;
    expect(
      workforce.teamEfforts
        .filter(
          (e: { initiativeId: string }) => e.initiativeId === improvementId,
        )
        .reduce((s: number, e: { hours: number }) => s + e.hours, 0),
    ).toBe(155);
    const scenario = newFinanceDraft("scenario", defaultMethods, "");
    scenario.values.title = `Repair scenario ${run}`;
    scenario.values.startYear = 2027;
    const scenarioResponse = await request.post("/api/finance", {
      data: scenario,
    });
    expect(scenarioResponse.ok(), await scenarioResponse.text()).toBe(true);
    scenarioId = (await scenarioResponse.json()).data.id;
    const reportUrl = `/api/reports?pack=management&scenario=${scenarioId}`;
    const unfundedResponse = await request.get(reportUrl);
    expect(unfundedResponse.ok(), await unfundedResponse.text()).toBe(true);
    const unfunded = (await unfundedResponse.json()).data;
    expect(
      JSON.stringify(
        unfunded.sections.find((s: { id: string }) => s.id === "initiatives"),
      ),
    ).toContain("Outside Repair scenario");
    const inclusion = newFinanceDraft("item", defaultMethods, scenarioId);
    inclusion.values.title = title;
    inclusion.values.initiativeId = improvementId;
    expect((await request.post("/api/finance", { data: inclusion })).ok()).toBe(
      true,
    );
    const funded = (await (await request.get(reportUrl)).json()).data;
    expect(
      Number(funded.financial.annual[0].total) -
        Number(unfunded.financial.annual[0].total),
    ).toBe(1200);
    expect(
      JSON.stringify(
        funded.sections.find((s: { id: string }) => s.id === "initiatives"),
      ),
    ).toContain("155 h");
    const captured = await request.post("/api/cycles", {
      data: {
        name: "Repair captured plan " + run,
        notes: "Isolated acceptance fixture",
      },
    });
    expect(captured.ok(), await captured.text()).toBe(true);
    cycleId = (await captured.json()).data.id;
    const liveRows = (await (await request.get("/api/planning")).json()).data
      .rows;
    const liveRow = liveRows.find(
      (r: { id: string }) => r.id === improvementId,
    );
    expect(
      (
        await request.patch("/api/planning/" + improvementId, {
          data: {
            kind: "initiative",
            revision: liveRow.revision,
            values: { ...liveRow.values, targetPeriod: "Q3 2027" },
          },
        })
      ).ok(),
    ).toBe(true);
    const historical = await request.get(reportUrl + "&cycle=" + cycleId);
    expect(historical.ok(), await historical.text()).toBe(true);
    const capturedRegister = (await historical.json()).data.sections.find(
      (s: { id: string }) => s.id === "initiatives",
    );
    expect(JSON.stringify(capturedRegister)).toContain("Desired: Q2 2027");
    expect(JSON.stringify(capturedRegister)).not.toContain("Desired: Q3 2027");
    await page.goto(`/reports?pack=management&scenario=${scenarioId}`);
    await expect(page.locator("#report-initiatives")).toContainText(title);
    const downloadPromise = page.waitForEvent("download");
    await page.getByRole("button", { name: "Export report CSV" }).click();
    const download = await downloadPromise;
    const stream = await download.createReadStream();
    let csv = "";
    for await (const chunk of stream!) csv += chunk.toString();
    expect(csv).toContain(title);
    expect(csv).toContain("Role 3: 35 h");
    await page.emulateMedia({ media: "print" });
    await expect(page.locator("#report-initiatives")).toBeVisible();
    await page.pdf({
      path: testInfo.outputPath("improvement-management.pdf"),
      landscape: true,
    });
    await page.emulateMedia({ media: "screen" });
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
    if (cycleId) await db.planningCycle.delete({ where: { id: cycleId } });
    if (scenarioId) {
      await db.scenarioItem.deleteMany({ where: { scenarioId } });
      await db.planningScenario.delete({ where: { id: scenarioId } });
    }
    if (improvementId)
      await db.initiative.delete({ where: { id: improvementId } });
    if (capabilityId)
      await db.capability.delete({ where: { id: capabilityId } });
    if (positionId) await db.position.delete({ where: { id: positionId } });
    await db.position.deleteMany({ where: { id: { in: rolePositionIds } } });
    await db.organizationalFunction.deleteMany({
      where: { id: { in: teamIds } },
    });
    await db.$disconnect();
  }
});
