import { expect, test } from "@playwright/test";
import { expectCurrentPage } from "./helpers";
import { randomUUID } from "node:crypto";
import { database } from "../scripts/database";
import { navigation } from "../src/lib/navigation";
import { newPlanningValues } from "../src/lib/domain/planning-defaults";
import { defaultMethodValues } from "../src/lib/domain/methods";

test("technology portfolio records lifecycle, functions, team, adoption and optional cost", async ({
  page,
}, testInfo) => {
  test.setTimeout(180000);
  page.setDefaultTimeout(12000);
  const db = database();
  const suffix = randomUUID();
  const title = `Synthetic portfolio product ${suffix}`;
  let teamId = "";
  let functionId = "";
  let otherFunctionId = "";
  let id = "";
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  try {
    const pillar = await db.pillar.findFirstOrThrow();
    teamId = (
      await db.organizationalFunction.create({
        data: { name: `Technology team ${suffix}`, pillarId: pillar.id },
      })
    ).id;
    functionId = (
      await db.technologyFunction.create({
        data: { name: `Synthetic function ${suffix}` },
      })
    ).id;
    otherFunctionId = (
      await db.technologyFunction.create({
        data: { name: `Other function ${suffix}` },
      })
    ).id;
    await page.setViewportSize({ width: 1280, height: 960 });
    await page.goto("/technology");
    await page.getByRole("button", { name: /Add technology$/ }).click();
    // The side panel; success toasts are also dialogs.
    const dialog = page.locator('[role="dialog"][data-slot="sheet-content"]');
    await dialog.getByLabel("Product name", { exact: true }).fill(title);
    await dialog.getByLabel("Vendor", { exact: true }).fill("Vendor A");
    await dialog
      .getByLabel("Description", { exact: true })
      .fill("Synthetic product description");
    await dialog
      .getByRole("combobox", { name: "Add functions", exact: true })
      .selectOption(functionId);
    await dialog.getByRole("radio", { name: /^Evaluating/ }).click();
    await dialog
      .getByRole("combobox", { name: "Responsible team", exact: true })
      .selectOption(teamId);
    await dialog
      .getByRole("button", { name: "Add technology", exact: true })
      .click();
    await expect(dialog).not.toBeVisible();
    const stored = await db.technology.findFirstOrThrow({
      where: { title },
      include: { functions: { select: { id: true } } },
    });
    id = stored.id;
    expect(stored).toMatchObject({
      lifecycle: "evaluating",
      vendor: "Vendor A",
      owningDepartmentId: teamId,
      state: "proposed",
    });
    expect(stored.functions.map((f) => f.id)).toEqual([functionId]);

    // Move it into use: adoption appears only for measured lifecycles.
    await page
      .getByRole("searchbox", { name: "Search technology" })
      .fill(suffix);
    const row = page.getByRole("row").filter({ hasText: title });
    await expect(row).toContainText("Evaluating");
    await row.click();
    await dialog.getByRole("radio", { name: /^Operational/ }).click();
    await dialog.getByLabel("Deployed percentage").fill("80");
    await dialog.getByLabel("Used percentage").fill("40");
    await dialog.getByLabel(/^Annual cost in/).fill("1200");
    await dialog.getByLabel("Management hours per month").fill("0");
    await dialog
      .getByRole("button", { name: "Save changes", exact: true })
      .click();
    await expect(dialog).not.toBeVisible();
    const updated = await db.technology.findUniqueOrThrow({ where: { id } });
    expect(updated).toMatchObject({
      lifecycle: "operational",
      state: "existing",
    });
    expect(Number(updated.coveragePercent)).toBe(80);
    expect(Number(updated.utilizationPercent)).toBe(40);
    expect(updated.adoptionUpdatedAt).not.toBeNull();
    expect(Number(updated.annualLicenseCost)).toBe(1200);
    expect(Number(updated.maintenanceHoursPerMonth)).toBe(0);
    await expect(row).toContainText("Operational");
    await expect(row).toContainText("80%");
    await page.screenshot({
      path: testInfo.outputPath("technology-1280.png"),
      fullPage: true,
      animations: "disabled",
    });

    // A function filter leaves only that function's group.
    await db.technology.update({
      where: { id },
      data: { functions: { connect: { id: otherFunctionId } } },
    });
    await page.reload();
    await page
      .getByRole("searchbox", { name: "Search technology" })
      .fill(suffix);
    const bands = page.locator(".tech-table tr.band");
    await expect(bands).toHaveCount(2);
    await page.getByRole("button", { name: /^Function ▾/ }).click();
    await page
      .getByRole("checkbox", {
        name: new RegExp(`Synthetic function ${suffix}`),
      })
      .check();
    await expect(bands).toHaveCount(1);
    await expect(bands).toContainText(`Synthetic function ${suffix}`);
    await expect(row).toHaveCount(1);
    await page.keyboard.press("Escape");

    // Filter by lifecycle and check the other views render it.
    await page.getByRole("button", { name: /^Operational: / }).click();
    await expect(row).toBeVisible();
    await page
      .getByRole("button", { name: "Function map", exact: true })
      .click();
    await expect(
      page.getByRole("row").filter({ hasText: `Synthetic function ${suffix}` }),
    ).toContainText(title);
    await page.getByRole("button", { name: "Adoption", exact: true }).click();
    await expect(page.getByText(title).first()).toBeVisible();
    expect(errors).toEqual([]);
  } finally {
    if (id) {
      await db.technology.delete({ where: { id } });
      await db.changeEvent.deleteMany({ where: { entityId: id } });
    }
    if (functionId)
      await db.technologyFunction.delete({ where: { id: functionId } });
    if (otherFunctionId)
      await db.technologyFunction.delete({ where: { id: otherFunctionId } });
    if (teamId)
      await db.organizationalFunction.delete({ where: { id: teamId } });
    await db.$disconnect();
  }
});

test("domain planning uses the shared product candidate editor and persists selection", async ({
  page,
  request,
}) => {
  page.setDefaultTimeout(12000);
  const db = database();
  const ids: string[] = [];
  try {
    const cap = await db.capability.findFirstOrThrow();
    const suffix = randomUUID();
    for (const kind of ["technology", "initiative"] as const) {
      const response = await request.post("/api/planning", {
        data: {
          kind,
          values: {
            ...newPlanningValues(kind, defaultMethodValues, "2026-12-05"),
            title: `Synthetic shared ${kind} ${suffix}`,
            capabilityIds: [cap.id],
            ...(kind === "initiative" ? { technologyIds: [ids[0]] } : {}),
          },
        },
      });
      expect(response.status()).toBe(201);
      ids.push((await response.json()).data.id);
    }
    await page.setViewportSize({ width: 1280, height: 960 });
    await page.goto(`/capabilities?topic=${cap.id}`);
    const panel = page.getByRole("dialog");
    await panel.getByRole("tab", { name: /^Initiatives/ }).click();
    await panel
      .getByRole("button", {
        name: `Details for Synthetic shared initiative ${suffix}`,
        exact: true,
      })
      .click();
    await panel
      .locator("summary", { hasText: "Technology and product candidates" })
      .click();
    await panel
      .getByLabel("Vendor / product name", { exact: true })
      .fill("Shared candidate");
    await panel
      .getByRole("button", { name: "Add option", exact: true })
      .click();
    await expect
      .poll(
        async () =>
          (await db.technology.findUniqueOrThrow({ where: { id: ids[0] } }))
            .productOptions,
      )
      .toMatchObject([{ name: "Shared candidate" }]);
    await panel
      .getByLabel("Shared candidate annual cost", { exact: true })
      .fill("120");
    await panel
      .getByRole("combobox", { name: "Selected product", exact: true })
      .selectOption("Shared candidate");
    await expect
      .poll(
        async () =>
          (await db.technology.findUniqueOrThrow({ where: { id: ids[0] } }))
            .selectedOption,
      )
      .toBe("Shared candidate");
    await page.reload();
    await panel.getByRole("tab", { name: /^Initiatives/ }).click();
    await panel
      .getByRole("button", {
        name: `Details for Synthetic shared initiative ${suffix}`,
        exact: true,
      })
      .click();
    await panel
      .locator("summary", { hasText: "Technology and product candidates" })
      .click();
    await expect(
      panel.getByLabel("Shared candidate annual cost", { exact: true }),
    ).toHaveValue("120");
    await expect(
      panel.getByRole("combobox", { name: "Selected product", exact: true }),
    ).toHaveValue("Shared candidate");
    await panel
      .getByLabel("Shared candidate product name", { exact: true })
      .fill("Renamed candidate");
    await panel
      .getByLabel("Shared candidate product name", { exact: true })
      .press("Tab");
    await expect
      .poll(
        async () =>
          (await db.technology.findUniqueOrThrow({ where: { id: ids[0] } }))
            .selectedOption,
      )
      .toBe("Renamed candidate");
  } finally {
    if (ids[1]) await db.initiative.delete({ where: { id: ids[1] } });
    if (ids[0]) await db.technology.delete({ where: { id: ids[0] } });
    await db.changeEvent.deleteMany({ where: { entityId: { in: ids } } });
    await db.$disconnect();
  }
});
