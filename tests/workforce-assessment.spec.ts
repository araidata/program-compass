import { expect, test } from "@playwright/test";
import { randomUUID } from "node:crypto";
import { database } from "../scripts/database";

test("revised workforce assessment persists edits, isolates alternatives, rejects stale changes and freezes captures", async ({
  page,
  request,
}, testInfo) => {
  test.setTimeout(180000);
  page.setDefaultTimeout(15000);
  const client = database();
  let id: string | undefined;
  let cycleId: string | undefined;
  const title = `Workforce acceptance ${randomUUID()}`;
  try {
    const response = await request.get("/api/workforce");
    expect(response.ok()).toBe(true);
    const original = (await response.json()).data;
    const source = original.assessments.find(
      (a: { active: boolean; title: string }) => a.active && a.title === "Acme",
    );
    expect(source).toBeTruthy();
    const created = await request.post("/api/workforce/assessments", {
      data: {
        id: null,
        templateId: source.id,
        title,
        active: true,
        values: source.values,
      },
    });
    expect(created.status()).toBe(201);
    id = (await created.json()).data.id;
    await page.setViewportSize({ width: 1280, height: 1000 });
    await page.goto("/workforce?view=assessment");
    await page
      .getByRole("combobox", { name: "Workforce assessment", exact: true })
      .selectOption(id!);
    await expect(
      page.getByRole("heading", { name: title, exact: true }),
    ).toBeVisible();
    await expect(
      page.getByText("$1,319,500.00", { exact: true }).first(),
    ).toBeVisible();
    await page
      .getByRole("button", { name: "Roles & reporting", exact: true })
      .click();
    await page
      .locator("summary")
      .filter({ hasText: /^Deputy CISO · Leadership/ })
      .click();
    await page
      .locator("summary")
      .filter({ hasText: /^Deputy CISO · Leadership/ })
      .locator("..")
      .getByLabel("Incremental annual salary", { exact: true })
      .fill("200000");
    await page
      .getByRole("button", { name: "Save assessment", exact: true })
      .click();
    await expect(
      page.getByRole("status").filter({ hasText: "Assessment saved" }),
    ).toBeVisible();
    await page.reload();
    await page
      .getByRole("combobox", { name: "Workforce assessment", exact: true })
      .selectOption(id!);
    await page
      .getByRole("button", { name: "Scenarios & plans", exact: true })
      .click();
    await expect(
      page.getByText("$1,339,000.00", { exact: true }).first(),
    ).toBeVisible();
    const after = (await (await request.get("/api/workforce")).json()).data;
    expect(after.positions).toEqual(original.positions);
    expect(after.people).toEqual(original.people);
    expect(
      after.assessments.find((a: { id: string }) => a.id === source.id),
    ).toEqual(source);
    const changed = after.assessments.find((a: { id: string }) => a.id === id);
    const stale = await request.post("/api/workforce/assessments", {
      data: {
        id,
        title,
        active: true,
        revision: "stale",
        values: changed.values,
      },
    });
    expect(stale.status()).toBe(409);
    const bad = structuredClone(changed.values);
    bad.scenarios[2].additional_role_ids.push("data");
    const invalid = await request.post("/api/workforce/assessments", {
      data: {
        id,
        title,
        active: true,
        revision: changed.revision,
        values: bad,
      },
    });
    expect(invalid.status()).toBe(400);
    const capture = await request.post("/api/cycles", {
      data: { name: title, notes: "Workforce isolation acceptance" },
    });
    expect(capture.status()).toBe(201);
    cycleId = (await capture.json()).data.id;
    const newer = structuredClone(changed.values);
    newer.roles.find(
      (r: { id: string }) => r.id === "deputy",
    ).incremental_annual_salary = 220000;
    newer.demand = [
      {
        id: "unique-shared-review",
        name: "Shared review forecast",
        capability_ids: [],
        status: "forecast",
        year: 2027,
        volume: 100,
        hours_per_activity: 2,
        fixed_hours: 50,
        provider_hours: 50,
        provider_verified: true,
        provider_source: "Synthetic verified provider statement",
        source: "Synthetic forecast for persistence",
        owner_id: null,
        confidence: "medium",
        dependencies: "",
        allocations: [{ role_id: "engineer", share: 0.5 }],
      },
    ];
    expect(
      (
        await request.post("/api/workforce/assessments", {
          data: {
            id,
            title,
            active: true,
            revision: changed.revision,
            values: newer,
          },
        })
      ).ok(),
    ).toBe(true);
    const live = (await (await request.get("/api/workforce")).json()).data;
    expect(
      live.assessments.find((a: { id: string }) => a.id === id).values.demand,
    ).toEqual(newer.demand);
    await page.goto(`/workforce?view=assessment&cycle=${cycleId}`);
    await page
      .getByRole("combobox", { name: "Workforce assessment", exact: true })
      .selectOption(id!);
    await expect(
      page.getByText("$1,339,000.00", { exact: true }).first(),
    ).toBeVisible();
    await expect(
      page.getByRole("button", { name: "Save assessment", exact: true }),
    ).toHaveCount(0);
    await page.screenshot({
      path: testInfo.outputPath("workforce-assessment-1280.png"),
      fullPage: true,
    });
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    ).toBe(true);
    const reports = await request.get(
      `/api/reports?pack=management&cycle=${cycleId}`,
    );
    expect(reports.ok()).toBe(true);
    const report = (await reports.json()).data;
    const alternative = report.sections.find(
      (s: { id: string }) => s.id === `workforce-assessment-${id}`,
    );
    expect(
      alternative.rows.find((r: unknown[]) => r[0] === "target_17")[4],
    ).toBe("1339000.00");
    await page.goto(`/reports?pack=management&cycle=${cycleId}`);
    const roles = page.locator(`#report-workforce-roles-${id}`);
    await expect(roles).toContainText("Protected strategic architecture");
    await page.emulateMedia({ media: "print" });
    await roles.screenshot({
      path: testInfo.outputPath("workforce-justifications-print.png"),
    });
  } finally {
    if (cycleId) {
      await client.capabilitySnapshot.deleteMany({ where: { cycleId } });
      await client.planningCycle.delete({ where: { id: cycleId } });
      await client.changeEvent.deleteMany({ where: { entityId: cycleId } });
    }
    if (id) {
      await client.workforceAssessment.delete({ where: { id } });
      await client.changeEvent.deleteMany({ where: { entityId: id } });
    }
    await client.$disconnect();
  }
});
