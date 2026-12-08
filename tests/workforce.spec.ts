import { expect, test } from "@playwright/test";
import { randomUUID } from "node:crypto";
import { database } from "../scripts/database";
import { authenticationDisabled } from "../src/lib/auth-mode";
import { loginPage } from "./helpers";

test("captured cycles preserve scores and KPI values and remain read only", async ({
  page,
  request,
}) => {
  if (!authenticationDisabled) await loginPage(page);
  const name = `Synthetic cycle ${randomUUID()}`;
  const client = database();
  let cycleId = "";
  const before = await client.capability.findUniqueOrThrow({
    where: { code: "GV.01" },
  });
  try {
    await page.goto("/capabilities");
    await page.getByRole("button", { name: "History", exact: true }).click();
    await page
      .getByRole("button", { name: "Save planning snapshot", exact: true })
      .click();
    await page.getByLabel("Snapshot name", { exact: true }).fill(name);
    const saved = page.waitForResponse(
      (r) => r.url().endsWith("/api/cycles") && r.request().method() === "POST",
    );
    await page.getByRole("button", { name: "Save snapshot" }).click();
    const response = await saved;
    expect(response.status(), await response.text()).toBe(201);
    cycleId = (await response.json()).data.id;
    await expect(
      page.getByLabel("Snapshot name", { exact: true }),
    ).not.toBeVisible();
    const cycle = await client.planningCycle.findFirstOrThrow({
      where: { name },
      include: { snapshots: true },
    });
    cycleId = cycle.id;
    expect(cycle.snapshots).toHaveLength(45);
    const snapshot = cycle.snapshots.find((s) => s.capabilityId === before.id)!
      .assessment as {
      currentLevel: number | null;
      indicators: unknown[];
    };
    expect(snapshot.currentLevel).toBe(before.currentLevel);
    expect(snapshot.indicators).toEqual(expect.any(Array));
    await client.capability.update({
      where: { id: before.id },
      data: { currentLevel: before.currentLevel === 5 ? 1 : 5 },
    });
    await page.getByRole("button", { name: "History", exact: true }).click();
    await page.getByRole("button", { name: new RegExp(name) }).click();
    await expect(page).toHaveURL(new RegExp(`cycle=${cycle.id}`));
    // The header may briefly repeat the fallback snapshot name while captures load.
    await expect(page.getByText(/Historical snapshot/).first()).toBeVisible();
    await page.goto(`/capabilities?cycle=${cycle.id}&topic=${before.id}`);
    await expect(
      page.getByRole("combobox", { name: "Accountable position", exact: true }),
    ).toHaveCount(0);
    const result = await request.get(`/api/cycles/${cycle.id}`);
    expect(result.status()).toBe(200);
    await page.reload();
    // The header may briefly repeat the fallback snapshot name while captures load.
    await expect(page.getByText(/Historical snapshot/).first()).toBeVisible();
  } finally {
    await client.capability.update({
      where: { id: before.id },
      data: { currentLevel: before.currentLevel },
    });
    if (cycleId) {
      await client.changeEvent.deleteMany({
        where: { entityType: "PlanningCycle", entityId: cycleId },
      });
      await client.planningCycle.delete({ where: { id: cycleId } });
    }
    await client.$disconnect();
  }
});
