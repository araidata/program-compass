import { test, expect } from "@playwright/test";
import { database } from "../scripts/database";
import { seedFoundation } from "../scripts/seed-foundation";
import { newBudgetLine } from "../src/lib/domain/budgets";
test("financial pickers use configuration, default IT Security and never recreate team aliases", async ({
  page,
  request,
}) => {
  const db = database();
  let planId = "";
  let lineId = "";
  const pillar = await db.pillar.findFirstOrThrow();
  const team = await db.organizationalFunction.create({
    data: { name: "Isolated legacy department option", pillarId: pillar.id },
  });
  try {
    await seedFoundation(db);
    const response = await request.post("/api/budgets", {
      data: { operation: "plan", startYear: 2092 },
    });
    expect(response.status()).toBe(200);
    planId = (await response.json()).data.id;
    const base = {
      ...newBudgetLine(planId, "Software and SaaS", "budget-62094"),
      title: "Security service",
      requested: "100.00",
    };
    const saved = await request.post("/api/budgets", {
      data: { operation: "save", values: base },
    });
    expect(saved.status()).toBe(200);
    lineId = (await saved.json()).data.id;
    expect(
      (await db.annualBudgetLine.findUniqueOrThrow({ where: { id: lineId } }))
        .financialDepartmentId,
    ).toBe("it-security");
    for (const values of [
      { ...base, financialDepartmentId: team.id },
      { ...base, departmentId: team.id },
    ])
      expect(
        (
          await request.post("/api/budgets", {
            data: { operation: "save", values },
          })
        ).status(),
      ).toBe(400);
    await page.setViewportSize({ width: 1280, height: 1000 });
    await page.goto(`/budgets?fy=${planId}&department=${team.id}`);
    const department = page.getByRole("combobox", {
      name: "Department",
      exact: true,
    });
    await expect(department).toHaveValue("it-security");
    await expect(department.locator("option")).toHaveText(["IT Security"]);
    await page.getByRole("tab", { name: "Software", exact: true }).click();
    await expect(
      page.getByText("Security service", { exact: true }),
    ).toBeVisible();
    await page.goto("/renewals");
    await page
      .getByRole("button", { name: "Add Renewal", exact: true })
      .click();
    const dialog = page.getByRole("dialog");
    const owner = dialog.getByRole("combobox", {
      name: "Department",
      exact: true,
    });
    await expect(owner).toHaveValue("it-security");
    await expect(owner.locator("option")).toHaveText(["IT Security"]);
    await dialog.getByRole("button", { name: "Cancel", exact: true }).click();
    await page.goto("/settings");
    await expect(
      page.getByLabel("Financial department", { exact: true }),
    ).toHaveValue("IT Security");
    expect(
      await db.organizationalFunction.count({ where: { id: team.id } }),
    ).toBe(1);
  } finally {
    await db.annualBudgetLine.deleteMany({ where: { planId } });
    await db.annualBudgetPlan.deleteMany({ where: { id: planId } });
    await db.changeEvent.deleteMany({
      where: { entityId: { in: [planId, lineId] } },
    });
    await db.organizationalFunction.delete({ where: { id: team.id } });
    await db.$disconnect();
  }
});
