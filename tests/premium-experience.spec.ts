import { expect, test } from "@playwright/test";
import { randomUUID } from "node:crypto";
import { database } from "../scripts/database";
import { navigation } from "../src/lib/navigation";
import { execFileSync } from "node:child_process";

test("premium desktop shell retains all destinations, scope and readable layouts", async ({
  page,
}, testInfo) => {
  test.setTimeout(180000);
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.setViewportSize({ width: 1280, height: 1000 });
  for (const item of navigation) {
    const response = await page.goto(item.href);
    expect(response?.status(), item.href).toBe(200);
    await expect(page.locator("h1")).toBeVisible();
    await expect(
      page
        .getByRole("navigation", { name: "Main navigation" })
        .locator('[aria-current="page"]'),
    ).toHaveAttribute("href", item.href);
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
      item.href,
    ).toBe(true);
  }
  await page.goto("/capabilities?pillar=grc");
  await page
    .getByRole("navigation", { name: "Main navigation" })
    .getByRole("link", { name: "Workload & capacity", exact: true })
    .click();
  await expect(page).toHaveURL(/pillar=grc/);
  await page
    .getByRole("button", { name: "Collapse sidebar", exact: true })
    .click();
  await page
    .getByRole("navigation", { name: "Main navigation" })
    .getByRole("link", { name: "Roadmap", exact: true })
    .focus();
  await page.keyboard.press("Enter");
  await expect(page).toHaveURL(/roadmap\?pillar=grc/);
  await page
    .getByRole("button", { name: "Expand sidebar", exact: true })
    .click();
  for (const width of [1280, 1440, 1920]) {
    await page.setViewportSize({ width, height: 1000 });
    await page.goto("/");
    await expect(
      page.getByRole("link", { name: "Create three-year plan", exact: true }),
    ).toBeVisible();
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    ).toBe(true);
    await page.screenshot({
      path: testInfo.outputPath(`premium-overview-${width}.png`),
    });
  }
  expect(errors).toEqual([]);
});

test("guided plan persists each step, retains failed inputs, isolates shared facts and prints six executive pages", async ({
  page,
  request,
}, testInfo) => {
  test.setTimeout(240000);
  const client = database();
  const run = randomUUID();
  let scenarioId = "";
  let initiativeId = "";
  const extraInitiativeIds: string[] = [];
  const technologyIds: string[] = [];
  const positionIds: string[] = [];
  let cycleId = "";
  try {
    const cap = await client.capability.findUniqueOrThrow({
      where: { code: "GV.01" },
    });
    const initiative = await client.initiative.create({
      data: {
        title: `Synthetic premium investment ${run}`,
        description: "Synthetic planning acceptance fixture",
        justification:
          "Improve a capability with a dated and sourced investment",
        outcomes: "Expected uplift is distinct from assessed maturity",
        deferral: "The capability gap remains if this investment is deferred",
        investmentState: "approved",
        status: "planned",
        priority: 5,
        startDate: new Date("2027-01-01"),
        endDate: new Date("2027-06-30"),
        oneTimeCost: 500,
        recurringCost: 100,
        currency: "USD",
        capabilities: {
          create: {
            capabilityId: cap.id,
            uplift: 1,
            rationale: "Synthetic planned improvement",
          },
        },
      },
    });
    initiativeId = initiative.id;
    await page.setViewportSize({ width: 1440, height: 1000 });
    await page.goto("/roadmap/plan?view=builder&step=1&scenario=new");
    await page
      .getByLabel("Plan title", { exact: true })
      .fill(`Synthetic premium plan ${run}`);
    await page.getByLabel("First planning year", { exact: true }).fill("2027");
    await page.route("**/api/finance", async (route) => {
      if (route.request().method() === "GET")
        await route.fulfill({ status: 503, body: "Synthetic refresh failure" });
      else await route.continue();
    });
    await page
      .getByRole("button", { name: "Save plan and continue", exact: true })
      .click();
    await expect(
      page
        .getByRole("region", { name: "Guided three-year planning" })
        .getByRole("alert"),
    ).toContainText("Saved records could not be refreshed");
    await expect(
      page.getByRole("button", { name: "Save plan and continue", exact: true }),
    ).toBeDisabled();
    scenarioId = new URL(page.url()).searchParams.get("scenario")!;
    expect(scenarioId).not.toBe("new");
    await page.unroute("**/api/finance");
    await page
      .getByRole("button", {
        name: "Reload saved plan (discards unsaved inputs)",
        exact: true,
      })
      .click();
    await expect(page.getByLabel("Plan title", { exact: true })).toHaveValue(
      `Synthetic premium plan ${run}`,
    );
    await page
      .getByRole("button", { name: "Save plan and continue", exact: true })
      .click();
    await expect(
      page.getByRole("heading", { name: "Choose investments", exact: true }),
    ).toBeVisible();
    scenarioId = new URL(page.url()).searchParams.get("scenario")!;
    expect(scenarioId).not.toBe("new");
    expect(
      await client.planningScenario.count({
        where: { title: `Synthetic premium plan ${run}` },
      }),
    ).toBe(1);
    await page
      .getByRole("checkbox", {
        name: `Include ${initiative.title}`,
        exact: true,
      })
      .check();
    await page
      .getByRole("button", {
        name: `Details for ${initiative.title}`,
        exact: true,
      })
      .click();
    await page
      .getByLabel(
        `Consequence of exclusion or deferral for ${initiative.title}`,
        { exact: true },
      )
      .fill("The assessed capability gap remains unresolved");
    await page
      .getByRole("button", { name: "Save step and continue", exact: true })
      .click();
    await expect(
      page.getByRole("heading", { name: "Sequence delivery", exact: true }),
    ).toBeVisible();
    await page.getByLabel("Start date", { exact: true }).fill("2028-01-01");
    await page
      .getByLabel("End / retirement date", { exact: true })
      .fill("2028-06-30");
    await page
      .getByRole("button", { name: "Save step and continue", exact: true })
      .click();
    await expect(
      page.getByRole("heading", { name: "Set funding", exact: true }),
    ).toBeVisible();
    const budget = page.getByLabel("2027 budget (Detailed)", { exact: true });
    await budget.fill("4000.10");
    await page.route("**/api/finance", async (route) => {
      if (route.request().method() === "POST")
        await route.fulfill({
          status: 503,
          contentType: "application/json",
          body: JSON.stringify({
            error: { message: "Synthetic temporary save failure" },
          }),
        });
      else await route.continue();
    });
    await page
      .getByRole("button", { name: "Save step and continue", exact: true })
      .click();
    await expect(
      page
        .getByRole("region", { name: "Guided three-year planning" })
        .getByRole("alert"),
    ).toContainText("Synthetic temporary save failure");
    await expect(budget).toHaveValue("4000.10");
    await page.unroute("**/api/finance");
    await page
      .getByRole("button", { name: "Save step and continue", exact: true })
      .click();
    await expect(
      page.getByRole("heading", { name: "Review targets", exact: true }),
    ).toBeVisible();
    await page
      .getByLabel(`${cap.name} 2029 target`, { exact: true })
      .selectOption("4");
    await page
      .getByRole("button", { name: "Save step and continue", exact: true })
      .click();
    await expect(
      page.getByRole("heading", { name: "Review and report", exact: true }),
    ).toBeVisible();
    await page.screenshot({
      path: testInfo.outputPath("premium-builder-review.png"),
    });
    await page.reload();
    await expect(
      page.getByRole("heading", { name: "Review and report", exact: true }),
    ).toBeVisible();
    expect(
      (
        await client.scenarioBudget.findFirstOrThrow({
          where: { scenarioId, year: 2027 },
        })
      ).amount?.toString(),
    ).toBe("4000.1");
    expect(
      (
        await client.annualCapabilityTarget.findFirstOrThrow({
          where: { scenarioId, capabilityId: cap.id, year: 2029 },
        })
      ).level,
    ).toBe(4);
    expect(
      (
        await client.initiative.findUniqueOrThrow({
          where: { id: initiativeId },
        })
      ).startDate?.toISOString(),
    ).toBe(initiative.startDate?.toISOString());
    expect(
      (await client.capability.findUniqueOrThrow({ where: { id: cap.id } }))
        .currentLevel,
    ).toBe(cap.currentLevel);
    // Stress the bounded board composition with five long initiative titles and narratives.
    for (let i = 0; i < 3; i++) {
      const technology = await client.technology.create({
        data: {
          title: `Synthetic premium technology ${i} ${run} shared security service and resilience platform`,
          vendor: "Synthetic",
          category: "Security platform",
          description: "Synthetic layout fixture",
          source:
            "Synthetic source and organizational planning assumptions. ".repeat(
              4,
            ),
          alternatives:
            "Improve existing deployment, cross-train staff or evaluate a managed service. ".repeat(
              5,
            ),
          coveragePercent: 65,
          utilizationPercent: 45,
        },
      });
      technologyIds.push(technology.id);
    }
    const pillar = await client.pillar.findFirstOrThrow();
    for (let i = 0; i < 2; i++) {
      const position = await client.position.create({
        data: {
          title: `Synthetic premium proposed specialist ${i} ${run}`,
          pillarId: pillar.id,
          fte: 1,
          annualCost: 100000,
          startYear: 2027,
          justification:
            "Synthetic position rationale explaining a capability gap and the consequence of deferral. ".repeat(
              6,
            ),
        },
      });
      positionIds.push(position.id);
    }
    for (let i = 0; i < 4; i++) {
      const extra = await client.initiative.create({
        data: {
          title: `Synthetic premium ${i} ${run} workforce resilience and security technology investment sequencing`,
          description: "Synthetic layout stress fixture",
          justification:
            "Sourced synthetic rationale for improving a shared capability and explaining resource tradeoffs. ".repeat(
              6,
            ),
          outcomes:
            "Synthetic expected improvement with dependencies and accountable delivery. ".repeat(
              5,
            ),
          deferral:
            "Synthetic delay leaves the capability gap unresolved. ".repeat(4),
          investmentState: "approved",
          status: "planned",
          priority: 5,
          startDate: new Date("2027-01-01"),
          endDate: new Date("2029-06-30"),
          oneTimeCost: 100,
          recurringCost: 0,
          currency: "USD",
          capabilities: {
            create: {
              capabilityId: cap.id,
              uplift: 1,
              rationale: "Synthetic stress fixture",
            },
          },
        },
      });
      extraInitiativeIds.push(extra.id);
      const member = await request.post("/api/finance", {
        data: {
          kind: "item",
          values: {
            title: extra.title,
            scenarioId,
            initiativeId: extra.id,
            positionId: null,
            technologyId: null,
            included: true,
            startDate: null,
            endDate: null,
            source: "Synthetic PDF acceptance",
            deferral: "Capability gap remains",
          },
        },
      });
      expect(member.status()).toBe(201);
    }
    await page
      .getByRole("link", { name: "Open executive board brief", exact: true })
      .click();
    await expect(page.locator(".board-page")).toHaveCount(6, {
      timeout: 30000,
    });
    await expect(
      page.getByRole("heading", {
        name: "The investment decision",
        exact: true,
      }),
    ).toBeVisible();
    await page.screenshot({
      path: testInfo.outputPath("premium-executive-1440.png"),
    });
    const pdf = testInfo.outputPath("premium-executive.pdf");
    // Match the printable Letter-landscape area, not a supported screen size.
    await page.emulateMedia({ media: "print" });
    await page.setViewportSize({ width: 965, height: 1000 });
    const pageBounds = await page.locator(".board-page").evaluateAll((pages) =>
      pages.map((element) => ({
        page: element.id,
        height: element.clientHeight,
        content: element.scrollHeight,
      })),
    );
    for (const bounds of pageBounds)
      expect(bounds.content, JSON.stringify(bounds)).toBeLessThanOrEqual(
        bounds.height + 1,
      );
    await page.pdf({
      path: pdf,
      preferCSSPageSize: true,
      printBackground: true,
    });
    const info = JSON.parse(
      execFileSync(
        process.env.PYTHON ?? "python",
        [
          "-c",
          "import json,sys;from pypdf import PdfReader;r=PdfReader(sys.argv[1]);print(json.dumps({'pages':len(r.pages),'text':[p.extract_text() for p in r.pages]}))",
          pdf,
        ],
        { encoding: "utf8" },
      ),
    );
    expect(info.pages).toBe(6);
    for (const [index, text] of (info.text as string[]).entries()) {
      expect(text.length).toBeGreaterThan(100);
      expect(text).toContain(`${index + 1} / 6`);
    }
    for (let i = 0; i < 4; i++)
      expect(info.text[0]).toContain(`Synthetic premium ${i}`);
    await page.goto(`/reports?pack=management&scenario=${scenarioId}`);
    await expect(
      page.getByRole("heading", {
        name: "Management leadership planning pack",
        exact: true,
      }),
    ).toBeVisible();
    await page.pdf({
      path: testInfo.outputPath("premium-management.pdf"),
      preferCSSPageSize: true,
      printBackground: true,
    });
    await page.emulateMedia({ media: "screen" });
    await page.setViewportSize({ width: 1440, height: 1000 });
    const capture = await request.post("/api/cycles", {
      data: { name: `Synthetic premium capture ${run}`, notes: null },
    });
    expect(capture.ok()).toBe(true);
    cycleId = (await capture.json()).data.id;
    await page.goto(
      `/roadmap/plan?view=builder&scenario=${scenarioId}&cycle=${cycleId}`,
    );
    await expect(
      page.getByRole("region", { name: "Guided three-year planning" }),
    ).toHaveCount(0);
    await expect(
      page.getByRole("button", { name: "Create three-year plan", exact: true }),
    ).toHaveCount(0);
  } finally {
    if (cycleId) await client.planningCycle.delete({ where: { id: cycleId } });
    const records = scenarioId
      ? await Promise.all([
          client.scenarioItem.findMany({
            where: { scenarioId },
            select: { id: true },
          }),
          client.scenarioBudget.findMany({
            where: { scenarioId },
            select: { id: true },
          }),
          client.annualCapabilityTarget.findMany({
            where: { scenarioId },
            select: { id: true },
          }),
        ])
      : [];
    const ids = [
      ...records.flat().map((r) => r.id),
      scenarioId,
      initiativeId,
      ...extraInitiativeIds,
      cycleId,
    ].filter(Boolean);
    await client.changeEvent.deleteMany({ where: { entityId: { in: ids } } });
    if (scenarioId) {
      await client.scenarioItem.deleteMany({ where: { scenarioId } });
      await client.scenarioBudget.deleteMany({ where: { scenarioId } });
      await client.annualCapabilityTarget.deleteMany({ where: { scenarioId } });
      await client.planningScenario.deleteMany({ where: { id: scenarioId } });
    }
    if (initiativeId)
      await client.initiative.deleteMany({ where: { id: initiativeId } });
    if (extraInitiativeIds.length)
      await client.initiative.deleteMany({
        where: { id: { in: extraInitiativeIds } },
      });
    if (technologyIds.length)
      await client.technology.deleteMany({
        where: { id: { in: technologyIds } },
      });
    if (positionIds.length)
      await client.position.deleteMany({ where: { id: { in: positionIds } } });
    await client.$disconnect();
  }
});
