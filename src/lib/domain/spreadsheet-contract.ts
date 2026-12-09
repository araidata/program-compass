import { improvementStatuses } from "./improvements";

export const spreadsheetVersion = 1;
export const spreadsheetFormat = "program-compass-spreadsheet";
export const spreadsheetMaxBytes = 10 * 1024 * 1024;
export const spreadsheetMaxRows = 20_000;
export const clearCell = "[[CLEAR]]";
export type WorkbookKind = "planning" | "technology";
export type RecordKind = "issue" | "initiative" | "technology";
export type CellValue = string | number | boolean | null;
export type Column = {
  key: string;
  label: string;
  type?: "number" | "date" | "boolean";
  clear?: "empty" | "null";
  options?: readonly string[];
  help?: string;
};
const c = (
  key: string,
  label: string,
  extra: Omit<Column, "key" | "label"> = {},
): Column => ({ key, label, ...extra });
const text = (key: string, label: string) => c(key, label, { clear: "empty" });
const optional = (key: string, label: string) =>
  c(key, label, { clear: "null" });
const number = (key: string, label: string) =>
  c(key, label, { type: "number", clear: "null" });
const date = (key: string, label: string) =>
  c(key, label, { type: "date", clear: "null" });
const select = (key: string, label: string, options: readonly string[]) =>
  c(key, label, { options });
export const identityColumns: Column[] = [
  c("key", "Record key", {
    help: "Required for new rows; unique within this workbook. Use this key on link/detail tabs.",
  }),
  c("id", "Record ID", {
    help: "Existing ID from an export. Leave blank for a new record.",
  }),
  c("revision", "Revision", {
    help: "Required for existing records. Do not edit; re-export after a conflict.",
  }),
];
export const scalarColumns: Record<RecordKind, Column[]> = {
  issue: [
    c("title", "Title *"),
    text("description", "Description"),
    text("consequence", "Consequence"),
    optional("ownerId", "Accountable position ID"),
    c("openedDate", "Opened date", { type: "date" }),
    date("dueDate", "Due date"),
    select("status", "Status", ["open", "in-progress", "resolved", "deferred"]),
    select("risk", "Risk", [
      "Critical",
      "High",
      "Moderate",
      "Low",
      "Not Assessed",
    ]),
  ],
  initiative: [
    c("title", "Title *"),
    text("description", "Description"),
    text("justification", "Business justification"),
    text("outcomes", "Expected outcomes"),
    text("deferral", "Deferral impact"),
    optional("ownerId", "Accountable position ID"),
    select("investmentState", "Investment state", ["proposed", "approved"]),
    select("status", "Status", improvementStatuses),
    number("priority", "Priority (1 lowest - 5 highest)"),
    optional("teamId", "Responsible team ID"),
    c("targetPeriod", "Desired period", {
      clear: "null",
      help: "One desired completion quarter or year, such as Q2 2027 or FY2028. Put a date range in the start/completion dates and description.",
    }),
    number("recurringHoursPerMonth", "Recurring hours per month"),
    date("startDate", "Committed start date"),
    date("endDate", "Committed completion date"),
    number("effortHours", "Summary effort hours"),
    c("expectedMaturity", "Expected Maturity Upon Completion", {
      type: "number",
      clear: "null",
      help: "Optional absolute level 1-6 for every linked domain; never an additive increase.",
    }),
    text("maturityRationale", "Maturity advancement rationale"),
    number("oneTimeCost", "One-time cost"),
    number("recurringCost", "Annual recurring cost"),
    c("currency", "Currency"),
  ],
  technology: [
    c("title", "Title *"),
    select("recordType", "Record type", ["unspecified", "need", "product"]),
    select("procurementStatus", "Procurement status", [
      "unknown",
      "considering",
      "evaluating",
      "selected",
      "purchased",
    ]),
    optional("owningDepartmentId", "Owning department ID"),
    optional("payingDepartmentId", "Paying department ID"),
    number("maintenanceHoursPerMonth", "Maintenance hours per month"),
    text("vendor", "Vendor"),
    text("category", "Category"),
    text("description", "Description"),
    text("alternatives", "Alternatives notes"),
    select("decision", "Planning decision", [
      "inventory",
      "optimization",
      "expansion",
      "consolidation",
      "replacement",
      "retirement",
      "acquisition",
      "managed-service",
    ]),
    select("deploymentState", "Deployment state", [
      "unknown",
      "planned",
      "pilot",
      "partial",
      "deployed",
      "offline",
    ]),
    select("deficiencyType", "Deficiency type", [
      "technology",
      "underutilization",
      "staffing",
      "process",
      "none",
    ]),
    select("state", "Lifecycle state", ["existing", "proposed", "retired"]),
    optional("ownerId", "Accountable position ID"),
    number("coveragePercent", "Coverage percent (0-100)"),
    number("utilizationPercent", "Utilization percent (0-100)"),
    date("startDate", "Deployment date"),
    date("renewalDate", "Renewal date"),
    date("retirementDate", "Retirement date"),
    number("annualLicenseCost", "Annual license cost"),
    number("annualOperatingCost", "Annual operating cost"),
    number("implementationCost", "Implementation cost"),
    optional("selectedOption", "Selected product name"),
    c("currency", "Currency"),
  ],
};
const action = select("action", "Action *", ["Add/Update", "Remove"]);
const recordType = select("kind", "Record type *", [
  "Deficiency",
  "Initiative",
  "Technology",
]);
const recordRef = c("record", "Record key or ID *");
const revision = c("revision", "Revision", {
  help: "Existing record revision; may be omitted when its parent row includes the revision.",
});
export const detailColumns = {
  "Domain Links": [
    action,
    recordType,
    recordRef,
    revision,
    c("capability", "Domain code *"),
    c("uplift", "Maturity uplift (0-6)", {
      type: "number",
      help: "Historical legacy value, preserved only. Use the initiative's Expected Maturity Upon Completion for new projections.",
    }),
    text("rationale", "Uplift rationale"),
    c("requiredForTarget", "Required for target", { type: "boolean" }),
  ],
  "Record Links": [
    action,
    recordType,
    recordRef,
    revision,
    select("relationship", "Relationship *", [
      "domain",
      "deficiency",
      "initiative",
      "objective",
      "position",
      "technology",
      "responsibility",
      "dependency",
      "maturity prerequisite",
      "alternative",
    ]),
    c("target", "Target key, ID or domain code *"),
    c("targetRevision", "Target revision", {
      help: "For a reciprocal link to an existing initiative, deficiency or technology unless its parent row supplies the revision.",
    }),
  ],
  Labor: [
    action,
    c("record", "Initiative key or ID *"),
    revision,
    c("teamId", "Team ID *", {
      help: "Choose exactly one Team ID or Pillar ID. A team is optional when a pillar is supplied.",
    }),
    optional("positionId", "Position ID"),
    c("hours", "Hours *", { type: "number" }),
    number("recurringHoursPerMonth", "Ongoing hours per month"),
    optional("contributionRole", "Contribution role"),
    number("supportOrder", "Support order"),
    date("startDate", "Start date"),
    date("endDate", "End date"),
    text("notes", "Notes"),
    optional("pillarId", "Pillar ID"),
  ],
  "Product Options": [
    action,
    c("record", "Technology key or ID *"),
    revision,
    c("name", "Product name *"),
    number("oneTimeCost", "One-time cost"),
    number("annualCost", "Annual cost"),
    text("notes", "Notes"),
  ],
} satisfies Record<string, Column[]>;
export const parentSheets = {
  Deficiencies: "issue",
  Initiatives: "initiative",
  Technologies: "technology",
} as const;
export function workbookSheets(kind: WorkbookKind): Record<string, Column[]> {
  const parents =
    kind === "planning"
      ? (["Deficiencies", "Initiatives"] as const)
      : (["Technologies"] as const);
  return Object.fromEntries([
    ...parents.map((name) => [
      name,
      [...identityColumns, ...scalarColumns[parentSheets[name]]],
    ]),
    ...(kind === "planning"
      ? [
          ["Domain Links", detailColumns["Domain Links"]],
          ["Record Links", detailColumns["Record Links"]],
          ["Labor", detailColumns.Labor],
        ]
      : [
          ["Product Options", detailColumns["Product Options"]],
          ["Record Links", detailColumns["Record Links"]],
        ]),
  ]);
}
export const kindLabels = {
  issue: "Deficiency",
  initiative: "Initiative",
  technology: "Technology",
} as const;
export const kindFromLabel = {
  Deficiency: "issue",
  Initiative: "initiative",
  Improvement: "initiative",
  Technology: "technology",
} as const;
export type SpreadsheetRow = {
  sheet: string;
  row: number;
  cells: Record<string, CellValue>;
};
export type SpreadsheetInput = {
  format: typeof spreadsheetFormat;
  version: number;
  kind: WorkbookKind;
  namespace: string;
  rows: SpreadsheetRow[];
};
export type SpreadsheetIssue = {
  sheet: string;
  row: number;
  column: string;
  message: string;
};
export class SpreadsheetError extends Error {
  constructor(
    public issues: SpreadsheetIssue[],
    public status = 400,
  ) {
    super(
      issues
        .map((e) => `${e.sheet}, row ${e.row}, ${e.column}: ${e.message}`)
        .join("\n"),
    );
  }
}
