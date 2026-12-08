"use client";
import { useState } from "react";
import type { CapabilityOutcome, FieldValue } from "@/lib/domain/planning";
import { maturityLevels } from "@/lib/domain/maturity";
import { Button } from "@/components/ui/button";

export function CapabilityOutcomesEditor({
  values,
  capabilities,
  disabled,
  onChange,
  commitMode = "explicit",
}: {
  values: Record<string, FieldValue>;
  capabilities: { id: string; label: string }[];
  disabled?: boolean;
  onChange: (patch: Record<string, FieldValue>) => void;
  commitMode?: "form" | "explicit";
}) {
  const linked = capabilities.filter((c) =>
    ((values.capabilityIds as string[]) ?? []).includes(c.id),
  );
  const [draft, setDraft] = useState<CapabilityOutcome[]>(() =>
    linked.map(
      (c) =>
        (values.capabilityOutcomes as CapabilityOutcome[] | undefined)?.find(
          (o) => o.capabilityId === c.id,
        ) ?? {
          capabilityId: c.id,
          expectedMaturity:
            linked.length === 1
              ? Number(values.expectedMaturity) || null
              : null,
          rationale:
            linked.length === 1 ? String(values.maturityRationale ?? "") : "",
        },
    ),
  );
  const [dirty, setDirty] = useState(false);
  const invalid = draft.some(
    (o) => o.expectedMaturity !== null && !o.rationale.trim(),
  );
  const patch = (id: string, change: Partial<CapabilityOutcome>) => {
    const next = draft.map((o) =>
      o.capabilityId === id ? { ...o, ...change } : o,
    );
    setDraft(next);
    if (commitMode === "form")
      onChange({
        capabilityOutcomes: next,
        ...(linked.length === 1 ? { expectedMaturity: null } : {}),
      });
    setDirty(true);
  };
  return (
    <div className="space-y-3">
      <p className="text-meta text-muted-foreground">
        Set a justified absolute outcome for each capability. A shared
        improvement ambition does not advance every linked capability. These
        outcomes never change an assessment.
      </p>
      {!linked.length && (
        <p className="text-dense">Link a capability to record its outcome.</p>
      )}
      {linked.map((c) => {
        const o = draft.find((o) => o.capabilityId === c.id)!;
        return (
          <div key={c.id} className="space-y-2 border-t border-hairline pt-2">
            <label className="block text-meta">
              {c.label} expected maturity
              <select
                aria-label={`${c.label} expected maturity`}
                className="form-input mt-1"
                disabled={disabled}
                value={o.expectedMaturity ?? ""}
                onChange={(e) =>
                  patch(c.id, {
                    expectedMaturity: e.target.value
                      ? Number(e.target.value)
                      : null,
                  })
                }
              >
                <option value="">Not mapped</option>
                {maturityLevels
                  .filter((l) => l.level >= 1)
                  .map((l) => (
                    <option key={l.level} value={l.level}>
                      {l.level} · {l.name}
                    </option>
                  ))}
              </select>
            </label>
            <label className="block text-meta">
              {c.label} outcome evidence
              <textarea
                aria-label={`${c.label} outcome evidence`}
                className="form-input mt-1"
                rows={2}
                disabled={disabled}
                value={o.rationale}
                maxLength={4000}
                onChange={(e) => patch(c.id, { rationale: e.target.value })}
              />
            </label>
          </div>
        );
      })}
      {invalid && (
        <p className="text-meta text-caution">
          Explain the evidence and acceptance criteria for each mapped outcome.
        </p>
      )}
      {!!linked.length && commitMode === "explicit" && (
        <Button
          type="button"
          variant="outline"
          disabled={disabled || !dirty || invalid}
          onClick={() => {
            onChange({
              capabilityOutcomes: draft,
              ...(linked.length === 1 ? { expectedMaturity: null } : {}),
            });
            setDirty(false);
          }}
        >
          Apply maturity outcomes
        </Button>
      )}
    </div>
  );
}
