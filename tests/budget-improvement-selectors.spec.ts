import { test, expect } from "@playwright/test";
import { randomUUID } from "node:crypto";
import { mkdirSync } from "node:fs";
import { database } from "../scripts/database";

test("budget improvement dropdowns search, retain/remove selections and preserve financial ownership in both themes", async ({
  page,
  request,
}) => {
  const db = database();
  let planId = "",
    lineId = "";
  const titles = [
    "Email security rollout",
    "Detection coverage uplift",
    "Incident response readiness",
    ...Array.from(
      { length: 14 },
      (_, i) => `Security service improvement ${i + 1}`,
    ),
  ];
  const improvements = titles.map((title) => ({
    id: randomUUID(),
    title,
    description: "Improve security operations",
    justification: "Program delivery",
    outcomes: "",
    deferral: "",
    oneTimeCost: 2500,
  }));
  await db.initiative.createMany({ data: improvements });
  try {
    const result = await request.post("/api/budgets", {
      data: { operation: "plan", startYear: 2094 },
    });
    expect(result.status()).toBe(200);
    planId = (await result.json()).data.id;
    await page.setViewportSize({ width: 1280, height: 1100 });
    await page.goto(`/budgets?fy=${planId}`);
    await page.getByRole("tab", { name: "Software", exact: true }).click();
    await page.getByRole("button", { name: "Add Row", exact: true }).click();
    await page
      .getByText("Budget row references and fiscal amounts", { exact: true })
      .click();
    const authority = page.getByRole("combobox", {
      name: "Improvement cost authority (optional)",
      exact: true,
    });
    await authority.fill("Email security");
    await page
      .getByRole("option", { name: "Email security rollout", exact: true })
      .click();
    await expect(authority).toHaveValue("Email security rollout");
    const amount = page.getByLabel("Budget amount for Email security rollout", {
      exact: true,
    });
    await expect(amount).toHaveValue("2500");
    await amount.fill("1250");
    await authority.fill("Email security");
    await page
      .getByRole("option", { name: "Email security rollout", exact: true })
      .click();
    await expect(amount).toHaveValue("1250");
    const support = page.getByRole("combobox", {
      name: "Supporting improvements",
      exact: true,
    });
    for (const title of [
      "Detection coverage uplift",
      "Incident response readiness",
    ]) {
      await support.fill(title);
      await page.getByRole("option", { name: title, exact: true }).click();
    }
    await support.press("Escape");
    const selected = page.getByRole("list", {
      name: "Selected supporting improvements",
      exact: true,
    });
    await expect(selected).toContainText("Detection coverage uplift");
    await expect(selected).toContainText("Incident response readiness");
    await expect(
      page.getByRole("listbox", {
        name: "Supporting improvements",
        exact: true,
      }),
    ).toHaveCount(0);
    await expect(support).toHaveValue("");
    await page
      .getByRole("button", {
        name: "Remove Detection coverage uplift",
        exact: true,
      })
      .click();
    await expect(selected).not.toContainText("Detection coverage uplift");
    await expect(selected).toContainText("Incident response readiness");
    mkdirSync("outputs/budget-selectors", { recursive: true });
    for (const theme of ["light", "dark"]) {
      await page.evaluate((theme) => {
        document.documentElement.dataset.theme = theme;
      }, theme);
      await support.fill("");
      const list = page.getByRole("listbox", {
        name: "Supporting improvements",
        exact: true,
      });
      await expect(list).toBeVisible();
      expect((await list.boundingBox())!.height).toBeLessThanOrEqual(258);
      expect(
        await list.evaluate((el) => el.scrollHeight > el.clientHeight),
      ).toBe(true);
      await page.screenshot({
        path: `outputs/budget-selectors/supporting-${theme}-1280.png`,
        fullPage: true,
      });
      await support.press("Escape");
      await authority.fill("");
      const singleList = page.getByRole("listbox", {
        name: "Improvement cost authority (optional)",
        exact: true,
      });
      await expect(singleList).toHaveAttribute("aria-multiselectable", "false");
      expect((await singleList.boundingBox())!.height).toBeLessThanOrEqual(258);
      await page.screenshot({
        path: `outputs/budget-selectors/authority-${theme}-1280.png`,
        fullPage: true,
      });
      await authority.press("Escape");
    }
    await page.getByRole("button", { name: "Save Row", exact: true }).click();
    await expect(
      page.getByRole("button", { name: "Save Row", exact: true }),
    ).toHaveCount(0);
    const row = await db.annualBudgetLine.findFirstOrThrow({
      where: { planId },
      include: { improvements: true },
    });
    lineId = row.id;
    expect(row.initiativeId).toBe(improvements[0].id);
    expect(row.improvements.map((i) => i.id)).toEqual([improvements[2].id]);
    expect(row.requested?.toFixed(2)).toBe("1250.00");
    expect(
      (
        await db.initiative.findUniqueOrThrow({
          where: { id: improvements[0].id },
        })
      ).oneTimeCost?.toFixed(2),
    ).toBe("2500.00");
    await page.reload();
    await page
      .getByRole("button", { name: "Edit Email security rollout", exact: true })
      .click();
    await page
      .getByText("Budget row references and fiscal amounts", { exact: true })
      .click();
    await expect(authority).toHaveValue("Email security rollout");
    await expect(selected).toContainText("Incident response readiness");
    await page
      .getByRole("button", {
        name: "Clear improvement cost authority (optional)",
        exact: true,
      })
      .click();
    await expect(authority).toHaveValue("");
    await expect(selected).toContainText("Incident response readiness");
    await expect(amount).toHaveValue("1250");
    await page.getByRole("button", { name: "Cancel", exact: true }).click();
  } finally {
    await db.annualBudgetLine.deleteMany({ where: { planId } });
    await db.annualBudgetPlan.deleteMany({ where: { id: planId } });
    await db.changeEvent.deleteMany({
      where: { entityId: { in: [planId, lineId] } },
    });
    await db.initiative.deleteMany({
      where: { id: { in: improvements.map((i) => i.id) } },
    });
    await db.$disconnect();
  }
});
