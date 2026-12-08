import ExcelJS from "exceljs";
import JSZip from "jszip";
import { randomUUID } from "node:crypto";
import {
  scalarColumns,
  workbookSheets,
  spreadsheetFormat,
  spreadsheetVersion,
  spreadsheetMaxBytes,
  spreadsheetMaxRows,
  kindLabels,
  SpreadsheetError,
  type WorkbookKind,
  type SpreadsheetInput,
  type SpreadsheetRow,
  type CellValue,
  type Column,
} from "@/lib/domain/spreadsheet-contract";
import type { SpreadsheetSnapshot } from "@/lib/domain/spreadsheet-import";
import type { PlanningRow } from "@/lib/domain/planning";

export const spreadsheetMime =
  "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";
const headerRow = 5;
const firstColumn = 2;
const parentNames = {
  issue: "Deficiencies",
  initiative: "Initiatives",
  technology: "Technologies",
} as const;
type OutputRow = Record<string, CellValue | undefined>;

function table(
  workbook: ExcelJS.Workbook,
  name: string,
  columns: Column[],
  rows: OutputRow[],
  editable = false,
) {
  const sheet = workbook.addWorksheet(name, {
    views: [
      { state: "frozen", xSplit: 1, ySplit: headerRow, showGridLines: false },
    ],
  });
  sheet.getColumn(1).width = 2;
  sheet.getCell("B2").value = name;
  sheet.getCell("B2").font = {
    name: "Calibri",
    size: 14,
    bold: true,
    color: { argb: "FF18364C" },
  };
  sheet.getCell("B3").value = name;
  sheet.getCell("B3").font = {
    name: "Calibri",
    size: 10,
    color: { argb: "FF556674" },
  };
  for (let i = 0; i < columns.length; i++) {
    const column = columns[i];
    const col = firstColumn + i;
    sheet.getColumn(col).font = { name: "Calibri", size: 10 };
    sheet.getColumn(col).numFmt = column.type === "number" ? "0.####" : "@";
    sheet.getColumn(col).width =
      /description|justification|rationale|outcomes|impact|notes/i.test(
        column.label,
      )
        ? 48
        : /instruction|rule|guidance|context/i.test(column.key)
          ? 95
          : /ID|Revision|key/.test(column.label)
            ? 39
            : 27;
    sheet.getCell(2, col).border = {
      bottom: { style: "thin", color: { argb: "FFB9C7CF" } },
    };
    const cell = sheet.getCell(headerRow, col);
    cell.value = column.label;
    cell.fill = {
      type: "pattern",
      pattern: "solid",
      fgColor: { argb: "FF18364C" },
    };
    cell.font = {
      name: "Calibri",
      size: 10,
      bold: true,
      color: { argb: "FFFFFFFF" },
    };
    cell.alignment = { vertical: "middle", wrapText: true };
    cell.note = `${column.help ?? column.label}. ${column.clear ? "Blank preserves existing values. [[CLEAR]] clears this value." : "Do not clear required fields."}`;
    if (editable && column.options) {
      for (
        let row = headerRow + 1;
        row <= Math.max(headerRow + rows.length, 1005);
        row++
      )
        sheet.getCell(row, col).dataValidation = {
          type: "list",
          allowBlank: true,
          formulae: [`"${column.options.join(",")}"`],
          showErrorMessage: true,
          error: "Choose a value from the list.",
        };
    }
    if (editable && column.type === "boolean") {
      for (
        let row = headerRow + 1;
        row <= Math.max(headerRow + rows.length, 1005);
        row++
      )
        sheet.getCell(row, col).dataValidation = {
          type: "list",
          allowBlank: true,
          formulae: ['"TRUE,FALSE"'],
        };
    }
  }
  sheet.getCell("B2").font = {
    name: "Calibri",
    size: 14,
    bold: true,
    color: { argb: "FF18364C" },
  };
  sheet.getRow(headerRow).height = 34;
  rows.forEach((record, index) => {
    const row = sheet.getRow(headerRow + 1 + index);
    columns.forEach((column, i) => {
      const cell = row.getCell(firstColumn + i);
      cell.value = record[column.key] ?? null;
      cell.font = {
        name: "Calibri",
        size: 10,
        color: { argb: editable ? "FF0057A3" : "FF243746" },
      };
      cell.alignment = { vertical: "top", wrapText: true };
      cell.numFmt = column.type === "number" ? "0.####" : "@";
      if (index % 2 === 0)
        cell.fill = {
          type: "pattern",
          pattern: "solid",
          fgColor: { argb: "FFF0F4F6" },
        };
    });
    const lines = Math.max(
      1,
      ...columns.map((column, i) =>
        String(record[column.key] ?? "")
          .split("\n")
          .reduce(
            (sum, line) =>
              sum +
              Math.max(
                1,
                Math.ceil(
                  line.length /
                    Math.max(
                      10,
                      (sheet.getColumn(firstColumn + i).width ?? 27) * 0.9,
                    ),
                ),
              ),
            0,
          ),
      ),
    );
    row.height = Math.min(409, Math.max(16, lines * 14 + 3));
  });
  sheet.autoFilter = {
    from: { row: headerRow, column: firstColumn },
    to: {
      row: Math.max(headerRow + rows.length, headerRow + 1),
      column: firstColumn + columns.length - 1,
    },
  };
  return sheet;
}

/** Excel generation used by both downloadable templates and populated editing exports. */
export async function writeSpreadsheet(
  kind: WorkbookKind,
  snapshot: SpreadsheetSnapshot,
  existing = false,
  namespace = randomUUID(),
) {
  const workbook = new ExcelJS.Workbook();
  workbook.creator = "Program Compass";
  workbook.created = new Date();
  workbook.calcProperties.fullCalcOnLoad = true;
  const instructions = [
    [
      "Using both workbooks",
      "Import Technology first, download its updated workbook for the saved Technology IDs, then use those IDs in Domain Planning. New keys resolve only within their own workbook.",
    ],
    [
      "Purpose",
      "Connect domain gaps to initiative, staffing, timing and technology investment decisions.",
    ],
    [
      "Workflow",
      "Fill the editable tabs, upload this .xlsx in Data Exchange, resolve row errors, review the preview, then apply.",
    ],
    [
      "New records",
      "Enter a unique Record key (for example IMP-001); leave Record ID and Revision blank. Reuse that key on links and details.",
    ],
    [
      "Existing records",
      "Use Export existing data for editing. Keep Record ID and Revision. Link/detail revisions may be omitted if the parent row includes the revision.",
    ],
    [
      "Blank cells",
      "Blank cells, omitted rows and omitted tabs preserve existing data. On new records, blanks use the documented defaults.",
    ],
    [
      "Clear a value",
      "Enter [[CLEAR]] in an optional scalar cell. Use Remove on a link, labor or product row. Omission never deletes a record.",
    ],
    [
      "Multiple records",
      "Add one row per deficiency or initiative. Link the same initiative to several deficiencies/capabilities; do not duplicate its hours or costs.",
    ],
    [
      "References",
      "Use canonical domain codes and exact existing IDs. Labels are explanatory. Positions with identical titles remain separate.",
    ],
    [
      "Revision checks",
      "When linking existing improvements/deficiencies reciprocally, include Target revision or include the target parent row with its revision.",
    ],
    [
      "Labor",
      "One contribution per position or whole team per initiative. Dates inherit the initiative when blank. Breakdown totals replace summary hours; removing the last contribution clears the summary.",
    ],
    [
      "Products",
      "One option per technology and product name (maximum 20). Selected product name must match an option exactly. Only selection is costed, replacing requirement estimates.",
    ],
    [
      "Dates and numbers",
      "Use YYYY-MM-DD dates or Excel dates, Excel numbers, TRUE/FALSE, and three-letter uppercase currency. Unknown amounts stay blank; zero means known zero.",
    ],
    [
      "Defaults",
      `New deficiencies: open, Not Assessed, opened today. Initiatives: proposed, no priority. Technology: proposed, inventory, unknown deployment, technology deficiency. Currency: ${snapshot.currency}. Optional numbers/dates/owners stay unknown; optional narratives are empty.`,
    ],
    [
      "Relationships",
      "Domain Planning uses Domain Links for domain mappings. Record Links accepts deficiency→initiative/objective; initiative→deficiency/objective/position/technology/dependency. Technology uses domain/responsibility/dependency/alternative/initiative.",
    ],
    [
      "Safe editing",
      "Never change IDs, revisions, template metadata or headers. No formulas in import cells. Save as .xlsx. Maximum 10 MiB and 20,000 populated import rows; dropdowns cover the first 1,000 rows but additional rows are accepted.",
    ],
    [
      "After apply",
      "Download the updated workbook for subsequent edits. Reusing a previously imported new key with changed content requires a fresh export. Use a new key for a different record.",
    ],
    [
      "Not imported",
      "Instructions, Field Dictionary, Examples and References are not imported. Objectives, positions, teams and responsibilities must already exist. Financial scenarios, separate cost lines and budgets are edited in their own areas.",
    ],
  ];
  table(
    workbook,
    "Instructions",
    [
      { key: "topic", label: "Topic" },
      { key: "instruction", label: "Instruction" },
    ],
    instructions.map(([topic, instruction]) => ({ topic, instruction })),
  );
  workbook.getWorksheet("Instructions")!.getColumn(3).width = 110;
  const sheets = workbookSheets(kind);
  const data: Record<string, OutputRow[]> = Object.fromEntries(
    Object.keys(sheets).map((s) => [s, []]),
  );
  const capCode = (id: string) =>
    snapshot.capabilities.find((c) => c.id === id)?.code ?? id;
  const revision = (id: string) =>
    snapshot.rows.find((r) => r.id === id)?.revision ?? "";
  const recordLinks = (
    record: PlanningRow,
    relationship: string,
    targets: string[],
  ) => {
    for (const target of targets)
      data["Record Links"].push({
        action: "Add/Update",
        kind: kindLabels[record.kind as keyof typeof kindLabels],
        record: record.id,
        revision: record.revision,
        relationship:
          relationship === "improvement" ? "initiative" : relationship,
        target,
        targetRevision: revision(target),
      });
  };
  if (existing)
    for (const record of snapshot.rows) {
      if (
        kind === "planning"
          ? record.kind !== "issue" && record.kind !== "initiative"
          : record.kind !== "technology"
      )
        continue;
      const rk = record.kind as keyof typeof parentNames;
      data[parentNames[rk]].push({
        id: record.id,
        revision: record.revision,
        ...Object.fromEntries(
          scalarColumns[rk].map((c) => [
            c.key,
            record.values[c.key] as CellValue,
          ]),
        ),
      });
      const ids = (field: string) => (record.values[field] ?? []) as string[];
      if (kind === "planning") {
        for (const id of ids("capabilityIds")) {
          const uplift = record.uplifts?.find((u) => u.capabilityId === id);
          data["Domain Links"].push({
            action: "Add/Update",
            kind: kindLabels[rk],
            record: record.id,
            revision: record.revision,
            capability: capCode(id),
            ...(record.kind === "initiative"
              ? {
                  uplift: uplift?.uplift ?? 0,
                  rationale: uplift?.rationale ?? "",
                  requiredForTarget: !ids("enhancementCapabilityIds").includes(
                    id,
                  ),
                }
              : {}),
          });
        }
        recordLinks(record, "objective", ids("objectiveIds"));
        if (record.kind === "initiative") {
          for (const [relationship, field] of [
            ["deficiency", "issueIds"],
            ["position", "positionIds"],
            ["technology", "technologyIds"],
            ["dependency", "dependencyIds"],
            ["maturity prerequisite", "maturityPrerequisiteIds"],
          ])
            recordLinks(record, relationship, ids(field));
          for (const e of record.teamEfforts ?? [])
            data.Labor.push({
              action: "Add/Update",
              record: record.id,
              revision: record.revision,
              ...e,
            });
        }
      } else {
        for (const o of record.values.productOptions as {
          name: string;
          oneTimeCost: number | null;
          annualCost: number | null;
          notes: string;
        }[])
          data["Product Options"].push({
            action: "Add/Update",
            record: record.id,
            revision: record.revision,
            ...o,
          });
        recordLinks(record, "domain", ids("capabilityIds").map(capCode));
        for (const [relationship, field] of [
          ["responsibility", "responsibilityIds"],
          ["dependency", "dependencyIds"],
          ["alternative", "alternativeIds"],
        ])
          recordLinks(record, relationship, ids(field));
        recordLinks(
          record,
          "improvement",
          snapshot.rows
            .filter(
              (r) =>
                r.kind === "initiative" &&
                (r.values.technologyIds as string[]).includes(record.id),
            )
            .map((r) => r.id),
        );
      }
    }
  for (const [name, columns] of Object.entries(sheets))
    table(workbook, name, columns, data[name], true);
  const dictionary = Object.entries(sheets).flatMap(([sheet, columns]) =>
    columns.map((column) => ({
      sheet,
      field: column.label,
      type: column.type ?? "text",
      rule:
        column.help ??
        (column.options
          ? `Choose ${column.options.join(", ")}.`
          : column.label.endsWith("*")
            ? "Required for new records / this detail row."
            : "Optional; blank preserves existing value."),
      clear: column.clear ? "[[CLEAR]]" : "Cannot clear",
    })),
  );
  table(
    workbook,
    "Field Dictionary",
    ["sheet", "field", "type", "rule", "clear"].map((key) => ({
      key,
      label: key,
    })),
    dictionary,
  );
  const examples =
    kind === "planning"
      ? [
          [
            "Deficiencies",
            "DEF-001",
            "Access review backlog",
            "Link GV.01 on Domain Links.",
          ],
          [
            "Deficiencies",
            "DEF-002",
            "Unclear review ownership",
            "Link GV.01 on Domain Links.",
          ],
          [
            "Initiatives",
            "IMP-001",
            "Automate access reviews",
            "Link GV.01; Record Links: deficiency DEF-001 and deficiency DEF-002. One shared record, one labor estimate.",
          ],
          [
            "Initiatives",
            "IMP-002",
            "Assign review ownership",
            "Link GV.01 and deficiency DEF-002.",
          ],
          [
            "Initiatives",
            "IMP-003",
            "Measure review performance",
            "Link GV.01; dependency IMP-001.",
          ],
        ]
      : [
          [
            "Technologies",
            "TECH-001",
            "Access governance platform",
            "Decision acquisition; selected product Candidate A; currency USD.",
          ],
          [
            "Product Options",
            "TECH-001",
            "Candidate A",
            "Add/Update; one-time cost 1000; annual cost 5000.",
          ],
          [
            "Product Options",
            "TECH-001",
            "Candidate B",
            "Add/Update; one-time cost 2000; annual cost 6000. Alternative is not added to selected costs.",
          ],
          [
            "Record Links",
            "TECH-001",
            "domain / GV.01",
            "Add/Update; Record type Technology. Other supported links include initiative, responsibility and dependency.",
          ],
        ];
  table(
    workbook,
    "Examples",
    ["sheet", "key", "example", "guidance"].map((key) => ({ key, label: key })),
    examples.map(([sheet, key, example, guidance]) => ({
      sheet,
      key,
      example,
      guidance,
    })),
  );
  const refs: OutputRow[] = [
    ...snapshot.capabilities.map((r) => ({
      type: "Domain",
      id: r.code,
      label: r.name,
      context: r.id,
    })),
    ...(snapshot.pillars ?? []).map((r) => ({
      type: "Pillar",
      id: r.id,
      label: r.name,
    })),
    ...snapshot.teams.map((r) => ({ type: "Team", id: r.id, label: r.name })),
    ...snapshot.positions.map((r) => ({
      type: "Position",
      id: r.id,
      label: r.title,
      context: `${snapshot.teams.find((t) => t.id === r.teamId)?.name ?? "No team"} · ${r.status} · ${r.teamId ?? ""}`,
    })),
    ...snapshot.objectives.map((r) => ({
      type: "Objective",
      id: r.id,
      label: r.title,
    })),
    ...snapshot.rows.map((r) => ({
      type: r.kind === "responsibility" ? "Responsibility" : kindLabels[r.kind],
      id: r.id,
      label: String(r.values.title),
      revision: r.revision,
    })),
  ];
  table(
    workbook,
    "References",
    ["type", "id", "label", "context", "revision"].map((key) => ({
      key,
      label: key,
    })),
    refs,
  );
  const lists = workbook.addWorksheet("Reference Lists", {
    state: "veryHidden",
  });
  const referenceLists = [
    ["Positions", snapshot.positions.map((p) => p.id)],
    ["Teams", snapshot.teams.map((t) => t.id)],
    ["Pillars", (snapshot.pillars ?? []).map((p) => p.id)],
    ["Domains", snapshot.capabilities.map((c) => c.code)],
  ] as const;
  referenceLists.forEach(([name, values], index) => {
    values.forEach((v, row) => {
      lists.getCell(row + 1, index + 1).value = v;
    });
    if (values.length)
      workbook.definedNames.add(
        `'Reference Lists'!$${String.fromCharCode(65 + index)}$1:$${String.fromCharCode(65 + index)}$${values.length}`,
        name,
      );
  });
  for (const [name, columns] of Object.entries(sheets)) {
    const sheet = workbook.getWorksheet(name)!;
    columns.forEach((column, index) => {
      const refName =
        column.key === "ownerId" || column.key === "positionId"
          ? "Positions"
          : column.key === "pillarId"
            ? "Pillars"
            : column.key === "teamId"
              ? "Teams"
              : column.key === "capability"
                ? "Domains"
                : null;
      const values = referenceLists.find(([n]) => n === refName)?.[1];
      if (!refName || !values?.length) return;
      for (
        let row = headerRow + 1;
        row <= Math.max(headerRow + data[name].length, 1005);
        row++
      )
        sheet.getCell(row, firstColumn + index).dataValidation = {
          type: "list",
          allowBlank: true,
          formulae: [refName],
          showErrorMessage: true,
          errorStyle: "warning",
          error:
            "Choose an ID from References; [[CLEAR]] clears an optional value.",
        };
    });
  }
  const meta = workbook.addWorksheet("Template", { state: "veryHidden" });
  meta.addRows([
    ["format", spreadsheetFormat],
    ["version", spreadsheetVersion],
    ["kind", kind],
    ["namespace", namespace],
  ]);
  return Buffer.from(await workbook.xlsx.writeBuffer());
}

/** Read typed values; formula caches are never accepted as authored input. */
export async function readSpreadsheet(
  bytes: Buffer,
): Promise<SpreadsheetInput> {
  function invalid(message: string): never {
    throw new SpreadsheetError([
      { sheet: "Template", row: 1, column: "Workbook", message },
    ]);
  }
  if (!bytes.length || bytes.length > spreadsheetMaxBytes)
    invalid("Use an .xlsx workbook of at most 10 MiB.");
  if (bytes.length < 4 || bytes.readUInt16LE(0) !== 0x4b50)
    invalid("File is not an Excel .xlsx workbook.");
  const workbook = new ExcelJS.Workbook();
  try {
    // Notes are not import data. ExcelJS assumes its own comment/VML part paths,
    // while other spreadsheet editors legitimately use different package paths.
    // Ignore annotation relationships in memory; preserve every authored cell
    // and the original file, including formula/error cells that validation rejects.
    const archive = await JSZip.loadAsync(bytes);
    let annotationsRemoved = false;
    for (const entry of archive.file(/^xl\/worksheets\/_rels\/[^/]+\.rels$/)) {
      const xml = await entry.async("string");
      const normalized = xml.replace(
        /<(?:\w+:)?Relationship\b[^>]*\/>/g,
        (relationship) =>
          /\bType\s*=\s*(["'])[^"']*\/(?:comments|vmlDrawing)\1/.test(
            relationship,
          )
            ? ""
            : relationship,
      );
      if (normalized !== xml) {
        archive.file(entry.name, normalized);
        annotationsRemoved = true;
      }
    }
    const input = annotationsRemoved
      ? await archive.generateAsync({ type: "nodebuffer" })
      : bytes;
    await workbook.xlsx.load(input as unknown as ExcelJS.Buffer);
  } catch {
    invalid(
      "Cannot read this workbook. Download a current .xlsx template and try again.",
    );
  }
  const meta = workbook.getWorksheet("Template");
  if (
    !meta ||
    meta.getCell("A1").value !== "format" ||
    meta.getCell("B1").value !== spreadsheetFormat ||
    meta.getCell("B2").value !== spreadsheetVersion
  )
    invalid("Unsupported template version. Download a current template.");
  const kind = meta.getCell("B3").value;
  const namespace = meta.getCell("B4").value;
  if (
    (kind !== "planning" && kind !== "technology") ||
    typeof namespace !== "string"
  )
    invalid("Invalid workbook metadata. Download a current template.");
  const sheets = workbookSheets(kind);
  const rows: SpreadsheetRow[] = [];
  const issues: SpreadsheetError["issues"] = [];
  const ignored = new Set([
    "Instructions",
    "Field Dictionary",
    "Examples",
    "References",
    "Template",
    "Reference Lists",
  ]);
  for (const sheet of workbook.worksheets) {
    if (ignored.has(sheet.name)) continue;
    const currentSheetName =
      sheet.name === "Improvements"
        ? "Initiatives"
        : sheet.name === "Capability Links"
          ? "Domain Links"
          : sheet.name;
    let columns = Object.hasOwn(sheets, currentSheetName)
      ? sheets[currentSheetName]
      : undefined;
    if (!columns)
      invalid(
        `Unexpected worksheet ${sheet.name}. Keep notes on Instructions or Examples.`,
      );
    // Pillar ID is appended so existing version-1 team labor workbooks retain their column positions.
    if (
      sheet.name === "Labor" &&
      !sheet.getCell(headerRow, firstColumn + columns.length - 1).value
    )
      columns = columns.filter((c) => c.key !== "pillarId");
    columns.forEach((column, index) => {
      const header = sheet.getCell(headerRow, firstColumn + index).value;
      // Existing version-1 editing workbooks remain valid after widening the scale.
      const priorUpliftHeader =
        column.key === "uplift" && header === "Maturity uplift (0-4)";
      const currentHeader =
        typeof header === "string"
          ? header
              .replaceAll("Capability", "Domain")
              .replaceAll("capability", "domain")
              .replaceAll("Improvement", "Initiative")
              .replaceAll("improvement", "initiative")
          : header;
      if (currentHeader !== column.label && !priorUpliftHeader)
        issues.push({
          sheet: sheet.name,
          row: headerRow,
          column: column.label,
          message:
            "Missing or changed header. Restore it from a current template.",
        });
    });
    sheet.eachRow((row, rowIndex) => {
      if (rowIndex <= headerRow) return;
      const cells: Record<string, CellValue> = {};
      let populated = false;
      row.eachCell((cell, colIndex) => {
        if (cell.value === null || cell.value === "") return;
        populated = true;
        const column = columns[colIndex - firstColumn];
        if (!column) {
          issues.push({
            sheet: sheet.name,
            row: rowIndex,
            column: cell.address,
            message: "Unexpected populated column. Use the template columns.",
          });
          return;
        }
        const v = cell.value;
        if (typeof v === "object" && !(v instanceof Date)) {
          issues.push({
            sheet: sheet.name,
            row: rowIndex,
            column: column.label,
            message:
              "Use a plain value; formulas, errors, links and rich text are not accepted.",
          });
          return;
        }
        if (v instanceof Date) {
          if (column.type !== "date" || !Number.isFinite(v.getTime()))
            issues.push({
              sheet: sheet.name,
              row: rowIndex,
              column: column.label,
              message: "Enter a date only in a date column.",
            });
          else cells[column.key] = v.toISOString().slice(0, 10);
        } else if (
          column.type === "boolean" &&
          typeof v === "string" &&
          /^(TRUE|FALSE)$/i.test(v)
        )
          cells[column.key] = v.toUpperCase() === "TRUE";
        else
          cells[column.key] =
            typeof v === "string" ? v.trim() : (v as CellValue);
      });
      if (populated)
        rows.push({ sheet: currentSheetName, row: rowIndex, cells });
      if (rows.length > spreadsheetMaxRows)
        invalid("Maximum 20,000 populated import rows.");
    });
  }
  if (!Object.keys(sheets).some((name) => workbook.getWorksheet(name)))
    invalid("No import worksheets found. Download a current template.");
  if (issues.length) throw new SpreadsheetError(issues.slice(0, 200));
  return {
    format: spreadsheetFormat,
    version: spreadsheetVersion,
    kind,
    namespace,
    rows,
  };
}
