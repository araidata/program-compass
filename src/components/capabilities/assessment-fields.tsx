"use client";

import { useState } from "react";
import type { CapabilityView } from "@/lib/domain/capabilities";
import {
  coverageOptions,
  riskOptions,
  priorityOptions,
  decisionOptions,
  functionalOwners,
  operationalOwners,
} from "@/lib/domain/capability-assessment";
import type { CapabilityPatch } from "./capability-workspace";

export function DimensionSelect({
  label,
  value,
  options,
  onChange,
  disabled = false,
  optional = false,
  compact = false,
}: {
  label: string;
  value: string | null | undefined;
  options: readonly { value: string; definition: string }[];
  onChange: (value: string | null) => void;
  disabled?: boolean;
  optional?: boolean;
  compact?: boolean;
}) {
  const short: Record<string, string> = {
    "Not Assessed": "—",
    "Not Assigned": "—",
    "Not Applicable": "N/A",
    Unknown: "?",
    Substantial: "Most",
    Complete: "Full",
    Moderate: "Mod.",
    Critical: "Crit.",
  };
  return (
    <select
      aria-label={label}
      title={`${value ?? "Not recorded"}: ${options.find((o) => o.value === value)?.definition ?? label}`}
      className={
        compact
          ? "h-7 w-full min-w-0 max-w-[88px] rounded border bg-card px-1 text-[11px]"
          : "form-input h-8 py-0 text-[13px]"
      }
      value={value ?? ""}
      disabled={disabled}
      onChange={(e) => onChange(e.target.value || null)}
    >
      {optional && (
        <option value="" aria-label="Not recorded">
          {compact ? "—" : "Not recorded"}
        </option>
      )}
      {options.map((o) => (
        <option
          key={o.value}
          value={o.value}
          title={`${o.value}: ${o.definition}`}
          aria-label={o.value}
        >
          {compact ? (short[o.value] ?? o.value) : o.value}
        </option>
      ))}
    </select>
  );
}

function TextField({
  label,
  value,
  onCommit,
  disabled,
  maxLength = 4000,
}: {
  label: string;
  value: string | null | undefined;
  onCommit: (value: string | null) => void;
  disabled: boolean;
  maxLength?: number;
}) {
  const [draft, setDraft] = useState(value ?? "");
  const [previous, setPrevious] = useState(value);
  if (previous !== value) {
    setPrevious(value);
    setDraft(value ?? "");
  }
  return (
    <label className="block text-xs text-muted-foreground">
      {label}
      <textarea
        className="form-input mt-1 text-[13px] text-foreground"
        rows={2}
        maxLength={maxLength}
        disabled={disabled}
        value={draft}
        onChange={(e) => setDraft(e.target.value)}
        onBlur={() => {
          const v = draft.trim() || null;
          if (v !== (value ?? null)) onCommit(v);
        }}
      />
    </label>
  );
}

export function AssessmentFields({
  item,
  disabled,
  onUpdate,
}: {
  item: CapabilityView;
  disabled: boolean;
  onUpdate: (patch: CapabilityPatch) => void;
}) {
  return (
    <>
      <section
        className="space-y-3 border-t px-5 py-4"
        aria-label="Strategic assessment"
      >
        <h3 className="text-xs font-semibold text-muted-foreground">
          Strategic assessment
        </h3>
        {item.reassessmentRequired && (
          <p className="rounded border p-2 text-xs">
            Manual reassessment required after the catalogue revision. Prior
            observations are preserved in record history.
          </p>
        )}
        <TextField
          label="Capability name"
          value={item.name}
          disabled={disabled}
          maxLength={200}
          onCommit={(v) => {
            if (v) onUpdate({ name: v });
          }}
        />
        <TextField
          label="Description and scope"
          value={item.description}
          disabled={disabled}
          maxLength={2000}
          onCommit={(v) => onUpdate({ description: v })}
        />
        <label className="block text-xs">
          CSF function
          <select
            className="form-input mt-1"
            disabled={disabled}
            value={item.groupCode}
            onChange={(e) => onUpdate({ groupCode: e.target.value })}
          >
            {[
              ["GV", "Govern"],
              ["ID", "Identify"],
              ["PR", "Protect"],
              ["DE", "Detect"],
              ["RR", "Respond & Recover"],
            ].map(([v, n]) => (
              <option key={v} value={v}>
                {n}
              </option>
            ))}
          </select>
        </label>
        <div className="grid grid-cols-2 gap-3">
          <label className="text-xs">
            Coverage
            <DimensionSelect
              label="Coverage"
              value={item.coverage}
              options={coverageOptions}
              optional
              disabled={disabled}
              onChange={(v) => onUpdate({ coverage: v })}
            />
          </label>
          <label className="text-xs">
            Current Risk Exposure
            <DimensionSelect
              label="Current Risk Exposure"
              value={item.riskExposure ?? "Not Assessed"}
              options={riskOptions}
              disabled={disabled}
              onChange={(v) => onUpdate({ riskExposure: v! })}
            />
          </label>
          <label className="text-xs">
            Planning Priority
            <DimensionSelect
              label="Planning Priority"
              value={item.planningPriority ?? "Not Assigned"}
              options={priorityOptions}
              disabled={disabled}
              onChange={(v) => onUpdate({ planningPriority: v! })}
            />
          </label>
          <label className="text-xs">
            Planning Decision
            <DimensionSelect
              label="Planning Decision"
              value={item.planningDecision ?? "Not Determined"}
              options={decisionOptions}
              disabled={disabled}
              onChange={(v) => onUpdate({ planningDecision: v! })}
            />
          </label>
        </div>
        <p className="text-xs text-muted-foreground">
          Maturity, coverage, risk and priority are independent judgments.
          Components do not calculate maturity. Use these assessments to decide
          which strategic investments to maintain, improve, establish or defer.
        </p>
        <TextField
          label="Business Rationale"
          value={item.businessRationale}
          disabled={disabled}
          onCommit={(v) => onUpdate({ businessRationale: v })}
        />
        <TextField
          label="Intended planning action"
          value={item.planningAction}
          disabled={disabled}
          onCommit={(v) => onUpdate({ planningAction: v })}
        />
        <label className="block text-xs">
          Functional owner
          <select
            aria-label="Functional owner"
            className="form-input mt-1"
            value={item.functionalOwner ?? ""}
            disabled={disabled}
            onChange={(e) =>
              onUpdate({ functionalOwner: e.target.value || null })
            }
          >
            <option value="">Unassigned</option>
            {functionalOwners.map((o) => (
              <option key={o}>{o}</option>
            ))}
          </select>
        </label>
        {item.functionalOwner === "Shared ownership" && (
          <label className="block text-xs">
            Accountable team
            <select
              className="form-input mt-1"
              value={item.primaryFunction ?? ""}
              disabled={disabled}
              onChange={(e) =>
                onUpdate({ primaryFunction: e.target.value || null })
              }
            >
              <option value="">Unassigned</option>
              {functionalOwners
                .filter((o) => o !== "Shared ownership")
                .map((o) => (
                  <option key={o}>{o}</option>
                ))}
            </select>
          </label>
        )}
        <fieldset>
          <legend className="mb-1 text-xs">Supporting functions</legend>
          <div className="flex flex-wrap gap-3">
            {functionalOwners
              .filter((o) => o !== "Shared ownership")
              .map((o) => (
                <label key={o} className="flex items-center gap-1 text-xs">
                  <input
                    type="checkbox"
                    disabled={disabled}
                    checked={(item.supportingFunctions ?? []).includes(o)}
                    onChange={(e) =>
                      onUpdate({
                        supportingFunctions: e.target.checked
                          ? [...(item.supportingFunctions ?? []), o]
                          : (item.supportingFunctions ?? []).filter(
                              (v) => v !== o,
                            ),
                      })
                    }
                  />
                  {o}
                </label>
              ))}
          </div>
        </fieldset>
        <label className="block text-xs">
          Operational owner
          <select
            aria-label="Operational owner"
            className="form-input mt-1"
            value={item.operationalOwner ?? "Unassigned"}
            disabled={disabled}
            onChange={(e) => onUpdate({ operationalOwner: e.target.value })}
          >
            {operationalOwners.map((o) => (
              <option key={o}>{o}</option>
            ))}
          </select>
        </label>
        <label className="block text-xs">
          Last reviewed
          <input
            aria-label="Last reviewed"
            className="form-input mt-1"
            type="date"
            value={item.lastReviewed ?? ""}
            disabled={disabled}
            onChange={(e) => onUpdate({ lastReviewed: e.target.value || null })}
          />
        </label>
      </section>
    </>
  );
}
