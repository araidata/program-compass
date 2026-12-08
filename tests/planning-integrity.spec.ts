import { test, expect } from "@playwright/test";
import { newPlanningValues } from "../src/lib/domain/planning-defaults";
import { defaultMethodValues } from "../src/lib/domain/methods";
import { database } from "../scripts/database";

test("capability-specific outcomes save through the native editor and survive reload without changing labor", async ({
  page,
  request,
}, info) => {
  test.setTimeout(180000);
  page.setDefaultTimeout(10000);
  const source = (await (await request.get("/api/planning")).json()).data;
  const caps = source.options.capabilities.slice(0, 2);
  const title = `Synthetic integrity ${Date.now()}`;
  const response = await request.post("/api/planning", {
    data: {
      kind: "initiative",
      values: {
        ...newPlanningValues("initiative", defaultMethodValues, "2027-01-01"),
        title,
        effortHours: 100,
        capabilityIds: caps.map((c: { id: string }) => c.id),
        expectedMaturity: 6,
      },
    },
  });
  expect(response.ok()).toBeTruthy();
  const saved = (await response.json()).data;
  const db = database();
  try {
    await page.setViewportSize({ width: 1280, height: 1000 });
    await page.goto(`/roadmap?search=${encodeURIComponent(title)}`);
    await page.getByRole("tab", { name: "List", exact: true }).click();
    await page.getByRole("button", { name: title, exact: true }).click();
    const dialog = page.getByRole("dialog");
    await dialog
      .getByLabel(`${caps[0].label} expected maturity`, { exact: true })
      .selectOption("3");
    await dialog
      .getByLabel(`${caps[0].label} outcome evidence`, { exact: true })
      .fill(
        "Defined procedures, accountable owners and repeatable acceptance evidence.",
      );
    await dialog
      .getByLabel(`${caps[1].label} expected maturity`, { exact: true })
      .selectOption("4");
    await dialog
      .getByLabel(`${caps[1].label} outcome evidence`, { exact: true })
      .fill(
        "Measured effectiveness and recurring operating review with approved evidence.",
      );
    await dialog
      .getByRole("button", { name: "Save changes", exact: true })
      .click();
    await expect(dialog).toHaveCount(0);
    await page.reload();
    await page.getByRole("button", { name: title, exact: true }).click();
    await expect(
      dialog.getByLabel(`${caps[0].label} expected maturity`, { exact: true }),
    ).toHaveValue("3");
    await expect(
      dialog.getByLabel(`${caps[1].label} expected maturity`, { exact: true }),
    ).toHaveValue("4");
    await page.screenshot({
      path: info.outputPath("capability-outcomes-1280.png"),
      fullPage: false,
    });
    const record = await db.initiative.findUniqueOrThrow({
      where: { id: saved.id },
      include: { capabilities: true },
    });
    expect(Number(record.effortHours)).toBe(100);
    expect(record.expectedMaturity).toBe(6);
    expect(record.capabilities.map((c) => c.expectedMaturity).sort()).toEqual([
      3, 4,
    ]);
    // An ordinary native save retains distinct outcome mappings.
    const latest = (
      await (await request.get("/api/planning")).json()
    ).data.rows.find((r: { id: string }) => r.id === saved.id);
    const patch = await request.patch(`/api/planning/${saved.id}`, {
      data: {
        kind: "initiative",
        revision: latest.revision,
        values: {
          ...latest.values,
          outcomes:
            "Changed delivery narrative; same implementation and maturity mappings",
        },
      },
    });
    expect(patch.ok()).toBeTruthy();
    const again = await db.initiativeCapability.findMany({
      where: { initiativeId: saved.id },
    });
    expect(again.map((c) => c.expectedMaturity).sort()).toEqual([3, 4]);
  } finally {
    await db.initiativeCapability.deleteMany({
      where: { initiativeId: saved.id },
    });
    await db.initiative.delete({ where: { id: saved.id } });
    await db.$disconnect();
  }
});
