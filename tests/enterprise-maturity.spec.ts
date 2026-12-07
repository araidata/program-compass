import { test, expect } from "@playwright/test";
import { randomUUID } from "node:crypto";
import { database } from "../scripts/database";

test("enterprise maturity saves without scenarios and reconciles all pages against optional scenario feasibility", async ({
  page,
  request,
}, info) => {
  test.setTimeout(120000);
  const db = database(),
    run = randomUUID();
  const cap = await db.capability.findFirstOrThrow({
    where: { name: "AI Governance & Risk Management" },
  });
  const other = await db.capability.findFirstOrThrow({
    where: { id: { not: cap.id } },
  });
  let improvementId = "",
    scenarioId = "";
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  const projection = async (scenario = "") => {
    const response = await request.get(
      `/api/reports${scenario ? `?scenario=${scenario}` : ""}`,
    );
    expect(response.ok()).toBe(true);
    return (await response.json()).data.maturity;
  };
  try {
    expect(await db.planningScenario.count()).toBe(0);
    await db.capability.update({
      where: { id: cap.id },
      data: { currentLevel: 2, targetLevel: 5 },
    });
    await db.capability.update({
      where: { id: other.id },
      data: { currentLevel: 3, targetLevel: 5 },
    });
    const i = await db.initiative.create({
      data: {
        title: `Synthetic enterprise maturity ${run}`,
        description: "Isolated browser verification",
        justification: "",
        outcomes: "",
        deferral: "",
        investmentState: "proposed",
        status: "planned",
        currency: "USD",
        oneTimeCost: 0,
        recurringCost: 0,
        capabilities: {
          create: { capabilityId: cap.id, uplift: 0, rationale: "" },
        },
      },
    });
    improvementId = i.id;
    await page.setViewportSize({ width: 1280, height: 1000 });
    await page.goto(`/roadmap?mode=list&search=${run}`);
    await page.getByRole("button", { name: i.title, exact: true }).click();
    const dialog = page.getByRole("dialog");
    await dialog
      .getByRole("combobox", {
        name: "Expected Maturity Upon Completion",
        exact: true,
      })
      .selectOption("5");
    // Committed dates are entered only for approved or in-progress work.
    await dialog
      .getByRole("combobox", { name: "Status", exact: true })
      .selectOption("approved");
    await dialog
      .getByLabel("Committed completion", { exact: true })
      .fill("2027-09-30");
    await dialog
      .getByRole("button", { name: "Save changes", exact: true })
      .click();
    await expect(dialog).toHaveCount(0);
    const p = await projection();
    expect(
      p.capabilities.find((c: { id: string }) => c.id === cap.id).years[0]
        .projected,
    ).toBe(5);
    expect(p.program[0].projected).toBe(4);
    expect(p.program[0].assessed).toBe(2);
    expect(p.assessedCurrent).toBe(2.5);
    expect(await db.planningScenario.count()).toBe(0);
    await page.getByRole("tab", { name: "Gap coverage", exact: true }).click();
    await expect(
      page.getByText(/Planned Maturity closes 3 of 5/),
    ).toBeVisible();
    await page.goto(`/capabilities?topic=${cap.id}`);
    await page
      .getByRole("dialog")
      .getByRole("tab", { name: /^Improvements/ })
      .click();
    await expect(
      page.getByLabel("Maturity planning scenario", { exact: true }),
    ).toHaveValue("");
    const table = () =>
      page.getByRole("table", {
        name: "Planned Maturity by planning year",
        exact: true,
      });
    await expect(
      table().getByRole("row").last().getByRole("cell").nth(1),
    ).toHaveText("5");
    await page
      .getByRole("button", { name: `Details for ${i.title}`, exact: true })
      .click();
    await page
      .getByLabel("Expected Maturity Upon Completion", { exact: true })
      .selectOption("4");
    await expect(
      table().getByRole("row").last().getByRole("cell").nth(1),
    ).toHaveText("4");
    await page
      .getByLabel("Expected Maturity Upon Completion", { exact: true })
      .selectOption("5");
    const completion = page.getByLabel("Committed completion", { exact: true });
    await completion.fill("2028-09-30");
    await completion.press("Tab");
    await expect(
      table().getByRole("row").last().getByRole("cell").nth(1),
    ).toHaveText("2");
    await completion.fill("2027-09-30");
    await completion.press("Tab");
    await expect(
      table().getByRole("row").last().getByRole("cell").nth(1),
    ).toHaveText("5");
    await page.screenshot({
      path: info.outputPath("enterprise-capability-1280.png"),
      fullPage: true,
    });
    await page.goto("/capabilities");
    await expect(
      page
        .getByRole("row")
        .filter({ hasText: cap.name })
        .getByRole("img", { name: "Current 2, planned 5, target 5" }),
    ).toBeVisible();
    await page.goto("/");
    await expect(page.locator("main h1")).toBeVisible();
    await page.screenshot({
      path: info.outputPath("enterprise-overview-1280.png"),
      fullPage: true,
    });
    await page.goto("/reports?pack=strategic&preset=five");
    await expect(
      page.getByRole("combobox", { name: "Planning context", exact: true }),
    ).toHaveValue("none");
    await expect(
      page
        .locator("#strategic-forecast tbody tr")
        .filter({ hasText: cap.name })
        .getByRole("cell")
        .nth(2),
    ).toHaveText("5");
    await expect(page.locator("#strategic-executive-summary")).toContainText(
      "4.00 / 4.00 / 4.00",
    );
    await page.screenshot({
      path: info.outputPath("enterprise-report-1280.png"),
      fullPage: true,
    });
    const method = await db.planningMethodVersion.findFirstOrThrow({
      orderBy: { createdAt: "desc" },
    });
    const s = await db.planningScenario.create({
      data: {
        title: `Synthetic excluding maturity ${run}`,
        kind: "alternative-funding",
        source: "Isolated",
        methodVersionId: method.id,
        startYear: 2027,
        fiscalStartMonth: 1,
        currency: "USD",
        active: true,
        isDefault: true,
      },
    });
    scenarioId = s.id;
    const scenario = await projection(s.id);
    expect(
      scenario.capabilities.find((c: { id: string }) => c.id === cap.id)
        .years[0].projected,
    ).toBe(2);
    expect(scenario.program[0].projected).toBe(2.5);
    expect((await projection()).program[0].projected).toBe(4);
    await page.goto(`/capabilities?topic=${cap.id}`);
    await page
      .getByRole("dialog")
      .getByRole("tab", { name: /^Improvements/ })
      .click();
    await expect(
      page.getByLabel("Maturity planning scenario", { exact: true }),
    ).toHaveValue("");
    await page
      .getByLabel("Maturity planning scenario", { exact: true })
      .selectOption(s.id);
    await expect(
      page
        .getByRole("table", {
          name: "Scenario Maturity by planning year",
          exact: true,
        })
        .getByRole("row")
        .last()
        .getByRole("cell")
        .nth(1),
    ).toHaveText("2");
    await page.goto(`/reports?pack=strategic&preset=five&scenario=${s.id}`);
    await expect(
      page
        .locator("#strategic-forecast tbody tr")
        .filter({ hasText: cap.name })
        .getByRole("cell")
        .nth(2),
    ).toHaveText("2");
    await page.goto(`/roadmap?scenario=${s.id}`);
    await expect(
      page.getByLabel("Roadmap planning scenario", { exact: true }),
    ).toHaveValue(s.id);
    await expect(page.locator(`[data-roadmap-id="${i.id}"]`)).toHaveCount(0);
    expect(
      (await db.capability.findUniqueOrThrow({ where: { id: cap.id } }))
        .currentLevel,
    ).toBe(2);
    expect(errors).toEqual([]);
  } finally {
    if (scenarioId)
      await db.planningScenario.delete({ where: { id: scenarioId } });
    if (improvementId)
      await db.initiative.delete({ where: { id: improvementId } });
    for (const c of [cap, other])
      await db.capability.update({
        where: { id: c.id },
        data: { currentLevel: c.currentLevel, targetLevel: c.targetLevel },
      });
    await db.changeEvent.deleteMany({
      where: { entityId: { in: [improvementId, scenarioId] } },
    });
    await db.$disconnect();
  }
});
