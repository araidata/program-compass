"use client";
import { useId } from "react";
import { Button } from "@/components/ui/button";

export type Value =
  string | number | boolean | null | Value[] | { [key: string]: Value };
const label = (key: string) =>
  key.replaceAll("_", " ").replace(/^./, (c) => c.toUpperCase());
const derived = new Set([
  "id",
  "fte",
  "incremental_salary",
  "incremental_loaded_cost",
  "cumulative_fte",
  "productive_hours",
  "hiring_year",
  "target_fte",
]);
const numericNames = new Set([
  "Population",
  "Users min",
  "Users max",
  "Users planning",
  "Endpoints",
  "Servers",
  "Departments min",
  "It staff estimate",
  "Annual tax revenue",
  "Fiscal year",
  "It total",
  "Security total",
  "Security salary",
  "Incremental benefits rate",
  "Gross hours",
  "Holidays",
  "Vacation",
  "Sick",
  "Training",
  "Administration",
  "Productive hours",
  "Current fte",
  "Additional fte",
  "Conditional fte",
  "Target fte",
  "Incremental annual salary",
  "Hiring year",
  "Management share",
  "Protected strategy share",
  "Year",
  "Volume",
  "Hours per activity",
  "Fixed hours",
  "Provider hours",
  "Share",
  "Events min",
  "Alerts",
  "Investigations",
  "Immediate fte",
  "Preferred target fte",
  "Minimum fte",
]);
/** Structured inputs for the source model; no organization values live in this component. */
export function AssessmentFields({
  value,
  onChange,
  name = "",
  readOnly = false,
  options = {},
  allowAdd = true,
}: {
  value: Value;
  onChange: (v: Value) => void;
  name?: string;
  readOnly?: boolean;
  options?: Record<string, { id: string; label: string }[]>;
  allowAdd?: boolean;
}) {
  const inputId = useId();
  if (Array.isArray(value))
    return (
      <div className="space-y-2">
        {value.map((v, i) => (
          <div key={i} className="rounded border p-3">
            <AssessmentFields
              name={`${name} ${i + 1}`}
              value={v}
              readOnly={readOnly}
              options={options}
              onChange={(next) =>
                onChange(value.map((x, j) => (i === j ? next : x)))
              }
            />
            {!readOnly && (
              <Button
                size="sm"
                variant="ghost"
                onClick={() => onChange(value.filter((_, j) => j !== i))}
              >
                Remove {name} {i + 1}
              </Button>
            )}
          </div>
        ))}
        {!readOnly && allowAdd && (
          <Button
            size="sm"
            variant="outline"
            onClick={() =>
              onChange([
                ...value,
                value.length
                  ? structuredClone(value[value.length - 1])
                  : name === "Allocations"
                    ? { role_id: "", share: 0 }
                    : name === "Activities"
                      ? {
                          name: "New activity",
                          volume: 0,
                          hours_per_activity: 0,
                          fixed_hours: 0,
                        }
                      : name === "Sensitivity examples"
                        ? {
                            capability: "New sensitivity example",
                            status: "illustrative",
                            activities: [],
                            interpretation:
                              "Illustrative sensitivity test; excluded from default demand",
                          }
                        : "",
              ])
            }
          >
            Add {name || "entry"}
          </Button>
        )}
      </div>
    );
  if (value && typeof value === "object")
    return (
      <div className="grid grid-cols-2 gap-3">
        {Object.entries(value).map(([key, v]) => (
          <div
            key={key}
            className={v && typeof v === "object" ? "col-span-2" : "min-w-0"}
          >
            {v && typeof v === "object" ? (
              <details className="rounded border p-3">
                <summary className="cursor-pointer font-medium">
                  {label(key)}
                </summary>
                <div className="mt-3">
                  <AssessmentFields
                    name={label(key)}
                    value={v}
                    readOnly={readOnly}
                    options={options}
                    onChange={(next) => onChange({ ...value, [key]: next })}
                  />
                </div>
              </details>
            ) : (
              <AssessmentFields
                name={
                  key === "title"
                    ? "conditional" in value
                      ? "Scenario title"
                      : "current_fte" in value
                        ? "Planning position title"
                        : "Assessment title"
                    : key === "name"
                      ? "users_planning" in value
                        ? "Organization name"
                        : "Work activity name"
                      : label(key)
                }
                value={v}
                readOnly={readOnly || derived.has(key)}
                options={
                  key === "status"
                    ? {
                        ...options,
                        Status: ("current_fte" in value
                          ? [
                              "reconstructed_baseline",
                              "proposed_not_approved",
                              "conditional_not_committed",
                              "approved",
                            ]
                          : "conditional" in value
                            ? [
                                "planning_unverified",
                                "proposed_not_approved",
                                "illustrative_not_committed",
                                "approved",
                              ]
                            : [
                                "measured",
                                "reported_unverified",
                                "illustrative",
                                "forecast",
                                "proposed_not_approved",
                                "approved",
                              ]
                        ).map((id) => ({ id, label: id.replaceAll("_", " ") })),
                      }
                    : options
                }
                onChange={(next) => onChange({ ...value, [key]: next })}
              />
            )}
          </div>
        ))}
      </div>
    );
  if (typeof value === "boolean")
    return (
      <label className="flex items-center gap-2">
        <input
          type="checkbox"
          checked={value}
          disabled={readOnly}
          onChange={(e) => onChange(e.target.checked)}
        />
        {name}
      </label>
    );
  if (options[name])
    return (
      <label className="block text-xs text-muted-foreground">
        {name}
        <select
          className="form-input mt-1 w-full"
          value={String(value ?? "")}
          disabled={readOnly}
          onChange={(e) => onChange(e.target.value || null)}
        >
          <option value="">Not assigned</option>
          {options[name].map((o) => (
            <option key={o.id} value={o.id}>
              {o.label}
            </option>
          ))}
        </select>
      </label>
    );
  return (
    <div>
      <label
        htmlFor={inputId}
        className="mb-1 block text-xs text-muted-foreground"
      >
        {name}
        {readOnly ? " (source/reference)" : ""}
      </label>
      {typeof value === "string" && value.length > 140 ? (
        <textarea
          id={inputId}
          className="form-input min-h-24 w-full"
          value={value}
          readOnly={readOnly}
          onChange={(e) => onChange(e.target.value)}
        />
      ) : (
        <input
          id={inputId}
          className="form-input w-full"
          type={
            typeof value === "number" || numericNames.has(name)
              ? "number"
              : "text"
          }
          step="any"
          value={value ?? ""}
          readOnly={readOnly}
          placeholder={value === null ? "Unknown / not supplied" : undefined}
          onChange={(e) =>
            onChange(
              typeof value === "number" || numericNames.has(name)
                ? e.target.value === ""
                  ? null
                  : Number(e.target.value)
                : e.target.value,
            )
          }
        />
      )}
    </div>
  );
}
