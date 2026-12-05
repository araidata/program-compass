import { test, expect } from "@playwright/test";
import { randomUUID } from "node:crypto";
import { database } from "../scripts/database";
import { authenticationDisabled } from "../src/lib/auth-mode";
import { loginPage } from "./helpers";

test("strategic objectives persist direct attribution, confirm outcomes and preserve retired threats", async ({
  page,
  request,
}, info) => {
  test.setTimeout(120000);
  if (!authenticationDisabled) await loginPage(page);
  const client = database(),
    run = randomUUID();
  const title = "Synthetic continuity " + run;
  const priorProfile = await client.organizationProfile.findUnique({
    where: { id: "organization" },
  });
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  const workIds: string[] = [];
  let objectiveId = "",
    threatId = "";
  const cap = await client.capability.findUniqueOrThrow({
    where: { code: "GV.01" },
  });
  try {
    for (const [name, status] of [
      ["Direct delivery", "completed"],
      ["Related delivery", "planned"],
    ]) {
      const row = await client.initiative.create({
        data: {
          title: name + " " + run,
          description: "",
          justification: "",
          outcomes: "",
          deferral: "",
          status,
          investmentState: "approved",
          effortHours: 120,
          capabilities: { create: { capabilityId: cap.id, rationale: "" } },
        },
      });
      workIds.push(row.id);
    }
    await page.setViewportSize({ width: 1280, height: 900 });
    await page.goto(`/objectives?view=threats&search=${run}`);
    await expect(
      page.getByRole("button", { name: "Add threat", exact: true }),
    ).toHaveCount(0);
    await page
      .getByRole("button", { name: "Add objective", exact: true })
      .click();
    await page
      .getByRole("textbox", { name: "Objective", exact: true })
      .fill(title);
    await page
      .getByRole("textbox", { name: "Desired outcome", exact: true })
      .fill("Restore critical services within agreed recovery targets.");
    await page
      .getByRole("textbox", { name: "Business rationale", exact: true })
      .fill("Prioritize resilience investment.");
    await page
      .getByRole("textbox", { name: "Target period", exact: true })
      .fill("FY2028");
    const caps = page.getByRole("combobox", {
      name: "Supporting capabilities",
      exact: true,
    });
    await caps.fill(cap.name);
    await caps.press("Enter");
    await caps.press("Escape");
    const direct = page.getByRole("combobox", {
      name: "Directly associated improvements",
      exact: true,
    });
    await direct.fill("Direct delivery " + run);
    await direct.press("Enter");
    await direct.press("Escape");
    await page.getByRole("button", { name: /^(Create|Save changes)$/ }).click();
    await expect(page.getByRole("dialog")).not.toBeVisible();
    objectiveId = (
      await client.businessObjective.findFirstOrThrow({ where: { title } })
    ).id;
    await page.reload();
    const row = page
      .getByRole("table", { name: "Strategic objectives" })
      .getByRole("row")
      .filter({ hasText: title });
    await expect(row.getByRole("cell").nth(5)).toHaveText("1");
    await expect(row.getByRole("cell").nth(6)).toHaveText("1");
    await expect(
      row.getByRole("meter", { name: title + " delivery completion" }),
    ).toHaveAttribute("aria-valuenow", "100");
    await expect(
      page.getByText("Needs attention", { exact: true }).locator(".."),
    ).toContainText("1");
    await expect(
      page.locator("main").getByRole("link", { name: "Settings", exact: true }),
    ).toHaveCount(0);
    await expect(
      page.getByText("Awaiting outcome confirmation", { exact: true }),
    ).toBeVisible();
    await page.getByRole("button", { name: title, exact: true }).focus();
    await page.keyboard.press("Enter");
    const panel = page.getByRole("dialog", { name: title, exact: true });
    await expect(panel).toBeVisible();
    await expect(
      panel.getByText("120 known hours · 1 approved direct improvements", {
        exact: true,
      }),
    ).toBeVisible();
    const related = panel.locator("details");
    await expect(related).not.toHaveAttribute("open", "");
    await expect(
      panel.getByText("Related delivery " + run, { exact: true }),
    ).not.toBeVisible();
    await related.locator("summary").focus();
    await page.keyboard.press("Enter");
    await expect(
      panel.getByText("Related delivery " + run, { exact: true }),
    ).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(panel).not.toBeVisible();
    await expect(
      page.getByRole("button", { name: title, exact: true }),
    ).toBeFocused();
    await page.getByRole("button", { name: title, exact: true }).click();
    const stored = await client.businessObjective.findFirstOrThrow({
      where: { title },
      include: { initiatives: true },
    });
    objectiveId = stored.id;
    expect(stored.priority).toBeNull();
    expect(stored.lifecycleStatus).toBe("not-started");
    expect(stored.initiatives.map((r) => r.id)).toEqual([workIds[0]]);
    const threat = await client.businessThreat.create({
      data: {
        title: "Retained " + run,
        scenario: "Historical scenario",
        basis: "Original basis",
        capabilities: { create: { capabilityId: cap.id } },
        objectives: { create: { objectiveId } },
      },
    });
    threatId = threat.id;
    const response = await request.get("/api/context");
    const obj = (await response.json()).data.objectives.find(
      (o: { id: string }) => o.id === objectiveId,
    );
    const { id, revision, ...values } = obj;
    const invalid = await request.patch("/api/context/" + id, {
      data: {
        kind: "objective",
        revision,
        values: { ...values, lifecycleStatus: "achieved" },
      },
    });
    expect(invalid.status()).toBe(400);
    const retired = await request.post("/api/context", {
      data: { kind: "threat", values: {} },
    });
    expect(retired.status()).toBe(400);
    const deleted = await request.delete("/api/context/" + threatId, {
      data: { kind: "threat", revision: threat.updatedAt.toISOString() },
    });
    expect(deleted.status()).toBe(400);
    await page
      .getByRole("button", { name: "Edit objective", exact: true })
      .click();
    await page
      .getByRole("combobox", { name: "Lifecycle status", exact: true })
      .selectOption("achieved");
    await page
      .getByRole("textbox", { name: "Outcome confirmation", exact: true })
      .fill(
        "Recovery exercise passed and accountable position confirmed the desired outcome.",
      );
    await page.getByRole("button", { name: /^(Create|Save changes)$/ }).click();
    await expect(page.getByRole("dialog")).not.toBeVisible();
    await page.reload();
    await expect(
      page.getByText("Outcome confirmed", { exact: true }),
    ).toBeVisible();
    const stale = await request.patch("/api/context/" + id, {
      data: { kind: "objective", revision, values },
    });
    expect(stale.status()).toBe(409);
    const download = page.waitForEvent("download");
    await expect(
      page.getByText("Needs attention", { exact: true }).locator(".."),
    ).toContainText("0");
    await page.getByRole("button", { name: "Export CSV", exact: true }).click();
    expect((await download).suggestedFilename()).toBe(
      "strategic-objectives.csv",
    );
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    ).toBe(true);
    await page.screenshot({
      path: info.outputPath("objectives-table-1280.png"),
      fullPage: true,
    });
    await page.getByRole("button", { name: title, exact: true }).click();
    await expect(panel).toHaveCSS("opacity", "1");
    await page.screenshot({
      path: info.outputPath("objectives-1280.png"),
      fullPage: true,
    });
    await page.setViewportSize({ width: 1440, height: 1000 });
    await page
      .context()
      .addCookies([
        { name: "pc-theme", value: "dark", url: "http://127.0.0.1:3100" },
      ]);
    await page.reload();
    await page.getByRole("button", { name: title, exact: true }).click();
    await expect(panel).toHaveCSS("opacity", "1");
    await page.screenshot({
      path: info.outputPath("objectives-dark-1440.png"),
      fullPage: true,
    });
    await page.emulateMedia({ media: "print" });
    await expect(page.locator("section.print-only")).toBeVisible();
    await expect(page.locator('[data-slot="sheet-overlay"]')).not.toBeVisible();
    await expect(page.locator("section.print-only")).toContainText(
      "Related delivery " + run,
    );
    await page.screenshot({
      path: info.outputPath("objectives-print.png"),
      fullPage: true,
    });
    await page.emulateMedia({ media: "screen" });
    await page.goto("/settings");
    await expect(
      page.getByRole("heading", { name: "Organization profile", exact: true }),
    ).toBeVisible();
    await page
      .getByRole("button", { name: "Edit profile", exact: true })
      .click();
    await page
      .getByRole("textbox", { name: "Mission", exact: true })
      .fill("Synthetic mission " + run);
    await page.getByRole("button", { name: /^(Create|Save changes)$/ }).click();
    await expect(page.getByRole("dialog")).not.toBeVisible();
    await page.reload();
    await expect(
      page.getByText("Synthetic mission " + run, { exact: true }),
    ).toBeVisible();
    expect(
      (
        await client.businessThreat.findUniqueOrThrow({
          where: { id: threatId },
        })
      ).scenario,
    ).toBe("Historical scenario");
    expect(errors).toEqual([]);
  } finally {
    if (priorProfile)
      await client.organizationProfile.update({
        where: { id: "organization" },
        data: priorProfile,
      });
    else
      await client.organizationProfile.deleteMany({
        where: { id: "organization" },
      });
    if (threatId)
      await client.businessThreat.delete({ where: { id: threatId } });
    await client.initiative.deleteMany({ where: { id: { in: workIds } } });
    if (objectiveId)
      await client.businessObjective.delete({ where: { id: objectiveId } });
    await client.changeEvent.deleteMany({
      where: { entityId: { in: [objectiveId, ...workIds] } },
    });
    await client.$disconnect();
  }
});
