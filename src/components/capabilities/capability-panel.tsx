"use client";
import { FrameworkLinks } from "./framework-links";

import { useEffect, useState } from "react";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetTitle,
} from "@/components/ui/sheet";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { MaturityBar, MaturityLegend } from "@/components/analytics/visuals";
import { Button } from "@/components/ui/button";
import { Tooltip } from "@/components/ui/tooltip";
import { Kbd } from "@/components/ui/kbd";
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
import { DeficienciesSection } from "./deficiencies-section";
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
  accountableFunctionId: "accountable team",
  pillarKeys: "pillars",
};

function describe(entry: HistoryEntry, levelName = defaultLevelName): string {
  const d = entry.details;
  if (entry.action === "catalogue.revised") {
    const before = d.before as Record<string, unknown> | undefined;
    if (before)
      return `Catalogue revision: previous ${before.name}; current ${before.currentLevel ?? "Not Assessed"}, target ${before.targetLevel ?? "Not Assessed"}; scale ${before.scaleVersion}. ${before.rationale ?? ""} ${d.reassessmentRequired ? "Manual reassessment required." : "Assessment retained."}`;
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
    <section className="border-t border-hairline px-6 py-5">
      <div className="mb-3 flex items-center justify-between gap-2">
        <h3 className="text-section font-semibold text-foreground">{title}</h3>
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
      <span className="mb-1 block text-meta font-medium text-muted-foreground">
        {label}
      </span>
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
      className="form-input resize-y text-dense leading-relaxed disabled:bg-muted/40"
    />
  );
}

const selectClass = "form-input h-8 py-0 text-dense disabled:bg-muted/40";

export function CapabilityPanel({
  capability,
  functions,
  people,
  canEdit,
  now,
  onClose,
  onUpdate,
  onStep,
  position = null,
}: {
  capability: CapabilityView | null;
  functions: FunctionGroup[];
  people: { id: string; name: string }[];
  canEdit: boolean;
  now: Date;
  onClose: () => void;
  onUpdate: (id: string, patch: CapabilityPatch) => void;
  onStep?: (delta: number) => void;
  position?: { index: number; total: number } | null;
}) {
  return (
    <Sheet
      open={capability != null}
      onOpenChange={(open) => (open ? null : onClose())}
    >
      <SheetContent
        side="right"
        className="gap-0 overflow-y-auto p-0 data-[side=right]:w-full data-[side=right]:sm:max-w-[min(1040px,85vw)]"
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
            onStep={onStep}
            position={position}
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
  onStep,
  position,
}: {
  capability: CapabilityView;
  functions: FunctionGroup[];
  people: { id: string; name: string }[];
  canEdit: boolean;
  now: Date;
  onUpdate: (patch: CapabilityPatch) => void;
  onStep?: (delta: number) => void;
  position: { index: number; total: number } | null;
}) {
  const historical = useHistorical();
  const { levelName, levels } = useMethods();
  const [history, setHistory] = useState<HistoryEntry[] | null>(null);
  useEffect(() => {
    if (!onStep) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.metaKey || event.ctrlKey || event.altKey) return;
      const key = event.key.toLowerCase();
      if (key !== "j" && key !== "k") return;
      const target = event.target as HTMLElement | null;
      if (target?.closest("input, textarea, select, [contenteditable=true]"))
        return;
      event.preventDefault();
      onStep(key === "j" ? 1 : -1);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onStep]);
  const version = JSON.stringify([
    item.assessedAt,
    item.lastReviewed,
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
      <header className="sticky top-0 z-10 border-b border-hairline bg-popover px-6 pt-4 pb-4 pr-14">
        <div className="flex items-center gap-2 text-meta text-muted-foreground">
          <span className="truncate">{groupName(item.groupCode)}</span>
          {onStep && position ? (
            <span className="ml-auto flex items-center gap-1">
              <span className="mr-1 tabular">
                {position.index + 1} of {position.total}
              </span>
              <Tooltip
                content={
                  <>
                    Previous capability <Kbd>K</Kbd>
                  </>
                }
              >
                <Button
                  variant="ghost"
                  size="icon-xs"
                  aria-label="Previous capability"
                  disabled={position.index === 0}
                  onClick={() => onStep(-1)}
                >
                  <ChevronLeft />
                </Button>
              </Tooltip>
              <Tooltip
                content={
                  <>
                    Next capability <Kbd>J</Kbd>
                  </>
                }
              >
                <Button
                  variant="ghost"
                  size="icon-xs"
                  aria-label="Next capability"
                  disabled={position.index >= position.total - 1}
                  onClick={() => onStep(1)}
                >
                  <ChevronRight />
                </Button>
              </Tooltip>
            </span>
          ) : null}
        </div>
        <SheetTitle className="mt-1.5 text-title font-semibold">
          {item.name}
        </SheetTitle>
        <SheetDescription className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1">
          <PillarDots keys={item.pillarKeys} />
          <ReviewBadge capability={item} now={now} />
        </SheetDescription>
      </header>

      <section aria-label="Maturity profile" className="px-6 pt-5 pb-1">
        <dl className="grid grid-cols-3 gap-4">
          <div>
            <dt className="text-meta font-medium text-muted-foreground">
              Current
            </dt>
            <dd className="mt-1 text-metric font-semibold tabular">
              {item.applicable && item.currentLevel != null
                ? item.currentLevel
                : "—"}
              <span className="ml-1.5 text-dense font-normal text-muted-foreground">
                {item.applicable && item.currentLevel != null
                  ? levelName(item.currentLevel)
                  : "Not assessed"}
              </span>
            </dd>
          </div>
          <div>
            <dt className="text-meta font-medium text-muted-foreground">
              Target
            </dt>
            <dd className="mt-1 text-metric font-semibold tabular">
              {item.applicable && item.targetLevel != null
                ? item.targetLevel
                : "—"}
              <span className="ml-1.5 text-dense font-normal text-muted-foreground">
                {item.applicable && item.targetLevel != null
                  ? levelName(item.targetLevel)
                  : "Not set"}
              </span>
            </dd>
          </div>
          <div>
            <dt className="text-meta font-medium text-muted-foreground">Gap</dt>
            <dd className="mt-1 text-metric tabular">
              <GapValue value={gap(item)} />
            </dd>
          </div>
        </dl>
        <MaturityBar
          className="mt-4"
          current={item.applicable ? item.currentLevel : null}
          target={item.applicable ? item.targetLevel : null}
          scale
        />
        <MaturityLegend className="mt-2" />
      </section>

      <Section title="Assessment">
        <div className="grid grid-cols-2 gap-x-4 gap-y-3">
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
          <p className="col-span-2 text-meta text-muted-foreground">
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
          <Field label="Accountable team">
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
          <label className="col-span-2 flex items-center gap-2 text-dense">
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

      <DeficienciesSection capabilityId={item.id} canEdit={canEdit} />

      <FrameworkLinks capabilityId={item.id} />

      <Section
        title={historical ? "Captured record history" : "Live record history"}
      >
        {visibleHistory == null ? (
          <p className="text-dense text-muted-foreground">Loading history…</p>
        ) : visibleHistory.length === 0 ? (
          <p className="text-dense text-muted-foreground">
            No changes recorded.
          </p>
        ) : (
          <ol className="space-y-2">
            {visibleHistory.map((entry) => (
              <li
                key={entry.id}
                className="grid grid-cols-[88px_1fr] gap-3 text-dense"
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
