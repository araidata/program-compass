import { expect, test } from "@playwright/test";
import { randomUUID } from "node:crypto";
import { database } from "../scripts/database";
import type { PositionView, WorkforceData } from "../src/lib/domain/workforce";

test("one position can lead its pillar and team with independent reporting and unique rollups", async ({
  page,
  request,
}, testInfo) => {
  test.setTimeout(120000);
  const db = database();
  const run = randomUUID();
  const title = `CIO ${run}`;
  const positionIds: string[] = [];
  let departmentId = "",
    pillarId = "",
    teamId = "";
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  const load = async (): Promise<WorkforceData> =>
    (await (await request.get("/api/workforce")).json()).data;
  const positionValues = (p: PositionView) => {
    const { id, revision, statusReview, ...values } = p;
    void id;
    void revision;
    void statusReview;
    return values;
  };
  try {
    expect(
      await db.workforceDepartment.findUnique({
        where: { id: "information-technology" },
      }),
    ).toMatchObject({ name: "Information Technology" });
    await page.setViewportSize({ width: 1280, height: 1000 });
    const openHierarchy = async () => {
      await page
        .getByRole("button", { name: "More workforce actions", exact: true })
        .click();
      await page
        .getByRole("menuitem", { name: "Configure hierarchy", exact: true })
        .click();
      const editor = page.getByRole("dialog", {
        name: "Organization hierarchy",
      });
      await expect(editor).toBeVisible();
      return editor;
    };
    await page.goto("/workforce");
    const existing = (await db.workforceDepartment.findMany()).map((d) => d.id);
    let editor = await openHierarchy();
    await editor
      .getByRole("button", { name: "Department", exact: true })
      .click();
    let created: { id: string; name: string } | null = null;
    await expect
      .poll(async () => {
        created = await db.workforceDepartment.findFirst({
          where: { id: { notIn: existing } },
        });
        return !!created;
      })
      .toBe(true);
    departmentId = created!.id;
    const nameField = editor.locator(
      `input[aria-label="Department name"][value="${created!.name}"]`,
    );
    await nameField.fill(`Hierarchy ${run}`);
    await nameField.press("Enter");
    await expect
      .poll(
        async () =>
          (
            await db.workforceDepartment.findUnique({
              where: { id: departmentId },
            })
          )?.name,
      )
      .toBe(`Hierarchy ${run}`);
    await editor.getByRole("button", { name: "Done", exact: true }).click();
    await expect(editor).not.toBeVisible();
    await page
      .getByRole("button", { name: "Add position", exact: true })
      .click();
    const dialog = page.getByRole("dialog");
    await dialog
      .getByRole("combobox", { name: /^Department/ })
      .selectOption(departmentId);
    await expect(
      dialog.getByRole("combobox", { name: "Pillar", exact: true }),
    ).toHaveValue("");
    await expect(
      dialog.getByRole("combobox", { name: "Team", exact: true }),
    ).toHaveValue("");
    await dialog
      .getByRole("textbox", { name: "Position title", exact: true })
      .fill(title);
    await dialog
      .getByRole("combobox", { name: /^Position status/ })
      .selectOption("filled");
    await dialog
      .getByRole("spinbutton", { name: /^Productive hours/ })
      .fill("0");
    await dialog.getByRole("button", { name: "Save", exact: true }).click();
    await expect(dialog).not.toBeVisible();
    const cio = await db.position.findFirstOrThrow({ where: { title } });
    positionIds.push(cio.id);
    expect(cio).toMatchObject({ departmentId, pillarId: null, teamId: null });
    const pillar = await db.pillar.create({
      data: { key: `hierarchy-${run}`, name: `Pillar ${run}`, departmentId },
    });
    pillarId = pillar.id;
    const team = await db.organizationalFunction.create({
      data: { name: `Team ${run}`, pillarId },
    });
    teamId = team.id;
    for (const values of [
      {
        title: `Pillar leader ${run}`,
        pillarId,
        teamId: null,
        managerPositionId: cio.id,
      },
      {
        title: `Team leader ${run}`,
        pillarId,
        teamId,
        managerPositionId: null,
      },
    ]) {
      const p = await db.position.create({
        data: { ...values, status: "filled", fte: 1, productiveHours: 1000 },
      });
      positionIds.push(p.id);
    }
    await db.position.update({
      where: { id: positionIds[2] },
      data: { managerPositionId: positionIds[1] },
    });
    await page.reload();
    editor = await openHierarchy();
    // A department leader must sit directly in the department.
    const departmentLeader = editor.getByRole("combobox", {
      name: `Hierarchy ${run} lead`,
      exact: true,
    });
    await expect(
      departmentLeader.locator(`option[value="${positionIds[1]}"]`),
    ).toHaveCount(0);
    await departmentLeader.selectOption(cio.id);
    await expect
      .poll(
        async () =>
          (
            await db.workforceDepartment.findUnique({
              where: { id: departmentId },
            })
          )?.leadPositionId,
      )
      .toBe(cio.id);
    await expect(
      editor.locator(`input[aria-label="Pillar name"][value="Pillar ${run}"]`),
    ).toBeVisible();
    const pillarLeader = editor.getByRole("combobox", {
      name: `Pillar ${run} lead`,
      exact: true,
    });
    await expect(
      pillarLeader.locator(`option[value="${positionIds[2]}"]`),
    ).toHaveCount(1);
    await pillarLeader.selectOption(positionIds[2]);
    await expect
      .poll(
        async () =>
          (await db.pillar.findUnique({ where: { id: pillarId } }))
            ?.leadPositionId,
      )
      .toBe(positionIds[2]);
    await editor.getByRole("button", { name: "Done", exact: true }).click();
    let data = await load();
    const teamView = data.teams!.find((t) => t.id === teamId)!;
    const teamResponse = await request.patch(`/api/workforce/${teamId}`, {
      data: {
        kind: "team",
        revision: teamView.revision,
        values: {
          name: teamView.name,
          pillarId,
          description: "",
          active: true,
          leadPositionId: positionIds[2],
        },
      },
    });
    expect(teamResponse.ok()).toBe(true);
    await page.reload();
    const chart = page.getByRole("region", { name: "Organization chart" });
    const departmentNode = chart
      .locator(".wf-node")
      .filter({ has: page.getByRole("heading", { name: `Hierarchy ${run}` }) });
    // The CIO, pillar leader and team leader count once each.
    await expect(departmentNode).toContainText(`Lead: ${title}`);
    await expect(departmentNode).toContainText("3 positions (1 direct)");
    const pillarNode = chart
      .locator(".wf-node.is-pillar")
      .filter({ has: page.getByRole("heading", { name: `Pillar ${run}` }) });
    await expect(pillarNode).toContainText(`Lead: Team leader ${run}`);
    await expect(pillarNode).toContainText("2 positions");
    await expect(pillarNode).toContainText("1 teams · 2 filled");
    const pillarColumn = pillarNode.locator("xpath=..");
    await expect(
      pillarColumn.getByRole("button", {
        name: `Team ${run}: 1 filled, led by Team leader ${run}`,
        exact: true,
      }),
    ).toBeVisible();
    // Team membership is not shown again as a direct pillar position.
    await expect(
      pillarColumn.getByRole("button", {
        name: /^Pillar staff \(no team\): 1 filled/,
      }),
    ).toBeVisible();
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    ).toBe(true);
    await page.screenshot({
      path: testInfo.outputPath("organization-1280.png"),
      fullPage: true,
    });
    // Only delivery positions in teams supply team hours; the CIO has none.
    await page.goto("/workforce?view=teams");
    await expect(
      page.getByRole("region", { name: `Pillar ${run}`, exact: true }),
    ).toContainText("1 filled · 1,000 h");
    data = await load();
    const department = data.departments!.find((d) => d.id === departmentId)!;
    const wrongLeader = await request.patch(`/api/workforce/${departmentId}`, {
      data: {
        kind: "department",
        revision: department.revision,
        values: {
          name: department.name,
          description: "",
          leadPositionId: positionIds[1],
        },
      },
    });
    expect(wrongLeader.status()).toBe(400);
    const cioView = data.positions.find((p) => p.id === cio.id)!;
    const badPlacement = await request.patch(`/api/workforce/${cio.id}`, {
      data: {
        kind: "position",
        revision: cioView.revision,
        values: { ...positionValues(cioView), pillarId },
      },
    });
    expect(badPlacement.status()).toBe(400);
    const moveLeader = await request.patch(`/api/workforce/${cio.id}`, {
      data: {
        kind: "position",
        revision: cioView.revision,
        values: { ...positionValues(cioView), departmentId: null, pillarId },
      },
    });
    expect(moveLeader.status()).toBe(409);
    const teamLeaderView = data.positions.find((p) => p.id === positionIds[2])!;
    const eliminateTeamLeader = await request.patch(
      `/api/workforce/${teamLeaderView.id}`,
      {
        data: {
          kind: "position",
          revision: teamLeaderView.revision,
          values: { ...positionValues(teamLeaderView), status: "eliminated" },
        },
      },
    );
    expect(eliminateTeamLeader.status()).toBe(409);
    const stale = await request.patch(`/api/workforce/${departmentId}`, {
      data: {
        kind: "department",
        revision: "old",
        values: {
          name: department.name,
          description: "",
          leadPositionId: null,
        },
      },
    });
    expect(stale.status()).toBe(409);
    const remove = await request.delete(`/api/workforce/${departmentId}`, {
      data: { kind: "department", revision: department.revision },
    });
    expect(remove.status()).toBe(409);
    await page.goto(`/workforce?view=positions&search=${run}`);
    await expect(
      page.getByRole("table", { name: "Positions", exact: true }),
    ).toContainText(`Hierarchy ${run}`);
    const positions = page.getByRole("table", {
      name: "Positions",
      exact: true,
    });
    const dualRow = positions.getByRole("row").filter({
      has: page.getByRole("button", {
        name: `Team leader ${run}`,
        exact: true,
      }),
    });
    await expect(dualRow).toContainText(`Pillar lead · Pillar ${run}`);
    await expect(dualRow).toContainText(`Team lead · Team ${run}`);
    await expect(dualRow).toContainText(`Reports to Pillar leader ${run}`);
    await dualRow
      .getByRole("button", { name: `Team leader ${run}`, exact: true })
      .click();
    await dialog
      .getByRole("combobox", { name: "Reports to position", exact: true })
      .selectOption(cio.id);
    await dialog.getByRole("button", { name: "Save", exact: true }).click();
    await expect(dialog).not.toBeVisible();
    await page.reload();
    await expect(dualRow).toContainText(`Reports to ${title}`);
    await expect(dualRow).toContainText(`Pillar lead · Pillar ${run}`);
    data = await load();
    expect(data.positions.filter((p) => p.id === positionIds[2])).toHaveLength(
      1,
    );
    const currentCio = data.positions.find((p) => p.id === cio.id)!;
    const cycle = await request.patch(`/api/workforce/${cio.id}`, {
      data: {
        kind: "position",
        revision: currentCio.revision,
        values: {
          ...positionValues(currentCio),
          managerPositionId: positionIds[2],
        },
      },
    });
    expect(cycle.status()).toBe(400);
    const pillarView = data.pillars.find((p) => p.id === pillarId)!;
    const other = data.pillars.find((p) => p.id !== pillarId)!;
    const renamePillar = (name: string) =>
      request.patch(`/api/workforce/${pillarId}`, {
        data: {
          kind: "pillar",
          revision: pillarView.revision,
          values: {
            name,
            departmentId: pillarView.departmentId ?? null,
            leadPositionId: pillarView.leadPositionId ?? null,
          },
        },
      });
    expect((await renamePillar(other.name)).status()).toBe(400);
    expect((await renamePillar(`Renamed ${run}`)).ok()).toBe(true);
    expect(
      (await db.pillar.findUniqueOrThrow({ where: { id: pillarId } })).name,
    ).toBe(`Renamed ${run}`);
    await page.screenshot({
      path: testInfo.outputPath("leadership-positions-1280.png"),
      fullPage: true,
    });
    expect(errors).toEqual([]);
  } finally {
    if (departmentId)
      await db.workforceDepartment.update({
        where: { id: departmentId },
        data: { leadPositionId: null },
      });
    if (pillarId)
      await db.pillar.update({
        where: { id: pillarId },
        data: { leadPositionId: null },
      });
    if (teamId)
      await db.organizationalFunction.update({
        where: { id: teamId },
        data: { leadPositionId: null },
      });
    await db.position.updateMany({
      where: { id: { in: positionIds } },
      data: { managerPositionId: null },
    });
    // Capture a position created just before a failed UI assertion, if needed.
    await db.position.deleteMany({
      where: { OR: [{ id: { in: positionIds } }, { title }] },
    });
    if (teamId)
      await db.organizationalFunction.delete({ where: { id: teamId } });
    if (pillarId) await db.pillar.delete({ where: { id: pillarId } });
    if (departmentId)
      await db.workforceDepartment.delete({ where: { id: departmentId } });
    await db.changeEvent.deleteMany({
      where: {
        entityId: { in: [...positionIds, departmentId, pillarId, teamId] },
      },
    });
    await db.$disconnect();
  }
});
