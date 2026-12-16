import { InitiativeLink } from "@/components/planning/initiative-link";
import Link from "next/link";
import { Plus, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useScope } from "@/components/use-scope";
import { withScope } from "@/lib/pillars";
import type { ProposalKind, ProposalOperation } from "@/lib/domain/assistant";
import { asObject } from "./assistant-client";
import { humanize } from "@/lib/presentation/labels";

export const operationNames: Record<ProposalOperation["kind"], string> = {
  capability: "Domain",
  issue: "Deficiency",
  initiative: "Initiative",
  technology: "Technology",
  objective: "Objective",
  position: "Position",
  bau: "Ongoing workload",
  scenario: "Scenario",
  scenarioDecisions: "Scenario decisions",
  budgetLine: "Budget line",
};

const labels: Record<string, string> = {
  bau: "Ongoing workload",
  fte: "FTE",
  issueIds: "Deficiencies addressed",
  capabilityIds: "Impacted domains",
  capabilityId: "Domain",
  enhancementCapabilityIds: "Domains enhanced",
  initiativeIds: "Initiatives",
  dependencyIds: "Dependencies",
  deficiencyIds: "Deficiencies",
  endDate: "Target end date",
  startDate: "Target start date",
  workBreakdown: "Work packages",
  teamEfforts: "Implementation effort",
  hoursPerUnit: "Hours per unit",
  annualLicenseCost: "Annual license cost",
  startYear: "Starting fiscal year",
  fiscalStartMonth: "Fiscal year start month",
  recurringHoursPerMonth: "Ongoing hours per month",
  methodVersionId: "Planning method",
  scenarioDecisions: "Scenario decisions",
  currency: "Currency",
};

export function fieldLabel(field: string): string {
  if (labels[field]) return labels[field];
  return humanize(field);
}

export function operationTitle(
  operation: Pick<ProposalOperation, "kind" | "values"> & {
    displayName?: string;
  },
  before?: Record<string, unknown>,
) {
  const title =
    operation.values.title ??
    operation.values.name ??
    operation.displayName ??
    before?.title ??
    before?.name;
  return typeof title === "string" && title.trim()
    ? title
    : operationNames[operation.kind];
}

export function recordHref(kind: string, id: string, title?: string) {
  const record = encodeURIComponent(id);
  const search = title ? `&search=${encodeURIComponent(title)}` : "";
  switch (kind) {
    case "capability":
      return `/capabilities?topic=${record}`;
    case "issue":
      return "/capabilities/planning?view=deficiencies";
    case "initiative":
      return `/roadmap?view=initiative${search}`;
    case "objective":
      return `/objectives#objective-${record}`;
    case "technology":
      return title
        ? `/technology?search=${encodeURIComponent(title)}`
        : "/technology";
    case "position":
      return `/workforce?view=positions${search}`;
    case "bau":
      return "/workforce?view=teams";
    case "scenario":
    case "scenarioDecisions":
      return `/roadmap/plan?scenario=${record}`;
    case "budgetLine":
      return "/budgets";
    default:
      return undefined;
  }
}

function valueText(value: unknown, titles: Map<string, string>): string {
  if (typeof value === "string")
    return value.startsWith("draft:")
      ? (titles.get(value.slice(6)) ?? value)
      : value || "—";
  if (typeof value === "number") return value.toLocaleString("en-US");
  if (typeof value === "boolean") return value ? "Yes" : "No";
  return "—";
}

export function ValueSummary({
  value,
  titles,
}: {
  value: unknown;
  titles: Map<string, string>;
}) {
  if (Array.isArray(value)) {
    if (!value.length) return "—";
    return (
      <ul className="space-y-1">
        {value.map((item, index) => (
          <li
            className={typeof item === "object" && item ? "py-1" : ""}
            key={index}
          >
            <ValueSummary value={item} titles={titles} />
          </li>
        ))}
      </ul>
    );
  }
  const entries = Object.entries(asObject(value));
  if (entries.length) {
    return (
      <dl className="space-y-1">
        {entries.map(([key, item]) => (
          <div key={key}>
            <dt className="text-meta text-muted-foreground">
              {fieldLabel(key)}
            </dt>
            <dd>
              <ValueSummary value={item} titles={titles} />
            </dd>
          </div>
        ))}
      </dl>
    );
  }
  return valueText(value, titles);
}

// Nullable native number fields need a numeric editor even before they carry
// a value. Finance budget amounts and budget line totals are decimal strings.
const numericFields: Partial<Record<ProposalKind, ReadonlySet<string>>> = {
  capability: new Set(["currentLevel", "targetLevel"]),
  initiative: new Set([
    "priority",
    "effortHours",
    "recurringHoursPerMonth",
    "expectedMaturity",
    "oneTimeCost",
    "recurringCost",
    "quantity",
    "hours",
    "hoursPerUnit",
  ]),
  technology: new Set([
    "coveragePercent",
    "utilizationPercent",
    "annualLicenseCost",
    "annualOperatingCost",
    "implementationCost",
    "maintenanceHoursPerMonth",
    "oneTimeCost",
    "annualCost",
  ]),
  objective: new Set(["priority"]),
  position: new Set([
    "fte",
    "startYear",
    "annualCost",
    "annualSalary",
    "benefitsRate",
    "productiveHours",
  ]),
  bau: new Set(["hoursPerYear"]),
  scenario: new Set([
    "startYear",
    "fiscalStartMonth",
    "priority",
    "productiveHours",
    "operationalMultiplier",
    "effortMultiplier",
  ]),
  scenarioDecisions: new Set([
    "year",
    "priority",
    "productiveHours",
    "operationalMultiplier",
    "effortMultiplier",
  ]),
  budgetLine: new Set([
    "sortOrder",
    "quantity",
    "attendees",
    "peopleCount",
    "amount",
  ]),
};

const notesFields =
  /description|rationale|notes|outcome|assumption|source|justification|uncertainty|basis|deliverable|evidence/i;

export function FieldEditor({
  kind,
  name,
  value,
  onChange,
  operations,
}: {
  kind: ProposalKind;
  name: string;
  value: unknown;
  onChange: (value: unknown) => void;
  operations: readonly ProposalOperation[];
}) {
  // Retained drafts keep their original values, but cannot expose retired planning controls.
  if (
    ((kind === "objective" || kind === "capability") &&
      /^(ownerId|functionId|(?:team|role|position)(?:Id|Ids|s)?)$/.test(
        name,
      )) ||
    (kind === "objective" && name === "capabilityIds") ||
    (kind === "capability" &&
      ["ownerPositionId", "accountableFunctionId", "objectiveIds"].includes(
        name,
      ))
  )
    return null;
  const label = fieldLabel(name);
  if (
    name === "assumptions" &&
    typeof value === "string" &&
    value.trim().startsWith("{")
  ) {
    const data = structuredAssumptions(value);
    if (data)
      return (
        <FieldEditor
          kind={kind}
          name="Planning assumptions"
          value={data}
          operations={operations}
          onChange={(next) => onChange(JSON.stringify(next))}
        />
      );
  }
  if (
    name === "frequency" &&
    (value === "implementation" || value === "monthly")
  )
    return (
      <label className="block">
        Frequency
        <select
          className="form-input mt-1 w-full"
          value={value}
          onChange={(event) => onChange(event.target.value)}
        >
          <option value="implementation">Implementation</option>
          <option value="monthly">Monthly ongoing work</option>
        </select>
      </label>
    );
  if (typeof value === "boolean")
    return (
      <label className="flex min-h-8 items-center gap-2">
        <input
          type="checkbox"
          checked={value}
          onChange={(event) => onChange(event.target.checked)}
        />
        {label}
      </label>
    );
  if (
    Array.isArray(value) &&
    (value.some((item) => typeof item === "object" && item !== null) ||
      name === "workBreakdown" ||
      name === "teamEfforts")
  ) {
    const template = asObject(value[0]);
    return (
      <fieldset className="min-w-0 space-y-3 border-t pt-2">
        <legend className="pr-2 font-medium">{label}</legend>
        {value.map((item, index) => (
          <div key={index} className="space-y-2 border-b pb-3">
            <div className="flex items-center justify-between gap-2">
              <span className="text-meta text-muted-foreground">
                {label} {index + 1}
              </span>
              <Button
                type="button"
                size="xs"
                variant="ghost"
                aria-label={`Remove ${label.toLowerCase()} ${index + 1}`}
                onClick={() => onChange(value.filter((_, i) => i !== index))}
              >
                <X />
              </Button>
            </div>
            <FieldEditor
              kind={kind}
              name={`Details ${index + 1}`}
              value={item}
              operations={operations}
              onChange={(next) =>
                onChange(
                  value.map((previous, i) => (i === index ? next : previous)),
                )
              }
            />
          </div>
        ))}
        {Object.keys(template).length > 0 && (
          <Button
            type="button"
            size="xs"
            variant="outline"
            onClick={() => onChange([...value, structuredClone(template)])}
          >
            <Plus /> Duplicate first entry
          </Button>
        )}
      </fieldset>
    );
  }
  if (value !== null && typeof value === "object" && !Array.isArray(value))
    return (
      <fieldset className="min-w-0 space-y-2 border-t pt-2">
        <legend className="pr-2 font-medium">{label}</legend>
        {Object.entries(asObject(value)).map(([key, child]) => (
          <FieldEditor
            kind={kind}
            name={key}
            value={child}
            operations={operations}
            key={key}
            onChange={(next) => onChange({ ...asObject(value), [key]: next })}
          />
        ))}
      </fieldset>
    );
  if (Array.isArray(value))
    return (
      <ListEditor
        label={label}
        value={value}
        operations={operations}
        onChange={onChange}
        references={name.endsWith("Ids")}
      />
    );
  const numeric =
    typeof value === "number" ||
    (value == null &&
      (numericFields[kind]?.has(name) ||
        (kind === "budgetLine" && name.endsWith("Cents"))));
  if (name.endsWith("Id") && operations.length)
    return (
      <div className="min-w-0">
        <label className="block">
          {label}
          <input
            className="form-input mt-1 w-full"
            value={typeof value === "string" ? value : ""}
            onChange={(event) => onChange(event.target.value || null)}
          />
        </label>
        <DraftLink label={label} operations={operations} onSelect={onChange} />
      </div>
    );
  return (
    <label className="block min-w-0">
      {label}
      {notesFields.test(name) ? (
        <textarea
          className="form-input mt-1 min-h-20 w-full resize-y py-2"
          value={typeof value === "string" ? value : ""}
          onChange={(event) => onChange(event.target.value)}
        />
      ) : (
        <input
          type={numeric ? "number" : name.endsWith("Date") ? "date" : "text"}
          step={numeric ? "any" : undefined}
          className="form-input mt-1 w-full"
          value={
            typeof value === "number" || typeof value === "string" ? value : ""
          }
          onChange={(event) =>
            onChange(
              numeric
                ? event.target.value === ""
                  ? null
                  : event.target.valueAsNumber
                : event.target.value || (value === null ? null : ""),
            )
          }
        />
      )}
    </label>
  );
}

function structuredAssumptions(value: string) {
  try {
    return asObject(JSON.parse(value));
  } catch {
    return null;
  }
}

function DraftLink({
  label,
  operations,
  onSelect,
}: {
  label: string;
  operations: readonly ProposalOperation[];
  onSelect: (id: string) => void;
}) {
  if (!operations.length) return null;
  return (
    <select
      className="form-input mt-1 w-full text-dense"
      aria-label={`Link draft for ${label}`}
      value=""
      onChange={(event) => {
        if (event.target.value) onSelect(event.target.value);
      }}
    >
      <option value="">Choose a draft record…</option>
      {operations.map((operation) => (
        <option key={operation.id} value={`draft:${operation.id}`}>
          {operationTitle(operation)} ({operationNames[operation.kind]})
        </option>
      ))}
    </select>
  );
}

function ListEditor({
  label,
  value,
  operations,
  onChange,
  references,
}: {
  label: string;
  value: unknown[];
  operations: readonly ProposalOperation[];
  onChange: (value: unknown) => void;
  references: boolean;
}) {
  return (
    <fieldset className="min-w-0 space-y-1">
      <legend>{label}</legend>
      {value.map((item, index) => (
        <div key={index} className="flex items-center gap-1">
          <input
            className="form-input min-w-0 flex-1"
            aria-label={`${label} ${index + 1}`}
            value={String(item ?? "")}
            onChange={(event) =>
              onChange(
                value.map((previous, i) =>
                  i === index
                    ? typeof item === "number"
                      ? Number(event.target.value)
                      : event.target.value
                    : previous,
                ),
              )
            }
          />
          <Button
            type="button"
            size="icon-sm"
            variant="ghost"
            aria-label={`Remove ${label.toLowerCase()} ${index + 1}`}
            onClick={() => onChange(value.filter((_, i) => i !== index))}
          >
            <X />
          </Button>
        </div>
      ))}
      <div className="flex items-center gap-2">
        <Button
          size="xs"
          variant="outline"
          type="button"
          onClick={() => onChange([...value, ""])}
        >
          <Plus /> Add {references ? "record ID" : "value"}
        </Button>
        {references && (
          <DraftLink
            label={label}
            operations={operations}
            onSelect={(id) => {
              if (!value.includes(id)) onChange([...value, id]);
            }}
          />
        )}
      </div>
    </fieldset>
  );
}

export function NativeRecordLink({
  kind,
  id,
  title,
  children,
}: {
  kind: string;
  id: string;
  title?: string;
  children: React.ReactNode;
}) {
  const scope = useScope();
  const href = recordHref(kind, id, title);
  if (kind === "initiative" && !id.startsWith("draft:"))
    return <InitiativeLink id={id}>{children}</InitiativeLink>;
  return href ? (
    <Link
      className="text-link underline-offset-4 hover:underline"
      href={withScope(href, scope)}
    >
      {children}
    </Link>
  ) : null;
}
