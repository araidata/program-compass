"use client";
import {
  positionStatuses,
  positionStatusMeta,
  statusFields,
  type PositionStatus,
  type StatusField,
} from "@/lib/domain/position-status";
import type { PositionView } from "@/lib/domain/workforce";

/** Label and help for each status planning field; none is required to save. */
const fieldSpec: Record<
  StatusField,
  { label: (s: PositionStatus) => string; help?: string }
> = {
  effectiveDate: {
    label: (s) =>
      s === "eliminated" ? "Effective elimination date" : "Effective date",
  },
  anticipatedFillDate: { label: () => "Anticipated fill date" },
  startYear: { label: () => "Target implementation year" },
  justification: {
    label: () => "Justification",
    help: "Workload, capability, risk or leadership need, existing coverage, alternatives and evidence still needed.",
  },
  triggerCondition: {
    label: () => "Triggering condition",
    help: "The funding, workload, risk or other condition that would create this position.",
  },
};

/**
 * Position Status select plus only the planning fields that status needs.
 * Values for fields the status hides are kept, never cleared.
 */
export function PositionStatusFields({
  value,
  onChange,
}: {
  value: PositionView;
  onChange: (value: PositionView) => void;
}) {
  const fields = statusFields[value.status];
  // Existing justification text stays visible and editable under any status.
  const showJustification =
    !fields.includes("justification") && !!value.justification;
  const set = (patch: Partial<PositionView>) =>
    onChange({ ...value, ...patch });
  const input = (field: StatusField) => {
    const spec = fieldSpec[field];
    const label = spec.label(value.status);
    if (field === "startYear")
      return (
        <label className="block" key={field}>
          {label}
          <input
            type="number"
            min="2000"
            max="2200"
            className="form-input mt-1"
            value={value.startYear ?? ""}
            onChange={(e) =>
              set({
                startYear:
                  e.target.value === "" ? null : Number(e.target.value),
              })
            }
          />
        </label>
      );
    if (field === "effectiveDate" || field === "anticipatedFillDate")
      return (
        <label className="block" key={field}>
          {label}
          <input
            type="date"
            className="form-input mt-1"
            value={value[field] ?? ""}
            onChange={(e) => set({ [field]: e.target.value || null })}
          />
        </label>
      );
    return (
      <label className="block" key={field}>
        {label}
        <textarea
          maxLength={4000}
          rows={field === "justification" ? 4 : 2}
          className="form-input mt-1"
          value={value[field] ?? ""}
          onChange={(e) => set({ [field]: e.target.value || null })}
        />
        {spec.help && (
          <span className="mt-1 block text-meta text-muted-foreground">
            {spec.help}
          </span>
        )}
      </label>
    );
  };
  return (
    <>
      {value.statusReview && (
        <p
          role="note"
          className="rounded-md border border-caution/40 bg-caution-subtle px-3 py-2 text-caution"
        >
          <span className="font-medium">Status needs review.</span>{" "}
          {value.statusReview} Saving confirms the status shown.
        </p>
      )}
      <label className="block">
        Position status
        <select
          className="form-input mt-1"
          value={value.status}
          onChange={(e) => set({ status: e.target.value as PositionStatus })}
        >
          {positionStatuses.map((s) => (
            <option key={s} value={s}>
              {positionStatusMeta[s].label}
            </option>
          ))}
        </select>
        <span className="mt-1 block text-meta text-muted-foreground">
          {positionStatusMeta[value.status].description}
        </span>
      </label>
      {fields.length > 0 && (
        <div className="space-y-4 border-l-2 border-hairline pl-3">
          {fields.map(input)}
        </div>
      )}
      {showJustification && input("justification")}
    </>
  );
}
