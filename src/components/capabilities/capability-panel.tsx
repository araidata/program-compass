"use client";
import { FrameworkLinks } from "./framework-links";

import { useEffect, useState } from "react";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetTitle,
} from "@/components/ui/sheet";
import {
  LevelChip,
  MaturityLegend,
  MaturityTrack,
} from "@/components/analytics/maturity";
import { pillars } from "@/lib/pillars";
import { groupName } from "@/lib/domain/catalogue";
import { levelName as defaultLevelName } from "@/lib/domain/maturity";
import { useHistorical } from "@/components/planning/historical-provider";
import { useMethods } from "@/components/planning/method-provider";
import { gap, type CapabilityView } from "@/lib/domain/capabilities";
import { PlanningLinks } from "./planning-links";
import { ContextLinks } from "./context-links";
import { RatingInput } from "./rating-input";
import { GapValue, PillarDots, ReviewBadge } from "./format";
import { AssessmentFields } from "./assessment-fields";
import type { CapabilityPatch } from "./capability-workspace";

export type FunctionGroup = {
  key: string;
  name: string;
  functions: { id: string; name: string }[];
};

type HistoryEntry = {
  id: string;
  at: string;
  actor: string | null;
  action: string;
  details: Record<string, unknown>;
};

const fieldLabels: Record<string, string> = {
  currentLevel: "current",
  targetLevel: "target",
  applicable: "applicability",
  confidence: "confidence",
  rationale: "rationale",
  description: "description",
  reviewState: "review state",
  targetDate: "target date",
  ownerPersonId: "accountable person",
  accountableFunctionId: "accountable function",
  pillarKeys: "pillars",
};

function describe(entry: HistoryEntry, levelName = defaultLevelName): string {
  const d = entry.details;
  if (entry.action === "catalogue.revised") {
    const before = d.before as Record<string, unknown> | undefined;
    if (before)
      return `Catalogue revision: previous ${before.code} ${before.name}; current ${before.currentLevel ?? "Not Assessed"}, target ${before.targetLevel ?? "Not Assessed"}; scale ${before.scaleVersion}. ${before.rationale ?? ""} ${d.reassessmentRequired ? "Manual reassessment required." : "Assessment retained."}`;
  }
  if (entry.action === "catalogue.seeded")
    return `Added from catalogue ${String(d.catalogue ?? "")}`;
  if (entry.action.startsWith("indicator.")) {
    const verb = entry.action.split(".")[1];
    const value = "value" in d ? ` to ${d.value ?? "no data"}` : "";
    return `KPI ${String(d.indicator ?? "")} ${verb}${value}`;
  }
  const parts: string[] = [];
  if ("currentLevel" in d)
    parts.push(
      `current ${d.currentLevel == null ? "cleared" : `→ ${d.currentLevel} ${levelName(d.currentLevel as number)}`}`,
    );
  if ("targetLevel" in d)
    parts.push(
      `target ${d.targetLevel == null ? "cleared" : `→ ${d.targetLevel}`}`,
    );
  for (const key of Object.keys(d))
    if (key !== "currentLevel" && key !== "targetLevel")
      parts.push(`${fieldLabels[key] ?? key} changed`);
  return parts.join(", ") || "Updated";
}

function Section({
  title,
  children,
  aside,
}: {
  title: string;
  children: React.ReactNode;
  aside?: React.ReactNode;
}) {
  return (
    <section className="border-t px-5 py-4">
      <div className="mb-3 flex items-center justify-between gap-2">
        <h3 className="text-xs font-semibold text-muted-foreground">{title}</h3>
        {aside}
      </div>
      {children}
    </section>
  );
}

function Field({
  label,
  children,
  wide = false,
}: {
  label: string;
  children: React.ReactNode;
  wide?: boolean;
}) {
  return (
    <label className={wide ? "col-span-2 block" : "block"}>
      <span className="mb-1 block text-xs text-muted-foreground">{label}</span>
      {children}
    </label>
  );
}

function TextArea({
  value,
  onCommit,
  disabled,
  placeholder,
  label,
}: {
  value: string | null;
  onCommit: (value: string | null) => void;
  disabled: boolean;
  placeholder: string;
  label: string;
}) {
  const [draft, setDraft] = useState(value ?? "");
  const [synced, setSynced] = useState(value);
  if (synced !== value) {
    setSynced(value);
    setDraft(value ?? "");
  }
  return (
    <textarea
      aria-label={label}
      value={draft}
      disabled={disabled}
      placeholder={placeholder}
      rows={3}
      maxLength={4000}
      onChange={(event) => setDraft(event.target.value)}
      onBlur={() => {
        const next = draft.trim() === "" ? null : draft.trim();
        if (next !== (value ?? null)) onCommit(next);
      }}
      className="form-input resize-y text-[13px] leading-relaxed disabled:bg-muted/40"
    />
  );
}

const selectClass = "form-input h-8 py-0 text-[13px] disabled:bg-muted/40";

export function CapabilityPanel({
  capability,
  functions,
  people,
  canEdit,
  now,
  onClose,
  onUpdate,
}: {
  capability: CapabilityView | null;
  functions: FunctionGroup[];
  people: { id: string; name: string }[];
  canEdit: boolean;
  now: Date;
  onClose: () => void;
  onUpdate: (id: string, patch: CapabilityPatch) => void;
}) {
  return (
    <Sheet
      open={capability != null}
      onOpenChange={(open) => (open ? null : onClose())}
    >
      <SheetContent
        side="right"
        className="gap-0 overflow-y-auto p-0 data-[side=right]:w-full data-[side=right]:sm:max-w-[580px]"
      >
        {capability ? (
          <PanelBody
            key={capability.id}
            capability={capability}
            functions={functions}
            people={people}
            canEdit={canEdit}
            now={now}
            onUpdate={(patch) => onUpdate(capability.id, patch)}
          />
        ) : null}
      </SheetContent>
    </Sheet>
  );
}

function PanelBody({
  capability: item,
  functions,
  people,
  canEdit,
  now,
  onUpdate,
}: {
  capability: CapabilityView;
  functions: FunctionGroup[];
  people: { id: string; name: string }[];
  canEdit: boolean;
  now: Date;
  onUpdate: (patch: CapabilityPatch) => void;
}) {
  const historical = useHistorical();
  const { levelName } = useMethods();
  const [history, setHistory] = useState<HistoryEntry[] | null>(null);
  const [showLegend, setShowLegend] = useState(false);
  const version = JSON.stringify([
    item.assessedAt,
    item.lastReviewed,
    item.components,
    item.coverage,
    item.riskExposure,
    item.planningPriority,
    item.planningDecision,
    item.functionalOwner,
    item.operationalOwner,
    item.businessRationale,
    item.planningAction,
    item.name,
    item.description,
    item.indicators,
    item.reviewState,
    item.rationale,
    item.pillarKeys,
    item.ownerPersonId,
    item.accountableFunctionId,
    item.targetDate,
    item.applicable,
    item.confidence,
    item.targetLevel,
  ]);
  useEffect(() => {
    if (historical) return;
    let active = true;
    fetch(`/api/capabilities/${item.id}/history`)
      .then((response) => (response.ok ? response.json() : null))
      .then((payload) => {
        if (active) setHistory(payload?.data ?? []);
      })
      .catch(() => active && setHistory([]));
    return () => {
      active = false;
    };
  }, [item.id, version, historical]);

  const visibleHistory: HistoryEntry[] | null = historical
    ? (historical.dataset?.history ?? [])
        .filter(
          (e) =>
            (e as { entityType: string; entityId: string }).entityType ===
              "Capability" && (e as { entityId: string }).entityId === item.id,
        )
        .map((e) => {
          const v = e as {
            id: string;
            createdAt: string;
            action: string;
            details: Record<string, unknown>;
            actor: { name: string } | null;
          };
          return {
            id: v.id,
            at: v.createdAt,
            action: v.action,
            details: v.details,
            actor:
              v.actor?.name ??
              (typeof v.details.exportedActorName === "string"
                ? v.details.exportedActorName
                : null),
          };
        })
        .reverse()
        .slice(0, 30)
    : history;
  const disabled = !canEdit;
  return (
    <div className="flex min-h-full flex-col">
      <header className="px-5 pb-4 pt-5 pr-12">
        <p className="flex items-center gap-2 text-xs text-muted-foreground">
          <span className="font-mono">{item.code}</span>
          <span aria-hidden="true">·</span>
          {groupName(item.groupCode)}
        </p>
        <SheetTitle className="mt-1 text-base font-semibold leading-snug">
          {item.name}
        </SheetTitle>
        <SheetDescription className="mt-1.5 flex flex-wrap items-center gap-x-4 gap-y-1">
          <PillarDots keys={item.pillarKeys} />
          <ReviewBadge capability={item} now={now} />
        </SheetDescription>
      </header>

      <section
        aria-label="Maturity profile"
        className="grid grid-cols-3 gap-px border-y bg-border"
      >
        <div className="bg-card px-5 py-3">
          <p className="text-xs text-muted-foreground">Current</p>
          <div className="mt-1.5">
            <LevelChip
              level={item.applicable ? item.currentLevel : null}
              withName
            />
          </div>
        </div>
        <div className="bg-card px-5 py-3">
          <p className="text-xs text-muted-foreground">Target</p>
          <div className="mt-1.5">
            <LevelChip
              level={item.applicable ? item.targetLevel : null}
              withName
            />
          </div>
        </div>
        <div className="bg-card px-5 py-3">
          <p className="text-xs text-muted-foreground">Gap</p>
          <p className="mt-1.5 text-[13px] tabular">
            <GapValue value={gap(item)} />
          </p>
        </div>
        <div className="col-span-3 bg-card px-5 pb-3 pt-2">
          <MaturityTrack
            current={item.applicable ? item.currentLevel : null}
            target={item.applicable ? item.targetLevel : null}
            showScale
          />
        </div>
      </section>

      <Section
        title="Assessment"
        aside={
          <button
            type="button"
            onClick={() => setShowLegend((value) => !value)}
            className="text-xs text-link hover:underline"
            aria-expanded={showLegend}
          >
            {showLegend ? "Hide level definitions" : "Level definitions"}
          </button>
        }
      >
        {showLegend ? (
          <MaturityLegend className="mb-4 rounded-md border bg-muted/30 p-3 sm:grid-cols-1" />
        ) : null}
        <div className="grid grid-cols-2 gap-x-4 gap-y-3">
          <div>
            <span className="mb-1 block text-xs text-muted-foreground">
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
            <span className="mb-1 block text-xs text-muted-foreground">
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
          <Field label="Confidence">
            <select
              value={item.confidence ?? ""}
              disabled={disabled}
              onChange={(event) =>
                onUpdate({
                  confidence: (event.target.value ||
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
              onChange={(event) =>
                onUpdate({
                  reviewState: event.target
                    .value as CapabilityView["reviewState"],
                })
              }
              className={selectClass}
            >
              <option value="draft">Draft</option>
              <option value="submitted">Submitted</option>
              <option value="reviewed">Reviewed</option>
            </select>
          </Field>
          <Field label="Rationale and observations" wide>
            <TextArea
              label="Rationale and observations"
              value={item.rationale}
              disabled={disabled}
              placeholder="Why this level? What evidence or observations support it?"
              onCommit={(value) => onUpdate({ rationale: value })}
            />
          </Field>
          <p className="col-span-2 text-xs text-muted-foreground">
            {item.assessedAt
              ? `Last assessed ${item.assessedAt.slice(0, 10)}${item.assessedByName ? ` by ${item.assessedByName}` : ""}.`
              : "Not assessed yet."}
          </p>
        </div>
      </Section>

      <ContextLinks capabilityId={item.id} />
      <PlanningLinks capabilityId={item.id} />
      <Section title="Direction and ownership">
        <div className="grid grid-cols-2 gap-x-4 gap-y-3">
          <Field label="Accountable person">
            <select
              className={selectClass}
              disabled={disabled}
              value={item.ownerPersonId ?? ""}
              onChange={(e) =>
                onUpdate({ ownerPersonId: e.target.value || null })
              }
            >
              <option value="">Unassigned</option>
              {people.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
            </select>
          </Field>
          <Field label="Accountable function">
            <select
              value={item.accountableFunctionId ?? ""}
              disabled={disabled}
              onChange={(event) =>
                onUpdate({ accountableFunctionId: event.target.value || null })
              }
              className={selectClass}
            >
              <option value="">No owner</option>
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
          <Field label="Target date">
            <input
              type="date"
              value={item.targetDate ?? ""}
              disabled={disabled}
              onChange={(event) =>
                onUpdate({ targetDate: event.target.value || null })
              }
              className={selectClass}
            />
          </Field>
          <fieldset className="col-span-2">
            <legend className="mb-1 text-xs text-muted-foreground">
              Pillars involved
            </legend>
            <div className="flex flex-wrap gap-4">
              {pillars.map((pillar) => {
                const checked = item.pillarKeys.includes(pillar.id);
                return (
                  <label
                    key={pillar.id}
                    className="flex items-center gap-1.5 text-[13px]"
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
          <label className="col-span-2 flex items-center gap-2 text-[13px]">
            <input
              type="checkbox"
              checked={item.applicable}
              disabled={disabled}
              onChange={(event) =>
                onUpdate({ applicable: event.target.checked })
              }
            />
            Applicable to this organization
          </label>
        </div>
      </Section>

      <AssessmentFields item={item} disabled={disabled} onUpdate={onUpdate} />

      <FrameworkLinks capabilityId={item.id} />

      <Section
        title={historical ? "Captured record history" : "Live record history"}
      >
        {visibleHistory == null ? (
          <p className="text-xs text-muted-foreground">Loading history…</p>
        ) : visibleHistory.length === 0 ? (
          <p className="text-xs text-muted-foreground">No changes recorded.</p>
        ) : (
          <ol className="space-y-2">
            {visibleHistory.map((entry) => (
              <li
                key={entry.id}
                className="grid grid-cols-[88px_1fr] gap-3 text-xs"
              >
                <time
                  dateTime={entry.at}
                  className="text-muted-foreground tabular"
                >
                  {entry.at.slice(0, 10)}
                </time>
                <span>
                  {describe(entry, levelName)}
                  <span className="text-muted-foreground">
                    {" "}
                    · {entry.actor ?? "System"}
                  </span>
                </span>
              </li>
            ))}
          </ol>
        )}
      </Section>
    </div>
  );
}
