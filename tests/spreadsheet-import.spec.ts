import { expect, test, type APIRequestContext } from "@playwright/test";
import ExcelJS from "exceljs";
import { createHash, randomUUID } from "node:crypto";
import { readFile } from "node:fs/promises";
import { database } from "../scripts/database";
import {
  workbookSheets,
  type WorkbookKind,
} from "../src/lib/domain/spreadsheet-contract";
import { technologyCost } from "../src/lib/domain/improvements";
import type { PlanningData } from "../src/lib/domain/planning";

async function template(
  request: APIRequestContext,
  kind: WorkbookKind,
  existing = false,
) {
  const response = await request.get(
    `/api/data-exchange/spreadsheets?kind=${kind}&mode=${existing ? "existing" : "template"}`,
  );
  expect(response.status()).toBe(200);
  const workbook = new ExcelJS.Workbook();
  await workbook.xlsx.load(
    (await response.body()) as unknown as ExcelJS.Buffer,
  );
  return workbook;
}
function add(
  workbook: ExcelJS.Workbook,
  kind: WorkbookKind,
  name: string,
  data: Record<string, ExcelJS.CellValue>,
  at = 6,
) {
  const sheet = workbook.getWorksheet(name)!;
  workbookSheets(kind)[name].forEach((column, index) => {
    sheet.getCell(at, index + 2).value = data[column.key] ?? null;
  });
}
const bytes = async (w: ExcelJS.Workbook) =>
  Buffer.from(await w.xlsx.writeBuffer());
async function upload(
  request: APIRequestContext,
  buffer: Buffer,
  uploads: string[],
) {
  const partBytes = 256 * 1024;
  const response = await request.post("/api/data-exchange/spreadsheets", {
    data: {
      filename: "planning.xlsx",
      byteLength: buffer.length,
      partCount: Math.ceil(buffer.length / partBytes),
      sha256: createHash("sha256").update(buffer).digest("hex"),
    },
  });
  expect(response.status()).toBe(200);
  const id = (await response.json()).data.id;
  uploads.push(id);
  for (
    let offset = 0, part = 0;
    offset < buffer.length;
    offset += partBytes, part++
  ) {
    const r = await request.put(`/api/data-exchange/${id}/part`, {
      data: {
        part,
        base64: buffer.subarray(offset, offset + partBytes).toString("base64"),
      },
    });
    expect(r.status()).toBe(200);
  }
  return request.post(`/api/data-exchange/spreadsheets/${id}/preview`, {
    data: {},
    timeout: 120000,
  });
}

test("Excel preview/apply connects shared planning records and selected Technology; updates remain atomic", async ({
  page,
  request,
}, testInfo) => {
  test.setTimeout(300000);
  await page.setViewportSize({ width: 1280, height: 1000 });
  const client = database();
  const run = randomUUID();
  const uploads: string[] = [],
    previews: string[] = [],
    recordIds: string[] = [];
  let teamId = "",
    positionId = "",
    techId = "",
    sharedId = "";
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("response", async (response) => {
    if (
      response.request().method() === "POST" &&
      new URL(response.url()).pathname === "/api/data-exchange/spreadsheets" &&
      response.ok()
    )
      uploads.push((await response.json()).data.id);
  });
  try {
    const pillar = await client.pillar.findUniqueOrThrow({
      where: { key: "sae" },
    });
    teamId = (
      await client.organizationalFunction.create({
        data: { name: `Spreadsheet team ${run}`, pillarId: pillar.id },
      })
    ).id;
    positionId = (
      await client.position.create({
        data: {
          title: `Spreadsheet engineer ${run}`,
          teamId,
          pillarId: pillar.id,
          status: "filled",
          fte: 1,
          productiveHours: 1500,
          annualCost: 0,
        },
      })
    ).id;
    const cap = await client.capability.findUniqueOrThrow({
      where: { code: "GV.01" },
    });
    const baselineScores = await client.capability.findMany({
      select: { id: true, currentLevel: true, targetLevel: true },
    });
    const accounts = await client.account.count();
    const scenarios = await client.scenarioItem.count();
    const tech = await template(request, "technology");
    add(tech, "technology", "Technologies", {
      key: "TECH-1",
      title: `Spreadsheet platform ${run}`,
      selectedOption: "Candidate A",
      ownerId: positionId,
      annualLicenseCost: 99999,
      implementationCost: 88888,
      startDate: "2027-01-01",
      decision: "acquisition",
      coveragePercent: 0,
      utilizationPercent: 55.5,
    });
    add(
      tech,
      "technology",
      "Technologies",
      { key: "TECH-2", title: `Spreadsheet alternative ${run}` },
      7,
    );
    add(tech, "technology", "Product Options", {
      action: "Add/Update",
      record: "TECH-1",
      name: "Candidate A",
      oneTimeCost: 1000,
      annualCost: 500,
    });
    add(
      tech,
      "technology",
      "Product Options",
      {
        action: "Add/Update",
        record: "TECH-1",
        name: "Candidate B",
        oneTimeCost: 9000,
        annualCost: 9000,
      },
      7,
    );
    add(tech, "technology", "Record Links", {
      action: "Add/Update",
      kind: "Technology",
      record: "TECH-1",
      relationship: "capability",
      target: cap.code,
    });
    add(
      tech,
      "technology",
      "Record Links",
      {
        action: "Add/Update",
        kind: "Technology",
        record: "TECH-1",
        relationship: "alternative",
        target: "TECH-2",
      },
      7,
    );
    add(
      tech,
      "technology",
      "Record Links",
      {
        action: "Add/Update",
        kind: "Technology",
        record: "TECH-1",
        relationship: "dependency",
        target: "TECH-2",
      },
      8,
    );
    const tp = await upload(request, await bytes(tech), uploads);
    expect(tp.status(), await tp.text()).toBe(200);
    const technologyPreview = (await tp.json()).data;
    previews.push(technologyPreview.id);
    techId = technologyPreview.changes[0].id;
    recordIds.push(
      ...technologyPreview.changes.map((c: { id: string }) => c.id),
    );
    expect(await client.technology.count({ where: { id: techId } })).toBe(0);
    const ta = await request.post(
      `/api/data-exchange/spreadsheets/preview/${technologyPreview.id}/apply`,
      { data: {}, timeout: 120000 },
    );
    expect(ta.status(), await ta.text()).toBe(200);
    const savedTechnology = await client.technology.findUniqueOrThrow({
      where: { id: techId },
      include: { alternativesFor: true, dependencies: true },
    });
    expect(savedTechnology.alternativesFor).toHaveLength(1);
    expect(savedTechnology.dependencies.map((t) => t.id)).toEqual(
      savedTechnology.alternativesFor.map((t) => t.id),
    );
    expect(
      (
        await request.post(
          `/api/data-exchange/spreadsheets/preview/${technologyPreview.id}/apply`,
          { data: {} },
        )
      ).status(),
    ).toBe(409);

    await page.goto("/reports/data#spreadsheets");
    const region = page.getByRole("region", { name: "Spreadsheet import" });
    const downloadEvent = page.waitForEvent("download");
    await region
      .getByRole("link", {
        name: "Capability Planning blank template",
        exact: true,
      })
      .click();
    const download = await downloadEvent;
    expect(download.suggestedFilename()).toContain(
      "Capability_Planning_Template.xlsx",
    );
    const planning = new ExcelJS.Workbook();
    await planning.xlsx.load(
      (await readFile((await download.path())!)) as unknown as ExcelJS.Buffer,
    );
    for (let i = 1; i <= 2; i++)
      add(
        planning,
        "planning",
        "Deficiencies",
        {
          key: `DEF-${i}`,
          title: `Spreadsheet deficiency ${i} ${run}`,
          risk: "High",
          ownerId: positionId,
        },
        5 + i,
      );
    for (let i = 1; i <= 3; i++)
      add(
        planning,
        "planning",
        "Improvements",
        {
          key: `IMP-${i}`,
          title: `Spreadsheet improvement ${i} ${run}`,
          teamId,
          effortHours: i === 1 ? 999 : null,
          oneTimeCost: 0,
          recurringCost: 0,
          targetPeriod: "Q1 2027",
          startDate: "2027-01-01",
          endDate: "2027-03-31",
        },
        5 + i,
      );
    for (let i = 1; i <= 3; i++)
      add(
        planning,
        "planning",
        "Capability Links",
        {
          action: "Add/Update",
          kind: "Improvement",
          record: `IMP-${i}`,
          capability: cap.code,
          uplift: i === 1 ? 2 : 0,
          rationale: "Imported forecast",
        },
        5 + i,
      );
    for (let i = 1; i <= 2; i++)
      add(
        planning,
        "planning",
        "Capability Links",
        {
          action: "Add/Update",
          kind: "Deficiency",
          record: `DEF-${i}`,
          capability: cap.code,
        },
        8 + i,
      );
    for (let i = 1; i <= 2; i++)
      add(
        planning,
        "planning",
        "Record Links",
        {
          action: "Add/Update",
          kind: "Improvement",
          record: "IMP-1",
          relationship: "deficiency",
          target: `DEF-${i}`,
        },
        5 + i,
      );
    add(
      planning,
      "planning",
      "Record Links",
      {
        action: "Add/Update",
        kind: "Improvement",
        record: "IMP-1",
        relationship: "technology",
        target: "missing",
      },
      8,
    );
    add(planning, "planning", "Labor", {
      action: "Add/Update",
      record: "IMP-1",
      teamId,
      positionId,
      hours: 120,
      notes: "Implementation",
    });
    add(
      planning,
      "planning",
      "Record Links",
      {
        action: "Add/Update",
        kind: "Improvement",
        record: "IMP-3",
        relationship: "dependency",
        target: "IMP-2",
      },
      9,
    );
    await region.getByLabel("Excel workbook (.xlsx)").setInputFiles({
      name: "planning.xlsx",
      mimeType:
        "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      buffer: await bytes(planning),
    });
    await region
      .getByRole("button", { name: "Upload and preview spreadsheet" })
      .click();
    await expect(region.getByRole("alert")).toContainText(
      "Workbook validation failed",
      { timeout: 120000 },
    );
    await expect(
      region.getByRole("table", { name: "Spreadsheet row errors" }),
    ).toContainText("Record Links");
    expect(
      await client.initiative.count({ where: { title: { contains: run } } }),
    ).toBe(0);
    add(
      planning,
      "planning",
      "Record Links",
      {
        action: "Add/Update",
        kind: "Improvement",
        record: "IMP-1",
        relationship: "technology",
        target: techId,
      },
      8,
    );
    await region.getByLabel("Excel workbook (.xlsx)").setInputFiles({
      name: "planning.xlsx",
      mimeType:
        "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      buffer: await bytes(planning),
    });
    const previewResponse = page.waitForResponse(
      (r) => /\/spreadsheets\/[^/]+\/preview$/.test(new URL(r.url()).pathname),
      { timeout: 120000 },
    );
    await region
      .getByRole("button", { name: "Upload and preview spreadsheet" })
      .click();
    const response = await previewResponse;
    expect(response.status(), await response.text()).toBe(200);
    const pp = (await response.json()).data;
    previews.push(pp.id);
    recordIds.push(...pp.changes.map((c: { id: string }) => c.id));
    await expect(
      region.getByRole("heading", { name: "Spreadsheet change preview" }),
    ).toBeVisible();
    await expect(region).toContainText("5 create");
    await page.screenshot({
      path: testInfo.outputPath("spreadsheet-preview-1280.png"),
      fullPage: true,
    });
    const applyButton = region.getByRole("button", {
      name: "Apply reviewed spreadsheet",
    });
    await applyButton.focus();
    await page.keyboard.press("Enter");
    await expect(region.getByRole("status")).toContainText(
      "Spreadsheet applied: 5 records saved",
      { timeout: 120000 },
    );
    await expect(
      region.getByRole("link", {
        name: "Download updated workbook with IDs and revisions",
      }),
    ).toBeVisible();
    sharedId = (
      await client.initiative.findFirstOrThrow({
        where: { title: `Spreadsheet improvement 1 ${run}` },
      })
    ).id;
    const shared = await client.initiative.findUniqueOrThrow({
      where: { id: sharedId },
      include: {
        issues: true,
        technologies: true,
        teamEfforts: true,
        capabilities: true,
      },
    });
    expect(shared.issues).toHaveLength(2);
    expect(shared.technologies.map((t) => t.id)).toEqual([techId]);
    expect(shared.teamEfforts).toHaveLength(1);
    expect(Number(shared.effortHours)).toBe(120);
    expect(shared.capabilities[0].uplift).toBe(2);
    const dependent = await client.initiative.findFirstOrThrow({
      where: { title: `Spreadsheet improvement 3 ${run}` },
      include: { dependencies: true },
    });
    expect(dependent.dependencies.map((d) => d.title)).toEqual([
      `Spreadsheet improvement 2 ${run}`,
    ]);
    const api = await request.get("/api/planning");
    const data = (await api.json()).data as PlanningData;
    const cost = technologyCost(data.rows.find((r) => r.id === techId)!.values);
    expect(cost.oneTime).toBe(1000);
    expect(cost.annual).toBe(500);
    expect(cost.basis).toBe("selected-option");
    expect(await client.account.count()).toBe(accounts);
    expect(await client.scenarioItem.count()).toBe(scenarios);
    expect(
      await client.capability.findMany({
        select: { id: true, currentLevel: true, targetLevel: true },
      }),
    ).toEqual(baselineScores);
    // Existing exports are lossless and removing the final labor line clears synchronized demand.
    const editing = await template(request, "planning", true);
    const roundtrip = await upload(request, await bytes(editing), uploads);
    expect(roundtrip.status(), await roundtrip.text()).toBe(200);
    previews.push((await roundtrip.json()).data.id);
    expect((await roundtrip.json()).data.changes).toHaveLength(0);
    // Patch only our record; an omitted worksheet never removes unrelated data.
    const update = await template(request, "planning");
    const current = await client.initiative.findUniqueOrThrow({
      where: { id: sharedId },
    });
    add(update, "planning", "Improvements", {
      id: sharedId,
      revision: current.updatedAt.toISOString(),
      outcomes: "Uploaded outcome",
      oneTimeCost: 0,
    });
    add(update, "planning", "Labor", {
      action: "Remove",
      record: sharedId,
      teamId,
      positionId,
    });
    const up = await upload(request, await bytes(update), uploads);
    expect(up.status(), await up.text()).toBe(200);
    const updatePreview = (await up.json()).data;
    previews.push(updatePreview.id);
    // A concurrent edit blocks the complete reviewed batch.
    await client.initiative.update({
      where: { id: sharedId },
      data: { outcomes: "Concurrent edit" },
    });
    const stale = await request.post(
      `/api/data-exchange/spreadsheets/preview/${updatePreview.id}/apply`,
      { data: {} },
    );
    expect(stale.status()).toBe(409);
    expect(
      await client.initiativeTeamEffort.findMany({
        where: { initiativeId: sharedId },
      }),
    ).toHaveLength(1);
    add(update, "planning", "Improvements", {
      id: sharedId,
      revision: (
        await client.initiative.findUniqueOrThrow({ where: { id: sharedId } })
      ).updatedAt.toISOString(),
      outcomes: "Uploaded outcome",
      oneTimeCost: 0,
    });
    const fresh = await upload(request, await bytes(update), uploads);
    expect(fresh.status(), await fresh.text()).toBe(200);
    const freshPreview = (await fresh.json()).data;
    previews.push(freshPreview.id);
    const applied = await request.post(
      `/api/data-exchange/spreadsheets/preview/${freshPreview.id}/apply`,
      { data: {} },
    );
    expect(applied.status(), await applied.text()).toBe(200);
    const changed = await client.initiative.findUniqueOrThrow({
      where: { id: sharedId },
      include: { teamEfforts: true, issues: true },
    });
    expect(changed.effortHours).toBeNull();
    expect(changed.teamEfforts).toHaveLength(0);
    expect(changed.issues).toHaveLength(2);
    expect(changed.outcomes).toBe("Uploaded outcome");
    await page.reload();
    await expect(
      region.getByRole("heading", { name: "Excel templates and upload" }),
    ).toBeVisible();
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    ).toBe(true);
    for (const path of [
      "/capabilities",
      "/capabilities/planning?view=issue",
      "/roadmap",
      "/technology",
    ]) {
      await page.goto(path);
      await expect(
        page.getByRole("link", {
          name: /Excel import (\/|and) templates/,
          exact: true,
        }),
      ).toBeVisible();
      expect(
        await page.evaluate(
          () => document.documentElement.scrollWidth <= innerWidth,
        ),
      ).toBe(true);
    }
    expect(errors).toEqual([]);
  } finally {
    await client.changeEvent.deleteMany({
      where: {
        OR: [{ entityId: { in: recordIds } }, { entityId: { in: previews } }],
      },
    });
    await client.initiative.deleteMany({ where: { title: { contains: run } } });
    await client.planningIssue.deleteMany({
      where: { title: { contains: run } },
    });
    await client.technology.deleteMany({ where: { title: { contains: run } } });
    await client.importPreview.deleteMany({ where: { id: { in: previews } } });
    await client.dataUpload.deleteMany({ where: { id: { in: uploads } } });
    if (positionId) await client.position.delete({ where: { id: positionId } });
    if (teamId)
      await client.organizationalFunction.delete({ where: { id: teamId } });
    await client.$disconnect();
  }
});
