"use client";
import { useState } from "react";
import { MaturityLegend } from "@/components/analytics/visuals";
import { pillars } from "@/lib/pillars";
import { useMethods } from "@/components/planning/method-provider";
import type { CapabilityView } from "@/lib/domain/capabilities";
import {
  coverageOptions,
  decisionOptions,
  operationalOwners,
  priorityOptions,
  riskOptions,
} from "@/lib/domain/capability-assessment";
import {
  parsePeriod,
  periodOptions,
  quarterOf,
} from "@/lib/domain/improvements";
import { DimensionSelect } from "./assessment-fields";
import { RatingInput } from "./rating-input";
import { TextBlock } from "./planning-cells";
import type { CapabilityPatch } from "./capability-workspace";
import type { FunctionGroup } from "./capability-panel";

const selectClass = "form-input h-8 py-0 text-dense disabled:bg-muted/40";

function Field({
  label,
  children,
  className,
}: {
  label: string;
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <label className={className ?? "block"}>
      <span className="mb-1 block text-meta font-medium text-muted-foreground">
        {label}
      </span>
      {children}
    </label>
  );
}

/** A collapsed secondary section: rarely changed fields stay out of the way. */
export function Disclosure({
  title,
  children,
  hint,
}: {
  title: string;
  children: React.ReactNode;
  hint?: string;
}) {
  return (
    <details className="group border-t border-hairline">
      <summary className="flex cursor-pointer list-none items-center gap-2 px-6 py-2.5 text-dense font-medium text-foreground hover:bg-muted/50 [&::-webkit-details-marker]:hidden">
        <span className="inline-block text-muted-foreground transition-transform group-open:rotate-90">
          ›
        </span>
        {title}
        {hint && (
          <span className="text-meta font-normal text-muted-foreground">
            {hint}
          </span>
        )}
      </summary>
      <div className="pb-3">{children}</div>
    </details>
  );
}

export function AssessmentTab({
  item,
  functions,
  people,
  disabled,
  onUpdate,
  readyForReassessment,
  currentQ,
  secondary,
}: {
  item: CapabilityView;
  functions: FunctionGroup[];
  people: { id: string; name: string }[];
  disabled: boolean;
  onUpdate: (patch: CapabilityPatch) => void;
  readyForReassessment: boolean;
  currentQ: number | null;
  /** Framework mappings, context, responsibilities and history, collapsed. */
  secondary: React.ReactNode;
}) {
  const { levels, values } = useMethods();
  const fsm = values.fiscalStartMonth;
  const periods = periodOptions(
    currentQ ?? quarterOf(new Date().toISOString().slice(0, 10), fsm),
    6,
  );
  const currentPeriod = item.targetPeriod ?? "";
  const periodList =
    currentPeriod && !periods.includes(currentPeriod)
      ? [currentPeriod, ...periods]
      : periods;
  const legacyPeriod =
    !item.targetPeriod && item.targetDate
      ? (parsePeriod(item.targetDate, fsm)?.label ?? null)
      : null;
  const retired = [
    ["Business rationale", item.businessRationale],
    ["Intended planning action", item.planningAction],
    ["Functional owner", item.functionalOwner],
    ["Accountable function (shared ownership)", item.primaryFunction],
    ["Supporting functions", item.supportingFunctions?.join(", ")],
  ].filter(([, v]) => v);
  return (
    <div>
      <section aria-label="Assessment" className="space-y-4 px-6 py-4">
        {item.reassessmentRequired && (
          <p className="rounded-md border border-hairline bg-caution-subtle px-3 py-2 text-meta">
            Manual reassessment required after the catalogue revision. Prior
            observations are preserved in record history.
          </p>
        )}
        {readyForReassessment && (
          <p className="rounded-md border border-hairline bg-positive-subtle px-3 py-2 text-meta">
            All improvements needed for the target are complete. This capability
            may be ready for reassessment — confirm the actual maturity level;
            it is not raised automatically.
          </p>
        )}
        <div className="grid grid-cols-2 gap-x-6 gap-y-3">
          <div>
            <span className="mb-1.5 block text-meta font-medium text-muted-foreground">
              Current maturity
            </span>
            <RatingInput
              value={item.currentLevel}
              onChange={(value) => onUpdate({ currentLevel: value })}
              label="Current maturity"
              disabled={disabled || !item.applicable}
              size="md"
            />
          </div>
          <div>
            <span className="mb-1.5 block text-meta font-medium text-muted-foreground">
              Target maturity
            </span>
            <RatingInput
              value={item.targetLevel}
              onChange={(value) => onUpdate({ targetLevel: value })}
              label="Target maturity"
              disabled={disabled || !item.applicable}
              size="md"
            />
          </div>
          <LevelDefinition
            current={item.applicable ? item.currentLevel : null}
            target={item.applicable ? item.targetLevel : null}
            levels={levels}
          />
          <MaturityLegend className="col-span-2" />
        </div>
        <div className="grid grid-cols-3 gap-x-4 gap-y-3">
          <Field label="Coverage">
            <DimensionSelect
              label="Coverage"
              value={item.coverage}
              options={coverageOptions}
              optional
              disabled={disabled}
              onChange={(v) => onUpdate({ coverage: v })}
            />
          </Field>
          <Field label="Current risk exposure">
            <DimensionSelect
              label="Current Risk Exposure"
              value={item.riskExposure ?? "Not Assessed"}
              options={riskOptions}
              disabled={disabled}
              onChange={(v) => onUpdate({ riskExposure: v! })}
            />
          </Field>
          <Field label="Planning priority">
            <DimensionSelect
              label="Planning Priority"
              value={item.planningPriority ?? "Not Assigned"}
              options={priorityOptions}
              disabled={disabled}
              onChange={(v) => onUpdate({ planningPriority: v! })}
            />
          </Field>
          <Field label="Responsible team">
            <select
              aria-label="Responsible team"
              value={item.accountableFunctionId ?? ""}
              disabled={disabled}
              onChange={(e) =>
                onUpdate({ accountableFunctionId: e.target.value || null })
              }
              className={selectClass}
            >
              <option value="">Unassigned</option>
              {functions.map((pillar) => (
                <optgroup key={pillar.key} label={pillar.name}>
                  {pillar.functions.map((fn) => (
                    <option key={fn.id} value={fn.id}>
                      {fn.name}
                    </option>
                  ))}
                </optgroup>
              ))}
            </select>
          </Field>
          <Field label="Operational owner">
            <select
              aria-label="Operational owner"
              className={selectClass}
              value={item.operationalOwner ?? "Unassigned"}
              disabled={disabled}
              onChange={(e) => onUpdate({ operationalOwner: e.target.value })}
            >
              {operationalOwners.map((o) => (
                <option key={o}>{o}</option>
              ))}
            </select>
          </Field>
          <Field label="Desired target period">
            <select
              aria-label="Desired target period"
              className={selectClass}
              value={currentPeriod}
              disabled={disabled}
              onChange={(e) => {
                const label = e.target.value || null;
                const period = label ? parsePeriod(label, fsm) : null;
                onUpdate({
                  targetPeriod: label,
                  targetDate: period ? period.end : null,
                });
              }}
            >
              <option value="">
                {legacyPeriod ? `Not set (date in ${legacyPeriod})` : "Not set"}
              </option>
              {periodList.map((p) => (
                <option key={p}>{p}</option>
              ))}
            </select>
          </Field>
        </div>
        <div className="grid grid-cols-2 gap-x-4">
          <TextBlock
            label="Current state"
            value={item.rationale ?? ""}
            disabled={disabled}
            rows={4}
            placeholder="What exists today and how well it works"
            onCommit={(v) => onUpdate({ rationale: v || null })}
          />
          <TextBlock
            label="Target state"
            value={item.targetState ?? ""}
            disabled={disabled}
            rows={4}
            placeholder="What this capability looks like at the target maturity"
            onCommit={(v) => onUpdate({ targetState: v || null })}
          />
        </div>
        <p className="text-meta text-muted-foreground">
          {item.assessedAt
            ? `Last assessed ${item.assessedAt.slice(0, 10)}${item.assessedByName ? ` by ${item.assessedByName}` : ""}. `
            : "Not assessed yet. "}
          The efforts needed to reach the target belong in Improvements.
        </p>
      </section>

      <Disclosure
        title="More details"
        hint="Description, CSF function, pillars, applicability"
      >
        <MoreDetails
          item={item}
          people={people}
          disabled={disabled}
          onUpdate={onUpdate}
        />
      </Disclosure>
      {retired.length > 0 && (
        <Disclosure
          title="Retired fields"
          hint="Kept for history; no longer edited"
        >
          <dl className="space-y-2 px-6 text-dense">
            {retired.map(([label, value]) => (
              <div key={label}>
                <dt className="text-meta font-medium text-muted-foreground">
                  {label}
                </dt>
                <dd className="whitespace-pre-wrap">{value}</dd>
              </div>
            ))}
          </dl>
        </Disclosure>
      )}
      {secondary}
    </div>
  );
}

function MoreDetails({
  item,
  people,
  disabled,
  onUpdate,
}: {
  item: CapabilityView;
  people: { id: string; name: string }[];
  disabled: boolean;
  onUpdate: (patch: CapabilityPatch) => void;
}) {
  const [description, setDescription] = useState(item.description ?? "");
  return (
    <div className="grid grid-cols-3 gap-x-4 gap-y-3 px-6">
      <label className="col-span-3 block">
        <span className="mb-1 block text-meta font-medium text-muted-foreground">
          Description and scope
        </span>
        <textarea
          className="form-input resize-y text-dense"
          rows={2}
          maxLength={2000}
          disabled={disabled}
          value={description}
          onChange={(e) => setDescription(e.target.value)}
          onBlur={() => {
            const v = description.trim() || null;
            if (v !== (item.description ?? null)) onUpdate({ description: v });
          }}
        />
      </label>
      <Field label="CSF function">
        <select
          className={selectClass}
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
      </Field>
      <Field label="Accountable person">
        <select
          className={selectClass}
          disabled={disabled}
          value={item.ownerPersonId ?? ""}
          onChange={(e) => onUpdate({ ownerPersonId: e.target.value || null })}
        >
          <option value="">Unassigned</option>
          {people.map((p) => (
            <option key={p.id} value={p.id}>
              {p.name}
            </option>
          ))}
        </select>
      </Field>
      <Field label="Planning decision">
        <DimensionSelect
          label="Planning Decision"
          value={item.planningDecision ?? "Not Determined"}
          options={decisionOptions}
          disabled={disabled}
          onChange={(v) => onUpdate({ planningDecision: v! })}
        />
      </Field>
      <Field label="Assessment confidence">
        <select
          value={item.confidence ?? ""}
          disabled={disabled}
          onChange={(e) =>
            onUpdate({
              confidence: (e.target.value ||
                null) as CapabilityView["confidence"],
            })
          }
          className={selectClass}
        >
          <option value="">Not stated</option>
          <option value="low">Low</option>
          <option value="medium">Medium</option>
          <option value="high">High</option>
        </select>
      </Field>
      <Field label="Review state">
        <select
          value={item.reviewState}
          disabled={disabled}
          onChange={(e) =>
            onUpdate({
              reviewState: e.target.value as CapabilityView["reviewState"],
            })
          }
          className={selectClass}
        >
          <option value="draft">Draft</option>
          <option value="submitted">Submitted</option>
          <option value="reviewed">Reviewed</option>
        </select>
      </Field>
      <Field label="Last reviewed">
        <input
          aria-label="Last reviewed"
          className={selectClass}
          type="date"
          value={item.lastReviewed ?? ""}
          disabled={disabled}
          onChange={(e) => onUpdate({ lastReviewed: e.target.value || null })}
        />
      </Field>
      <fieldset className="col-span-2">
        <legend className="mb-1 text-meta font-medium text-muted-foreground">
          Pillars involved
        </legend>
        <div className="flex flex-wrap gap-4">
          {pillars.map((pillar) => {
            const checked = item.pillarKeys.includes(pillar.id);
            return (
              <label
                key={pillar.id}
                className="flex items-center gap-1.5 text-dense"
              >
                <input
                  type="checkbox"
                  checked={checked}
                  disabled={
                    disabled || (checked && item.pillarKeys.length === 1)
                  }
                  onChange={() =>
                    onUpdate({
                      pillarKeys: checked
                        ? item.pillarKeys.filter((key) => key !== pillar.id)
                        : pillars
                            .map((entry) => entry.id)
                            .filter(
                              (key) =>
                                key === pillar.id ||
                                item.pillarKeys.includes(key),
                            ),
                    })
                  }
                />
                {pillar.name}
              </label>
            );
          })}
        </div>
      </fieldset>
      <label className="flex items-center gap-2 self-end text-dense">
        <input
          type="checkbox"
          checked={item.applicable}
          disabled={disabled}
          onChange={(e) => onUpdate({ applicable: e.target.checked })}
        />
        Applicable to this organization
      </label>
    </div>
  );
}

function LevelDefinition({
  current,
  target,
  levels,
}: {
  current: number | null;
  target: number | null;
  levels: readonly { level: number; name: string; definition: string }[];
}) {
  const rows = [
    { label: "Current", level: current },
    { label: "Target", level: target },
  ].filter((r) => r.level != null);
  if (!rows.length) return null;
  return (
    <dl className="col-span-2 space-y-1.5 rounded-md bg-muted/60 px-3 py-2.5 text-dense">
      {rows.map((r) => {
        const entry = levels.find((l) => l.level === r.level);
        return (
          <div key={r.label} className="grid grid-cols-[4rem_1fr] gap-2">
            <dt className="text-meta font-medium text-muted-foreground">
              {r.label}
            </dt>
            <dd className="text-foreground">
              <span className="font-medium">
                {r.level} {entry?.name}
              </span>
              {entry?.definition ? (
                <span className="text-muted-foreground">
                  {" "}
                  — {entry.definition}
                </span>
              ) : null}
            </dd>
          </div>
        );
      })}
    </dl>
  );
}
