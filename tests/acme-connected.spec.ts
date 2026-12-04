import { expect, test } from "@playwright/test";
import { database } from "../scripts/database";

test("Acme is a connected global assessment with justified resources and isolated funding alternatives", async ({
  page,
  request,
}, testInfo) => {
  test.setTimeout(180000);
  const client = database();
  try {
    const cycles = await (await request.get("/api/cycles")).json();
    expect(cycles.currentName).toBe("Acme");
    expect(cycles.data.some((c: { name: string }) => c.name === "Acme")).toBe(
      true,
    );
    const workforce = (await (await request.get("/api/workforce")).json()).data;
    const positions = workforce.positions.filter((p: { id: string }) =>
      workforce.connectedPlan.positionIds.includes(p.id),
    );
    expect(positions).toHaveLength(24);
    const proposed = positions.filter(
      (p: { status: string }) => p.status === "proposed",
    );
    expect(proposed).toHaveLength(6);
    const {
      id: ignoredId,
      revision: ignoredRevision,
      ...unjustified
    } = proposed[0];
    void ignoredId;
    void ignoredRevision;
    const invalid = await request.post("/api/workforce", {
      data: {
        kind: "position",
        values: { ...unjustified, justification: null },
      },
    });
    expect(invalid.status()).toBe(400);
    expect(
      new Set(proposed.map((p: { justification: string }) => p.justification))
        .size,
    ).toBe(6);
    for (const p of proposed) {
      expect(p.justification.length).toBeGreaterThan(700);
      expect(p.annualCost).toBeCloseTo(
        p.annualSalary * p.fte * (1 + p.benefitsRate),
        2,
      );
    }
    expect(
      positions.filter((p: { status: string }) => p.status === "conditional"),
    ).toHaveLength(7);
    const technology = await client.technology.findMany({
      where: { id: { startsWith: "acme-technology-" } },
      include: { capabilities: true },
    });
    expect(technology).toHaveLength(28);
    expect(technology.every((t) => t.capabilities.length > 0)).toBe(true);
    const scenarios = await client.planningScenario.findMany({
      where: { id: { startsWith: "acme-scenario-" } },
      include: { items: true },
    });
    expect(scenarios).toHaveLength(5);
    const preferred = scenarios.find((s) => s.isDefault)!;
    expect(preferred.title).toContain("17 FTE");
    expect(preferred.conditional).toBe(false);
    expect(preferred.baselineAnnualCost?.toString()).toBe("7956274");
    const reportResponse = await request.get(
      `/api/reports?pack=management&scenario=${preferred.id}`,
    );
    expect(reportResponse.ok()).toBe(true);
    const report = (await reportResponse.json()).data;
    const reportText = JSON.stringify(report);
    expect(report.financial.annual[0].baseline).toBe("7956274.00");
    expect(report.financial.annual[0].incremental).toBe("695500.00");
    expect(report.financial.annual[0].total).toBe("8651774.00");
    for (const p of proposed)
      expect(reportText).toContain(
        JSON.stringify(p.justification).slice(1, -1),
      );
    expect(
      preferred.items.filter((i) => i.included && i.positionId),
    ).toHaveLength(6);
    for (const s of scenarios.filter((s) => s.conditional)) {
      expect(s.evidenceStatus).toBe("illustrative");
      expect(
        s.items.filter(
          (i) =>
            i.included &&
            positions.some(
              (p: { id: string; status: string }) =>
                p.id === i.positionId && p.status === "conditional",
            ),
        ),
      ).toHaveLength(0);
    }
    await page.setViewportSize({ width: 1280, height: 1000 });
    await page.goto("/workforce");
    await expect(
      page.getByRole("combobox", { name: "Planning cycle" }),
    ).toContainText("Acme · current assessment");
    await expect(
      page.getByRole("heading", { name: "Acme — workforce investment case" }),
    ).toBeVisible();
    await expect(
      page.getByRole("link", {
        name: "Read current coverage, alternatives, evidence and linked work",
      }),
    ).toHaveCount(6);
    await page.screenshot({
      path: testInfo.outputPath("acme-connected-workforce.png"),
      fullPage: true,
    });
    await page.goto("/technology");
    await expect(
      page.getByText("Rapid7", { exact: false }).first(),
    ).toBeVisible();
    await page.goto("/workforce?cycle=acme-cycle-baseline");
    await expect(
      page.getByText(
        "Historical snapshot · read only. Detail history refers to the live record.",
      ),
    ).toBeVisible();
    await expect(
      page.getByRole("heading", { name: "Acme — workforce investment case" }),
    ).toBeVisible();
    const frozen = await client.planningCycle.findUniqueOrThrow({
      where: { id: "acme-cycle-baseline" },
    });
    const data = frozen.dataset as unknown as {
      assessmentName: string;
      workforce: { positions: unknown[] };
      planning: { rows: { kind: string }[] };
    };
    expect(data.assessmentName).toBe("Acme");
    expect(data.workforce.positions.length).toBeGreaterThanOrEqual(24);
    expect(
      data.planning.rows.filter((r) => r.kind === "technology").length,
    ).toBeGreaterThanOrEqual(28);
  } finally {
    await client.$disconnect();
  }
});
