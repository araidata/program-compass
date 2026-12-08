import test from "node:test";
import assert from "node:assert/strict";
import ExcelJS from "exceljs";
import JSZip from "jszip";
import { randomUUID } from "node:crypto";
import {
  compileSpreadsheet,
  spreadsheetRecordId,
  type SpreadsheetSnapshot,
} from "../../src/lib/domain/spreadsheet-import";
import {
  SpreadsheetError,
  spreadsheetFormat,
  spreadsheetVersion,
  workbookSheets,
  type SpreadsheetInput,
  type SpreadsheetRow,
  type WorkbookKind,
} from "../../src/lib/domain/spreadsheet-contract";
import {
  readSpreadsheet,
  writeSpreadsheet,
} from "../../src/lib/server/spreadsheet-workbook";
import { newPlanningValues } from "../../src/lib/domain/planning-defaults";
import { defaultMethodValues } from "../../src/lib/domain/methods";
import type { PlanningRow } from "../../src/lib/domain/planning";
const revision = "2026-12-04T12:00:00.000Z";
const namespace = "12345678-1234-4234-a234-123456789abc";

test("allocation monthly hours, contribution role and order survive workbook editing", async () => {
  const s = snapshot(),
    record = saved("initiative", "operating-work", {
      effortHours: 20,
      recurringHoursPerMonth: 7,
    });
  record.teamEfforts = [
    {
      teamId: s.teams[0].id,
      positionId: null,
      role: "",
      hours: 20,
      recurringHoursPerMonth: 7,
      contributionRole: "Responsible",
      supportOrder: 0,
      startDate: null,
      endDate: null,
      notes: "",
    },
  ];
  s.rows = [record];
  const workbook = await readSpreadsheet(
    await writeSpreadsheet("planning", s, true),
  );
  assert.deepEqual(compileSpreadsheet(workbook, s).changes, []);
  workbook.rows.find((r) => r.sheet === "Labor")!.cells.recurringHoursPerMonth =
    0;
  const changed = compileSpreadsheet(workbook, s).changes[0].after;
  assert.equal(changed.values.recurringHoursPerMonth, 0);
  assert.equal(changed.teamEfforts![0].contributionRole, "Responsible");
  assert.equal(changed.teamEfforts![0].supportOrder, 0);
});

test("new terminology exports retain compatibility with existing planning workbook sheets, headers and record labels", async () => {
  const bytes = await writeSpreadsheet("planning", snapshot(), false);
  const book = new ExcelJS.Workbook();
  await book.xlsx.load(bytes as never);
  assert.ok(book.getWorksheet("Initiatives"));
  assert.ok(book.getWorksheet("Domain Links"));
  book.getWorksheet("Initiatives")!.name = "Improvements";
  book.getWorksheet("Domain Links")!.name = "Capability Links";
  for (const sheet of book.worksheets) {
    sheet.getRow(5).eachCell((cell) => {
      if (typeof cell.value === "string")
        cell.value = cell.value
          .replaceAll("Initiative", "Improvement")
          .replaceAll("Domain", "Capability");
    });
  }
  const old = await readSpreadsheet(Buffer.from(await book.xlsx.writeBuffer()));
  assert.equal(compileSpreadsheet(old, snapshot()).changes.length, 0);
});

test("pillar labor round-trips with a direct leader and rejects a descendant team member", async () => {
  const s = snapshot();
  s.pillars = [{ id: "pillar-a", name: "Security" }];
  s.positions[1].pillarId = "pillar-a";
  const imp = saved("initiative", "pillar-work", { effortHours: 20 });
  imp.teamEfforts = [
    {
      teamId: null,
      pillarId: "pillar-a",
      positionId: "pos-b",
      hours: 20,
      role: "Engineer",
      startDate: null,
      endDate: null,
      notes: "Leadership",
    },
  ];
  s.rows = [imp];
  const workbook = await readSpreadsheet(
    await writeSpreadsheet("planning", s, true),
  );
  assert.deepEqual(compileSpreadsheet(workbook, s).changes, []);
  const labor = workbook.rows.find((r) => r.sheet === "Labor")!;
  labor.cells.positionId = "pos-a";
  assert.throws(() => compileSpreadsheet(workbook, s), SpreadsheetError);
});

test("old team labor workbooks without the appended Pillar ID column remain readable", async () => {
  const workbook = new ExcelJS.Workbook();
  await workbook.xlsx.load(
    (await writeSpreadsheet(
      "planning",
      snapshot(),
      true,
    )) as unknown as ExcelJS.Buffer,
  );
  const labor = workbook.getWorksheet("Labor")!;
  labor.eachRow((r) =>
    r.eachCell((c) => {
      if (c.value === "Pillar ID") c.value = null;
    }),
  );
  await readSpreadsheet(Buffer.from(await workbook.xlsx.writeBuffer()));
});
test("Pioneering uplift accepts six and keeps existing version-1 workbook headers readable", async () => {
  const bytes = await editTemplate("planning", (w) => {
    const sheet = w.getWorksheet("Domain Links")!;
    sheet.eachRow((r) =>
      r.eachCell((c) => {
        if (c.value === "Maturity uplift (0-6)")
          c.value = "Maturity uplift (0-4)";
      }),
    );
  });
  await readSpreadsheet(bytes);
  const plan = compileSpreadsheet(
    input([
      row("Initiatives", { key: "pioneering", title: "Pioneering work" }),
      row("Domain Links", {
        action: "Add/Update",
        kind: "Improvement",
        record: "pioneering",
        capability: "GV.01",
        uplift: 6,
        rationale: "Validated advance",
      }),
    ]),
    snapshot(),
  );
  assert.equal(
    plan.changes.find((c) => c.kind === "initiative")?.after.uplifts?.[0]
      .uplift,
    6,
  );
});
const snapshot = (): SpreadsheetSnapshot => ({
  rows: [],
  capabilities: [
    { id: "cap-a", code: "GV.01", name: "Governance" },
    { id: "cap-b", code: "GV.02", name: "Data Governance" },
  ],
  teams: [{ id: "team-a", name: "Security" }],
  positions: [
    { id: "pos-a", title: "Engineer", teamId: "team-a", status: "filled" },
    { id: "pos-b", title: "Engineer", teamId: null, status: "proposed" },
  ],
  objectives: [{ id: "obj-a", title: "Improve domain maturity" }],
  currency: "USD",
});
const row = (
  sheet: string,
  cells: SpreadsheetRow["cells"],
  at = 6,
): SpreadsheetRow => ({ sheet, row: at, cells });
const input = (
  rows: SpreadsheetRow[],
  kind: WorkbookKind = "planning",
): SpreadsheetInput => ({
  format: spreadsheetFormat,
  version: spreadsheetVersion,
  namespace,
  kind,
  rows,
});

test("absolute maturity workbook fields and separate maturity prerequisites round-trip without converting legacy uplift", async () => {
  const plan = compileSpreadsheet(
    input([
      row("Initiatives", {
        key: "a",
        title: "Absolute outcome",
        expectedMaturity: 5,
        maturityRationale: "Professional judgment",
      }),
      row("Initiatives", { key: "b", title: "Outcome prerequisite" }, 7),
      row("Record Links", {
        action: "Add/Update",
        kind: "Improvement",
        record: "a",
        relationship: "maturity prerequisite",
        target: "b",
      }),
    ]),
    snapshot(),
  );
  const a = plan.changes.find(
      (c) => c.after.values.title === "Absolute outcome",
    )!,
    b = plan.changes.find(
      (c) => c.after.values.title === "Outcome prerequisite",
    )!;
  assert.equal(a.after.values.expectedMaturity, 5);
  assert.deepEqual(a.after.values.maturityPrerequisiteIds, [b.id]);
  assert.deepEqual(a.after.values.dependencyIds, []);
  assert.equal(b.after.values.expectedMaturity, null);
  const exported = await readSpreadsheet(
    await writeSpreadsheet(
      "planning",
      { ...snapshot(), rows: [a.after, b.after] },
      true,
    ),
  );
  assert.equal(
    exported.rows.find((r) => r.sheet === "Initiatives" && r.cells.id === a.id)
      ?.cells.expectedMaturity,
    5,
  );
  assert.ok(
    exported.rows.some(
      (r) =>
        r.sheet === "Record Links" &&
        r.cells.record === a.id &&
        r.cells.relationship === "maturity prerequisite" &&
        r.cells.target === b.id,
    ),
  );

  assert.throws(
    () =>
      compileSpreadsheet(
        input([
          row("Initiatives", {
            key: "a",
            title: "Invalid level",
            expectedMaturity: 7,
          }),
        ]),
        snapshot(),
      ),
    SpreadsheetError,
  );
  assert.throws(
    () =>
      compileSpreadsheet(
        input([
          row("Initiatives", { key: "a", title: "A" }),
          row("Initiatives", { key: "b", title: "B" }, 7),
          row("Record Links", {
            action: "Add/Update",
            kind: "Improvement",
            record: "a",
            relationship: "maturity prerequisite",
            target: "b",
          }),
          row(
            "Record Links",
            {
              action: "Add/Update",
              kind: "Improvement",
              record: "b",
              relationship: "maturity prerequisite",
              target: "a",
            },
            7,
          ),
        ]),
        snapshot(),
      ),
    /Maturity prerequisites cannot contain a cycle/,
  );
});
function saved(
  kind: "issue" | "initiative" | "technology",
  id: string,
  patch: PlanningRow["values"] = {},
): PlanningRow {
  return {
    id,
    kind,
    revision,
    values: {
      ...newPlanningValues(kind, defaultMethodValues, "2026-12-04"),
      title: id,
      ...patch,
    },
    ...(kind === "initiative" ? { uplifts: [], teamEfforts: [] } : {}),
  };
}
function withSaved(
  s: SpreadsheetSnapshot,
  plan: ReturnType<typeof compileSpreadsheet>,
) {
  const rows = new Map(s.rows.map((r) => [r.id, r]));
  plan.changes.forEach((c) => rows.set(c.id, { ...c.after, revision }));
  return { ...s, rows: [...rows.values()] };
}
function assertInvalid(
  fn: () => unknown,
  text: RegExp,
  sheet?: string,
  at?: number,
) {
  assert.throws(
    fn,
    (e) =>
      e instanceof SpreadsheetError &&
      text.test(e.message) &&
      (!sheet ||
        e.issues.some((i) => i.sheet === sheet && (!at || i.row === at))),
  );
}
async function editTemplate(
  kind: WorkbookKind,
  edit: (workbook: ExcelJS.Workbook) => void,
) {
  const workbook = new ExcelJS.Workbook();
  await workbook.xlsx.load(
    (await writeSpreadsheet(kind, snapshot())) as unknown as ExcelJS.Buffer,
  );
  edit(workbook);
  return Buffer.from(await workbook.xlsx.writeBuffer());
}

test("templates have versioned metadata, typed headers and no importable examples", async () => {
  for (const kind of ["planning", "technology"] as const) {
    const bytes = await writeSpreadsheet(kind, snapshot());
    const parsed = await readSpreadsheet(bytes);
    assert.equal(parsed.kind, kind);
    assert.equal(parsed.rows.length, 0);
    assert.equal(compileSpreadsheet(parsed, snapshot()).changes.length, 0);
    const workbook = new ExcelJS.Workbook();
    await workbook.xlsx.load(bytes as unknown as ExcelJS.Buffer);
    assert.equal(workbook.getWorksheet("Template")!.state, "veryHidden");
    assert.ok(workbook.getWorksheet("Examples")!.rowCount > 6);
    for (const name of Object.keys(workbookSheets(kind))) {
      assert.ok(workbook.getWorksheet(name)!.autoFilter);
      assert.equal(workbook.getWorksheet(name)!.views[0].state, "frozen");
    }
  }
});

test("multiple deficiencies and initiatives share domain links without copying labor or costs", () => {
  const data = input([
    row("Record Links", {
      action: "Add/Update",
      kind: "Improvement",
      record: "IMP-1",
      relationship: "deficiency",
      target: "DEF-1",
    }),
    row(
      "Record Links",
      {
        action: "Add/Update",
        kind: "Improvement",
        record: "IMP-1",
        relationship: "deficiency",
        target: "DEF-2",
      },
      7,
    ),
    row("Deficiencies", { key: "DEF-1", title: "Backlog" }),
    row("Deficiencies", { key: "DEF-2", title: "Ownership" }, 7),
    row("Initiatives", {
      key: "IMP-1",
      title: "Shared initiative",
      oneTimeCost: 1000,
    }),
    row("Initiatives", { key: "IMP-2", title: "Second initiative" }, 7),
    row("Initiatives", { key: "IMP-3", title: "Third initiative" }, 8),
    ...["IMP-1", "IMP-2", "IMP-3"].map((record, i) =>
      row(
        "Domain Links",
        {
          action: "Add/Update",
          kind: "Improvement",
          record,
          capability: "GV.01",
          uplift: 0,
          requiredForTarget: i !== 2,
        },
        6 + i,
      ),
    ),
    row(
      "Domain Links",
      {
        action: "Add/Update",
        kind: "Improvement",
        record: "IMP-1",
        capability: "GV.02",
        uplift: 2,
        rationale: "Automated oversight",
      },
      9,
    ),
    row("Labor", {
      action: "Add/Update",
      record: "IMP-1",
      teamId: "team-a",
      positionId: "pos-a",
      hours: 120,
    }),
  ]);
  const plan = compileSpreadsheet(data, snapshot(), "2026-12-04");
  assert.equal(plan.changes.length, 5);
  const shared = plan.changes.find(
    (c) => c.after.values.title === "Shared initiative",
  )!.after;
  assert.equal((shared.values.issueIds as string[]).length, 2);
  assert.equal(shared.values.effortHours, 120);
  assert.equal(shared.values.oneTimeCost, 1000);
  assert.equal(shared.teamEfforts!.length, 1);
  assert.equal(shared.uplifts!.length, 2);
  const replay = compileSpreadsheet(data, withSaved(snapshot(), plan));
  assert.equal(replay.changes.length, 0);
  data.rows.find((r) => r.sheet === "Initiatives")!.cells.title =
    "Different content";
  assertInvalid(
    () => compileSpreadsheet(data, withSaved(snapshot(), plan)),
    /already imported/,
  );
});

test("exports round-trip all scalars, relationships, labor and selected products", async () => {
  const s = snapshot();
  const deficiency = saved("issue", "issue-a", {
    capabilityIds: ["cap-a"],
    initiativeIds: ["initiative-a"],
    objectiveIds: ["obj-a"],
    description: "Details",
    consequence: "Delayed response",
    ownerId: "pos-a",
    dueDate: "2027-01-01",
    risk: "High",
  });
  const improvement = saved("initiative", "initiative-a", {
    capabilityIds: ["cap-a", "cap-b"],
    issueIds: ["issue-a"],
    objectiveIds: ["obj-a"],
    positionIds: ["pos-a"],
    technologyIds: ["tech-a"],
    enhancementCapabilityIds: ["cap-b"],
    description: "Deliver",
    justification: "Invest",
    outcomes: "Faster",
    deferral: "Delay",
    teamId: "team-a",
    effortHours: 30,
    oneTimeCost: 0,
    recurringCost: 120,
    recurringHoursPerMonth: -5,
    startDate: "2027-01-01",
    endDate: "2027-03-31",
    targetPeriod: "Q1 2027",
    ownerId: "pos-a",
    priority: 5,
    status: "planned",
    investmentState: "approved",
  });
  improvement.uplifts = [
    { capabilityId: "cap-a", uplift: 2, rationale: "Testing" },
    { capabilityId: "cap-b", uplift: 0, rationale: "Later" },
  ];
  improvement.teamEfforts = [
    {
      teamId: "team-a",
      positionId: "pos-a",
      role: "Engineer",
      hours: 30,
      startDate: "2027-02-01",
      endDate: null,
      notes: "Design",
    },
  ];
  const tech = saved("technology", "tech-a", {
    title: "Platform",
    vendor: "Vendor",
    category: "IAM",
    description: "Scope",
    alternatives: "Compare",
    decision: "acquisition",
    deploymentState: "pilot",
    deficiencyType: "process",
    state: "proposed",
    ownerId: "pos-a",
    coveragePercent: 0,
    utilizationPercent: 55.5,
    startDate: "2027-02-01",
    renewalDate: "2028-02-01",
    retirementDate: "2030-01-01",
    annualLicenseCost: 100,
    annualOperatingCost: null,
    implementationCost: 0,
    capabilityIds: ["cap-a"],
    responsibilityIds: ["resp-a"],
    alternativeIds: ["tech-b"],
    dependencyIds: ["tech-b"],
    productOptions: [
      { name: "A", oneTimeCost: 0, annualCost: 500, notes: "Selected" },
      { name: "B", oneTimeCost: null, annualCost: 1000, notes: "Alternative" },
    ],
    selectedOption: "A",
  });
  s.rows = [
    deficiency,
    improvement,
    tech,
    saved("technology", "tech-b"),
    {
      id: "resp-a",
      kind: "responsibility",
      revision,
      values: {
        ...newPlanningValues(
          "responsibility",
          defaultMethodValues,
          "2026-12-04",
        ),
        title: "Responsibility",
        functionId: "team-a",
      },
    },
  ];
  for (const kind of ["planning", "technology"] as const) {
    const parsed = await readSpreadsheet(await writeSpreadsheet(kind, s, true));
    const plan = compileSpreadsheet(parsed, s);
    assert.deepEqual(plan.changes, []);
  }
});

test("blank cells preserve, explicit clear removes optional values, and zero remains known", () => {
  const s = snapshot();
  s.rows = [
    saved("initiative", "imp-a", {
      description: "Keep",
      oneTimeCost: 50,
      recurringCost: null,
      effortHours: 40,
    }),
  ];
  const plan = compileSpreadsheet(
    input([
      row("Initiatives", {
        id: "imp-a",
        revision,
        description: "",
        oneTimeCost: 0,
        effortHours: "[[CLEAR]]",
      }),
    ]),
    s,
  );
  assert.equal(plan.changes[0].after.values.description, "Keep");
  assert.equal(plan.changes[0].after.values.oneTimeCost, 0);
  assert.equal(plan.changes[0].after.values.effortHours, null);
  assert.equal(plan.changes[0].after.values.recurringCost, null);
  assertInvalid(
    () =>
      compileSpreadsheet(
        input([
          row("Initiatives", { id: "imp-a", revision, title: "[[CLEAR]]" }),
        ]),
        s,
      ),
    /cannot be cleared/,
  );
});

test("omission preserves details while explicit removals clear final labor demand and products", () => {
  const s = snapshot();
  const imp = saved("initiative", "imp-a", {
    effortHours: 30,
    capabilityIds: ["cap-a"],
  });
  imp.teamEfforts = [
    {
      teamId: "team-a",
      positionId: null,
      role: "",
      hours: 30,
      startDate: null,
      endDate: null,
      notes: "",
    },
  ];
  s.rows = [imp];
  assert.deepEqual(compileSpreadsheet(input([]), s).changes, []);
  const plan = compileSpreadsheet(
    input([
      row("Labor", {
        action: "Remove",
        record: "imp-a",
        revision,
        teamId: "team-a",
      }),
    ]),
    s,
  );
  assert.equal(plan.changes[0].after.values.effortHours, null);
  assert.deepEqual(plan.changes[0].after.teamEfforts, []);
  assert.deepEqual(plan.changes[0].after.values.capabilityIds, ["cap-a"]);
  const tech = saved("technology", "tech-a", {
    productOptions: [{ name: "A", oneTimeCost: 0, annualCost: 10, notes: "" }],
    selectedOption: "A",
  });
  s.rows = [tech];
  assertInvalid(
    () =>
      compileSpreadsheet(
        input(
          [
            row("Product Options", {
              action: "Remove",
              record: "tech-a",
              revision,
              name: "A",
            }),
          ],
          "technology",
        ),
        s,
      ),
    /Selected product/,
  );
  const removed = compileSpreadsheet(
    input(
      [
        row("Technologies", {
          id: "tech-a",
          revision,
          selectedOption: "[[CLEAR]]",
        }),
        row("Product Options", {
          action: "Remove",
          record: "tech-a",
          name: "A",
        }),
      ],
      "technology",
    ),
    s,
  );
  assert.deepEqual(removed.changes[0].after.values.productOptions, []);
});

test("stale revisions, duplicate keys, missing references and cycles fail with source coordinates", () => {
  const s = snapshot();
  s.rows = [saved("issue", "issue-a")];
  assertInvalid(
    () =>
      compileSpreadsheet(
        input([
          row(
            "Deficiencies",
            { id: "issue-a", revision: "old", title: "Edit" },
            9,
          ),
        ]),
        s,
      ),
    /stale revision/,
    "Deficiencies",
    9,
  );
  assertInvalid(
    () =>
      compileSpreadsheet(
        input([
          row("Deficiencies", { key: "D", title: "One" }),
          row("Deficiencies", { key: "D", title: "Two" }, 7),
        ]),
        snapshot(),
      ),
    /unique key/,
    "Deficiencies",
    7,
  );
  assertInvalid(
    () =>
      compileSpreadsheet(
        input([
          row("Initiatives", { key: "I", title: "One" }),
          row(
            "Record Links",
            {
              action: "Add/Update",
              kind: "Improvement",
              record: "I",
              relationship: "technology",
              target: "missing",
            },
            10,
          ),
        ]),
        snapshot(),
      ),
    /Unknown technology/,
    "Record Links",
    10,
  );
  const cycle = input([
    row("Initiatives", { key: "A", title: "One" }),
    row("Initiatives", { key: "B", title: "Two" }, 7),
    ...[
      ["A", "B"],
      ["B", "A"],
    ].map(([record, target], i) =>
      row(
        "Record Links",
        {
          action: "Add/Update",
          kind: "Improvement",
          record,
          relationship: "dependency",
          target,
        },
        6 + i,
      ),
    ),
  ]);
  assertInvalid(() => compileSpreadsheet(cycle, snapshot()), /cycle/);
  const badLabor = input([
    row("Initiatives", { key: "I", title: "One" }),
    row("Labor", {
      action: "Add/Update",
      record: "I",
      teamId: "team-a",
      positionId: "pos-b",
      hours: 2,
    }),
  ]);
  assertInvalid(
    () => compileSpreadsheet(badLabor, snapshot()),
    /Position must belong/,
  );
});

test("typed workbook reader rejects formulas, changed headers, versions, bad files and populated extra columns", async () => {
  await assert.rejects(readSpreadsheet(Buffer.from("x")), SpreadsheetError);
  for (const mutate of [
    (w: ExcelJS.Workbook) => {
      w.getWorksheet("Initiatives")!.getCell("E6").value = {
        formula: '"Bad"',
        result: "Bad",
      };
    },
    (w: ExcelJS.Workbook) => {
      w.getWorksheet("Initiatives")!.getCell("B5").value = "Changed";
    },
    (w: ExcelJS.Workbook) => {
      w.getWorksheet("Template")!.getCell("B2").value = 999;
    },
    (w: ExcelJS.Workbook) => {
      w.getWorksheet("Initiatives")!.getCell("AZ6").value = "Extra";
    },
  ])
    await assert.rejects(
      readSpreadsheet(await editTemplate("planning", mutate)),
      SpreadsheetError,
    );
  const bytes = await editTemplate("planning", (w) => {
    const sheet = w.getWorksheet("Initiatives")!;
    const columns = workbookSheets("planning").Initiatives;
    const put = (key: string, v: ExcelJS.CellValue) => {
      sheet.getCell(6, columns.findIndex((c) => c.key === key) + 2).value = v;
    };
    put("key", "I");
    put("title", "Typed");
    put("startDate", new Date("2027-01-01T00:00:00Z"));
    put("oneTimeCost", 0);
    sheet.getCell(
      6,
      columns.findIndex((c) => c.key === "startDate") + 2,
    ).numFmt = "yyyy-mm-dd";
  });
  const parsed = await readSpreadsheet(bytes);
  assert.equal(parsed.rows[0].cells.startDate, "2027-01-01");
  assert.equal(parsed.rows[0].cells.oneTimeCost, 0);
});

test("namespace identities are deterministic, distinct across workbooks and reject bad namespaces", () => {
  assert.equal(
    spreadsheetRecordId(namespace, "initiative", "I"),
    spreadsheetRecordId(namespace, "initiative", "I"),
  );
  assert.notEqual(
    spreadsheetRecordId(namespace, "initiative", "I"),
    spreadsheetRecordId(randomUUID(), "initiative", "I"),
  );
  assertInvalid(
    () => compileSpreadsheet({ ...input([]), namespace: "bad" }, snapshot()),
    /Unsupported template/,
  );
  assertInvalid(
    () =>
      compileSpreadsheet(
        input(Array.from({ length: 20001 }, () => row("Initiatives", {}))),
        snapshot(),
      ),
    /20,000/,
  );
});

test("invalid worksheet, record type and relationship names return validation errors", async () => {
  const malformed = await editTemplate("planning", (w) => {
    w.addWorksheet("constructor").getCell("B6").value = "Unexpected";
  });
  await assert.rejects(readSpreadsheet(malformed), SpreadsheetError);
  for (const patch of [
    { kind: "constructor" },
    { relationship: "__proto__" },
  ]) {
    assertInvalid(
      () =>
        compileSpreadsheet(
          input([
            row("Initiatives", { key: "I", title: "Initiative" }),
            row("Record Links", {
              action: "Add/Update",
              kind: "Improvement",
              record: "I",
              relationship: "dependency",
              target: "I",
              ...patch,
            }),
          ]),
          snapshot(),
        ),
      /Record type|Relationship/,
    );
  }
});

test("edited-workbook annotation paths do not block typed cell import or formula rejection", async () => {
  const original = await editTemplate("planning", (w) => {
    w.getWorksheet("Initiatives")!.getCell("B6").value = "IMP-1";
    w.getWorksheet("Initiatives")!.getCell("E6").value = "Preserve this title";
  });
  const archive = await JSZip.loadAsync(original);
  for (const entry of archive.file(/^xl\/worksheets\/_rels\/[^/]+\.rels$/)) {
    const xml = await entry.async("string");
    archive.file(
      entry.name,
      xml
        .replaceAll(
          /Target="\.\.\/comments(\d+)\.xml"/g,
          'Target="/xl/comments/comment$1.xml"',
        )
        .replaceAll(
          /Target="\.\.\/drawings\/vmlDrawing(\d+)\.vml"/g,
          'Target="/xl/drawings/commentsDrawing$1.vml"',
        ),
    );
  }
  for (const entry of archive.file(/^xl\/comments\d+\.xml$/)) {
    const target = entry.name.replace(
      /comments(\d+)\.xml$/,
      "comments/comment$1.xml",
    );
    archive.file(target, await entry.async("nodebuffer"));
    archive.remove(entry.name);
  }
  const edited = await archive.generateAsync({ type: "nodebuffer" });
  const parsed = await readSpreadsheet(edited);
  assert.equal(parsed.rows[0].cells.title, "Preserve this title");
  assert.equal(parsed.rows[0].cells.key, "IMP-1");
  const w = new ExcelJS.Workbook();
  await w.xlsx.load(original as unknown as ExcelJS.Buffer);
  w.getWorksheet("Initiatives")!.getCell("E6").value = {
    formula: '"Bad"',
    result: "Bad",
  };
  await assert.rejects(
    readSpreadsheet(Buffer.from(await w.xlsx.writeBuffer())),
    SpreadsheetError,
  );
});

test("replaying product options ignores JSONB property order while preserving every value", () => {
  const data = input(
    [
      row("Technologies", { key: "TECH", title: "Platform" }),
      row("Product Options", {
        action: "Add/Update",
        record: "TECH",
        name: "Candidate",
        oneTimeCost: 0,
        annualCost: 200,
        notes: "Retain this note",
      }),
    ],
    "technology",
  );
  const plan = compileSpreadsheet(data, snapshot());
  const current = withSaved(snapshot(), plan);
  current.rows[0].values.productOptions = [
    {
      notes: "Retain this note",
      annualCost: 200,
      oneTimeCost: 0,
      name: "Candidate",
    },
  ];
  assert.deepEqual(compileSpreadsheet(data, current).changes, []);
});

test("technology workbook preserves departments, procurement and maintenance and rejects invalid teams", () => {
  const cells = {
    key: "need",
    title: "Endpoint need",
    recordType: "need",
    procurementStatus: "evaluating",
    owningDepartmentId: "team-a",
    payingDepartmentId: "team-a",
    maintenanceHoursPerMonth: 12.5,
  };
  const plan = compileSpreadsheet(
    input([row("Technologies", cells)], "technology"),
    snapshot(),
  );
  assert.equal(plan.changes[0].after.values.maintenanceHoursPerMonth, 12.5);
  assert.equal(plan.changes[0].after.values.payingDepartmentId, "team-a");
  assertInvalid(
    () =>
      compileSpreadsheet(
        input(
          [row("Technologies", { ...cells, payingDepartmentId: "missing" })],
          "technology",
        ),
        snapshot(),
      ),
    /Department not found/,
  );
});
