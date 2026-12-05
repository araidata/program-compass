import { expect, test } from "@playwright/test";
import { randomUUID } from "node:crypto";
import { database } from "../scripts/database";
import { newPlanningValues } from "../src/components/planning/planning-fields";
import { newFinanceDraft } from "../src/components/planning/finance-fields";
import { defaultMethods } from "../src/lib/domain/methods";
import { teamCapacity } from "../src/lib/domain/team-capacity";
import { navigation } from "../src/lib/navigation";
import type { WorkforceData } from "../src/lib/domain/workforce";

test("all desktop routes work after reset and retired APIs are absent", async ({
  page,
  request,
}, testInfo) => {
  test.setTimeout(120000);
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.setViewportSize({ width: 1280, height: 1000 });
  for (const item of navigation) {
    await page.goto(item.href);
    await expect(page.locator("main h1")).toBeVisible();
    await expect(
      page.getByRole("link", { name: item.title, exact: true }).first(),
    ).toHaveAttribute("aria-current", "page");
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    ).toBe(true);
  }
  for (const path of ["/compliance", "/api/alignment"])
    expect((await request.get(path)).status()).toBe(404);
  await page.goto("/capabilities");
  await expect(
    page.getByText("Some observations use an earlier scale version", {
      exact: false,
    }),
  ).toHaveCount(0);
  await expect(
    page.getByText("Preserved legacy records", { exact: false }),
  ).toHaveCount(0);
  await expect(page.getByText("Email Security", { exact: true })).toBeVisible();
  await expect(
    page.getByText("Security Operations Center (SOC)", { exact: true }),
  ).toBeVisible();
  await page.screenshot({
    path: testInfo.outputPath("clean-capabilities-1280.png"),
    fullPage: true,
  });
  expect(errors).toEqual([]);
});

test("capability, deficiency, product option and position effort reconcile through funding and reports", async ({
  page,
  request,
}, testInfo) => {
  test.setTimeout(180000);
  const db = database(),
    run = randomUUID(),
    ids: string[] = [];
  let capId = "",
    otherCapId = "",
    teamId = "",
    technologyId = "",
    issueId = "",
    initiativeId = "",
    scenarioId = "";
  const post = async (path: string, data: unknown) => {
    const r = await request.post(path, { data });
    expect(r.status(), await r.text()).toBe(201);
    return (await r.json()).data.id as string;
  };
  try {
    const pillar = await db.pillar.findFirstOrThrow();
    teamId = (
      await db.organizationalFunction.create({
        data: { name: `Planning team ${run}`, pillarId: pillar.id },
      })
    ).id;
    for (const status of ["filled", "vacant"] as const)
      ids.push(
        (
          await db.position.create({
            data: {
              title: `Security Architect ${run}`,
              status,
              fte: 1,
              teamId,
              pillarId: pillar.id,
              productiveHours: 1000,
              annualCost: 0,
            },
          })
        ).id,
      );
    for (let n = 0; n < 2; n++) {
      const c = await db.capability.create({
        data: {
          code: `FLOW.${n}.${run}`,
          name: `Workflow capability ${n} ${run}`,
          groupCode: "PR",
          pillars: { create: { pillarId: pillar.id } },
        },
      });
      if (n === 0) capId = c.id;
      else otherCapId = c.id;
    }
    const assessed = await request.patch(`/api/capabilities/${capId}`, {
      data: {
        currentLevel: 0,
        targetLevel: 3,
        coverage: "Partial",
        ownerPositionId: ids[0],
        accountableFunctionId: teamId,
      },
    });
    expect(assessed.status(), await assessed.text()).toBe(200);
    issueId = await post("/api/planning", {
      kind: "issue",
      values: {
        ...newPlanningValues("issue", defaultMethods.values, "2026-12-04"),
        title: `Deficiency ${run}`,
        capabilityIds: [capId, otherCapId],
        ownerId: ids[0],
      },
    });
    technologyId = await post("/api/planning", {
      kind: "technology",
      values: {
        ...newPlanningValues("technology", defaultMethods.values, "2026-12-04"),
        title: `Product ${run}`,
        state: "proposed",
        decision: "acquisition",
        startDate: "2027-01-01",
        productOptions: [
          { name: "Selected", oneTimeCost: 120, annualCost: 1200, notes: "" },
          {
            name: "Alternative",
            oneTimeCost: 99999,
            annualCost: 99999,
            notes: "",
          },
        ],
        selectedOption: "Selected",
        capabilityIds: [capId, otherCapId],
      },
    });
    initiativeId = await post("/api/planning", {
      kind: "initiative",
      values: {
        ...newPlanningValues("initiative", defaultMethods.values, "2026-12-04"),
        title: `Improvement ${run}`,
        ownerId: ids[0],
        teamId,
        status: "planned",
        investmentState: "approved",
        targetPeriod: "FY2027",
        startDate: "2027-01-01",
        endDate: "2027-12-31",
        effortHours: 999,
        oneTimeCost: 80,
        recurringCost: 100,
        capabilityIds: [capId, otherCapId],
        issueIds: [issueId],
        technologyIds: [technologyId],
      },
      teamEfforts: [
        {
          teamId,
          positionId: ids[0],
          role: "",
          hours: 120,
          startDate: null,
          endDate: null,
          notes: "",
        },
      ],
    });
    const planning = (await (await request.get("/api/planning")).json()).data;
    const improvement = planning.rows.find(
      (r: { id: string }) => r.id === initiativeId,
    );
    expect(improvement.values.effortHours).toBe(120);
    expect(improvement.teamEfforts[0].positionId).toBe(ids[0]);
    expect(improvement.teamEfforts[0].role).toBe(`Security Architect ${run}`);
    const workforce: WorkforceData = (
      await (await request.get("/api/workforce")).json()
    ).data;
    const capacity = teamCapacity(
      { id: teamId },
      {
        positions: workforce.positions,
        bauWork: workforce.bauWork ?? [],
        efforts: workforce.teamEfforts ?? [],
        defaultProductiveHours: workforce.defaultProductiveHours ?? 1500,
      },
      2027,
    );
    expect(capacity.capacityHours).toBe(1000);
    expect(capacity.initiativeHours).toBe(120);
    expect(capacity.remainingHours).toBe(880);
    const finance = (await (await request.get("/api/finance")).json()).data;
    const method = finance.methods[0];
    scenarioId = await post("/api/finance", {
      kind: "scenario",
      values: {
        ...newFinanceDraft("scenario", method, "").values,
        title: `Funding ${run}`,
        startYear: 2027,
        fiscalStartMonth: 1,
      },
    });
    for (const [key, id] of [
      ["initiativeId", initiativeId],
      ["technologyId", technologyId],
    ] as const)
      await post("/api/finance", {
        kind: "item",
        values: {
          ...newFinanceDraft("item", method, scenarioId).values,
          title: `Include ${key} ${run}`,
          [key]: id,
        },
      });
    const response = await request.get(
      `/api/reports?pack=management&scenario=${scenarioId}&year=2027`,
    );
    expect(response.status(), await response.text()).toBe(200);
    const report = (await response.json()).data;
    const related = report.financial.lines.filter(
      (l: { initiativeId: string; technologyId: string }) =>
        l.initiativeId === initiativeId || l.technologyId === technologyId,
    );
    expect(
      new Set(related.map((l: { identity: string }) => l.identity)).size,
    ).toBe(related.length);
    const costIds = new Set(
      related.map((l: { identity: string }) => l.identity),
    );
    const cost = report.financial.annual[0].details
      .filter((l: { identity: string }) => costIds.has(l.identity))
      .reduce((sum: number, l: { total: string }) => sum + Number(l.total), 0);
    expect(cost).toBe(1500);
    const lineText = JSON.stringify(related);
    expect(lineText).not.toContain("99999");
    const listed = report.sections.find(
      (s: { id: string }) => s.id === "initiatives",
    );
    expect(JSON.stringify(listed)).toContain("120 h");
    await page.setViewportSize({ width: 1280, height: 1000 });
    await page.goto(`/capabilities?topic=${capId}`);
    const panel = page.getByRole("dialog");
    await expect(panel).toContainText("0 Nonexistent");
    await panel.getByRole("tab", { name: /^Improvements/ }).click();
    await expect(panel).toContainText(`Improvement ${run}`);
    await page.reload();
    await expect(panel).toContainText(`Workflow capability 0 ${run}`);
    await page.screenshot({
      path: testInfo.outputPath("connected-planning-1280.png"),
    });
  } finally {
    if (scenarioId) {
      await db.scenarioItem.deleteMany({ where: { scenarioId } });
      await db.scenarioBudget.deleteMany({ where: { scenarioId } });
      await db.annualCapabilityTarget.deleteMany({ where: { scenarioId } });
      await db.planningScenario.deleteMany({ where: { id: scenarioId } });
    }
    if (initiativeId)
      await db.initiative.deleteMany({ where: { id: initiativeId } });
    if (issueId) await db.planningIssue.deleteMany({ where: { id: issueId } });
    if (technologyId)
      await db.technology.deleteMany({ where: { id: technologyId } });
    await db.capability.deleteMany({
      where: { id: { in: [capId, otherCapId] } },
    });
    await db.position.deleteMany({ where: { id: { in: ids } } });
    if (teamId)
      await db.organizationalFunction.deleteMany({ where: { id: teamId } });
    await db.changeEvent.deleteMany({
      where: {
        entityId: {
          in: [
            ...ids,
            capId,
            otherCapId,
            teamId,
            initiativeId,
            issueId,
            technologyId,
            scenarioId,
          ],
        },
      },
    });
    await db.$disconnect();
  }
});
