import type { FieldSpec } from "./record-editor";
import type { PlanningData, PlanningKind } from "@/lib/domain/planning";
import { improvementStatuses } from "@/lib/domain/improvements";
import { maturityLevels } from "@/lib/domain/maturity";
/** "in-progress" → "In progress"; values already in title case stay. */
const optionLabel = (id: string) => {
  const words = id.replaceAll("-", " ");
  return words.charAt(0).toUpperCase() + words.slice(1);
};
const select = (key: string, label: string, values: string[]): FieldSpec => ({
  key,
  label,
  type: "select",
  required: true,
  options: values.map((id) => ({ id, label: optionLabel(id) })),
});
export function planningFields(
  kind: PlanningKind,
  data: PlanningData,
): FieldSpec[] {
  const owner: FieldSpec = {
    key: "ownerId",
    label: "Accountable position",
    type: "select",
    options: data.options.positions,
  };
  const caps: FieldSpec = {
    key: "capabilityIds",
    label: "Capabilities",
    type: "multi",
    options: data.options.capabilities,
  };
  const multi = (
    key: string,
    label: string,
    other: PlanningKind,
  ): FieldSpec => ({
    key,
    label,
    type: "multi",
    options: data.rows
      .filter((r) => r.kind === other)
      .map((r) => ({ id: r.id, label: String(r.values.title) })),
  });
  const dates = (keys: string[]): FieldSpec[] =>
    keys.map((key) => ({
      key,
      label:
        (
          {
            startDate: "Start date",
            endDate: "Completion date",
            openedDate: "Opened date",
            dueDate: "Due date",
            retirementDate: "Retirement date",
            renewalDate: "Renewal date",
          } as Record<string, string>
        )[key] ?? key.replace(/([A-Z])/g, " $1"),
      type: "date",
    }));
  const prose = (key: string, label: string): FieldSpec => ({
    key,
    label,
    type: "textarea",
  });
  const money = (key: string, label: string): FieldSpec => ({
    key,
    label,
    type: "number",
    min: 0,
    max: 1e10,
    step: 0.01,
    help: "Leave blank if unknown. 0 means no additional cost.",
  });
  const base: FieldSpec[] = [
    { key: "title", label: "Title", required: true },
    prose("description", "Description"),
    owner,
    caps,
  ];
  if (kind === "responsibility")
    return [
      ...base,
      {
        key: "functionId",
        label: "Accountable team",
        type: "select",
        required: true,
        options: data.options.functions,
      },
      {
        key: "positionIds",
        label: "Responsible positions",
        type: "multi",
        options: data.options.positions,
      },
      { key: "active", label: "Active", type: "checkbox" },
    ];
  if (kind === "issue")
    return [
      ...base,
      prose("consequence", "Planning consequence and investment decision"),
      ...dates(["openedDate", "dueDate"]),
      select("risk", "Risk", [
        "Critical",
        "High",
        "Moderate",
        "Low",
        "Not Assessed",
      ]),
      select("status", "Deficiency status", [
        "open",
        "in-progress",
        "resolved",
        "deferred",
      ]),
      {
        key: "objectiveIds",
        label: "Addressing objectives",
        type: "multi",
        options: data.options.objectives,
      },
      multi("initiativeIds", "Addressing improvements", "initiative"),
    ];
  if (kind === "technology")
    return [
      {
        key: "title",
        label: "Technology need or product name",
        required: true,
      },
      select("recordType", "Record type", ["unspecified", "need", "product"]),
      {
        key: "category",
        label: "Technology / capability type",
        placeholder: "e.g. Endpoint detection and response",
      },
      prose("description", "Need, scope and expected outcome"),
      {
        key: "vendor",
        label: "Vendor",
        help: "Leave blank while evaluating a technology need.",
      },
      select("state", "Portfolio state", ["existing", "proposed", "retired"]),
      select("procurementStatus", "Procurement status", [
        "unknown",
        "considering",
        "evaluating",
        "selected",
        "purchased",
      ]),
      owner,
      {
        key: "owningDepartmentId",
        label: "Owning team",
        type: "select",
        options: data.options.functions,
        help: "Operating team configured in Workforce; financial department ownership is separate.",
      },
      {
        key: "payingDepartmentId",
        label: "Funding team",
        type: "select",
        options: data.options.functions,
      },
      caps,
      select("decision", "Investment alternative", [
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
      multi(
        "alternativeIds",
        "Existing technologies / alternatives compared",
        "technology",
      ),
      prose(
        "alternatives",
        "Existing coverage, options and investment rationale",
      ),
      select("deficiencyType", "Deficiency cause", [
        "technology",
        "underutilization",
        "staffing",
        "process",
        "none",
      ]),
      {
        key: "coveragePercent",
        label: "Deployment coverage (%)",
        type: "number",
        min: 0,
        max: 100,
        step: 0.01,
      },
      {
        key: "utilizationPercent",
        label: "Utilization (%)",
        type: "number",
        min: 0,
        max: 100,
        step: 0.01,
      },
      ...dates(["startDate", "renewalDate", "retirementDate"]),
      {
        key: "maintenanceHoursPerMonth",
        label: "Ongoing maintenance (hours / month)",
        type: "number",
        min: 0,
        max: 100000,
        step: 0.01,
        help: "Recurring administration, updates and support. Blank is unknown. Planning estimate only; record allocated work once in BAU / Responsibilities for capacity.",
      },
      { key: "productOptions", label: "Candidate products", type: "products" },
      money("annualLicenseCost", "Annual licensing cost"),
      money("annualOperatingCost", "Annual operating cost"),
      money("implementationCost", "One-time implementation cost"),
      { key: "currency", label: "Currency", required: true },
      multi(
        "responsibilityIds",
        "Supported responsibilities",
        "responsibility",
      ),
      multi("dependencyIds", "Technology dependencies", "technology"),
    ];
  return [
    ...base,
    {
      key: "expectedMaturity",
      label: "Expected Maturity Upon Completion",
      type: "select",
      numeric: true,
      capabilityReference: data.options.capabilities,
      options: maturityLevels
        .filter((l) => l.level >= 1)
        .map((l) => ({ id: String(l.level), label: `${l.level} · ${l.name}` })),
      help: "Optional absolute capability level after successful completion and maturity prerequisites, not an additive increase. Applies to every linked capability; blank does not independently advance maturity.",
    },
    {
      key: "maturityPrerequisiteIds",
      label: "Maturity advancement prerequisites",
      type: "multi",
      options: data.rows
        .filter((r) => r.kind === "initiative")
        .map((r) => ({ id: r.id, label: String(r.values.title) })),
      help: "Optional outcome prerequisites. Implementation dependencies remain separate; these defer maturity recognition until all are complete.",
    },
    prose("maturityRationale", "Maturity advancement rationale (optional)"),
    prose("justification", "Business justification"),
    prose("outcomes", "Expected outcomes"),
    prose("deferral", "Consequences of deferral"),
    select("investmentState", "Investment decision", ["proposed", "approved"]),
    select("status", "Status", [...improvementStatuses]),
    {
      key: "teamId",
      label: "Responsible team",
      type: "select",
      options: data.options.teams ?? data.options.functions,
    },
    {
      key: "targetPeriod",
      label: "Desired completion",
      placeholder: "e.g. Q4 2027 or FY2028",
    },
    {
      key: "recurringHoursPerMonth",
      label: "Recurring hours per month",
      help: "Ongoing effort once delivered. Negative means hours saved.",
      type: "number",
      min: -100000,
      max: 100000,
      step: 0.5,
    },
    {
      key: "priority",
      label: "Priority",
      help: "1 lowest, 5 highest. Leave blank if not set.",
      type: "number",
      min: 1,
      max: 5,
    },
    ...dates(["startDate", "endDate"]),
    {
      key: "effortHours",
      label: "Effort (hours)",
      type: "number",
      min: 0,
      max: 1e10,
      step: 0.01,
    },
    money("oneTimeCost", "One-time cost"),
    money("recurringCost", "Annual cost"),
    { key: "currency", label: "Currency", required: true },
    {
      key: "objectiveIds",
      label: "Business objectives",
      type: "multi",
      options: data.options.objectives,
    },
    multi("issueIds", "Deficiencies addressed", "issue"),
    {
      key: "positionIds",
      label: "Additional positions needed",
      help: "Positions assigned in the labor breakdown are already required; select only additional positions here.",
      type: "multi",
      options: data.options.positions,
    },
    multi("technologyIds", "Technology needed", "technology"),
    multi("dependencyIds", "Prerequisite improvements", "initiative"),
  ];
}
export { newPlanningValues } from "@/lib/domain/planning-defaults";
