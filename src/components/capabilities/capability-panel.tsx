"use client";

import { useEffect, useMemo, useState } from "react";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetTitle,
} from "@/components/ui/sheet";
import { ChevronLeft, ChevronRight, Maximize2, Minimize2 } from "lucide-react";
import { MaturityBar } from "@/components/analytics/visuals";
import { Button } from "@/components/ui/button";
import { Tooltip } from "@/components/ui/tooltip";
import { Kbd } from "@/components/ui/kbd";
import { InlineRename } from "@/components/ui/inline-rename";
import { groupName } from "@/lib/domain/catalogue";
import { levelName as defaultLevelName } from "@/lib/domain/maturity";
import { useHistorical } from "@/components/planning/historical-provider";
import { AssistantLink } from "@/components/assistant/assistant-link";
import { useMethods } from "@/components/planning/method-provider";
import { gap, type CapabilityView } from "@/lib/domain/capabilities";
import { PlanningLinks } from "./planning-links";
import { ContextLinks } from "./context-links";
import { GapValue } from "./format";
import type { CapabilityPatch, Planned } from "./capability-workspace";
import { MaturityLadder } from "@/components/analytics/maturity-ladder";
import { cn } from "@/lib/utils";
import {
  capabilitySummary,
  improvementFromRow,
  technologyFromRow,
} from "@/lib/domain/improvements";
import { AssessmentTab, Disclosure } from "./assessment-tab";
import { DeficienciesTab } from "./deficiencies-tab";
import { ImprovementsTab } from "./improvements-tab";
import { PlanningSummary } from "./planning-summary";
import { CapabilityMaturityProjection } from "./maturity-projection";
import {
  rowsOf,
  useCapabilityPlanning,
  type CapabilityPlanning,
} from "./use-capability-planning";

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
  ownerPositionId: "accountable position",
  accountableFunctionId: "accountable team",
  pillarKeys: "pillars",
};

function describe(entry: HistoryEntry, levelName = defaultLevelName): string {
  const d = entry.details;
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

type Tab = "assessment" | "deficiencies" | "improvements";
const tabs: { id: Tab; label: string }[] = [
  { id: "assessment", label: "Assessment" },
  { id: "deficiencies", label: "Deficiencies" },
  { id: "improvements", label: "Improvements" },
];
const WIDE_KEY = "pc.capabilityPanel.wide";

export function CapabilityPanel({
  capability,
  functions,
  positions,
  canEdit,
  now,
  onClose,
  onUpdate,
  onStep,
  position = null,
  planned = null,
}: {
  planned?: Planned | null;
  capability: CapabilityView | null;
  functions: FunctionGroup[];
  positions: { id: string; name: string }[];
  canEdit: boolean;
  now: Date;
  onClose: () => void;
  onUpdate: (id: string, patch: CapabilityPatch) => void;
  onStep?: (delta: number) => void;
  position?: { index: number; total: number } | null;
}) {
  // Kept here so the selected tab survives moving between capabilities.
  const [tab, setTab] = useState<Tab>("assessment");
  const [wide, setWide] = useState(false);
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setWide(window.localStorage.getItem(WIDE_KEY) === "1");
  }, []);
  const toggleWide = () => {
    setWide((w) => {
      window.localStorage.setItem(WIDE_KEY, w ? "0" : "1");
      return !w;
    });
  };
  return (
    <Sheet
      open={capability != null}
      onOpenChange={(open) => (open ? null : onClose())}
    >
      <SheetContent
        side="right"
        className={cn(
          "gap-0 overflow-hidden p-0 data-[side=right]:w-full",
          wide
            ? "data-[side=right]:sm:max-w-[min(1680px,96vw)]"
            : "data-[side=right]:sm:max-w-[min(1040px,85vw)]",
        )}
      >
        {capability ? (
          <PanelShell
            capability={capability}
            functions={functions}
            positions={positions}
            canEdit={canEdit}
            now={now}
            onUpdate={(patch) => onUpdate(capability.id, patch)}
            onStep={onStep}
            position={position}
            planned={planned}
            tab={tab}
            setTab={setTab}
            wide={wide}
            toggleWide={toggleWide}
          />
        ) : null}
      </SheetContent>
    </Sheet>
  );
}

/** Mounted while the sheet is open; planning data is loaded once and shared by all tabs. */
function PanelShell(props: Omit<PanelProps, "planning">) {
  const planning = useCapabilityPlanning();
  return <PanelBody key={props.capability.id} {...props} planning={planning} />;
}

type PanelProps = {
  capability: CapabilityView;
  functions: FunctionGroup[];
  positions: { id: string; name: string }[];
  canEdit: boolean;
  now: Date;
  onUpdate: (patch: CapabilityPatch) => void;
  onStep?: (delta: number) => void;
  position: { index: number; total: number } | null;
  planned: Planned | null;
  tab: Tab;
  setTab: (tab: Tab) => void;
  wide: boolean;
  toggleWide: () => void;
  planning: CapabilityPlanning;
};

function PanelBody({
  capability: item,
  functions,
  positions,
  canEdit,
  onUpdate,
  onStep,
  position,
  planned,
  tab,
  setTab,
  wide,
  toggleWide,
  planning,
}: PanelProps) {
  const historical = useHistorical();
  const { levelName, values: methodValues } = useMethods();
  const [history, setHistory] = useState<HistoryEntry[] | null>(null);
  const [expanded, setExpanded] = useState<string | null>(null);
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
    item.targetState,
    item.targetPeriod,
    item.name,
    item.description,
    item.indicators,
    item.reviewState,
    item.rationale,
    item.pillarKeys,
    item.ownerPositionId,
    item.accountableFunctionId,
    item.targetDate,
    item.applicable,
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
  const { data, plan } = planning;
  const deficiencyCount = rowsOf(data, "issue", item.id).length;
  const improvementCount = rowsOf(data, "initiative", item.id).length;
  const summary = useMemo(
    () =>
      data
        ? capabilitySummary({
            capabilityId: item.id,
            targetPeriod: item.targetPeriod ?? null,
            targetDate: item.targetDate,
            gap: gap(item),
            improvements: rowsOf(data, "initiative").map(improvementFromRow),
            technologies: rowsOf(data, "technology").map(technologyFromRow),
            forecasts: plan?.forecasts ?? {},
            fiscalStartMonth: methodValues.fiscalStartMonth,
          })
        : null,
    [data, plan, item, methodValues.fiscalStartMonth],
  );
  const team = functions
    .flatMap((g) => g.functions)
    .find((f) => f.id === item.accountableFunctionId);
  const saveLabel =
    planning.saveState === "saving"
      ? "Saving…"
      : planning.saveState === "error"
        ? planning.error || "Save failed"
        : planning.saveState === "saved"
          ? "Saved"
          : "";
  const openImprovement = (id: string) => {
    setExpanded(id);
    setTab("improvements");
  };

  const secondary = (
    <>
      <Disclosure title="Business context" hint="Strategic objectives">
        <ContextLinks capabilityId={item.id} />
      </Disclosure>
      <Disclosure title="Responsibilities and technology">
        <PlanningLinks capabilityId={item.id} />
      </Disclosure>
      <Disclosure
        title={historical ? "Captured record history" : "Record history"}
      >
        <div className="px-6">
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
        </div>
      </Disclosure>
    </>
  );

  return (
    <div className="flex h-full min-h-0 flex-col">
      <header className="shrink-0 border-b border-hairline bg-popover px-6 pt-3 pb-2.5 pr-14">
        <div className="flex items-center gap-2 text-meta text-muted-foreground">
          <span className="truncate">
            {groupName(item.groupCode)} · {item.code}
          </span>
          {saveLabel && (
            <span
              role="status"
              className={cn(
                "ml-2",
                planning.saveState === "error" && "text-critical",
              )}
            >
              {saveLabel}
            </span>
          )}
          {planning.saveState === "error" && (
            <button
              type="button"
              className="shrink-0 text-link underline"
              onClick={() => void planning.retry()}
            >
              Retry unsaved changes
            </button>
          )}
          <span className="ml-auto flex items-center gap-1">
            {onStep && position ? (
              <>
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
              </>
            ) : null}
            <Tooltip content={wide ? "Narrower panel" : "Wider panel"}>
              <Button
                variant="ghost"
                size="icon-xs"
                aria-label={wide ? "Narrow the panel" : "Widen the panel"}
                aria-pressed={wide}
                onClick={toggleWide}
              >
                {wide ? <Minimize2 /> : <Maximize2 />}
              </Button>
            </Tooltip>
          </span>
        </div>
        <SheetTitle className="mt-1 text-section font-semibold">
          <InlineRename
            key={item.id}
            value={item.name}
            label="capability name"
            disabled={disabled}
            onSave={(name) => onUpdate({ name })}
          />
        </SheetTitle>
        <SheetDescription render={<div />} className="mt-2 block text-meta">
          <PanelPosture
            item={item}
            planned={planned}
            team={team?.name ?? null}
          />
        </SheetDescription>
        {!historical && (
          <div className="mt-2">
            <AssistantLink
              kind="capability"
              recordId={item.id}
              title={item.name}
            />
          </div>
        )}
      </header>
      <div
        role="tablist"
        aria-label="Capability sections"
        className="flex shrink-0 gap-1 border-b border-hairline bg-popover px-5"
        onKeyDown={(e) => {
          if (e.key !== "ArrowRight" && e.key !== "ArrowLeft") return;
          const i = tabs.findIndex((t) => t.id === tab);
          const next =
            tabs[
              (i + (e.key === "ArrowRight" ? 1 : tabs.length - 1)) % tabs.length
            ];
          setTab(next.id);
          document.getElementById(`capability-tab-${next.id}`)?.focus();
        }}
      >
        {tabs.map((t) => {
          const count =
            t.id === "deficiencies"
              ? deficiencyCount
              : t.id === "improvements"
                ? improvementCount
                : null;
          return (
            <button
              key={t.id}
              id={`capability-tab-${t.id}`}
              type="button"
              role="tab"
              aria-selected={tab === t.id}
              aria-controls={`capability-panel-${t.id}`}
              tabIndex={tab === t.id ? 0 : -1}
              onClick={() => setTab(t.id)}
              className={cn(
                "-mb-px border-b-2 px-3 py-2 text-dense font-medium transition-colors",
                tab === t.id
                  ? "border-primary text-foreground"
                  : "border-transparent text-muted-foreground hover:text-foreground",
              )}
            >
              {t.label}
              {count != null && data ? (
                <span className="ml-1.5 rounded bg-muted px-1.5 py-px text-meta tabular text-muted-foreground">
                  {count}
                </span>
              ) : null}
            </button>
          );
        })}
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto">
        {/* All tabs stay mounted so drafts survive switching tabs. */}
        <div
          role="tabpanel"
          id="capability-panel-assessment"
          aria-labelledby="capability-tab-assessment"
          hidden={tab !== "assessment"}
        >
          <AssessmentTab
            item={item}
            functions={functions}
            positions={positions}
            disabled={disabled}
            onUpdate={onUpdate}
            readyForReassessment={summary?.readyForReassessment ?? false}
            currentQ={plan?.currentQ ?? null}
            secondary={secondary}
          />
        </div>
        <div
          role="tabpanel"
          id="capability-panel-deficiencies"
          aria-labelledby="capability-tab-deficiencies"
          hidden={tab !== "deficiencies"}
        >
          <DeficienciesTab
            item={item}
            planning={planning}
            canEdit={canEdit}
            onOpenImprovement={openImprovement}
          />
        </div>
        <div
          role="tabpanel"
          id="capability-panel-improvements"
          aria-labelledby="capability-tab-improvements"
          hidden={tab !== "improvements"}
        >
          <ImprovementsTab
            item={item}
            planning={planning}
            canEdit={canEdit}
            expanded={expanded}
            setExpanded={setExpanded}
            fiscalStartMonth={methodValues.fiscalStartMonth}
          />
          {tab === "improvements" && (
            <CapabilityMaturityProjection item={item} planning={data} />
          )}
        </div>
      </div>
      <PlanningSummary summary={summary} loading={!data && !planning.error} />
    </div>
  );
}

function Stat({
  label,
  children,
}: {
  label: string;
  children: React.ReactNode;
}) {
  return (
    <span className="flex min-w-0 items-baseline gap-1.5">
      <span className="text-muted-foreground">{label}</span>
      <span className="truncate font-medium text-foreground">{children}</span>
    </span>
  );
}

const chipTone = (value?: string | null) =>
  value === "Critical"
    ? "bg-critical-subtle text-critical"
    : value === "High"
      ? "bg-caution-subtle text-caution"
      : "bg-muted text-muted-foreground";

function Level({ value, note }: { value: number; note?: string }) {
  const { levelName } = useMethods();
  return (
    <span className="flex items-baseline gap-1.5">
      <span className="text-2xl font-semibold tabular text-foreground">
        {value}
      </span>
      <span className="text-dense text-muted-foreground">
        {levelName(value)}
        {note ? ` ${note}` : ""}
      </span>
    </span>
  );
}

/** Exposure, priority and decision, then current → planned → target on the ladder. */
function PanelPosture({
  item,
  planned,
  team,
}: {
  item: CapabilityView;
  planned: Planned | null;
  team: string | null;
}) {
  const { levelName } = useMethods();
  const current = item.applicable ? item.currentLevel : null;
  const target = item.applicable ? item.targetLevel : null;
  const next = planned?.levels[item.id] ?? null;
  const advance = current != null && next != null && next > current;
  return (
    <span className="block space-y-3">
      <span className="flex flex-wrap items-center gap-2">
        <span
          className={cn(
            "rounded px-1.5 py-0.5 font-medium",
            chipTone(item.riskExposure),
          )}
        >
          {item.riskExposure ?? "Not Assessed"} exposure
        </span>
        {item.exposure?.accepted ? (
          <span className="rounded border px-1.5 py-0.5 text-muted-foreground">
            {item.exposure.accepted} accepted risk
            {item.exposure.accepted === 1 ? "" : "s"}
          </span>
        ) : null}
        <span className="ml-auto text-muted-foreground">
          Gap <GapValue value={gap(item)} />
        </span>
      </span>
      {!item.applicable ? (
        <span className="block text-dense text-muted-foreground">
          Not applicable to this organization
        </span>
      ) : current == null ? (
        <span className="block text-dense text-muted-foreground">
          Not assessed
          {target != null ? ` · target ${target} ${levelName(target)}` : ""}
        </span>
      ) : (
        <span className="flex flex-wrap items-baseline gap-x-5 gap-y-1">
          <Level value={current} />
          {advance ? (
            <Level
              value={next!}
              note={`by FY${String(planned!.year).slice(-2)}`}
            />
          ) : null}
          {target != null && target !== (advance ? next : current) ? (
            <Level value={target} note="target" />
          ) : target == null ? (
            <span className="text-dense text-muted-foreground">
              No target set
            </span>
          ) : null}
        </span>
      )}
      {item.applicable ? (
        <MaturityLadder
          current={current}
          planned={advance ? next : null}
          target={target}
          labels
        />
      ) : null}
      <span className="grid grid-cols-[88px_1fr] gap-y-1 text-dense">
        <span className="text-muted-foreground">Accountable</span>
        <span
          className={
            item.ownerPositionTitle || team ? "text-foreground" : "text-caution"
          }
        >
          {[item.ownerPositionTitle, team].filter(Boolean).join(" · ") ||
            "Not assigned"}
        </span>
      </span>
    </span>
  );
}
