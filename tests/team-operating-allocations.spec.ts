import { expect, test } from "@playwright/test";
import { randomUUID } from "node:crypto";
import { database } from "../scripts/database";
import { newPlanningValues } from "../src/lib/domain/planning-defaults";
import { defaultMethodValues } from "../src/lib/domain/methods";

test("objective fields and team operating allocations persist through native editors", async ({
  page,
  request,
}, testInfo) => {
  test.setTimeout(120000);
  const client = database(),
    run = randomUUID(),
    title = `Team operations ${run}`;
  let objectiveId = "",
    initiativeId = "";
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  try {
    const teams = await client.organizationalFunction.findMany({ take: 2 });
    expect(teams).toHaveLength(2);
    const o = await request.post("/api/context", {
      data: {
        kind: "objective",
        values: {
          title: `Outcome ${run}`,
          rationale: "",
          desiredOutcome: "Validated service",
          completionStatement: "Service meets acceptance criteria",
          responsibleTeamId: teams[0].id,
          outcomeConfirmation: "Acceptance evidence",
          targetPeriod: "FY2028",
          priority: 4,
          active: true,
          deficiencyIds: [],
          initiativeIds: [],
        },
      },
    });
    expect(o.status(), await o.text()).toBe(201);
    objectiveId = (await o.json()).data.id;
    const teamEfforts = teams.map((t, i) => ({
      teamId: t.id,
      positionId: null,
      pillarId: null,
      role: "",
      hours: 20,
      recurringHoursPerMonth: i ? 7 : 10,
      contributionRole: i ? "Supporting" : "Responsible",
      supportOrder: i,
      startDate: null,
      endDate: null,
      notes: "",
    }));
    const r = await request.post("/api/planning", {
      data: {
        kind: "initiative",
        values: {
          ...newPlanningValues("initiative", defaultMethodValues, "2026-12-08"),
          title,
          teamId: teams[0].id,
          objectiveIds: [objectiveId],
          effortHours: 999,
          recurringHoursPerMonth: 999,
        },
        teamEfforts,
      },
    });
    expect(r.status(), await r.text()).toBe(201);
    initiativeId = (await r.json()).data.id;
    expect(
      Number(
        (
          await client.initiative.findUniqueOrThrow({
            where: { id: initiativeId },
          })
        ).recurringHoursPerMonth,
      ),
    ).toBe(17);
    await page.setViewportSize({ width: 1280, height: 1000 });
    await page.goto(`/roadmap?mode=list&search=${run}`);
    await page.getByRole("button", { name: title, exact: true }).click();
    await page
      .getByRole("button", { name: "Edit initiative", exact: true })
      .click();
    const panel = page.getByRole("dialog");
    await panel
      .getByRole("button", { name: "Details for team 2", exact: true })
      .click();
    await panel
      .getByRole("spinbutton", {
        name: "Ongoing hours per month for team 2",
        exact: true,
      })
      .fill("0");
    await expect(
      panel.getByRole("combobox", { name: "Role for team 2", exact: true }),
    ).toHaveValue("Supporting");
    await expect(
      panel.getByRole("spinbutton", {
        name: "Support order",
        exact: true,
      }),
    ).toHaveValue("1");
    await panel
      .getByRole("button", { name: "Save changes", exact: true })
      .click();
    // Saving returns to the overview in the same panel.
    await expect(
      panel.getByRole("heading", { name: "Edit initiative", exact: true }),
    ).toHaveCount(0);
    await page.keyboard.press("Escape");
    await expect(panel).not.toBeVisible();
    const saved = await client.initiative.findUniqueOrThrow({
      where: { id: initiativeId },
      include: { teamEfforts: true },
    });
    expect(Number(saved.effortHours)).toBe(40);
    expect(Number(saved.recurringHoursPerMonth)).toBe(10);
    expect(
      Number(
        saved.teamEfforts.find((e) => e.teamId === teams[1].id)!
          .recurringHoursPerMonth,
      ),
    ).toBe(0);
    await page.goto(`/objectives?search=${run}`);
    await page
      .getByRole("button", { name: `Outcome ${run}`, exact: true })
      .click();
    await expect(
      page
        .getByRole("dialog")
        .getByText("Service meets acceptance criteria", { exact: true }),
    ).toBeVisible();
    await page
      .getByRole("button", { name: "Edit objective", exact: true })
      .click();
    await expect(
      page.getByRole("textbox", { name: "Completion statement", exact: true }),
    ).toHaveValue("Service meets acceptance criteria");
    await page
      .getByRole("textbox", { name: "Completion statement", exact: true })
      .fill("Verified service acceptance");
    await page
      .getByRole("button", { name: "Save changes", exact: true })
      .click();
    await expect
      .poll(
        async () =>
          (
            await client.businessObjective.findUniqueOrThrow({
              where: { id: objectiveId },
            })
          ).completionStatement,
      )
      .toBe("Verified service acceptance");
    expect(
      (
        await client.businessObjective.findUniqueOrThrow({
          where: { id: objectiveId },
        })
      ).responsibleTeamId,
    ).toBe(teams[0].id);
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    ).toBe(true);
    await page.screenshot({
      path: testInfo.outputPath("objective-allocation-fields.png"),
      fullPage: false,
    });
    expect(errors).toEqual([]);
  } finally {
    if (initiativeId) {
      await client.initiativeTeamEffort.deleteMany({ where: { initiativeId } });
      await client.initiative.delete({ where: { id: initiativeId } });
    }
    if (objectiveId)
      await client.businessObjective.delete({ where: { id: objectiveId } });
    await client.changeEvent.deleteMany({
      where: { entityId: { in: [initiativeId, objectiveId].filter(Boolean) } },
    });
    await client.$disconnect();
  }
});
