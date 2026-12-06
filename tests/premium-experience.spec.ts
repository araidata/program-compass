import { expect, test } from "@playwright/test";
import { navigation } from "../src/lib/navigation";
import { randomUUID } from "node:crypto";
import { execFileSync } from "node:child_process";
import { database } from "../scripts/database";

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
      page.getByRole("link", { name: "Planning & Funding", exact: true }),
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

test("scenario executive brief retains six bounded printable pages and management export", async ({
  page,
  request,
}, testInfo) => {
  test.setTimeout(120000);
  const client = database(),
    run = randomUUID();
  const improvementIds: string[] = [],
    technologyIds: string[] = [],
    positionIds: string[] = [];
  let scenarioId = "";
  try {
    const cap = await client.capability.findUniqueOrThrow({
      where: { code: "GV.01" },
    });
    for (let i = 0; i < 3; i++) {
      const t = await client.technology.create({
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
      technologyIds.push(t.id);
    }
    const pillar = await client.pillar.findFirstOrThrow();
    for (let i = 0; i < 2; i++) {
      const p = await client.position.create({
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
      positionIds.push(p.id);
    }
    for (let i = 0; i < 5; i++) {
      const work = await client.initiative.create({
        data: {
          title:
            i < 4
              ? `Synthetic premium ${i} ${run} workforce resilience and security technology investment sequencing`
              : `Synthetic premium investment ${run}`,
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
          endDate: new Date("2027-06-30"),
          oneTimeCost: 500,
          recurringCost: 100,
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
      improvementIds.push(work.id);
    }
    const created = await request.post("/api/finance/scenarios", {
      data: {
        title: `Synthetic printable scenario ${run}`,
        startingPoint: "Custom Selection",
        startYear: 2027,
        sourceId: null,
      },
    });
    expect(created.status(), await created.text()).toBe(201);
    scenarioId = (await created.json()).data.id;
    const finance = (await (await request.get("/api/finance")).json()).data;
    for (const row of finance.rows.filter(
      (r: {
        kind: string;
        values: { scenarioId: string; initiativeId: string };
      }) =>
        r.kind === "item" &&
        r.values.scenarioId === scenarioId &&
        improvementIds.includes(r.values.initiativeId),
    )) {
      const saved = await request.patch(`/api/finance/${row.id}`, {
        data: {
          kind: "item",
          revision: row.revision,
          values: { ...row.values, included: true },
        },
      });
      expect(saved.status(), await saved.text()).toBe(200);
    }
    await page.setViewportSize({ width: 1440, height: 1000 });
    await page.goto(`/reports?pack=executive&scenario=${scenarioId}&year=2027`);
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
    await page.emulateMedia({ media: "print" });
    // Printable Letter-landscape content width, not a supported screen viewport.
    await page.setViewportSize({ width: 965, height: 1000 });
    const bounds = await page.locator(".board-page").evaluateAll((pages) =>
      pages.map((element) => ({
        page: element.id,
        height: element.clientHeight,
        content: element.scrollHeight,
      })),
    );
    for (const b of bounds)
      expect(b.content, JSON.stringify(b)).toBeLessThanOrEqual(b.height + 1);
    const pdf = testInfo.outputPath("premium-executive.pdf");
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
    await page.goto(
      `/reports?pack=management&scenario=${scenarioId}&year=2027`,
    );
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
  } finally {
    const items = await client.scenarioItem.findMany({
      where: { scenarioId },
      select: { id: true },
    });
    await client.changeEvent.deleteMany({
      where: { entityId: { in: [scenarioId, ...items.map((i) => i.id)] } },
    });
    await client.scenarioItem.deleteMany({ where: { scenarioId } });
    await client.scenarioBudget.deleteMany({ where: { scenarioId } });
    await client.annualCapabilityTarget.deleteMany({ where: { scenarioId } });
    await client.planningScenario.deleteMany({ where: { id: scenarioId } });
    await client.initiative.deleteMany({
      where: { id: { in: improvementIds } },
    });
    await client.technology.deleteMany({
      where: { id: { in: technologyIds } },
    });
    await client.position.deleteMany({ where: { id: { in: positionIds } } });
    await client.$disconnect();
  }
});
