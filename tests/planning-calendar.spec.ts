import { expect, test as base, type APIRequestContext } from "@playwright/test";
import { randomUUID } from "node:crypto";
import { database } from "../scripts/database";
import { Prisma } from "../src/generated/prisma/client";
import { authenticationDisabled } from "../src/lib/auth-mode";
import { loginPage } from "./helpers";
import type { FinanceData } from "../src/lib/domain/finance";
import type { PlanningData } from "../src/lib/domain/planning";
import type { WorkforceData } from "../src/lib/domain/workforce";
import type { ProposalBatch } from "../src/lib/domain/assistant";
import type { evaluateProposal } from "../src/lib/domain/assistant-evaluation";
import { scenarioSchedule } from "../src/lib/domain/scenario-schedule";
import {
  emptyWorkforceConfiguration,
  workforceConfigurationSchema,
} from "../src/lib/domain/workforce-configuration";

type Conversation = {
  id: string;
  revision: number;
  messages: { id: string; role: string; content: string }[];
  proposal: ProposalBatch;
  evaluation: ReturnType<typeof evaluateProposal>;
  validationError?: string;
};
type CalendarFixture = {
  db: ReturnType<typeof database>;
  headers: { Origin: string };
  methodId: string;
  boundary: { kind: "pillar"; id: string };
  scenarioIds: string[];
  conversationIds: string[];
};

async function read<T>(request: APIRequestContext, path: string): Promise<T> {
  const response = await request.get(path);
  expect(response.ok(), await response.text()).toBeTruthy();
  return (await response.json()).data as T;
}

const test = base.extend<{ calendar: CalendarFixture }>({
  calendar: async ({ request, page }, provideFixture, testInfo) => {
    // Retain this check even though globalSetup also guards browser fixtures.
    if (
      process.env.RUN_DATABASE_TESTS !== "true" ||
      process.env.DATABASE_ENVIRONMENT !== "development" ||
      !["127.0.0.1", "localhost"].includes(
        new URL(process.env.DIRECT_URL ?? "http://invalid").hostname,
      )
    )
      throw new Error("Planning fixtures require the isolated local database");
    if (!authenticationDisabled) await loginPage(page);
    const db = database();
    const settings = await db.applicationSettings.findUniqueOrThrow({
      where: { id: "application" },
    });
    const headers = {
      Origin: new URL(String(testInfo.project.use.baseURL)).origin,
    };
    const scenarioIds: string[] = [],
      conversationIds: string[] = [];
    let methodId = "";
    try {
      const pillar = await db.pillar.findFirstOrThrow();
      const boundary = { kind: "pillar" as const, id: pillar.id };
      const configured = await request.patch("/api/workforce/configuration", {
        headers,
        data: {
          revision: settings.updatedAt.toISOString(),
          values: {
            ...workforceConfigurationSchema.parse(
              settings.workforceConfiguration ?? emptyWorkforceConfiguration,
            ),
            defaultPlanningBoundary: boundary,
          },
        },
      });
      expect(configured.status(), await configured.text()).toBe(200);
      const method = await read<FinanceData["methods"][number]>(
        request,
        "/api/methods",
      );
      const created = await request.post("/api/methods", {
        headers,
        data: {
          values: { ...method.values, fiscalStartMonth: 10 },
          basis: "Synthetic isolated planning calendar regression",
          effectiveDate: "2026-12-07",
          provisional: false,
          revision: method.id,
        },
      });
      expect(created.status(), await created.text()).toBe(201);
      methodId = (await created.json()).data.id;
      await page.setViewportSize({ width: 1440, height: 1000 });
      await provideFixture({
        db,
        headers,
        methodId,
        boundary,
        scenarioIds,
        conversationIds,
      });
    } finally {
      // Restore the exact previous configuration so later browser specs inherit it.
      await db.applicationSettings.update({
        where: { id: settings.id },
        data: {
          workforceConfiguration:
            settings.workforceConfiguration ?? Prisma.DbNull,
        },
      });
      for (const scenarioId of scenarioIds) {
        await db.scenarioItem.deleteMany({ where: { scenarioId } });
        await db.scenarioBudget.deleteMany({ where: { scenarioId } });
        await db.annualCapabilityTarget.deleteMany({ where: { scenarioId } });
        await db.planningScenario.deleteMany({ where: { id: scenarioId } });
      }
      for (const conversationId of conversationIds) {
        await db.assistantProposal.deleteMany({ where: { conversationId } });
        await db.assistantMessage.deleteMany({ where: { conversationId } });
        await db.assistantConversation.deleteMany({
          where: { id: conversationId },
        });
      }
      if (methodId)
        await db.planningMethodVersion.delete({ where: { id: methodId } });
      await db.$disconnect();
    }
  },
});

test("native three-year scenario inherits October and calculation scope, renders only its years and duplicates unchanged", async ({
  page,
  request,
  calendar,
}) => {
  test.setTimeout(120000);
  const title = `Synthetic calendar ${randomUUID()}`;
  await page.goto("/roadmap/plan");
  await page
    .getByRole("button", { name: "Create scenario", exact: true })
    .click();
  await page.getByLabel("Scenario name", { exact: true }).fill(title);
  await page.getByLabel("Starting fiscal year", { exact: true }).fill("2027");
  await page
    .getByRole("combobox", { name: "Planning horizon (years)", exact: true })
    .selectOption("3");
  const creationResponse = page.waitForResponse(
    (r) =>
      new URL(r.url()).pathname === "/api/finance/scenarios" &&
      r.request().method() === "POST",
  );
  await page
    .getByRole("button", { name: "Save scenario", exact: true })
    .click();
  const creation = await creationResponse;
  expect(creation.status(), await creation.text()).toBe(201);
  calendar.scenarioIds.push((await creation.json()).data.id);
  await expect(page.getByRole("dialog")).toHaveCount(0);
  const saved = await calendar.db.planningScenario.findFirstOrThrow({
    where: { title },
  });
  expect(saved.methodVersionId).toBe(calendar.methodId);
  expect(saved.fiscalStartMonth).toBe(10);
  expect(JSON.parse(saved.assumptions)).toMatchObject({
    horizonYears: 3,
    planningBoundary: calendar.boundary,
  });
  const needs = page.getByRole("table", {
    name: "Need by fiscal year",
    exact: true,
  });
  await expect(needs.getByRole("columnheader")).toHaveText([
    "Fiscal year",
    "FY 2027",
    "FY 2028",
    "FY 2029",
  ]);
  await expect(
    page.getByLabel("Funding limit FY 2029", { exact: true }),
  ).toBeVisible();
  await expect(
    page.getByLabel("Funding limit FY 2030", { exact: true }),
  ).toHaveCount(0);
  const finance = await read<FinanceData>(request, "/api/finance");
  const planning = await read<PlanningData>(request, "/api/planning");
  const workforce = await read<WorkforceData>(request, "/api/workforce");
  const row = finance.rows.find((r) => r.id === saved.id)!;
  const schedule = scenarioSchedule(finance, planning, workforce, [], row);
  expect(schedule.months).toHaveLength(36);
  expect(schedule.annual).toHaveLength(3);
  expect(schedule.start).toBe("2026-10-01");
  expect(schedule.end).toBe("2029-09-30");
  expect(schedule.resources.every((r) => r.months.length === 36)).toBe(true);
  const duplicate = await request.post("/api/finance/scenarios", {
    headers: calendar.headers,
    data: {
      title: title + " duplicate",
      startingPoint: "Duplicate Existing Scenario",
      sourceId: saved.id,
      startYear: 2030,
      horizonYears: 5,
    },
  });
  expect(duplicate.status(), await duplicate.text()).toBe(201);
  const duplicateId = (await duplicate.json()).data.id;
  calendar.scenarioIds.push(duplicateId);
  const copy = await calendar.db.planningScenario.findUniqueOrThrow({
    where: { id: duplicateId },
  });
  expect(copy.assumptions).toBe(saved.assumptions);
  expect(copy.startYear).toBe(2027);
  const rejected = await request.post("/api/finance", {
    headers: calendar.headers,
    data: {
      kind: "budget",
      values: {
        title: "Outside shortened horizon",
        scenarioId: saved.id,
        year: 2030,
        amount: "1.00",
        source: "Synthetic",
      },
    },
  });
  expect(rejected.status()).toBe(400);
  expect(
    await calendar.db.scenarioBudget.count({ where: { scenarioId: saved.id } }),
  ).toBe(0);
});

test("existing Assistant draft refresh creates a three-year version while preserving identities and messages, and rejects stale revision", async ({
  page,
  request,
  calendar,
}) => {
  test.setTimeout(120000);
  const title = `Synthetic draft calendar ${randomUUID()}`;
  const created = await request.post("/api/assistant", {
    headers: calendar.headers,
    data: { title },
  });
  expect(created.status(), await created.text()).toBe(201);
  const id = (await created.json()).data.id;
  calendar.conversationIds.push(id);
  await calendar.db.assistantMessage.createMany({
    data: [
      {
        conversationId: id,
        role: "user",
        content: "Preserve this existing planning request.",
      },
      {
        conversationId: id,
        role: "assistant",
        content: "Preserve this existing strategy narrative.",
      },
    ],
  });
  const operations: ProposalBatch["operations"] = [
    {
      id: "plan",
      kind: "scenario",
      recordId: null,
      dependsOn: [],
      values: {
        title: title + " plan",
        startYear: 2027,
        fiscalStartMonth: 1,
        source: "Retain strategy rationale",
        assumptions: JSON.stringify({ horizonYears: 5 }),
      },
    },
    {
      id: "other",
      kind: "objective",
      recordId: null,
      dependsOn: [],
      values: {
        title: title + " objective",
        desiredOutcome: "Preserve unrelated outcome",
      },
    },
  ];
  const drafted = await request.patch(`/api/assistant/${id}`, {
    headers: calendar.headers,
    data: { revision: 0, proposal: { version: 1, operations } },
  });
  expect(drafted.status(), await drafted.text()).toBe(200);
  const before = (await drafted.json()).data as Conversation;
  expect(before.validationError).toMatch(/inherit.*method.*currency/i);
  expect(before.proposal.version).toBe(1);
  const fingerprints = before.proposal.operations.map((o) => ({
    id: o.id,
    createId: o.createId,
    recordId: o.recordId,
    dependsOn: o.dependsOn,
  }));
  let modelStarts = 0;
  page.on("request", (r) => {
    if (
      r.method() === "POST" &&
      new URL(r.url()).pathname === `/api/assistant/${id}`
    )
      modelStarts++;
  });
  await page.goto(`/assistant?conversation=${id}`);
  await expect(
    page.getByText("Preserve this existing strategy narrative.", {
      exact: true,
    }),
  ).toBeVisible();
  await page
    .getByRole("combobox", { name: "Planning years", exact: true })
    .selectOption("3");
  const refreshedResponse = page.waitForResponse(
    (r) =>
      new URL(r.url()).pathname === `/api/assistant/${id}/refresh` &&
      r.request().method() === "POST",
  );
  await page
    .getByRole("button", {
      name: "Refresh draft planning settings",
      exact: true,
    })
    .click();
  const refreshed = await refreshedResponse;
  expect(refreshed.status(), await refreshed.text()).toBe(200);
  const after = (await refreshed.json()).data as Conversation;
  expect(after.revision).toBe(2);
  expect(after.proposal.version).toBe(2);
  expect(
    after.proposal.operations.map((o) => ({
      id: o.id,
      createId: o.createId,
      recordId: o.recordId,
      dependsOn: o.dependsOn,
    })),
  ).toEqual(fingerprints);
  expect(after.proposal.operations.find((o) => o.id === "other")).toEqual(
    before.proposal.operations.find((o) => o.id === "other"),
  );
  expect(after.messages).toEqual(before.messages);
  const plan = after.proposal.operations.find((o) => o.id === "plan")!;
  expect(plan.values.source).toBe("Retain strategy rationale");
  expect(plan.values.methodVersionId).toBe(calendar.methodId);
  expect(plan.values.fiscalStartMonth).toBe(10);
  expect(JSON.parse(String(plan.values.assumptions))).toMatchObject({
    horizonYears: 3,
    planningBoundary: calendar.boundary,
  });
  expect(after.validationError).toBeUndefined();
  const result = after.evaluation.scenarios.find(
    (s) => s.title === title + " plan",
  )!;
  expect(result.annual).toHaveLength(3);
  expect(result.start).toBe("2026-10-01");
  expect(result.end).toBe("2029-09-30");
  expect(
    await calendar.db.assistantProposal.count({
      where: { conversationId: id },
    }),
  ).toBe(2);
  expect(
    await calendar.db.planningScenario.count({
      where: { title: title + " plan" },
    }),
  ).toBe(0);
  const stale = await request.post(`/api/assistant/${id}/refresh`, {
    headers: calendar.headers,
    data: { version: 1, horizonYears: 4 },
  });
  expect(stale.status()).toBe(409);
  const persisted = await read<Conversation>(request, `/api/assistant/${id}`);
  expect(persisted.revision).toBe(2);
  expect(persisted.messages).toEqual(before.messages);
  expect(persisted.proposal).toEqual(after.proposal);
  expect(modelStarts).toBe(0);
  await page.reload();
  await expect(
    page.getByText("Preserve this existing strategy narrative.", {
      exact: true,
    }),
  ).toBeVisible();
});
