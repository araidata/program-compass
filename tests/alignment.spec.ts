import { expect, test } from "@playwright/test";
import { database } from "../scripts/database";
import { randomUUID } from "node:crypto";
import { authenticationDisabled } from "../src/lib/auth-mode";
import { loginPage, signIn } from "./helpers";
import { readFileSync } from "node:fs";

test("framework hierarchy bands and complete CJIS policy text remain visible through filters", async ({
  page,
  request,
}, testInfo) => {
  if (!authenticationDisabled) {
    await loginPage(page);
    await signIn(request);
  }
  const data = (await (await request.get("/api/alignment")).json()).data;
  const cjis = data.frameworks.find((f: { key: string }) => f.key === "cjis");
  const pinned = JSON.parse(
    readFileSync("data/references/cjis-6.0.json", "utf8"),
  );
  for (const reference of pinned.requirements) {
    const saved = data.requirements.find(
      (r: { frameworkId: string; identifier: string }) =>
        r.frameworkId === cjis.id && r.identifier === reference.identifier,
    );
    expect(saved?.description, reference.identifier).toBe(
      reference.description,
    );
  }
  await page.setViewportSize({ width: 1280, height: 1000 });
  await page.goto("/compliance");
  await expect(page.locator(".framework-heading h2")).toContainText("NIST");
  expect(await page.locator(".framework-section-row").count()).toBeGreaterThan(
    1,
  );
  await page
    .getByRole("combobox", { name: "Framework", exact: true })
    .selectOption(cjis.id);
  await expect(page.locator(".framework-heading h2")).toContainText("CJIS");
  expect(await page.locator(".framework-section-row").count()).toBeGreaterThan(
    1,
  );
  await page.getByLabel("Search", { exact: true }).fill("AC-2");
  const reference = pinned.requirements.find(
    (r: { identifier: string }) => r.identifier === "AC-2",
  );
  const row = page.locator("tr").filter({
    has: page.getByRole("button", {
      name: `AC-2 · ${reference.title}`,
      exact: true,
    }),
  });
  await expect(row.locator(".requirement-policy-text")).toHaveText(
    reference.description,
  );
  expect(
    await row.locator(".requirement-policy-text").evaluate((element) => {
      const style = getComputedStyle(element);
      return (
        style.webkitLineClamp === "none" &&
        style.maxHeight === "none" &&
        element.scrollHeight <= element.clientHeight + 1
      );
    }),
  ).toBe(true);
  await expect(page.locator(".framework-section-row").first()).toContainText(
    /Access Control/i,
  );
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  ).toBe(true);
  await page.screenshot({
    path: testInfo.outputPath("cjis-structure-1280.png"),
  });
  await row
    .locator(".requirement-policy-text")
    .evaluate((element) => element.scrollIntoView({ block: "start" }));
  await page.evaluate(() => window.scrollBy(0, -80));
  await page.screenshot({
    path: testInfo.outputPath("cjis-full-text-1280.png"),
  });
  await row.getByRole("button").focus();
  await page.keyboard.press("Enter");
  const dialog = page.getByRole("dialog");
  await expect(
    dialog.locator("details").filter({
      has: page.getByText("Official requirement text and provenance", {
        exact: true,
      }),
    }),
  ).toHaveAttribute("open", "");
  await expect(
    dialog.getByText(reference.description, { exact: true }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Close", exact: true }).click();
  await page.setViewportSize({ width: 1440, height: 1000 });
  await page.getByLabel("Search", { exact: true }).fill("");
  await page
    .getByRole("combobox", { name: "Hierarchy", exact: true })
    .selectOption("cjis@6.0:5.1");
  await expect(page.locator(".framework-section-row")).toHaveCount(1);
  await expect(page.locator(".framework-section-row")).toContainText(
    "Information Exchange Agreements",
  );
  await page.screenshot({ path: testInfo.outputPath("cjis-policy-1440.png") });
});
test("framework observations, reviewed mappings and captured analytical denominators remain independent", async ({
  page,
  request,
}) => {
  test.setTimeout(120_000);
  if (!authenticationDisabled) {
    await loginPage(page);
    await signIn(request);
  }
  const client = database();
  const run = randomUUID();
  const cap = await client.capability.findUniqueOrThrow({
    where: { code: "GV.01" },
  });
  const originals = await client.frameworkRequirement.findMany({
    where: { id: { in: ["nist-csf@2.0:GV.OC-01", "cjis@6.0:AC-1"] } },
    include: { assessment: true, mappings: true },
  });
  expect(originals).toHaveLength(2);
  const originalHistory = await client.changeEvent.findMany({
    where: {
      entityType: "RequirementAssessment",
      entityId: { in: originals.map((r) => r.id) },
    },
    select: { id: true },
  });
  let cycleId: string | undefined;
  try {
    const initial = (await (await request.get("/api/alignment")).json()).data;
    for (const ref of originals) {
      const row = initial.requirements.find(
        (r: { id: string }) => r.id === ref.id,
      );
      const values = {
        ...row.values,
        applicability: "applicable",
        implementation: "in-progress",
        currentLevel: 1,
        targetLevel: 4,
        notes: `Synthetic assessment ${run}`,
        capabilityIds: [cap.id],
        mappingRationale: "Synthetic reviewed strategic mapping",
        reviewed: true,
      };
      const saved = await request.patch(
        `/api/alignment/${encodeURIComponent(ref.id)}`,
        { data: { kind: "assessment", revision: row.revision, values } },
      );
      expect(saved.status(), await saved.text()).toBe(200);
      expect(
        (
          await request.patch(`/api/alignment/${encodeURIComponent(ref.id)}`, {
            data: { kind: "assessment", revision: row.revision, values },
          })
        ).status(),
      ).toBe(409);
    }
    expect(
      (await client.capability.findUniqueOrThrow({ where: { id: cap.id } }))
        .currentLevel,
    ).toBe(cap.currentLevel);
    const captured = await request.post("/api/cycles", {
      data: {
        name: `Synthetic framework cycle ${run}`,
        notes: "Independent alignment capture",
      },
    });
    expect(captured.status(), await captured.text()).toBe(201);
    cycleId = (await captured.json()).data.id;
    const live = (
      await (await request.get("/api/alignment")).json()
    ).data.requirements.find(
      (r: { id: string }) => r.id === "nist-csf@2.0:GV.OC-01",
    );
    expect(
      (
        await request.patch(`/api/alignment/${encodeURIComponent(live.id)}`, {
          data: {
            kind: "assessment",
            revision: live.revision,
            values: {
              ...live.values,
              currentLevel: 4,
              capabilityIds: [],
              reviewed: false,
            },
          },
        })
      ).status(),
    ).toBe(200);
    await page.goto(`/compliance?cycle=${cycleId}&search=GV.OC-01`);
    await expect(
      page.getByRole("button", { name: /GV.OC-01 ·/ }),
    ).toBeEnabled();
    await page.getByRole("button", { name: /GV.OC-01 ·/ }).click();
    await expect(
      page.getByLabel("Requirement-specific current maturity", { exact: true }),
    ).toHaveValue("1");
    await expect(
      page.getByLabel("Requirement-specific current maturity", { exact: true }),
    ).toBeDisabled();
    await expect(
      page.getByLabel("Observations and assessment notes"),
    ).toHaveValue(`Synthetic assessment ${run}`);
    await page.getByRole("button", { name: "Close" }).click();
    await page.goto("/compliance?search=GV.OC-01");
    await page.getByRole("button", { name: /GV.OC-01 ·/ }).click();
    await expect(
      page.getByLabel("Requirement-specific current maturity", { exact: true }),
    ).toHaveValue("4");
  } finally {
    if (cycleId) await client.planningCycle.delete({ where: { id: cycleId } });
    for (const r of originals) {
      await client.capabilityRequirementMapping.deleteMany({
        where: { requirementId: r.id },
      });
      if (r.mappings.length)
        await client.capabilityRequirementMapping.createMany({
          data: r.mappings,
        });
      await client.requirementAssessment.deleteMany({
        where: { requirementId: r.id },
      });
      if (r.assessment)
        await client.requirementAssessment.create({ data: r.assessment });
    }
    await client.changeEvent.deleteMany({
      where: {
        OR: [
          {
            entityType: "RequirementAssessment",
            entityId: { in: originals.map((r) => r.id) },
            id: { notIn: originalHistory.map((e) => e.id) },
          },
          ...(cycleId ? [{ entityId: cycleId }] : []),
        ],
      },
    });
    await client.$disconnect();
  }
});
