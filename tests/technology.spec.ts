import { expect, test } from "@playwright/test";
import { randomUUID } from "node:crypto";
import { database } from "../scripts/database";
import { navigation } from "../src/lib/navigation";
import { newPlanningValues } from "../src/lib/domain/planning-defaults";
import { defaultMethodValues } from "../src/lib/domain/methods";

test("technology needs, product choices, departments and ongoing effort persist independently", async ({
  page,
  request,
}, testInfo) => {
  test.setTimeout(180000);
  page.setDefaultTimeout(12000);
  const db = database();
  const suffix = randomUUID();
  const title = `Synthetic endpoint need ${suffix}`;
  const teamIds: string[] = [];
  let id = "";
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  try {
    const pillar = await db.pillar.findFirstOrThrow();
    for (const name of ["Technology owner", "Technology payer"])
      teamIds.push(
        (
          await db.organizationalFunction.create({
            data: { name: `${name} ${suffix}`, pillarId: pillar.id },
          })
        ).id,
      );
    const capability = await db.capability.findFirstOrThrow();
    await page.setViewportSize({ width: 1280, height: 960 });
    await page.goto("/technology");
    await page
      .getByRole("button", { name: "Add technology", exact: true })
      .click();
    const dialog = page.getByRole("dialog");
    await dialog.getByLabel("Technology need or product name").fill(title);
    await dialog
      .getByLabel("Technology / capability type")
      .fill("Endpoint detection");
    await dialog
      .getByRole("combobox", { name: /^Record type/ })
      .selectOption("need");
    await dialog
      .getByRole("combobox", { name: /^Procurement status/ })
      .selectOption("evaluating");
    await dialog
      .getByRole("combobox", { name: /^Deployment state/ })
      .selectOption("planned");
    await dialog
      .getByRole("combobox", { name: /^Owning department/ })
      .selectOption(teamIds[0]);
    await dialog
      .getByRole("combobox", { name: /^Paying department/ })
      .selectOption(teamIds[1]);
    await dialog.getByLabel("Ongoing maintenance (hours / month)").fill("12.5");
    await dialog
      .getByLabel("Annual licensing cost", { exact: true })
      .fill("100");
    await dialog
      .getByLabel("Annual operating cost", { exact: true })
      .fill("50");
    await dialog
      .getByLabel("Vendor / product name", { exact: true })
      .fill("Candidate A");
    await dialog
      .getByRole("button", { name: "Add option", exact: true })
      .click();
    await dialog
      .getByLabel("Candidate A annual cost", { exact: true })
      .fill("70.25");
    await dialog
      .getByLabel("Candidate A one-time cost", { exact: true })
      .fill("200");
    await dialog
      .getByLabel("Vendor / product name", { exact: true })
      .fill("Candidate B");
    await dialog
      .getByRole("button", { name: "Add option", exact: true })
      .click();
    await dialog
      .getByLabel("Candidate B annual cost", { exact: true })
      .fill("9000");
    await dialog
      .getByRole("combobox", { name: /^Selected product/ })
      .selectOption("Candidate A");
    await dialog.getByRole("button", { name: "Create", exact: true }).click();
    await expect(dialog).not.toBeVisible();
    const stored = await db.technology.findFirstOrThrow({ where: { title } });
    id = stored.id;
    expect(stored).toMatchObject({
      recordType: "need",
      procurementStatus: "evaluating",
      deploymentState: "planned",
      owningDepartmentId: teamIds[0],
      payingDepartmentId: teamIds[1],
      selectedOption: "Candidate A",
    });
    expect(Number(stored.maintenanceHoursPerMonth)).toBe(12.5);
    await db.technology.update({
      where: { id },
      data: { capabilities: { connect: { id: capability.id } } },
    });
    await page.reload();
    const row = page
      .getByRole("row")
      .filter({ has: page.getByRole("button", { name: title, exact: true }) });
    await expect(row).toContainText("70.25 USD");
    await expect(row).toContainText("12.5 h / month");
    await expect(row).toContainText("150 h / year");
    await expect(row).toContainText("Technology owner");
    await expect(row).toContainText("Technology payer");
    await page.screenshot({
      path: testInfo.outputPath("technology-1280.png"),
      fullPage: true,
      animations: "disabled",
    });
    await row.getByRole("button", { name: title, exact: true }).click();
    await expect(
      dialog.getByRole("combobox", { name: /^Owning department/ }),
    ).toHaveValue(teamIds[0]);
    await dialog
      .getByRole("combobox", { name: /^Record type/ })
      .selectOption("product");
    await dialog.getByLabel("Vendor", { exact: true }).fill("Vendor A");
    await dialog
      .getByRole("combobox", { name: /^Procurement status/ })
      .selectOption("purchased");
    await dialog
      .getByRole("combobox", { name: /^Portfolio state/ })
      .selectOption("existing");
    await dialog.getByLabel("Ongoing maintenance (hours / month)").fill("0");
    await dialog
      .getByRole("combobox", { name: /^Selected product/ })
      .selectOption("Candidate B");
    await dialog
      .getByRole("button", { name: "Remove Candidate B", exact: true })
      .click();
    await expect(
      dialog.getByRole("combobox", { name: /^Selected product/ }),
    ).toHaveValue("");
    await dialog
      .getByRole("button", { name: "Save changes", exact: true })
      .click();
    await expect(dialog).not.toBeVisible();
    await page.reload();
    await expect(row).toContainText("Purchased");
    await expect(row).toContainText("Planned");
    await expect(row).toContainText("150.00 USD");
    await expect(row).toContainText("0 h / month");
    await expect(row).toContainText("Specific product");
    await expect(page.getByText("1 candidate", { exact: false })).toBeVisible();
    const saved = (
      await (await request.get("/api/planning")).json()
    ).data.rows.find((r: { id: string }) => r.id === id);
    const invalid = await request.patch(`/api/planning/${id}`, {
      data: {
        kind: "technology",
        revision: saved.revision,
        values: { ...saved.values, payingDepartmentId: "missing" },
      },
    });
    expect(invalid.status()).toBe(400);
    await page.evaluate(() =>
      document.documentElement.setAttribute("data-theme", "dark"),
    );
    await page.screenshot({
      path: testInfo.outputPath("technology-dark-1280.png"),
      fullPage: true,
      animations: "disabled",
    });
    await page.setViewportSize({ width: 1440, height: 1000 });
    await page.evaluate(() =>
      document.documentElement.setAttribute("data-theme", "light"),
    );
    await page.screenshot({
      path: testInfo.outputPath("technology-1440.png"),
      fullPage: true,
      animations: "disabled",
    });
    for (const item of navigation) {
      expect((await page.goto(item.href))?.status(), item.href).toBe(200);
      await expect(
        page
          .getByRole("navigation", { name: "Main navigation" })
          .getByRole("link", { name: item.title, exact: true }),
      ).toHaveAttribute("aria-current", "page");
      expect(
        await page.evaluate(
          () => document.documentElement.scrollWidth <= innerWidth,
        ),
        item.href,
      ).toBe(true);
    }
    expect(errors).toEqual([]);
  } finally {
    if (id) {
      await db.technology.delete({ where: { id } });
      await db.changeEvent.deleteMany({ where: { entityId: id } });
    }
    await db.organizationalFunction.deleteMany({
      where: { id: { in: teamIds } },
    });
    await db.$disconnect();
  }
});

test("capability planning uses the shared product candidate editor and persists selection", async ({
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
    await panel.getByRole("tab", { name: /^Improvements/ }).click();
    await panel
      .getByRole("button", {
        name: `Details for Synthetic shared initiative ${suffix}`,
        exact: true,
      })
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
    await panel.getByRole("tab", { name: /^Improvements/ }).click();
    await panel
      .getByRole("button", {
        name: `Details for Synthetic shared initiative ${suffix}`,
        exact: true,
      })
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
