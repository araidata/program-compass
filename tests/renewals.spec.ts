import { expect, test } from "@playwright/test";
import { execFileSync } from "node:child_process";
import { randomUUID } from "node:crypto";
import { mkdirSync, writeFileSync } from "node:fs";
import { database } from "../scripts/database";
import { authenticationDisabled } from "../src/lib/auth-mode";
import { loginPage, signIn } from "./helpers";
import type { RenewalsData } from "../src/lib/domain/renewals";

test("renewal register preserves editing, preferences, historical cycles, financial identity and captures", async ({
  page,
  request,
}, testInfo) => {
  test.setTimeout(180000);
  if (!authenticationDisabled) {
    await loginPage(page);
    await signIn(request);
  }
  await page.setViewportSize({ width: 1440, height: 1000 });
  console.log("Renewals desktop: creating isolated fixtures");
  const db = database(),
    run = randomUUID();
  const tech = await db.technology.create({
    data: {
      title: "Email security platform",
      vendor: "Synthetic Vendor",
      category: "Test",
      description: "Isolated synthetic technology",
      source: "Synthetic test",
      alternatives: "",
      state: "existing",
      annualLicenseCost: 1200,
      annualOperatingCost: 600,
    },
  });
  const position = await db.position.create({
    data: { title: "Security Operations Manager", fte: 1, status: "vacant" },
  });
  const pillar = await db.pillar.findFirstOrThrow();
  const team = await db.organizationalFunction.create({
    data: { name: "Security Operations", pillarId: pillar.id },
  });
  const created: string[] = [];
  let captureId = "";
  async function load() {
    const r = await request.get("/api/renewals");
    expect(r.status()).toBe(200);
    return (await r.json()).data as RenewalsData;
  }
  try {
    console.log("Renewals desktop: opening register");
    page.on("pageerror", (e) => console.log("PAGE ERROR", e.message));
    await page.goto("/renewals");
    await expect(
      page.getByRole("heading", {
        name: "Maintenance & Renewals",
        exact: true,
      }),
    ).toBeVisible();
    await page
      .getByRole("button", { name: "Add Renewal", exact: true })
      .click();
    const dialog = page.getByRole("dialog");
    await dialog
      .getByRole("combobox", { name: "Technology", exact: true })
      .selectOption(tech.id);
    await dialog
      .getByRole("combobox", { name: "Coverage", exact: true })
      .selectOption("resource-license");
    await dialog.getByLabel("Vendor", { exact: true }).fill("Synthetic Vendor");
    const product = "Email security licensing";
    await dialog.getByLabel("Product", { exact: true }).fill(product);
    await dialog
      .getByRole("combobox", { name: "Department", exact: true })
      .selectOption("it-security");
    await dialog
      .getByRole("combobox", { name: "Owner", exact: true })
      .selectOption(position.id);
    for (const [label, value] of [
      ["Fiscal period start", "2027-07-01"],
      ["Fiscal period end", "2028-06-30"],
      ["Fiscal year label", "FY2028"],
      ["Service start", "2027-07-01"],
      ["Service end", "2028-06-30"],
      ["Renewal Date", "2027-07-01"],
      ["Current Annual Cost", "1200.00"],
      ["Estimated Renewal Amount", "1500.00"],
      ["Quoted renewal cost", "1400.00"],
      ["Quote valid until", "2028-01-01"],
      ["Co-Op Agreement", "Synthetic Co-op"],
    ])
      await dialog.getByLabel(label, { exact: true }).fill(value);
    const saved = page.waitForResponse(
      (r) =>
        r.url().endsWith("/api/renewals") && r.request().method() === "POST",
    );
    await dialog
      .getByRole("button", { name: "Add Renewal", exact: true })
      .click();
    console.log("Renewals desktop: submitted create");
    const response = await saved;
    expect(response.status(), await response.text()).toBe(201);
    const id = (await response.json()).data.id;
    created.push(id);
    await expect(dialog).toBeHidden();
    await expect(
      page.getByRole("heading", { name: product, exact: true }),
    ).toBeVisible();
    console.log("Renewals desktop: created; testing editing");
    await page.reload();
    await page.getByRole("row").filter({ hasText: product }).click();
    await page.getByRole("button", { name: "Edit", exact: true }).click();
    await page
      .getByLabel("Estimated Renewal Amount", { exact: true })
      .fill("1550.00");
    await page.getByRole("button", { name: "Cancel", exact: true }).click();
    expect((await load()).cycles.find((c) => c.id === id)?.estimatedCost).toBe(
      "1500.00",
    );
    await page.getByRole("button", { name: "Edit", exact: true }).click();
    await page
      .getByLabel("Estimated Renewal Amount", { exact: true })
      .fill("1550.00");
    await page
      .getByLabel("Confirmed renewal cost", { exact: true })
      .fill("0.00");
    await page
      .getByRole("button", { name: "Save Changes", exact: true })
      .click();
    await expect(page.getByRole("main").getByRole("alert")).toBeVisible();
    await expect(
      page.getByLabel("Estimated Renewal Amount", { exact: true }),
    ).toHaveValue("1550.00");
    await page.getByLabel("Confirmed renewal cost", { exact: true }).fill("");
    await page
      .getByRole("button", { name: "Save Changes", exact: true })
      .click();
    await expect(
      page.getByRole("button", { name: "Edit", exact: true }),
    ).toBeVisible();
    await page
      .getByRole("combobox", { name: "Table view preset" })
      .selectOption("financial");
    expect(await page.locator("thead th").allTextContents()).toEqual([
      "Vendor",
      "Product",
      "Renewal Date",
      "Renewal Status",
      "Current Annual Cost",
      "Renewal Amount",
      "Increase / Decrease",
      "Owner",
    ]);
    await page.getByRole("button", { name: "Columns", exact: true }).click();
    await page
      .getByRole("checkbox", { name: "Show Owner", exact: true })
      .uncheck();
    await page
      .getByRole("slider", { name: "Vendor width", exact: true })
      .fill("210");
    await page.getByRole("button", { name: "Columns", exact: true }).click();
    await page.reload();
    await expect(
      page.getByRole("columnheader", { name: "Owner", exact: true }),
    ).toHaveCount(0);
    expect(
      await page
        .getByRole("columnheader", { name: "Vendor", exact: true })
        .evaluate((e) => Math.round(e.getBoundingClientRect().width)),
    ).toBe(210);
    await page.getByRole("button", { name: /^Filters/ }).click();
    await page
      .getByRole("combobox", { name: "Owner", exact: true })
      .selectOption(position.id);
    await page.getByRole("button", { name: /^Filters/ }).click();
    await page
      .getByLabel("Search maintenance renewals")
      .fill("no matching renewal");
    await page.getByRole("button", { name: "Search", exact: true }).click();
    await expect(
      page.getByRole("row").filter({ hasText: product }),
    ).toHaveCount(0);
    await page.getByLabel("Search maintenance renewals").fill("Email security");
    await page.getByRole("button", { name: "Search", exact: true }).click();
    await expect(
      page.getByRole("row").filter({ hasText: product }),
    ).toBeVisible();
    await page.getByRole("button", { name: /^Filters/ }).click();
    await page
      .getByRole("combobox", { name: "Department", exact: true })
      .selectOption("it-security");
    await page.getByRole("button", { name: /^Filters/ }).click();
    await page
      .getByRole("combobox", { name: "Fiscal year filter" })
      .selectOption("2027-07-01");
    await expect(
      page.getByRole("row").filter({ hasText: product }),
    ).toBeVisible();
    await page
      .getByRole("combobox", { name: "Renewal date window" })
      .selectOption("30");
    await expect(
      page.getByRole("row").filter({ hasText: product }),
    ).toHaveCount(0);
    await page
      .getByRole("combobox", { name: "Renewal date window" })
      .selectOption("all");
    await page.getByRole("row").filter({ hasText: product }).click();
    await page.getByRole("tab", { name: /Comments/ }).click();
    await page
      .getByLabel("Add Comment", { exact: true })
      .fill("Synthetic renewal update");
    await page
      .getByRole("button", { name: "Add Comment", exact: true })
      .click();
    await expect(
      page.getByText("Synthetic renewal update", { exact: true }).last(),
    ).toBeVisible();
    await page
      .getByRole("button", { name: "Manage products", exact: true })
      .click();
    const productForm = page.locator("form").filter({
      has: page.getByRole("button", { name: "Add product", exact: true }),
    });
    await productForm
      .getByRole("combobox", { name: "Technology", exact: true })
      .selectOption(tech.id);
    await productForm
      .getByLabel("Product / component", { exact: true })
      .fill("Support module");
    await productForm.getByLabel("Current qty", { exact: true }).fill("10");
    await productForm.getByLabel("Renewal qty", { exact: true }).fill("12");
    await productForm
      .getByRole("button", { name: "Add product", exact: true })
      .click();
    await expect(
      page.getByLabel("Product / component", { exact: true }).first(),
    ).toHaveValue("Support module");
    await page.getByRole("button", { name: "Done", exact: true }).click();
    await page.getByRole("tab", { name: "Financial", exact: true }).click();
    await expect(page.getByText(/Fiscal-year exposure/)).toBeVisible();
    console.log("Renewals desktop: testing captures");
    await page.screenshot({
      path: testInfo.outputPath("renewals-financial-1440.png"),
      fullPage: true,
    });
    await page.getByRole("button", { name: "Edit", exact: true }).click();
    await page.evaluate(() => window.scrollTo(0, 0));
    await page.screenshot({
      path: testInfo.outputPath("renewals-editor-1440.png"),
      fullPage: true,
    });
    await page.setViewportSize({ width: 1280, height: 1000 });
    const editorBounds = await page
      .locator("main form")
      .filter({
        has: page.getByLabel("Estimated Renewal Amount", { exact: true }),
      })
      .locator("label select,label input,label textarea")
      .evaluateAll((controls) =>
        controls.every(
          (control) =>
            control.getBoundingClientRect().right <=
            control.closest("label")!.getBoundingClientRect().right + 1,
        ),
      );
    expect(editorBounds).toBe(true);
    await page.evaluate(() => window.scrollTo(0, 0));
    await page.screenshot({
      path: testInfo.outputPath("renewals-editor-1280.png"),
      fullPage: true,
    });
    await page.setViewportSize({ width: 1440, height: 1000 });

    await page.getByRole("button", { name: "Cancel", exact: true }).click();
    const capture = await request.post("/api/cycles", {
      data: {
        name: `Renewal capture ${run}`,
        notes: "Synthetic isolated capture",
      },
    });
    expect(capture.status(), await capture.text()).toBe(201);
    captureId = (await capture.json()).data.id;
    const frozen = await db.planningCycle.findUniqueOrThrow({
      where: { id: captureId },
    });
    const frozenJSON = JSON.stringify(frozen.dataset);
    expect(frozenJSON).toContain("renewals-v1-monthly");
    expect(frozenJSON).toContain("resolved");
    const before = (await load()).cycles.find((c) => c.id === id)!;
    const obligation = (await load()).obligations.find(
      (o) => o.id === before.obligationId,
    )!;
    const {
      id: _id,
      revision: _r,
      createdAt: _at,
      obligationId: _o,
      priorCycleId: _prior,
      ...values
    } = before;
    void _id;
    void _r;
    void _at;
    void _o;
    void _prior;
    const conflict = await request.post("/api/renewals", {
      data: {
        id,
        revision: "stale",
        obligationId: obligation.id,
        priorCycleId: null,
        obligation: {
          technologyId: obligation.technologyId,
          coverage: obligation.coverage,
          currency: obligation.currency,
        },
        values,
      },
    });
    expect(conflict.status()).toBe(409);
    const overlap = await request.post("/api/renewals", {
      data: {
        id: null,
        obligationId: null,
        priorCycleId: null,
        obligation: {
          technologyId: tech.id,
          coverage: "resource-recurring",
          currency: "USD",
        },
        values,
      },
    });
    expect(overlap.status()).toBe(400);
    await page
      .getByRole("button", { name: "New renewal cycle", exact: true })
      .click();
    await page
      .getByLabel("Estimated Renewal Amount", { exact: true })
      .fill("1600.00");
    const nextSaved = page.waitForResponse(
      (r) =>
        r.url().endsWith("/api/renewals") && r.request().method() === "POST",
    );
    await page
      .locator("form")
      .filter({
        has: page.getByLabel("Estimated Renewal Amount", { exact: true }),
      })
      .getByRole("button", { name: "Add Renewal", exact: true })
      .click();
    const next = await nextSaved;
    expect(next.status(), await next.text()).toBe(201);
    const nextId = (await next.json()).data.id;
    created.push(nextId);
    const loaded = await load();
    expect(loaded.cycles.find((c) => c.id === nextId)?.currentAnnualCost).toBe(
      "1200.00",
    );
    expect(loaded.cycles.find((c) => c.id === id)?.quotedCost).toBe("1400.00");
    expect(
      loaded.products?.find((p) => p.cycleId === nextId)?.currentQuantity,
    ).toBe("10.0000");
    const historical = await request.post("/api/renewals", {
      data: {
        id,
        revision: before.revision,
        obligationId: obligation.id,
        priorCycleId: null,
        obligation: {
          technologyId: tech.id,
          coverage: obligation.coverage,
          currency: "USD",
        },
        values: { ...values, estimatedCost: "9000.00" },
      },
    });
    expect(historical.status()).toBe(409);
    expect(
      JSON.stringify(
        (await db.planningCycle.findUniqueOrThrow({ where: { id: captureId } }))
          .dataset,
      ),
    ).toBe(frozenJSON);
    await page.goto(`/renewals?renewal=${id}&cycle=${captureId}`);
    await expect(
      page.getByRole("button", { name: "Edit", exact: true }),
    ).toHaveCount(0);
    await expect(
      page.getByRole("button", { name: "Add Renewal", exact: true }),
    ).toBeDisabled();
    await page.goto(`/renewals?renewal=${id}`);
    await page
      .getByRole("combobox", { name: "Table view preset" })
      .selectOption("standard");
    const standalone = await request.post("/api/renewals", {
      data: {
        id: null,
        obligationId: null,
        priorCycleId: null,
        obligation: {
          technologyId: null,
          coverage: "additional",
          currency: "USD",
        },
        values: {
          ...values,
          productOrService: "Managed security support",
          vendor: "Synthetic Services",
          currentAnnualCost: "200.00",
          estimatedCost: "250.00",
          quotedCost: null,
          quoteReference: "",
          quoteValidUntil: null,
        },
      },
    });
    expect(standalone.status(), await standalone.text()).toBe(201);
    const standaloneId = (await standalone.json()).data.id;
    const standaloneData = await load();
    expect(
      standaloneData.obligations.find(
        (o) =>
          o.id ===
          standaloneData.cycles.find((c) => c.id === standaloneId)
            ?.obligationId,
      )?.technologyId,
    ).toBeNull();
    const restored = execFileSync(
      process.execPath,
      [
        "--conditions=react-server",
        "--import",
        "tsx",
        "tests/relational-restore.mts",
      ],
      { env: process.env, encoding: "utf8", timeout: 120000 },
    );
    mkdirSync("outputs/phase4", { recursive: true });
    writeFileSync("outputs/phase4/restore.log", restored);
    console.log(
      "Renewals desktop: relational restore passed with renewal cycles, comments and product scope",
    );
    const persisted = await load();
    mkdirSync("outputs/phase4", { recursive: true });
    writeFileSync(
      "outputs/phase4/renewals-fixture.json",
      JSON.stringify(persisted, null, 2),
    );
    writeFileSync(
      "outputs/phase4/native-row-metrics.json",
      JSON.stringify(
        await page.locator("tbody tr").evaluateAll((rows) =>
          rows.map((r) => ({
            height: r.getBoundingClientRect().height,
            cells: Array.from(r.querySelectorAll("td")).map((c) => ({
              text: c.textContent,
              padding: getComputedStyle(c).padding,
              font: getComputedStyle(c).fontSize,
            })),
          })),
        ),
        null,
        2,
      ),
    );
    await page.screenshot({
      path: testInfo.outputPath("renewals-1440.png"),
      fullPage: true,
    });
    await page.setViewportSize({ width: 1280, height: 1000 });
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    ).toBe(true);
    await page.screenshot({
      path: testInfo.outputPath("renewals-1280.png"),
      fullPage: true,
    });
    await page.setViewportSize({ width: 1440, height: 1000 });
    await page
      .context()
      .addCookies([
        { name: "pc-theme", value: "dark", url: "http://127.0.0.1:3100" },
      ]);
    await page.goto(`/renewals?renewal=${id}`);
    await page.screenshot({
      path: testInfo.outputPath("renewals-dark-1440.png"),
      fullPage: true,
    });
    await page.getByRole("tab", { name: "Overview", exact: true }).focus();
    await page.keyboard.press("ArrowRight");
    await expect(
      page.getByRole("tab", { name: "Financial", exact: true }),
    ).toHaveAttribute("aria-selected", "true");
    await page
      .getByRole("combobox", { name: "Table density" })
      .selectOption("comfortable");
    await page.reload();
    await expect(
      page.getByRole("combobox", { name: "Table density" }),
    ).toHaveValue("comfortable");
  } finally {
    console.log("Renewals desktop: cleaning isolated fixtures");
    if (captureId) {
      await db.capabilitySnapshot.deleteMany({ where: { cycleId: captureId } });
      await db.planningCycle.delete({ where: { id: captureId } });
    }
    const cycles = await db.renewalCycle.findMany({
      where: { ownerId: position.id },
    });
    const ids = cycles.map((c) => c.id),
      obligations = [...new Set(cycles.map((c) => c.obligationId))];
    await db.renewalProduct.deleteMany({ where: { cycleId: { in: ids } } });
    await db.renewalComment.deleteMany({ where: { cycleId: { in: ids } } });
    await db.renewalCycle.updateMany({
      where: { id: { in: ids } },
      data: { priorCycleId: null },
    });
    await db.renewalCycle.deleteMany({ where: { id: { in: ids } } });
    await db.renewalObligation.deleteMany({
      where: { id: { in: obligations } },
    });
    await db.changeEvent.deleteMany({
      where: { entityId: { in: [...ids, ...obligations, captureId] } },
    });
    await db.technology.delete({ where: { id: tech.id } });
    await db.position.delete({ where: { id: position.id } });
    await db.organizationalFunction.delete({ where: { id: team.id } });
    await db.$disconnect();
  }
});
