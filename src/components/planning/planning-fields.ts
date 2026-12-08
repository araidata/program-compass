import type { FieldSpec } from "./record-editor";
import type { PlanningData, PlanningKind } from "@/lib/domain/planning";
import {
  committedWork,
  improvementStage,
  improvementStages,
  stageLabels,
  stagePatch,
} from "@/lib/domain/improvements";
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
      { key: "title", label: "Title", required: true },
      prose("description", "Description"),
      caps,
      prose("consequence", "Why it matters"),
      select("risk", "Risk", [
        "Critical",
        "High",
        "Moderate",
        "Low",
        "Not Assessed",
      ]),
      {
        key: "status",
        label: "Status",
        type: "select",
        required: true,
        options: [
          { id: "open", label: "Open" },
          { id: "in-progress", label: "Remediation under way" },
          { id: "deferred", label: "Risk accepted" },
          { id: "resolved", label: "Resolved" },
        ],
        help: "Open and accepted deficiencies set the capability's risk exposure. Linking a proposed improvement does not mean remediation is under way.",
      },
      multi(
        "initiativeIds",
        "Improvements that would address it",
        "initiative",
      ),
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
  // One pair of dates: intended timing for proposed or planned work, a commitment
  // once approved. The calculated schedule is always shown separately.
  const roadmapDate = (key: string, noun: string): FieldSpec => ({
    key,
    label: `Intended ${noun}`,
    labelFor: (v) => `${committedWork(v) ? "Committed" : "Intended"} ${noun}`,
    type: "date",
    help: "Optional. For proposed or planned work this is the intended timing shown on the Roadmap; it does not approve or commit the work. Once approved it is the committed date. The calculated schedule is shown alongside.",
  });
  return [
    { key: "title", label: "Title", required: true },
    prose("description", "Description"),
    caps,
    {
      key: "expectedMaturity",
      label: "Maturity ambition",
      type: "select",
      numeric: true,
      capabilityReference: data.options.capabilities,
      options: maturityLevels
        .filter((l) => l.level >= 1)
        .map((l) => ({ id: String(l.level), label: `${l.level} · ${l.name}` })),
      help: "Preserved ambition. Shared improvements require separate capability outcomes below; a single-capability legacy rating remains readable until replaced.",
    },
    {
      key: "capabilityOutcomes",
      label: "Capability maturity outcomes",
      type: "maturity",
      capabilityReference: data.options.capabilities,
    },
    {
      key: "maturityPrerequisiteIds",
      label: "Maturity advancement prerequisites",
      type: "multi",
      options: data.rows
        .filter((r) => r.kind === "initiative")
        .map((r) => ({ id: r.id, label: String(r.values.title) })),
      help: "Optional. Delays maturity recognition, not delivery, until these improvements are complete.",
    },
    prose("maturityRationale", "Maturity advancement rationale (optional)"),
    prose("outcomes", "Expected outcomes"),
    prose("deferral", "Impact if not done"),
    {
      key: "status",
      label: "Status",
      type: "select",
      required: true,
      options: improvementStages.map((id) => ({ id, label: stageLabels[id] })),
      read: (v) => improvementStage(v),
      write: (v) => stagePatch(String(v ?? "proposed")),
      help: "Approved records the investment decision. Planned alone does not mean approved.",
    },
    {
      key: "teamId",
      label: "Responsible team",
      type: "select",
      options: data.options.teams ?? data.options.functions,
    },
    {
      key: "effortHours",
      label: "Effort (hours)",
      type: "number",
      min: 0,
      max: 1e10,
      step: 0.01,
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
      key: "targetPeriod",
      label: "Desired completion (optional)",
      placeholder: "e.g. Q4 2027 or FY2028",
    },
    roadmapDate("startDate", "start"),
    roadmapDate("endDate", "completion"),
    {
      ...money("oneTimeCost", "Other one-time cost"),
      help: "Costs not recorded on linked technology or positions, so nothing is counted twice. Blank if unknown.",
    },
    money("recurringCost", "Other annual cost"),
    { key: "currency", label: "Currency", required: true },
    multi("issueIds", "Deficiencies addressed", "issue"),
    multi("technologyIds", "Technology needed", "technology"),
    {
      key: "positionIds",
      label: "New positions needed",
      help: "Positions named in the labor breakdown are already required; add only others.",
      type: "multi",
      options: data.options.positions,
    },
    multi("dependencyIds", "Prerequisite improvements", "initiative"),
  ];
}
export { newPlanningValues } from "@/lib/domain/planning-defaults";
