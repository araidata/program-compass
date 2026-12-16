"use client";
import {
  initiativeLaborInScope,
  planningRowInScope,
  resourceInScope,
} from "@/lib/domain/context";
import { buildImprovementPlan } from "@/lib/domain/improvement-plan";
import type { FinanceData } from "@/lib/domain/finance";
import type { CapabilityView } from "@/lib/domain/capabilities";
import { scenarioSchedule } from "@/lib/domain/scenario-schedule";
import { InlineNotice } from "@/components/ui/states";
import {
  fiscalCalendarYear,
  fiscalYearStartIso,
  improvementFromRow,
} from "@/lib/domain/improvements";
import type { WorkforceData } from "@/lib/domain/workforce";
import {
  enterpriseCapacity,
  scheduleCapacity,
} from "@/lib/domain/capacity-strip";
import { RoadmapSummary } from "./roadmap-summary";
import { CapacityPlan } from "./capacity-plan";
import {
  deliveryOutcome,
  formatHeadcount,
  parseHeadcount,
  priorityCapacitySchedule,
} from "@/lib/domain/priority-schedule";
import {
  RoadmapList,
  type RoadmapGroup,
  type RoadmapSort,
} from "./roadmap-list";
import { RoadmapTimeline } from "./roadmap-timeline";
import { readScenarioAssumptions } from "@/lib/domain/scenario-assumptions";
import {
  buildRoadmapItems,
  monthYear,
  objectiveLanes,
  planningRecordFlags,
  scenarioRoadmapItems,
} from "./roadmap-model";
import { RecordHistory } from "./record-history";
import { ImprovementFocus, type InitiativeSection } from "./improvement-focus";
import { announcePlanningChange } from "@/components/capabilities/domain-links";
import { InitiativePanel } from "./initiative-panel";
import {
  TechnologyCoverage,
  TechnologyMetrics,
  TechnologyPortfolio,
  technologyCoverage,
} from "./technology-portfolio";
import { useDeferredValue, useEffect, useMemo, useState } from "react";
import {
  contentKey,
  createLatestGate,
  isRecentRender,
  keepUnchanged,
  useStableValue,
} from "@/components/use-stable-value";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Download, FileSpreadsheet, Plus, Printer } from "lucide-react";
import { Tooltip } from "@/components/ui/tooltip";
import { Button } from "@/components/ui/button";
import { RowActions } from "@/components/ui/row-actions";
import { Badge } from "@/components/ui/badge";
import { Metric, MetricStrip } from "@/components/ui/metric";
import { DataTable, EmptyRow, Td, Th, Tr } from "@/components/ui/table";
import {
  Count,
  FilterSelect,
  SearchField,
  Toolbar,
  ViewTabs,
} from "@/components/ui/toolbar";
import { RecordEditor, type RecordDraft } from "./record-editor";
import {
  computeBaseSchedule,
  horizonSpan,
  reusableSchedule,
  viewKind,
  waitOptions as resolveWaitOptions,
  type InitialSchedule,
  type ScheduleInputs,
} from "./initial-schedule";
import { laborUnitLabel } from "@/lib/domain/labor";
import { planningFields, newPlanningValues } from "./planning-fields";
import { useMethodRecord, useMethods } from "./method-provider";
import { useHistorical } from "./historical-provider";
import { useUrlFilters, useHydrated } from "@/components/use-url-filters";
import { useScope } from "@/components/use-scope";
import { withScope, withCycle } from "@/lib/pillars";
import { downloadCsv } from "@/lib/domain/csv";
import { humanize, stateTone } from "@/lib/presentation/labels";
import { cn } from "@/lib/utils";
import {
  planningAccountability,
  type PlanningKind,
  type PlanningData,
  type PlanningRow,
} from "@/lib/domain/planning";
const labels: Record<PlanningKind, string> = {
  responsibility: "Responsibilities",
  issue: "Deficiencies",
  initiative: "Initiatives",
  technology: "Technology portfolio",
};
const singular: Record<PlanningKind, string> = {
  responsibility: "responsibility",
  issue: "deficiency",
  initiative: "initiative",
  technology: "technology",
};
const rowState = (r: PlanningRow) =>
  String(
    r.values.status ??
      r.values.state ??
      (r.values.active ? "active" : "inactive"),
  );

/** Stable default, so calculated schedules are not repeated on every render. */
const noCapabilities: CapabilityView[] = [];
/** Previous schedule stays readable but recedes while the new one calculates. */
const updatingClass =
  "opacity-60 transition-opacity delay-150 duration-200 motion-reduce:transition-none";

export function PlanningWorkspace({
  initial,
  finance: financeProp = null,
  capabilities: capabilitiesProp = noCapabilities,
  workforce: workforceProp,
  kinds,
  canEdit,
  now,
  schedulingMode,
  initialSchedule: initialScheduleProp = null,
  detail,
}: {
  detail?: { id: string; scenarioId?: string; onClose: () => void };
  initial: PlanningData;
  finance?: FinanceData | null;
  capabilities?: CapabilityView[];
  workforce: WorkforceData | null;
  kinds: PlanningKind[];
  canEdit: boolean;
  now: string;
  /** Capacity plan page: places improvements by priority and team capacity,
   * ignoring entered dates, with what-if headcount. */
  schedulingMode?: "capacity";
  /** Base schedule the server computed from these same props, if any. */
  initialSchedule?: InitialSchedule | null;
}) {
  // Router refreshes and refetches often return unchanged records; keeping the
  // same objects avoids re-running the ~1 s schedules for identical inputs.
  const initialKey = useMemo(() => contentKey(initial), [initial]);
  const [dataState, setDataState] = useState(() => ({
    value: initial,
    key: initialKey,
  }));
  const data = dataState.value;
  const [previousInitial, setPreviousInitial] = useState(initial);
  if (initial !== previousInitial) {
    setPreviousInitial(initial);
    setDataState(keepUnchanged<PlanningData>(initial));
  }
  const serverSchedule = useStableValue(initialScheduleProp);
  // Current records are exactly those the server scheduled from.
  const sameRecords = dataState.key === initialKey;
  const finance = useStableValue(financeProp);
  const capabilities = useStableValue(capabilitiesProp);
  const workforce = useStableValue(workforceProp);
  const [renderedAt] = useState(now);
  const [loads] = useState(createLatestGate);
  const [overview, setOverview] = useState<PlanningRow | null>(() =>
    detail
      ? (initial.rows.find(
          (r) => r.id === detail.id && r.kind === "initiative",
        ) ?? null)
      : null,
  );
  const [draft, setDraft] = useState<RecordDraft | null>(null);
  const [editSection, setEditSection] = useState<InitiativeSection>();
  const [status, setStatus] = useState("");
  const methods = useMethods();
  const methodRecord = useStableValue(useMethodRecord());
  const historical = useHistorical();
  const scope = useScope();
  const { params: pageParams, setFilters } = useUrlFilters();
  const params = {
    get: (key: string) => {
      if (detail && key === "view") return "initiative";
      if (
        detail &&
        ["search", "state", "capability", "owner", "flag", "mode"].includes(key)
      )
        return null;
      if (detail && key === "scenario" && detail.scenarioId !== undefined)
        return detail.scenarioId || null;
      return pageParams.get(key);
    },
  };
  const router = useRouter();
  const hydrated = useHydrated();
  const kind = viewKind(kinds, params);
  const search = params.get("search") ?? "";
  const state = params.get("state") ?? "";
  const capability = params.get("capability") ?? "";
  const owner = params.get("owner") ?? "";
  const mode =
    params.get("mode") ?? (kind === "initiative" ? "timeline" : "list");
  const flag = params.get("flag") ?? "";
  const today = now.slice(0, 10);
  // Lower-cased search text per record, built once per record set.
  const searchText = useMemo(
    () =>
      new Map(
        data.rows.map((r) => [
          r,
          `${r.values.title} ${r.values.description} ${r.values.vendor ?? ""} ${r.values.category ?? ""} ${r.values.selectedOption ?? ""} ${JSON.stringify(r.values.productOptions ?? [])}`.toLowerCase(),
        ]),
      ),
    [data],
  );
  const scopedCapIds = new Set(
    data.options.capabilities
      .filter((c) => !scope || c.pillars.includes(scope.id))
      .map((c) => c.id),
  );
  const scopeKey = scope?.id ?? null;
  const scopedRows = data.rows.filter((r) =>
    planningRowInScope(r, data, scopeKey, scopedCapIds),
  );
  const kindRows = scopedRows.filter((r) => r.kind === kind);
  const rows = kindRows.filter(
    (r) =>
      (!capability ||
        (r.values.capabilityIds as string[]).includes(capability)) &&
      (!owner || r.values.ownerId === owner) &&
      searchText.get(r)!.includes(search.toLowerCase()) &&
      (!state || rowState(r) === state) &&
      (!flag || flagList(r).some((f) => f.startsWith(flag))),
  );
  const link = (href: string) =>
    withCycle(withScope(href, scope), historical?.cycleId ?? null);
  const plansInitiatives = kinds.includes("initiative");
  const improvementPlan = useMemo(
    () =>
      historical
        ? (historical.dataset?.improvementPlan ?? null)
        : plansInitiatives
          ? buildImprovementPlan(data, workforce, methodRecord, today)
          : null,
    [historical, plansInitiatives, data, workforce, methodRecord, today],
  );
  useEffect(() => {
    if (historical) return;
    let active = true;
    const reload = () => {
      const ticket = loads.begin();
      void fetch("/api/planning", { cache: "no-store" })
        .then((r) => {
          if (!r.ok) throw new Error();
          return r.json();
        })
        .then((r) => {
          if (active && loads.isLatest(ticket))
            setDataState(keepUnchanged<PlanningData>(r.data));
        })
        .catch(() => {
          if (active)
            setStatus("Unable to refresh planning records. Reload to retry.");
        });
    };
    // A page the server rendered moments ago already holds current records;
    // one restored from the router cache (older) is refreshed. Focus and saves
    // still refresh as before.
    if (!isRecentRender(renderedAt, Date.now())) reload();
    window.addEventListener("focus", reload);
    window.addEventListener("program-compass:planning-changed", reload);
    return () => {
      active = false;
      window.removeEventListener("focus", reload);
      window.removeEventListener("program-compass:planning-changed", reload);
    };
  }, [historical, renderedAt, loads]);
  async function refresh(message = "Saved") {
    setDraft(null);
    setStatus(message);
    try {
      const ticket = loads.begin();
      const r = await fetch("/api/planning", { cache: "no-store" });
      const result = await r.json();
      if (!r.ok) throw new Error();
      if (loads.isLatest(ticket))
        setDataState(keepUnchanged<PlanningData>(result.data));
      announcePlanningChange();
      if (!detail) router.refresh();
    } catch {
      setStatus(`${message}. Reload to refresh the workspace.`);
    }
  }
  async function shiftDates(row: PlanningRow, start: string, end: string) {
    setStatus("");
    const response = await fetch(`/api/planning/${row.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        kind: row.kind,
        revision: row.revision,
        values: { ...row.values, startDate: start, endDate: end },
      }),
    });
    if (!response.ok) {
      const body = await response.json().catch(() => null);
      setStatus(
        body?.error?.message ??
          "Unable to move the initiative. Reload and retry.",
      );
      return;
    }
    await refresh("Moved after its prerequisite");
  }
  function edit(row?: PlanningRow, section?: InitiativeSection) {
    setStatus("");
    setEditSection(section);
    setDraft(
      row
        ? {
            kind: row.kind,
            id: row.id,
            revision: row.revision,
            values: { ...row.values },
          }
        : {
            kind,
            values: newPlanningValues(kind, methods.values, today),
          },
    );
  }
  function flagList(r: PlanningRow) {
    return planningRecordFlags(r, data, today);
  }
  const selectedScenarioId = detail?.scenarioId ?? pageParams.get("scenario");
  const selectedScenario = finance?.rows.find(
    (r) => r.kind === "scenario" && r.id === selectedScenarioId,
  );
  const capacityPage = schedulingMode === "capacity";
  const scenarioView =
    kind === "initiative" && !!selectedScenario && !capacityPage;
  // Roadmap can draw the same priority-and-capacity schedule as the Capacity
  // Plan, including simulated hires carried in the URL.
  const capacityBasis =
    capacityPage ||
    (kind === "initiative" &&
      !!workforce &&
      !historical &&
      params.get("basis") !== "planned" &&
      !selectedScenario);
  const span = horizonSpan(params);
  const horizonYears = span === "5" ? 5 : 3;
  // A selected scenario shows its calculated dates through the same Roadmap views.
  // The schedule search is expensive, so it reruns only when its inputs change.
  const selectedSchedule = useMemo(
    () =>
      scenarioView && finance && workforce && selectedScenario
        ? historical
          ? historical.dataset?.scenarioSchedules?.[selectedScenario.id]
          : scenarioSchedule(
              finance,
              data,
              workforce,
              capabilities,
              selectedScenario,
              undefined,
              new Date().toISOString().slice(0, 10),
            )
        : undefined,
    [
      scenarioView,
      finance,
      workforce,
      historical,
      data,
      capabilities,
      selectedScenario,
    ],
  );
  // The Capacity plan page re-plans unstarted work by priority and team
  // capacity, optionally with what-if headcount from the URL.
  const liveMode =
    capacityBasis && kind === "initiative" && !historical && !!workforce;
  const added = parseHeadcount(params.get("add"));
  const addedKey = formatHeadcount(added);
  // Optional start rule, carried in the URL like simulated hires.
  // Units doing the planned work, the one with the most hours first.
  const waitOptions = resolveWaitOptions(data, workforce);
  const waitFor = waitOptions.find((p) => p.key === params.get("wait"));
  const waitForPillarId = waitFor?.id;
  // The schedule follows horizon, start-rule and hire choices one render
  // later: the control the user touched paints at once, then the ~1 s
  // recalculation runs, with the previous schedule dimmed until it lands.
  const scheduleChoice = JSON.stringify([
    horizonYears,
    waitForPillarId ?? null,
    addedKey,
  ]);
  const settledChoice = useDeferredValue(scheduleChoice);
  const scheduleUpdating = settledChoice !== scheduleChoice;
  const [settledHorizon, settledWait, settledAdded] = JSON.parse(
    settledChoice,
  ) as [number, string | null, string];
  const planStartYear = methods.values.planStartYear;
  const planFiscalStart = methods.values.fiscalStartMonth;
  const hireFrom = fiscalYearStartIso(planStartYear, planFiscalStart);
  const baseLive = useMemo(
    () => {
      if (!(kind === "initiative" && !historical && workforce))
        return undefined;
      const inputs: ScheduleInputs = {
        startYear: planStartYear,
        fiscalStartMonth: planFiscalStart,
        horizonYears: settledHorizon,
        hireFrom,
        waitForPillarId: settledWait ?? undefined,
      };
      // Reuse the server's result only for the very same inputs; any change to
      // records, workforce, methods, horizon or start rule recomputes as before.
      return (
        reusableSchedule(serverSchedule, inputs, sameRecords) ??
        computeBaseSchedule(data, workforce, inputs)
      );
    },
    // hireFrom only matters once headcount is added.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [
      kind,
      historical,
      data,
      workforce,
      planStartYear,
      planFiscalStart,
      settledHorizon,
      settledWait,
      serverSchedule,
      sameRecords,
    ],
  );
  const whatIfSchedule = useMemo(
    () =>
      baseLive && workforce && settledAdded
        ? priorityCapacitySchedule({
            planning: data,
            workforce,
            startYear: planStartYear,
            fiscalStartMonth: planFiscalStart,
            horizonYears: settledHorizon,
            hireFrom,
            added: parseHeadcount(settledAdded),
            waitForPillarId: settledWait ?? undefined,
          })
        : baseLive,
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [baseLive, settledAdded, hireFrom],
  );
  const liveSchedule =
    historical && capacityPage
      ? historical.dataset?.capacitySchedule
      : capacityBasis && !historical
        ? whatIfSchedule
        : undefined;
  const teamName = (teamId: string | null) =>
    workforce?.teams?.find((t) => t.id === teamId)?.name ??
    workforce?.pillars.find((x) => `pillar:${x.id}` === teamId)?.name ??
    "Positions without a team";
  const baselineEnds =
    baseLive && settledAdded
      ? new Map(baseLive.improvements.map((i) => [i.id, i.end]))
      : undefined;
  const capturedRoadmap = historical?.dataset?.roadmapResults;
  const sourceOnly =
    !!historical &&
    kind === "initiative" &&
    (!capturedRoadmap ||
      (capacityPage && !liveSchedule) ||
      (scenarioView && !selectedSchedule));
  const allItems = historical
    ? (detail ? data.rows : rows).flatMap((row) => {
        const item = capturedRoadmap?.items[row.id];
        return item ? [{ ...item, row }] : [];
      })
    : kind === "initiative" && improvementPlan
      ? buildRoadmapItems(
          detail ? data.rows : rows,
          improvementPlan,
          data,
          flagList,
        )
      : [];
  const enterpriseItems =
    scopeKey === null
      ? allItems
      : allItems.map((item) => ({
          ...item,
          hours: initiativeLaborInScope(item.row, data, scopeKey).totalHours,
        }));
  // A scenario's own priority replaces the default in every Roadmap view.
  const scenarioPriority = selectedScenario
    ? readScenarioAssumptions(selectedScenario.values.assumptions).scheduling
        ?.improvements
    : undefined;
  const roadmapItems = selectedSchedule
    ? scenarioRoadmapItems(
        enterpriseItems,
        selectedSchedule.improvements,
        selectedSchedule.months,
      )
        .filter((i) => i.basis !== "Not in this scenario")
        .map((i) =>
          scenarioPriority?.[i.row.id]?.priority != null
            ? { ...i, priority: Number(scenarioPriority[i.row.id]!.priority) }
            : i,
        )
    : liveSchedule
      ? scenarioRoadmapItems(
          enterpriseItems,
          liveSchedule.improvements,
          liveSchedule.months,
        )
          .filter((i) => i.basis !== "Not in this scenario")
          .map((i) =>
            i.basis === "Scenario schedule"
              ? { ...i, basis: "Priority & capacity" }
              : // Internal work is placed; collaborators still need coordination.
                i.basis === "Internal work schedule" && i.start && i.end
                ? { ...i, basis: "Priority & capacity", unscheduled: false }
                : i,
          )
      : enterpriseItems;
  const fullCapacity =
    selectedSchedule && workforce
      ? scheduleCapacity(selectedSchedule, teamName)
      : liveSchedule
        ? {
            ...scheduleCapacity(liveSchedule, teamName),
            basis:
              "Planned hours are placed by priority and free team time; entered dates for unstarted work are ignored.",
          }
        : historical
          ? capturedRoadmap?.capacity
          : kind === "initiative" && improvementPlan
            ? enterpriseCapacity({
                items: buildRoadmapItems(
                  data.rows.filter((r) => r.kind === "initiative"),
                  improvementPlan,
                  data,
                  flagList,
                ).map((i) => ({
                  id: i.row.id,
                  title: i.short,
                  start: i.start,
                  end: i.end,
                  improvement: improvementFromRow(i.row),
                })),
                improvements: data.rows
                  .filter((r) => r.kind === "initiative")
                  .map(improvementFromRow),
                plan: improvementPlan,
                workforce,
                startYear: fiscalCalendarYear(
                  methods.values.planStartYear,
                  methods.values.fiscalStartMonth,
                ),
                timelineStartMonth: methods.values.fiscalStartMonth,
              })
            : undefined;
  const roadmapCapacity =
    scopeKey && fullCapacity
      ? {
          ...fullCapacity,
          lanes: fullCapacity.lanes.filter((l) =>
            resourceInScope(l.id, data, scopeKey),
          ),
        }
      : fullCapacity;
  const roadmapLanes =
    kind === "initiative"
      ? objectiveLanes(
          roadmapItems,
          data.options.objectives,
          methods.values.fiscalStartMonth,
        )
      : [];
  /** Objective grouping is the default once improvements serve objectives. */
  const hasObjectives = roadmapLanes.some((l) => l.key !== "none");
  const alerts = (r: PlanningRow) =>
    flagList(r).join(" · ") || "No planning flags";
  function exportRows() {
    downloadCsv(`${kind}.csv`, [
      [
        "ID",
        "Title",
        "Owner",
        "State",
        "Domains",
        "Planning flags",
        ...(kind === "initiative"
          ? ["Implementation hours in scope", "Ongoing hours/month in scope"]
          : []),
        "Details JSON",
        "Scope",
        "Method version",
        "As of",
      ],
      ...rows.map((r) => [
        r.id,
        r.values.title,
        planningAccountability(r.values, data.options.positions),
        rowState(r),
        (r.values.capabilityIds as string[]).join(";"),
        alerts(r),
        ...(kind === "initiative"
          ? [
              initiativeLaborInScope(r, data, scopeKey).totalHours,
              initiativeLaborInScope(r, data, scopeKey).monthlyHours,
            ]
          : []),
        JSON.stringify(r.values),
        scope?.name ?? "Enterprise",
        methods.id,
        now,
      ]),
    ]);
  }
  const capLabel = (id: string) =>
    data.options.capabilities.find((c) => c.id === id)?.label ?? id;
  const states = [...new Set(kindRows.map(rowState))].sort();
  const isTimeline =
    kind === "initiative" && mode === "timeline" && !sourceOnly;
  const isGaps = false;
  const isTechCoverage =
    kind === "technology" && (mode === "coverage" || mode === "gaps-only");
  const techCoverage =
    kind === "technology"
      ? technologyCoverage(
          data.options.capabilities.filter((c) => scopedCapIds.has(c.id)),
          scopedRows,
        )
      : [];

  const kindMetric =
    kind === "initiative"
      ? {
          label: "Undated initiatives",
          value: rows.filter((r) => !r.values.startDate || !r.values.endDate)
            .length,
        }
      : kind === "technology"
        ? {
            label: "Existing tools",
            value: rows.filter((r) => r.values.state === "existing").length,
          }
        : {
            label: "Domains linked",
            value: new Set(
              rows.flatMap((r) => r.values.capabilityIds as string[]),
            ).size,
          };

  const pillarLabels = Object.fromEntries(
    (data.options.pillars ?? [])
      .filter((p) => p.key)
      .map((p) => [p.key!, p.label]),
  );
  const totalAdded = Object.values(added).reduce((s, n) => s + n, 0);
  const capacityQuery = (path: string) => {
    const q = new URLSearchParams();
    if (path === "/roadmap") q.set("basis", "capacity");
    if (span !== "3") q.set("years", span === "1" ? "3" : span);
    if (addedKey) q.set("add", addedKey);
    if (waitFor) q.set("wait", waitFor.key);

    const text = q.toString();
    return link(text ? `${path}?${text}` : path);
  };
  const basisValue = capacityBasis
    ? "capacity"
    : selectedScenario
      ? `scenario:${selectedScenario.id}`
      : "";
  const scopedIds = new Set(scopedRows.map((r) => r.id));
  const scopedOutcome = (schedule: typeof baseLive) =>
    schedule
      ? deliveryOutcome({
          ...schedule,
          improvements: schedule.improvements.filter((i) =>
            scopedIds.has(i.id),
          ),
        })
      : null;
  const outcome = capacityBasis ? scopedOutcome(liveSchedule) : null;
  const baseOutcome =
    capacityBasis && settledAdded ? scopedOutcome(baseLive) : null;
  const chip =
    "inline-flex h-6 items-center gap-1.5 rounded-full bg-primary/10 px-2.5 text-meta font-medium text-primary";
  const scenarioSelector =
    kind === "initiative" && !capacityPage ? (
      <Toolbar>
        <FilterSelect
          label="Schedule"
          selectClassName="w-[300px] max-w-none"
          value={basisValue}
          onChange={(v) =>
            setFilters(
              v === "capacity"
                ? { basis: "capacity", scenario: "" }
                : {
                    basis: "planned",
                    scenario: v.startsWith("scenario:") ? v.slice(9) : "",
                    add: "",
                    hire: "",
                    wait: "",
                  },
            )
          }
        >
          <option value="">Planned dates</option>
          {workforce && !historical && (
            <option value="capacity">
              {totalAdded
                ? `Capacity forecast · +${totalAdded} simulated hire${totalAdded === 1 ? "" : "s"}`
                : "Capacity forecast"}
            </option>
          )}
          {finance?.rows.some((r) => r.kind === "scenario") && (
            <optgroup label="Funding scenarios">
              {finance.rows
                .filter((r) => r.kind === "scenario")
                .map((r) => (
                  <option key={r.id} value={`scenario:${r.id}`}>
                    {String(r.values.title)}
                  </option>
                ))}
            </optgroup>
          )}
        </FilterSelect>
        {outcome && waitOptions.length > 0 && (
          <Tooltip
            content="Choose a unit to hold each initiative until every team it needs from that unit has time. Work in progress is unchanged."
            className="max-w-80"
          >
            <span>
              <FilterSelect
                label="Initiatives start"
                value={waitFor?.key ?? ""}
                onChange={(v) => setFilters({ wait: v })}
              >
                <option value="">Start when any team is free</option>
                {waitOptions.map((p) => (
                  <option key={p.id} value={p.key}>
                    Wait for {p.name}
                  </option>
                ))}
              </FilterSelect>
            </span>
          </Tooltip>
        )}
        {outcome && (
          <>
            <Tooltip
              content="Unstarted initiatives are placed by priority, prerequisites and each team's free hours; entered dates are ignored. Work in progress keeps its dates."
              className="max-w-80"
            >
              <span tabIndex={0} className={chip}>
                <span
                  aria-hidden="true"
                  className="size-1.5 rounded-full bg-current"
                />
                {totalAdded
                  ? `Staffing scenario · +${totalAdded} from ${monthYear(hireFrom)}`
                  : "Baseline · current staffing"}
              </span>
            </Tooltip>
            <span className="text-meta text-muted-foreground tabular">
              <span className="font-semibold text-foreground">
                {outcome.scheduled} of {outcome.active}
              </span>{" "}
              forecast to finish
              {outcome.conditional > 0
                ? ` · ${outcome.conditional} conditional on resource capacity`
                : ""}
              {baseOutcome && baseOutcome.scheduled !== outcome.scheduled
                ? ` (baseline ${baseOutcome.scheduled})`
                : ""}
              {outcome.unscheduled > 0
                ? ` · ${outcome.unscheduled} unscheduled`
                : outcome.allComplete
                  ? ` · all complete ${monthYear(outcome.allComplete)}`
                  : ""}
              {totalAdded > 0 && baselineEnds
                ? " · ◇ marks baseline finish"
                : ""}
            </span>
            <Link
              className="text-meta font-medium text-link hover:underline"
              href={capacityQuery("/roadmap/capacity")}
            >
              {totalAdded ? "Adjust staffing" : "Simulate staffing"}
            </Link>
            {totalAdded > 0 && (
              <button
                type="button"
                className="text-meta text-muted-foreground hover:text-foreground hover:underline"
                onClick={() => setFilters({ add: "", hire: "" })}
              >
                Remove hires
              </button>
            )}
          </>
        )}
        {scenarioView && selectedSchedule && (
          <>
            <Tooltip
              content={`Dates for ${String(selectedScenario!.values.title)} are calculated from available team capacity. External participation remains subject to coordination.`}
              className="max-w-80"
            >
              <span tabIndex={0} className={chip}>
                <span
                  aria-hidden="true"
                  className="size-1.5 rounded-full bg-current"
                />
                Funding scenario schedule
              </span>
            </Tooltip>
            <Link
              className="text-meta text-link hover:underline"
              href={link(
                `/roadmap/plan?scenario=${selectedScenario!.id}&view=plan`,
              )}
            >
              Scenario details
            </Link>
          </>
        )}
      </Toolbar>
    ) : null;
  const initiativePanel = (
    <InitiativePanel
      row={
        overview && (data.rows.find((r) => r.id === overview.id) ?? overview)
      }
      draft={draft?.kind === "initiative" ? draft : null}
      section={editSection}
      data={data}
      items={roadmapItems}
      link={link}
      canEdit={canEdit}
      onOpen={setOverview}
      onEdit={edit}
      onCancelEdit={() => setDraft(null)}
      onClose={() => {
        setDraft(null);
        setOverview(null);
        detail?.onClose();
      }}
      onSaved={() => void refresh()}
      onDeleted={() => {
        setOverview(null);
        void refresh("Deleted");
        detail?.onClose();
      }}
    />
  );
  if (detail) return initiativePanel;
  if (capacityPage && kind === "initiative") {
    const base = historical ? liveSchedule : baseLive;
    return (
      <fieldset
        disabled={!hydrated}
        className={cn("min-w-0", scheduleUpdating && updatingClass)}
        aria-label="Capacity plan"
        aria-busy={scheduleUpdating || undefined}
      >
        {waitFor && !historical && (
          <InlineNotice>
            Initiatives wait to start until {waitFor.name} has time.{" "}
            <button
              type="button"
              className="font-medium text-link hover:underline"
              onClick={() => setFilters({ wait: "" })}
            >
              Stop waiting
            </button>
          </InlineNotice>
        )}
        {workforce && base ? (
          <CapacityPlan
            workforce={workforce}
            planning={data}
            scopeKey={scopeKey}
            inScope={
              new Set(
                scopedRows
                  .filter((r) => r.kind === "initiative")
                  .map((r) => r.id),
              )
            }
            baseline={base}
            simulated={
              !historical && settledAdded && whatIfSchedule
                ? whatIfSchedule
                : null
            }
            added={added}
            onAdded={(next) => setFilters({ add: formatHeadcount(next) })}
            years={span === "5" ? "5" : "3"}
            onYears={(y) => setFilters({ years: y === "3" ? "" : y })}
            roadmapHref={capacityQuery("/roadmap")}
            teamName={teamName}
            readOnly={!!historical}
          />
        ) : (
          <InlineNotice>
            Calculated capacity results were not saved in this capture.
          </InlineNotice>
        )}
        <p role="status" className="text-dense text-positive">
          {status}
        </p>
      </fieldset>
    );
  }
  return (
    <fieldset
      disabled={!hydrated}
      className={cn(
        "min-w-0",
        kind === "initiative" ? "space-y-4" : "space-y-6",
      )}
      aria-label="Planning workspace"
    >
      {scenarioSelector}
      {sourceOnly && (
        <InlineNotice>
          Calculated results for this view were not saved in this capture. The
          table shows its recorded initiatives.
        </InlineNotice>
      )}
      {kind === "initiative" ? (
        !sourceOnly && (
          <RoadmapSummary
            scoped={!!scope}
            items={
              scenarioView
                ? roadmapItems.filter((i) => i.basis !== "Not in this scenario")
                : roadmapItems
            }
            lanes={roadmapLanes}
            capacity={roadmapCapacity}
            horizonEnd={liveSchedule?.end ?? selectedSchedule?.end}
            capacityHref={capacityQuery("/roadmap/capacity")}
            outcome={outcome ?? undefined}
            today={today}
            fiscalStartMonth={
              selectedSchedule
                ? Number(selectedSchedule.start.slice(5, 7))
                : methods.values.fiscalStartMonth
            }
          />
        )
      ) : kind === "technology" ? (
        <TechnologyMetrics
          rows={kindRows}
          coverage={techCoverage}
          onGaps={() => setFilters({ mode: "gaps-only" })}
        />
      ) : (
        <MetricStrip columns={4} className="print-hidden">
          <Metric label={labels[kind]} value={rows.length} />
          <Metric
            label="Unassigned"
            value={
              rows.filter(
                (r) =>
                  !planningAccountability(r.values, data.options.positions),
              ).length
            }
            detail="No accountable owner"
          />
          <Metric
            label="Overdue deficiencies"
            value={
              scopedRows.filter(
                (r) => r.kind === "issue" && flagList(r).includes("Overdue"),
              ).length
            }
            detail="Open deficiencies past due date"
          />
          <Metric label={kindMetric.label} value={kindMetric.value} />
        </MetricStrip>
      )}

      <Toolbar
        actions={
          <>
            {kind !== "responsibility" && (
              <Tooltip content="Excel import and templates">
                <Link
                  aria-label="Excel import and templates"
                  className="inline-flex size-8 items-center justify-center rounded-md border bg-card text-muted-foreground hover:bg-muted hover:text-foreground"
                  href="/reports/data#spreadsheets"
                >
                  <FileSpreadsheet className="size-4" aria-hidden="true" />
                </Link>
              </Tooltip>
            )}
            <Tooltip content="Export CSV">
              <Button
                variant="outline"
                size="icon-sm"
                aria-label="Export CSV"
                onClick={exportRows}
              >
                <Download aria-hidden="true" />
              </Button>
            </Tooltip>
            <Tooltip content="Print">
              <Button
                variant="outline"
                size="icon-sm"
                aria-label="Print"
                onClick={() => window.print()}
              >
                <Printer aria-hidden="true" />
              </Button>
            </Tooltip>
            {canEdit && (
              <Button size="sm" onClick={() => edit()}>
                <Plus aria-hidden="true" />
                Add {singular[kind]}
              </Button>
            )}
          </>
        }
      >
        {kinds.length > 1 && (
          <ViewTabs
            label="Record type"
            value={kind}
            options={kinds.map((k) => ({ value: k, label: labels[k] }))}
            onChange={(k) => setFilters({ view: k, state: "", mode: "list" })}
          />
        )}
        {kind === "initiative" && (
          <ViewTabs
            label="Initiative view"
            value={mode === "timeline" || mode === "gaps" ? mode : "list"}
            options={[
              { value: "list", label: "List" },
              { value: "timeline", label: "Timeline" },
            ]}
            onChange={(m) => setFilters({ mode: m })}
          />
        )}
        {kind === "technology" && (
          <ViewTabs
            label="Technology view"
            value={isTechCoverage ? "coverage" : "list"}
            options={[
              { value: "list", label: "Portfolio" },
              { value: "coverage", label: "Domain coverage" },
            ]}
            onChange={(m) => setFilters({ mode: m })}
          />
        )}
        {!isGaps && !isTechCoverage && (
          <>
            <SearchField
              label="Search"
              value={search}
              onChange={(v) => setFilters({ search: v })}
              placeholder={`Search ${labels[kind].toLowerCase()}`}
              className={kind === "initiative" ? "w-40" : undefined}
            />
            <FilterSelect
              label="Domain"
              selectClassName={kind === "initiative" ? "max-w-40" : undefined}
              value={capability}
              onChange={(v) => setFilters({ capability: v })}
            >
              <option value="">All domains</option>
              {data.options.capabilities.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.label}
                </option>
              ))}
            </FilterSelect>
            <FilterSelect
              label="Status"
              value={state}
              onChange={(v) => setFilters({ state: v })}
            >
              <option value="">All states</option>
              {states.map((s) => (
                <option key={s} value={s}>
                  {humanize(s)}
                </option>
              ))}
            </FilterSelect>
            {(search || capability || state) && (
              <Button
                variant="ghost"
                size="sm"
                onClick={() =>
                  setFilters({ search: "", capability: "", state: "" })
                }
              >
                Clear filters
              </Button>
            )}
            {rows.length !== kindRows.length && (
              <Count>
                {rows.length} of {kindRows.length}
              </Count>
            )}
            <p role="status" className="text-dense text-positive empty:-ml-3">
              {status}
            </p>
            {flag && (
              <button
                type="button"
                onClick={() => setFilters({ flag: "" })}
                className="inline-flex h-7 items-center gap-1 rounded-full bg-caution-subtle px-2.5 text-meta font-medium text-caution hover:brightness-95"
              >
                {flag} · clear
              </button>
            )}
          </>
        )}
      </Toolbar>
      <p className="print-only text-xs">
        {labels[kind]} · {scope?.name ?? "Enterprise"} · Method {methods.id} ·
        As of {today}
      </p>

      {isTimeline ? (
        scenarioView && !selectedSchedule ? null : (
          <RoadmapTimeline
            pillarLabels={pillarLabels}
            items={roadmapItems}
            startYear={
              selectedSchedule
                ? Number(selectedSchedule.start.slice(0, 4))
                : fiscalCalendarYear(
                    methods.values.planStartYear,
                    methods.values.fiscalStartMonth,
                  )
            }
            fiscalStartMonth={
              selectedSchedule
                ? Number(selectedSchedule.start.slice(5, 7))
                : methods.values.fiscalStartMonth
            }
            today={today}
            scope={scope}
            scopedCapIds={scopedCapIds}
            onOpen={setOverview}
            onShift={
              canEdit && !scenarioView && !liveMode ? shiftDates : undefined
            }
            baselineEnds={baselineEnds}
            span={span}
            onSpan={(v) => setFilters({ years: v === "3" ? "" : v })}
            capacity={roadmapCapacity}
            capacityStorageId={
              scenarioView ? "scenario-schedule" : "roadmap-enterprise"
            }
            objectiveLanes={roadmapLanes.filter(
              // Empty objective lanes are informative only when nothing is filtered out.
              (l) =>
                l.items.length ||
                !(
                  scenarioView ||
                  scope ||
                  search ||
                  capability ||
                  state ||
                  flag
                ),
            )}
            groupBy={
              (params.get("lanes") ??
                (hasObjectives ? "objective" : "pillar")) === "pillar"
                ? "pillar"
                : "objective"
            }
            onGroupBy={(v) => setFilters({ lanes: v })}
          />
        )
      ) : isTechCoverage ? (
        <TechnologyCoverage
          coverage={techCoverage}
          link={link}
          levelNames={methods.values.levels.map((l) => l.name)}
          filter={mode === "gaps-only" ? "gaps" : "all"}
        />
      ) : kind === "technology" ? (
        <TechnologyPortfolio
          rows={rows}
          data={data}
          link={link}
          onOpen={edit}
          hasFilters={Boolean(search || capability || state)}
          renderActions={
            canEdit
              ? (r) => (
                  <RowActions
                    name={String(r.values.title)}
                    onEdit={() => edit(r)}
                    url={`/api/planning/${r.id}`}
                    body={{ kind: r.kind, revision: r.revision }}
                    warning="Its scenario inclusions and cost lines go too."
                    onDeleted={() => void refresh("Deleted")}
                  />
                )
              : undefined
          }
        />
      ) : kind === "initiative" && !sourceOnly ? (
        <RoadmapList
          pillarLabels={pillarLabels}
          items={roadmapItems}
          startYear={Number(
            selectedScenario?.values.startYear ?? methods.values.planStartYear,
          )}
          fiscalStartMonth={Number(
            selectedScenario?.values.fiscalStartMonth ??
              methods.values.fiscalStartMonth,
          )}
          group={
            (["objective", "pillar", "priority", "team", "none"].includes(
              params.get("group") ?? "",
            )
              ? params.get("group")
              : hasObjectives
                ? "objective"
                : "pillar") as RoadmapGroup
          }
          objectiveLanes={roadmapLanes}
          today={today}
          baselineEnds={baselineEnds}
          sort={
            (["start", "priority", "title"].includes(params.get("sort") ?? "")
              ? params.get("sort")
              : "start") as RoadmapSort
          }
          onGroup={(g) => setFilters({ group: g })}
          onSort={(v) => setFilters({ sort: v })}
          onOpen={setOverview}
          ownerOf={(r) =>
            planningAccountability(r.values, data.options.positions) ?? null
          }
          renderDetails={(r) => (
            <ImprovementFocus
              row={r}
              data={data}
              item={roadmapItems.find((i) => i.row.id === r.id)}
              link={link}
              items={roadmapItems}
              onOpen={setOverview}
              showEdit
              onEdit={canEdit ? (section) => edit(r, section) : undefined}
            />
          )}
          renderActions={
            canEdit
              ? (r) => (
                  <RowActions
                    name={String(r.values.title)}
                    onEdit={() => edit(r)}
                    url={`/api/planning/${r.id}`}
                    body={{ kind: r.kind, revision: r.revision }}
                    warning="Its scenario inclusions and cost lines go too."
                    onDeleted={() => void refresh("Deleted")}
                  />
                )
              : undefined
          }
          empty={
            <p className="px-4 py-12 text-center text-dense text-muted-foreground">
              {kindRows.length
                ? "No initiatives match. Adjust or clear the filters."
                : "Add an initiative to begin the roadmap."}
            </p>
          }
        />
      ) : (
        <DataTable caption={labels[kind]} minWidth={940}>
          <thead>
            <tr>
              <Th className="w-[38%]">Title</Th>
              <Th>Owner</Th>
              <Th>Status</Th>
              <Th>Domains</Th>
              <Th className="w-[20%]">Planning flags</Th>
              {canEdit && (
                <Th className="w-16" align="right">
                  <span className="sr-only">Actions</span>
                </Th>
              )}
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => {
              const flags = flagList(r);
              const caps = r.values.capabilityIds as string[];
              return (
                <Tr key={r.id}>
                  <Td>
                    <button
                      type="button"
                      className="text-left font-medium text-foreground hover:text-primary hover:underline"
                      onClick={() =>
                        r.kind === "initiative" ? setOverview(r) : edit(r)
                      }
                    >
                      {String(r.values.title)}
                    </button>
                    {r.values.description ? (
                      <p className="mt-0.5 line-clamp-2 text-meta text-muted-foreground">
                        {String(r.values.description)}
                      </p>
                    ) : null}
                  </Td>
                  <Td className="max-w-48 break-words whitespace-normal">
                    {planningAccountability(
                      r.values,
                      data.options.positions,
                    ) ?? (
                      <span className="text-subtle-foreground">Unassigned</span>
                    )}
                  </Td>
                  <Td>
                    <Badge tone={stateTone(rowState(r))}>
                      {humanize(rowState(r))}
                    </Badge>
                    {r.kind === "initiative" && r.values.investmentState ? (
                      <p className="mt-1 text-meta whitespace-nowrap text-muted-foreground">
                        {humanize(r.values.investmentState)}
                      </p>
                    ) : null}
                    {r.kind === "initiative" &&
                    (r.teamEfforts?.length || r.values.effortHours) ? (
                      <p className="mt-1 text-meta text-muted-foreground">
                        <span className="font-medium text-foreground tabular">
                          {initiativeLaborInScope(
                            r,
                            data,
                            scopeKey,
                          ).totalHours?.toLocaleString("en-US")}{" "}
                          h
                        </span>
                        {r.teamEfforts?.length
                          ? ` · ${r.teamEfforts
                              .map((e) =>
                                laborUnitLabel(
                                  e,
                                  data.options.teams ?? [],
                                  data.options.pillars ?? [],
                                ),
                              )
                              .join(", ")}`
                          : r.values.teamId
                            ? ` · ${
                                data.options.teams?.find(
                                  (t) => t.id === r.values.teamId,
                                )?.label ?? "Team"
                              }`
                            : " · no team assigned"}
                      </p>
                    ) : null}
                  </Td>
                  <Td>
                    {caps.length ? (
                      <ul className="space-y-0.5">
                        {caps.map((id) => {
                          const name = capLabel(id);
                          return (
                            <li key={id} className="max-w-64 truncate">
                              <Link
                                className="text-meta hover:underline"
                                href={link(`/capabilities?topic=${id}`)}
                                title={name}
                              >
                                {name}
                              </Link>
                            </li>
                          );
                        })}
                      </ul>
                    ) : (
                      <span className="text-subtle-foreground">—</span>
                    )}
                  </Td>
                  <Td>
                    {flags.length ? (
                      <ul className="space-y-1">
                        {flags.map((f) => (
                          <li
                            key={f}
                            className={cn(
                              "flex items-start gap-1.5 text-meta",
                              f === "Overdue" || f.startsWith("Past")
                                ? "text-critical"
                                : "text-caution",
                            )}
                          >
                            <span
                              aria-hidden="true"
                              className="mt-1.5 size-1.5 shrink-0 rounded-full bg-current"
                            />
                            {f}
                          </li>
                        ))}
                      </ul>
                    ) : (
                      <span className="text-meta text-subtle-foreground">
                        No planning flags
                      </span>
                    )}
                  </Td>
                  {canEdit && (
                    <Td align="right">
                      <RowActions
                        name={String(r.values.title)}
                        onEdit={() => edit(r)}
                        url={`/api/planning/${r.id}`}
                        body={{ kind: r.kind, revision: r.revision }}
                        warning={
                          r.kind === "initiative" || r.kind === "technology"
                            ? "Its scenario inclusions and cost lines go too."
                            : undefined
                        }
                        onDeleted={() => void refresh("Deleted")}
                      />
                    </Td>
                  )}
                </Tr>
              );
            })}
            {!rows.length && (
              <EmptyRow
                colSpan={canEdit ? 6 : 5}
                title={`No matching ${labels[kind].toLowerCase()}`}
                description={
                  kindRows.length
                    ? "Adjust or clear the filters to see more records."
                    : "Add a linked planning record to begin."
                }
              />
            )}
          </tbody>
        </DataTable>
      )}

      {draft && draft.kind !== "initiative" && (
        <RecordEditor
          key={`${draft.kind}-${draft.id ?? "new"}`}
          draft={draft}
          fields={planningFields(draft.kind as PlanningKind, data)}
          title={`${draft.id ? "Edit" : "Add"} ${singular[draft.kind as PlanningKind] ?? draft.kind}`}
          endpoint="/api/planning"
          readOnly={!canEdit}
          onDeleted={() => void refresh("Deleted")}
          onClose={() => setDraft(null)}
          onSaved={() => void refresh()}
        >
          {draft.id && (
            <RecordHistory
              entityType={draft.kind === "issue" ? "planningIssue" : draft.kind}
              id={draft.id}
              endpoint={`/api/planning/${draft.id}/history`}
            />
          )}
        </RecordEditor>
      )}
      {initiativePanel}
    </fieldset>
  );
}

/** Capability × existing technology coverage, with overlap called out. */
