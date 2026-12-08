import { expect, test } from "@playwright/test";
import { randomUUID } from "node:crypto";
import { database } from "../scripts/database";
import { loginPage } from "./helpers";
import { authenticationDisabled } from "../src/lib/auth-mode";

test("connected drafts preview and accept into native planning and survive reload without model calls", async ({
  page,
  request,
}, testInfo) => {
  test.setTimeout(120000);
  if (!authenticationDisabled) await loginPage(page);
  const client = database(),
    suffix = randomUUID(),
    title = `Assistant native ${suffix}`;
  const headers = {
    Origin: new URL(testInfo.project.use.baseURL ?? "http://127.0.0.1:3100")
      .origin,
  };
  let conversationId = "";
  let recordIds: Record<string, string> = {};
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  try {
    const cap = await client.capability.findFirstOrThrow();
    const created = await request.post("/api/assistant", {
      headers,
      data: { title },
    });
    expect(created.status()).toBe(201);
    conversationId = (await created.json()).data.id;
    const make = (
      id: string,
      kind: string,
      values: Record<string, unknown>,
      dependsOn: string[] = [],
      recordId: string | null = null,
    ) => ({ id, kind, recordId, values, dependsOn });
    const operations = [
      make("tech", "technology", {
        title: title + " technology",
        state: "proposed",
        recordType: "need",
        currency: "USD",
      }),
      make("gap", "issue", { title: title + " gap", capabilityIds: [cap.id] }),
      make(
        "work",
        "initiative",
        {
          title,
          capabilityIds: [cap.id],
          technologyIds: ["draft:tech"],
          issueIds: ["draft:gap"],
          effortHours: 40,
        },
        ["tech", "gap"],
      ),
      make(
        "goal",
        "objective",
        {
          title: title + " objective",
          desiredOutcome: "Measured improvement",
          initiativeIds: ["draft:work"],
          capabilityIds: [cap.id],
        },
        ["work"],
      ),
      make("plan", "scenario", { title: title + " plan", startYear: 2027 }),
      make(
        "decide",
        "scenarioDecisions",
        {
          items: [
            {
              title,
              scenarioId: "draft:plan",
              initiativeId: "draft:work",
              technologyId: null,
              positionId: null,
              included: true,
              startDate: null,
              endDate: null,
            },
          ],
          budgets: [],
        },
        ["plan", "work"],
        "draft:plan",
      ),
    ];
    const draft = await request.patch(`/api/assistant/${conversationId}`, {
      headers,
      data: { revision: 0, proposal: { version: 1, operations } },
    });
    expect(draft.status()).toBe(200);
    const d = (await draft.json()).data;
    expect(d.validationError).toBeUndefined();
    expect(d.evaluation.scenarios.length).toBeGreaterThan(0);
    await page.setViewportSize({ width: 1440, height: 1000 });
    await page.goto(`/assistant?conversation=${conversationId}`);
    await expect(
      page.getByRole("heading", { name: "Draft changes", exact: true }),
    ).toBeVisible();
    const checks = page.getByRole("checkbox", { name: /^Select / });
    await expect(checks).toHaveCount(6);
    for (let i = 0; i < 6; i++) await checks.nth(i).check();
    await page.getByRole("button", { name: "Review selected effects" }).click();
    await expect(
      page.getByRole("heading", { name: "Calculation results", exact: true }),
    ).toBeVisible();
    await page.getByRole("button", { name: "Proposals", exact: true }).click();
    await expect(
      page.getByRole("button", { name: "Accept 6 selected" }),
    ).toBeEnabled();
    await page.getByRole("button", { name: "Accept 6 selected" }).click();
    await page
      .getByRole("button", { name: "Confirm and save records" })
      .click();
    await expect(
      page.getByText("6 records saved", { exact: true }),
    ).toBeVisible();
    await page.reload();
    await expect(
      page.getByRole("heading", { name: "Saved changes" }),
    ).toBeVisible();
    const saved = (
      await (await request.get(`/api/assistant/${conversationId}`)).json()
    ).data;
    recordIds = saved.receipts[0].recordIds;
    expect(saved.receipts[0].operations).toHaveLength(6);
    expect(
      Number(
        (
          await client.initiative.findUniqueOrThrow({
            where: { id: recordIds.work },
          })
        ).effortHours,
      ),
    ).toBe(40);
    expect(
      await client.businessObjective.count({
        where: {
          id: recordIds.goal,
          initiatives: { some: { id: recordIds.work } },
        },
      }),
    ).toBe(1);
    // The accepted draft deliberately has no timing. Review it in the register;
    // the default timeline keeps undated work in its disclosure.
    await page.goto(`/roadmap?mode=list&search=${encodeURIComponent(title)}`);
    await expect(
      page.getByRole("button", { name: title, exact: true }),
    ).toBeVisible();
    await page.screenshot({
      path: testInfo.outputPath("native-roadmap.png"),
      fullPage: false,
    });
    expect(errors).toEqual([]);
  } finally {
    if (recordIds.plan) {
      await client.scenarioItem.deleteMany({
        where: { scenarioId: recordIds.plan },
      });
      await client.scenarioBudget.deleteMany({
        where: { scenarioId: recordIds.plan },
      });
      await client.annualCapabilityTarget.deleteMany({
        where: { scenarioId: recordIds.plan },
      });
      await client.planningScenario.delete({ where: { id: recordIds.plan } });
    }
    if (recordIds.goal) {
      await client.objectiveCapability.deleteMany({
        where: { objectiveId: recordIds.goal },
      });
      await client.businessObjective.delete({ where: { id: recordIds.goal } });
    }
    if (recordIds.work) {
      await client.initiativeCapability.deleteMany({
        where: { initiativeId: recordIds.work },
      });
      await client.initiativeTeamEffort.deleteMany({
        where: { initiativeId: recordIds.work },
      });
      await client.initiative.delete({ where: { id: recordIds.work } });
    }
    if (recordIds.gap)
      await client.planningIssue.delete({ where: { id: recordIds.gap } });
    if (recordIds.tech)
      await client.technology.delete({ where: { id: recordIds.tech } });
    // Retain the synthetic immutable review/audit trail in this disposable database.
    await client.$disconnect();
  }
});
