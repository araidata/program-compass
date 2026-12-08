import { laborPositionMatches } from "./labor";
import { MAX_LEVEL } from "./maturity";
import { createHash } from "node:crypto";
import { z } from "zod";
import {
  planningSchemas,
  teamEffortInput,
  teamEffortsInput,
  dependencyCycle,
  type PlanningRow,
  type FieldValue,
} from "./planning";
import { newPlanningValues } from "./planning-defaults";
import { defaultMethodValues } from "./methods";
import { productOptionInput, type ProductOption } from "./improvements";
import {
  clearCell,
  kindFromLabel,
  parentSheets,
  scalarColumns,
  SpreadsheetError,
  spreadsheetFormat,
  spreadsheetMaxRows,
  spreadsheetVersion,
  workbookSheets,
  type RecordKind,
  type SpreadsheetInput,
  type SpreadsheetIssue,
  type SpreadsheetRow,
  type Column,
  type CellValue,
} from "./spreadsheet-contract";

export type SpreadsheetSnapshot = {
  rows: PlanningRow[];
  capabilities: { id: string; code: string; name: string }[];
  positions: {
    id: string;
    title: string;
    pillarId?: string | null;
    teamId: string | null;
    status: string;
  }[];
  pillars?: { id: string; name: string }[];
  teams: { id: string; name: string }[];
  objectives: { id: string; title: string }[];
  currency: string;
};
export type SpreadsheetChange = {
  id: string;
  kind: RecordKind;
  action: "create" | "update";
  before: PlanningRow | null;
  after: PlanningRow;
};
export type SpreadsheetPlan = {
  format: typeof spreadsheetFormat;
  version: number;
  kind: SpreadsheetInput["kind"];
  namespace: string;
  changes: SpreadsheetChange[];
};
export function spreadsheetRecordId(
  namespace: string,
  kind: string,
  key: string,
) {
  const hash = createHash("sha256")
    .update(`${namespace}\0${kind}\0${key}`)
    .digest("hex");
  return `${hash.slice(0, 8)}-${hash.slice(8, 12)}-5${hash.slice(13, 16)}-a${hash.slice(17, 20)}-${hash.slice(20, 32)}`;
}
const blank = (v: CellValue | undefined) =>
  v === undefined || v === null || v === "";
// PostgreSQL JSONB reorders object properties. Object key order is not a change
// to a product option (array order and every entered value remain significant).
function orderedContent(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(orderedContent);
  if (value !== null && typeof value === "object")
    return Object.fromEntries(
      Object.entries(value)
        .sort(([a], [b]) => a.localeCompare(b))
        .map(([key, entry]) => [key, orderedContent(entry)]),
    );
  return value;
}
export const recordContent = (r: PlanningRow) =>
  JSON.stringify(
    orderedContent({
      values: Object.fromEntries(
        Object.entries(r.values)
          .sort(([a], [b]) => a.localeCompare(b))
          .map(([key, value]) => [
            key,
            Array.isArray(value) && value.every((v) => typeof v === "string")
              ? [...value].sort()
              : value,
          ]),
      ),
      uplifts: [...(r.uplifts ?? [])].sort((a, b) =>
        a.capabilityId.localeCompare(b.capabilityId),
      ),
      teamEfforts: [...(r.teamEfforts ?? [])]
        .map((e) => ({
          ...e,
          pillarId: e.pillarId ?? null,
          recurringHoursPerMonth: e.recurringHoursPerMonth ?? null,
          contributionRole: e.contributionRole ?? null,
          supportOrder: e.supportOrder ?? null,
          positionId: e.positionId ?? null,
          role: "",
        }))
        .sort((a, b) =>
          `${a.teamId}:${a.pillarId}:${a.positionId}`.localeCompare(
            `${b.teamId}:${b.pillarId}:${b.positionId}`,
          ),
        ),
    }),
  );

/** Merge explicit cell/row edits onto a read-only snapshot; never writes to a database. */
export function compileSpreadsheet(
  input: SpreadsheetInput,
  snapshot: SpreadsheetSnapshot,
  day = new Date().toISOString().slice(0, 10),
): SpreadsheetPlan {
  input = {
    ...input,
    rows: input.rows.map((row) => ({
      ...row,
      sheet:
        row.sheet === "Improvements"
          ? "Initiatives"
          : row.sheet === "Capability Links"
            ? "Domain Links"
            : row.sheet,
      cells: {
        ...row.cells,
        ...(row.cells.relationship === "domain"
          ? { relationship: "capability" }
          : row.cells.relationship === "initiative"
            ? { relationship: "improvement" }
            : {}),
      },
    })),
  };
  const issues: SpreadsheetIssue[] = [];
  let errorStatus = 400;
  function fail(
    row: SpreadsheetRow,
    column: string,
    message: string,
    status = 400,
  ): never {
    throw new SpreadsheetError(
      [{ sheet: row.sheet, row: row.row, column, message }],
      status,
    );
  }
  function collect(row: SpreadsheetRow, run: () => void) {
    try {
      run();
    } catch (error) {
      if (error instanceof SpreadsheetError) {
        issues.push(...error.issues);
        if (error.status === 409) errorStatus = 409;
      } else if (error instanceof z.ZodError)
        issues.push(
          ...error.issues.map((e) => ({
            sheet: row.sheet,
            row: row.row,
            column:
              workbookSheets(input.kind)[row.sheet]?.find(
                (c) => c.key === e.path[0],
              )?.label ??
              (e.path.join(".") || "Record"),
            message: e.message,
          })),
        );
      else throw error;
    }
  }
  const metaRow: SpreadsheetRow = { sheet: "Template", row: 1, cells: {} };
  if (
    input.format !== spreadsheetFormat ||
    input.version !== spreadsheetVersion ||
    !["planning", "technology"].includes(input.kind) ||
    !z.uuid().safeParse(input.namespace).success
  )
    fail(
      metaRow,
      "Metadata",
      "Unsupported template. Download a current template.",
    );
  if (input.rows.length > spreadsheetMaxRows)
    fail(metaRow, "Rows", "Maximum 20,000 populated import rows.");
  const originals = new Map(snapshot.rows.map((r) => [r.id, r]));
  const records = new Map(snapshot.rows.map((r) => [r.id, structuredClone(r)]));
  const aliases = new Map<string, string>();
  const suppliedRevisions = new Map<string, string>();
  const locations = new Map<string, SpreadsheetRow>();
  const dependencyRows = new Map<string, SpreadsheetRow>();
  const alternativeRows = new Map<string, SpreadsheetRow>();
  const retries = new Set<string>();
  const touched = new Set<string>();
  const parentIds = new Set<string>();
  function str(row: SpreadsheetRow, key: string, required = true) {
    const value = row.cells[key];
    if (blank(value) && !required) return "";
    if (typeof value !== "string" || !value.trim() || value === clearCell)
      fail(row, key, "Enter a value from the template or reference list.");
    return value.trim();
  }
  function type(row: SpreadsheetRow): RecordKind {
    const label = str(row, "kind");
    const kind = Object.hasOwn(kindFromLabel, label)
      ? kindFromLabel[label as keyof typeof kindFromLabel]
      : undefined;
    if (!kind)
      fail(row, "Record type", "Use Deficiency, Initiative or Technology.");
    if (
      (input.kind === "planning" && kind === "technology") ||
      (input.kind === "technology" && kind !== "technology")
    )
      fail(row, "Record type", "Use the workbook for this record type.");
    return kind;
  }
  function ref(row: SpreadsheetRow, key: string, kind: string) {
    const entered = str(row, key);
    const id = aliases.get(entered) ?? entered;
    const found = records.get(id);
    if (!found || found.kind !== kind)
      fail(
        row,
        key,
        `Unknown ${kind} key/ID. Use a new parent-row key or an existing ID from References.`,
      );
    return found;
  }
  function touch(
    row: SpreadsheetRow,
    record: PlanningRow,
    revisionKey = "revision",
  ) {
    const original = originals.get(record.id);
    const given =
      str(row, revisionKey, false) || suppliedRevisions.get(record.id);
    if (original && !retries.has(record.id) && given !== original.revision)
      fail(
        row,
        revisionKey,
        "Missing or stale revision. Export existing data again.",
        409,
      );
    touched.add(record.id);
    if (!locations.has(record.id)) locations.set(record.id, row);
  }
  function value(
    row: SpreadsheetRow,
    column: Column,
    previous: FieldValue | undefined,
  ): FieldValue | undefined {
    const entered = row.cells[column.key];
    if (blank(entered)) return previous;
    if (entered === clearCell) {
      if (!column.clear)
        fail(row, column.label, "This field cannot be cleared.");
      return column.clear === "empty" ? "" : null;
    }
    if (column.type === "number") {
      if (typeof entered !== "number" || !Number.isFinite(entered))
        fail(row, column.label, "Enter an Excel number; zero is valid.");
    } else if (column.type === "boolean") {
      if (typeof entered !== "boolean")
        fail(row, column.label, "Enter TRUE or FALSE.");
    } else if (typeof entered !== "string")
      fail(row, column.label, "Enter text or an ISO date (YYYY-MM-DD).");
    if (column.options && !column.options.includes(String(entered)))
      fail(row, column.label, `Choose one of: ${column.options.join(", ")}.`);
    return entered!;
  }
  const allowedParents =
    input.kind === "planning"
      ? ["Deficiencies", "Initiatives"]
      : ["Technologies"];
  // Register every parent first, so link/detail rows may reference any later parent.
  for (const row of input.rows.filter((r) =>
    Object.hasOwn(parentSheets, r.sheet),
  ))
    collect(row, () => {
      if (!allowedParents.includes(row.sheet))
        fail(row, "Worksheet", "Record type does not belong to this workbook.");
      const kind = parentSheets[row.sheet as keyof typeof parentSheets];
      const enteredId = str(row, "id", false);
      const key = str(row, "key", false);
      if (!enteredId && !key)
        fail(row, "Record key", "Enter a unique key for this new record.");
      if (
        key &&
        (!/^[A-Za-z0-9][A-Za-z0-9_.-]{0,99}$/.test(key) ||
          aliases.has(key) ||
          originals.has(key))
      )
        fail(
          row,
          "Record key",
          "Use a unique key of up to 100 letters, numbers, dots, hyphens or underscores.",
        );
      const id = enteredId || spreadsheetRecordId(input.namespace, kind, key);
      if (parentIds.has(id))
        fail(
          row,
          "Record ID",
          "Each record may appear once on a parent sheet.",
        );
      const existing = originals.get(id);
      if (enteredId && (!existing || existing.kind !== kind))
        fail(
          row,
          "Record ID",
          "Unknown ID or wrong record type. Leave ID blank for a new record.",
        );
      if (existing && !enteredId) retries.add(id);
      if (key) aliases.set(key, id);
      parentIds.add(id);
      if (!existing)
        records.set(id, {
          id,
          kind,
          revision: "",
          values: newPlanningValues(
            kind,
            { ...defaultMethodValues, currency: snapshot.currency },
            day,
          ),
          ...(kind === "initiative" ? { uplifts: [], teamEfforts: [] } : {}),
        });
      suppliedRevisions.set(id, str(row, "revision", false));
      locations.set(id, row);
      touch(row, records.get(id)!);
      const record = records.get(id)!;
      for (const column of scalarColumns[kind])
        record.values[column.key] =
          value(row, column, record.values[column.key]) ?? null;
    });
  const seen = new Set<string>();
  function unique(row: SpreadsheetRow, identity: string) {
    if (seen.has(identity))
      fail(
        row,
        "Row",
        "Duplicate detail/link identity. Keep one action for each relationship or detail row.",
      );
    seen.add(identity);
  }
  function updateIds(
    record: PlanningRow,
    field: string,
    target: string,
    remove: boolean,
  ) {
    const ids = new Set(record.values[field] as string[]);
    if (remove) ids.delete(target);
    else ids.add(target);
    record.values[field] = [...ids];
  }
  function applyFields(
    row: SpreadsheetRow,
    columns: Column[],
    previous: Record<string, unknown>,
  ) {
    const result = { ...previous };
    for (const column of columns)
      result[column.key] =
        value(row, column, result[column.key] as FieldValue) ?? null;
    return result;
  }
  for (const row of input.rows.filter(
    (r) => !Object.hasOwn(parentSheets, r.sheet),
  ))
    collect(row, () => {
      const action = str(row, "action");
      if (!["Add/Update", "Remove"].includes(action))
        fail(row, "Action", "Choose Add/Update or Remove.");
      const remove = action === "Remove";
      if (row.sheet === "Labor" || row.sheet === "Product Options") {
        if ((row.sheet === "Labor") !== (input.kind === "planning"))
          fail(
            row,
            "Worksheet",
            "This detail tab does not belong to the workbook.",
          );
        const record = ref(
          row,
          "record",
          row.sheet === "Labor" ? "initiative" : "technology",
        );
        touch(row, record);
        if (row.sheet === "Labor") {
          const teamId = str(row, "teamId", false) || null;
          const pillarId = str(row, "pillarId", false) || null;
          const positionId = str(row, "positionId", false) || null;
          unique(
            row,
            `labor:${record.id}:${positionId ?? (pillarId ? `pillar:${pillarId}` : `team:${teamId}`)}`,
          );
          const efforts = record.teamEfforts ?? [];
          const previous = efforts.find((e) =>
            positionId
              ? e.positionId === positionId
              : !e.positionId &&
                e.teamId === teamId &&
                (e.pillarId ?? null) === pillarId,
          );
          record.teamEfforts = efforts.filter((e) => e !== previous);
          if (!remove) {
            const merged = applyFields(
              row,
              [
                { key: "hours", label: "Hours", type: "number" },
                {
                  key: "recurringHoursPerMonth",
                  label: "Ongoing hours per month",
                  type: "number",
                  clear: "null",
                },
                {
                  key: "contributionRole",
                  label: "Contribution role",
                  clear: "null",
                },
                {
                  key: "supportOrder",
                  label: "Support order",
                  type: "number",
                  clear: "null",
                },
                {
                  key: "startDate",
                  label: "Start date",
                  type: "date",
                  clear: "null",
                },
                {
                  key: "endDate",
                  label: "End date",
                  type: "date",
                  clear: "null",
                },
                { key: "notes", label: "Notes", clear: "empty" },
              ],
              previous ?? {
                hours: null,
                recurringHoursPerMonth: null,
                contributionRole: null,
                supportOrder: null,
                startDate: null,
                endDate: null,
                notes: "",
              },
            );
            const effort = teamEffortInput.parse({
              ...merged,
              teamId,
              pillarId,
              positionId,
              role: "",
            });
            if (pillarId && !snapshot.pillars?.some((p) => p.id === pillarId))
              fail(
                row,
                "Pillar ID",
                "Pillar not found. Use an ID from References.",
              );
            if (teamId && !snapshot.teams.some((t) => t.id === teamId))
              fail(
                row,
                "Team ID",
                "Team not found. Use an ID from References.",
              );
            if (
              positionId &&
              !snapshot.positions.some(
                (p) =>
                  p.id === positionId &&
                  laborPositionMatches(effort, p) &&
                  p.status !== "eliminated",
              )
            )
              fail(
                row,
                "Position ID",
                "Position must belong to its team and must not be eliminated.",
              );
            record.teamEfforts.push(effort);
          }
          if (record.teamEfforts.some((e) => e.recurringHoursPerMonth != null))
            record.values.recurringHoursPerMonth = record.teamEfforts.reduce(
              (s, e) => s + (e.recurringHoursPerMonth ?? 0),
              0,
            );
          else if (previous?.recurringHoursPerMonth != null)
            record.values.recurringHoursPerMonth = null;
          record.values.effortHours = record.teamEfforts.length
            ? record.teamEfforts.reduce((s, e) => s + e.hours, 0)
            : null;
        } else {
          const name = str(row, "name");
          unique(row, `product:${record.id}:${name.toLowerCase()}`);
          const options = record.values.productOptions as ProductOption[];
          const previous = options.find((o) => o.name === name);
          if (remove && record.values.selectedOption === name)
            fail(
              row,
              "Product name",
              "Selected product cannot be removed. Clear Selected product name or select another product on Technologies first.",
            );
          const previousIndex = previous
            ? options.indexOf(previous)
            : options.length;
          if (remove)
            record.values.productOptions = options.filter(
              (o) => o !== previous,
            );
          if (!remove) {
            const merged = applyFields(
              row,
              [
                {
                  key: "oneTimeCost",
                  label: "One-time cost",
                  type: "number",
                  clear: "null",
                },
                {
                  key: "annualCost",
                  label: "Annual cost",
                  type: "number",
                  clear: "null",
                },
                { key: "notes", label: "Notes", clear: "empty" },
              ],
              previous ?? { oneTimeCost: null, annualCost: null, notes: "" },
            );
            const option = productOptionInput.parse({
              ...merged,
              name,
            });
            options.splice(previousIndex, previous ? 1 : 0, option);
          }
        }
        return;
      }
      const kind = type(row);
      const record = ref(row, "record", kind);
      touch(row, record);
      if (row.sheet === "Domain Links") {
        const capability = snapshot.capabilities.find(
          (c) => c.code === str(row, "capability"),
        );
        if (!capability)
          fail(
            row,
            "Domain code",
            "Use a canonical code from References, such as GV.01.",
          );
        unique(row, `domain:${record.id}:${capability.id}`);
        updateIds(record, "capabilityIds", capability.id, remove);
        if (kind === "initiative") {
          const old = record.uplifts?.find(
            (u) => u.capabilityId === capability.id,
          );
          record.uplifts =
            record.uplifts?.filter((u) => u.capabilityId !== capability.id) ??
            [];
          if (!remove) {
            const uplift = value(
              row,
              { key: "uplift", label: "Maturity uplift", type: "number" },
              old?.uplift ?? 0,
            ) as number;
            const rationale = value(
              row,
              { key: "rationale", label: "Uplift rationale", clear: "empty" },
              old?.rationale ?? String(record.values.justification),
            ) as string;
            if (!Number.isInteger(uplift) || uplift < 0 || uplift > MAX_LEVEL)
              fail(
                row,
                "Maturity uplift (0-6)",
                "Enter an integer from 0 to 6.",
              );
            if (rationale.length > 4000)
              fail(row, "Uplift rationale", "Use at most 4,000 characters.");
            const wasRequired = !(
              record.values.enhancementCapabilityIds as string[]
            ).includes(capability.id);
            const required = value(
              row,
              {
                key: "requiredForTarget",
                label: "Required for target",
                type: "boolean",
              },
              wasRequired,
            ) as boolean;
            record.uplifts.push({
              capabilityId: capability.id,
              uplift,
              rationale,
            });
            updateIds(
              record,
              "enhancementCapabilityIds",
              capability.id,
              required,
            );
          } else
            updateIds(record, "enhancementCapabilityIds", capability.id, true);
        } else if (
          ["uplift", "rationale", "requiredForTarget"].some(
            (k) => !blank(row.cells[k]),
          )
        )
          fail(
            row,
            "Maturity uplift",
            "Uplift fields apply only to initiatives.",
          );
        return;
      }
      if (row.sheet !== "Record Links")
        fail(row, "Worksheet", "Unknown import worksheet.");
      const relationship = str(row, "relationship");
      const configs: Record<
        string,
        Record<string, [string, string, string?]>
      > = {
        issue: {
          improvement: ["initiativeIds", "initiative", "issueIds"],
          objective: ["objectiveIds", "objective"],
        },
        initiative: {
          deficiency: ["issueIds", "issue", "initiativeIds"],
          objective: ["objectiveIds", "objective"],
          position: ["positionIds", "position"],
          technology: ["technologyIds", "technology"],
          dependency: ["dependencyIds", "initiative"],
          "maturity prerequisite": ["maturityPrerequisiteIds", "initiative"],
        },
        technology: {
          capability: ["capabilityIds", "capability"],
          responsibility: ["responsibilityIds", "responsibility"],
          dependency: ["dependencyIds", "technology"],
          alternative: ["alternativeIds", "technology"],
          improvement: ["technologyIds", "initiative"],
        },
      };
      const config = Object.hasOwn(configs[kind], relationship)
        ? configs[kind][relationship]
        : undefined;
      if (!config)
        fail(
          row,
          "Relationship",
          "This relationship is not supported for the selected record type.",
        );
      const [field, targetKind, inverse] = config;
      if (field === "dependencyIds") dependencyRows.set(record.id, row);
      if (field === "alternativeIds") alternativeRows.set(record.id, row);
      const entered = str(row, "target");
      let targetId = aliases.get(entered) ?? entered;
      if (targetKind === "capability") {
        const capability = snapshot.capabilities.find(
          (c) => c.code === entered,
        );
        if (!capability)
          fail(row, "Target", "Use a canonical domain code from References.");
        targetId = capability.id;
      } else if (targetKind === "position" || targetKind === "objective") {
        if (
          !(
            targetKind === "position" ? snapshot.positions : snapshot.objectives
          ).some((p) => p.id === targetId)
        )
          fail(row, "Target", "Use an existing ID from References.");
      } else ref(row, "target", targetKind);
      const identity = inverse
        ? `issue-improvement:${[record.id, targetId].sort().join(":")}`
        : kind === "technology" && relationship === "improvement"
          ? `technology:${targetId}:${record.id}`
          : `${relationship}:${record.id}:${targetId}`;
      unique(row, identity);
      if (kind === "technology" && relationship === "improvement") {
        const target = records.get(targetId)!;
        touch(row, target, "targetRevision");
        updateIds(target, "technologyIds", record.id, remove);
      } else {
        updateIds(record, field, targetId, remove);
        if (inverse) {
          const target = records.get(targetId)!;
          touch(row, target, "targetRevision");
          updateIds(target, inverse, record.id, remove);
        }
      }
    });
  // Validate the resulting graph, rather than an arbitrary intermediate row order.
  for (const id of touched) {
    const record = records.get(id)!;
    const row = locations.get(id)!;
    collect(row, () => {
      const parsed = planningSchemas[record.kind].parse(
        record.values,
      ) as Record<string, FieldValue>;
      record.values = parsed;
      if (
        record.values.ownerId &&
        !snapshot.positions.some((p) => p.id === record.values.ownerId)
      )
        fail(
          row,
          "Accountable position ID",
          "Position not found. Use an ID from References.",
        );
      if (
        record.values.teamId &&
        !snapshot.teams.some((t) => t.id === record.values.teamId)
      )
        fail(
          row,
          "Responsible team ID",
          "Team not found. Use an ID from References.",
        );
      if (record.kind === "initiative") {
        const graph = [...records.values()]
          .filter((r) => r.kind === "initiative")
          .map((r) => ({
            id: r.id,
            dependencies: (r.values.maturityPrerequisiteIds as string[]) ?? [],
          }));
        if (
          dependencyCycle(
            graph,
            id,
            (record.values.maturityPrerequisiteIds as string[]) ?? [],
          )
        )
          fail(
            row,
            "Maturity advancement prerequisites",
            "Maturity prerequisites cannot contain a cycle.",
          );
        teamEffortsInput.parse(record.teamEfforts ?? []);
        for (const e of record.teamEfforts ?? []) {
          if (e.pillarId && !snapshot.pillars?.some((p) => p.id === e.pillarId))
            fail(row, "Labor / Pillar ID", "Pillar not found.");
          if (e.teamId && !snapshot.teams.some((t) => t.id === e.teamId))
            fail(row, "Labor / Team ID", "Team not found.");
          if (
            e.positionId &&
            !snapshot.positions.some(
              (p) =>
                p.id === e.positionId &&
                laborPositionMatches(e, p) &&
                p.status !== "eliminated",
            )
          )
            fail(
              row,
              "Labor / Position ID",
              "Position must belong to its team and must not be eliminated.",
            );
        }
        for (const u of record.uplifts ?? []) {
          if (
            !Number.isInteger(u.uplift) ||
            u.uplift < 0 ||
            u.uplift > MAX_LEVEL ||
            typeof u.rationale !== "string" ||
            u.rationale.length > 4000
          )
            fail(
              row,
              "Domain Links / Maturity uplift",
              "Use an integer 0–6 and a rationale of at most 4,000 characters.",
            );
        }
      }
      if (record.kind === "technology") {
        for (const [key, label] of [
          ["owningDepartmentId", "Owning department ID"],
          ["payingDepartmentId", "Paying department ID"],
        ]) {
          if (
            record.values[key] &&
            !snapshot.teams.some((t) => t.id === record.values[key])
          )
            fail(
              row,
              label,
              "Department not found. Use a team ID from References.",
            );
        }
        if ((record.values.alternativeIds as string[]).includes(id))
          fail(
            alternativeRows.get(id) ?? row,
            "Relationship",
            "A technology cannot be its own alternative.",
          );
        if (
          record.values.startDate &&
          record.values.retirementDate &&
          record.values.retirementDate < record.values.startDate
        )
          fail(row, "Retirement date", "Retirement cannot precede deployment.");
      }
      if (record.kind === "initiative" || record.kind === "technology") {
        const graph = [...records.values()]
          .filter((r) => r.kind === record.kind)
          .map((r) => ({
            id: r.id,
            dependencies: r.values.dependencyIds as string[],
          }));
        if (dependencyCycle(graph, id, record.values.dependencyIds as string[]))
          fail(
            dependencyRows.get(id) ?? row,
            "Relationship",
            "Dependencies cannot contain a cycle.",
          );
      }
      // A replay of an original add-only row can be a no-op, never an unversioned edit.
      if (
        retries.has(id) &&
        recordContent(record) !== recordContent(originals.get(id)!)
      )
        fail(
          row,
          "Record key",
          "This key was already imported with different content. Export existing data to edit it.",
        );
    });
  }
  if (issues.length)
    throw new SpreadsheetError(issues.slice(0, 200), errorStatus);
  const changes: SpreadsheetChange[] = [...touched].flatMap((id) => {
    const before = originals.get(id) ?? null;
    const after = records.get(id)!;
    return before && recordContent(before) === recordContent(after)
      ? []
      : [
          {
            id,
            kind: after.kind as RecordKind,
            action: before ? "update" : "create",
            before,
            after,
          },
        ];
  });
  return {
    format: spreadsheetFormat,
    version: spreadsheetVersion,
    kind: input.kind,
    namespace: input.namespace,
    changes,
  };
}
