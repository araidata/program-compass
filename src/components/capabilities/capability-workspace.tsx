"use client";

import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Download, Search } from "lucide-react";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Metric, MetricStrip, ProgressBar } from "@/components/ui/metric";
import { InlineNotice, SaveIndicator } from "@/components/ui/states";
import { Kbd } from "@/components/ui/kbd";
import { notify } from "@/components/ui/toast";
import { useScope } from "@/components/use-scope";
import {
  gap,
  matchesFilter,
  quickFilters,
  summarize,
  type CapabilityView,
  type IndicatorView,
  type QuickFilter,
} from "@/lib/domain/capabilities";
import { displayGroups } from "@/lib/domain/catalogue";
import { useMethods } from "@/components/planning/method-provider";
import { AssessmentView } from "./assessment-view";
import { GapsView } from "./gaps-view";
import { AnalysisView } from "./analysis-view";
import { CapabilityPanel, type FunctionGroup } from "./capability-panel";

export const views = [
  { id: "assessment", label: "Assessment" },
  { id: "gaps", label: "Gaps & targets" },
  { id: "analysis", label: "Analysis" },
] as const;
type ViewId = (typeof views)[number]["id"];

export type SaveState =
  | { state: "idle" }
  | { state: "saving" }
  | { state: "saved"; at: Date }
  | { state: "error"; message: string };

export type CapabilityPatch = Partial<
  Pick<
    CapabilityView,
    | "name"
    | "groupCode"
    | "primaryFunction"
    | "functionalOwner"
    | "supportingFunctions"
    | "operationalOwner"
    | "coverage"
    | "riskExposure"
    | "planningPriority"
    | "planningDecision"
    | "businessRationale"
    | "planningAction"
    | "targetState"
    | "targetPeriod"
    | "lastReviewed"
    | "components"
    | "currentLevel"
    | "targetLevel"
    | "applicable"
    | "confidence"
    | "rationale"
    | "description"
    | "reviewState"
    | "targetDate"
    | "accountableFunctionId"
    | "ownerPersonId"
    | "pillarKeys"
  >
>;

export type IndicatorPatch = Partial<
  Pick<
    IndicatorView,
    "value" | "measuredAt" | "passThreshold" | "failThreshold" | "name" | "unit"
  >
>;

async function request<T>(
  url: string,
  method: string,
  body?: unknown,
): Promise<
  { ok: true; data: T } | { ok: false; status: number; message: string }
> {
  try {
    const response = await fetch(url, {
      method,
      headers: { "Content-Type": "application/json" },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    const payload = await response.json().catch(() => ({}));
    if (response.ok) return { ok: true, data: payload.data as T };
    return {
      ok: false,
      status: response.status,
      message: payload?.error?.message ?? "Could not save",
    };
  } catch {
    return { ok: false, status: 0, message: "Network unavailable" };
  }
}

function csvCell(value: unknown) {
  const text = value == null ? "" : String(value);
  // Neutralize spreadsheet formulas and quote every field.
  const safe = /^[=+\-@\t\r]/.test(text) ? `'${text}` : text;
  return `"${safe.replace(/"/g, '""')}"`;
}

export function CapabilityWorkspace({
  initial,
  archived = [],
  synthetic,
  functions,
  people,
  canEdit,
  now: nowIso,
}: {
  initial: CapabilityView[];
  archived?: CapabilityView[];
  synthetic: boolean;
  functions: FunctionGroup[];
  people: { id: string; name: string }[];
  canEdit: boolean;
  now: string;
}) {
  const { levelName } = useMethods();
  const methodId = "strategic-maturity-2";
  const now = useMemo(() => new Date(nowIso), [nowIso]);
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const scope = useScope();
  const [items, setItems] = useState(initial);
  const [save, setSave] = useState<SaveState>({ state: "idle" });
  const queue = useRef(Promise.resolve());
  const pending = useRef(0);
  const versions = useRef(new Map<string, number>());
  const confirmed = useRef(new Map(initial.map((item) => [item.id, item])));
  const enqueueRequest = useCallback(
    <T,>(url: string, method: string, body?: unknown) => {
      pending.current += 1;
      const next = queue.current.then(() => request<T>(url, method, body));
      queue.current = next.then(
        () => undefined,
        () => undefined,
      );
      return next.finally(() => {
        pending.current -= 1;
      });
    },
    [],
  );
  const saved = useCallback(() => {
    setSave((state) =>
      state.state === "error"
        ? state
        : pending.current > 0
          ? { state: "saving" }
          : { state: "saved", at: new Date() },
    );
  }, []);

  const view = (views.find((entry) => entry.id === params.get("view"))?.id ??
    "assessment") as ViewId;
  const filter = (quickFilters.find(
    (entry) => entry.id === params.get("filter"),
  )?.id ?? "all") as QuickFilter;
  const group = params.get("group") ?? "";
  const query = params.get("q") ?? "";
  const selectedId = params.get("topic");
  const setParams = useCallback(
    (updates: Record<string, string | null>) => {
      const next = new URLSearchParams(params.toString());
      for (const [key, value] of Object.entries(updates)) {
        if (value == null || value === "") next.delete(key);
        else next.set(key, value);
      }
      const search = next.toString();
      router.replace(search ? `${pathname}?${search}` : pathname, {
        scroll: false,
      });
    },
    [params, pathname, router],
  );

  const scoped = useMemo(
    () =>
      scope
        ? items.filter((item) => item.pillarKeys.includes(scope.id))
        : items,
    [items, scope],
  );
  const summary = useMemo(() => summarize(scoped, now), [scoped, now]);
  const visible = useMemo(() => {
    const needle = query.trim().toLowerCase();
    return scoped.filter(
      (item) =>
        matchesFilter(item, filter, now) &&
        (!group || item.groupCode === group) &&
        (!needle ||
          item.name.toLowerCase().includes(needle) ||
          item.code.toLowerCase().includes(needle)),
    );
  }, [scoped, filter, group, query, now]);

  const selected =
    [...items, ...archived].find((item) => item.id === selectedId) ?? null;
  const open = useCallback(
    (id: string | null) => setParams({ topic: id }),
    [setParams],
  );

  const handleFailure = useCallback(
    (result: { status: number; message: string }) => {
      if (result.status === 401) {
        router.replace("/login?reason=expired");
        return;
      }
      setSave({ state: "error", message: result.message });
      notify({
        title: "Change not saved",
        description: `${result.message}. The previous value was restored.`,
        type: "error",
      });
    },
    [router],
  );

  const update = useCallback(
    async (id: string, patch: CapabilityPatch) => {
      if (!items.some((item) => item.id === id)) return;
      const version = (versions.current.get(id) ?? 0) + 1;
      versions.current.set(id, version);
      setItems((list) =>
        list.map((item) => (item.id === id ? { ...item, ...patch } : item)),
      );
      setSave({ state: "saving" });
      const result = await enqueueRequest<CapabilityView>(
        `/api/capabilities/${id}`,
        "PATCH",
        patch,
      );
      if (result.ok) {
        confirmed.current.set(id, result.data);
        if (versions.current.get(id) !== version) return;
        setItems((list) =>
          list.map((item) => (item.id === id ? result.data : item)),
        );
        saved();
      } else {
        if (versions.current.get(id) === version)
          setItems((list) =>
            list.map((item) =>
              item.id === id
                ? { ...confirmed.current.get(id)!, indicators: item.indicators }
                : item,
            ),
          );
        handleFailure(result);
      }
    },
    [items, handleFailure, enqueueRequest, saved],
  );

  function exportCsv() {
    const header = [
      "Code",
      "Topic",
      "Group",
      "Pillars",
      "Applicable",
      "Current",
      "Current level",
      "Target",
      "Gap",
      "Confidence",
      "Review state",
      "Last assessed",
      "Target date",
      "Accountable person",
      "Accountable team",
      "Data source",
      "Coverage",
      "Risk exposure",
      "Planning priority",
      "Planning decision",
      "Business rationale",
      "Planning action",
      "Functional owner",
      "Supporting functions",
      "Operational owner",
      "Last reviewed",
    ];
    const rows: unknown[][] = visible.map((item) => [
      item.code,
      item.name,
      displayGroups.find((entry) => entry.code === item.groupCode)?.name,
      item.pillarKeys.join(" "),
      item.applicable ? "yes" : "no",
      item.currentLevel,
      item.currentLevel == null ? "Not assessed" : levelName(item.currentLevel),
      item.targetLevel,
      gap(item),
      item.confidence,
      item.reviewState,
      item.assessedAt?.slice(0, 10),
      item.targetDate,
      item.ownerPersonName,
      item.accountableFunctionName,
      synthetic ? "Contains synthetic demo data" : "Recorded assessments",
      item.coverage,
      item.riskExposure,
      item.planningPriority,
      item.planningDecision,
      item.businessRationale,
      item.planningAction,
      item.functionalOwner,
      item.supportingFunctions?.join("; "),
      item.operationalOwner,
      item.lastReviewed,
    ]);
    const csv = [header, ...rows]
      .map((row) => row.map(csvCell).join(","))
      .join("\r\n");
    const url = URL.createObjectURL(
      new Blob([csv], { type: "text/csv;charset=utf-8" }),
    );
    const link = document.createElement("a");
    link.href = url;
    link.download = `capabilities-${scope?.id ?? "enterprise"}-${nowIso.slice(0, 10)}.csv`;
    link.click();
    URL.revokeObjectURL(url);
  }

  const toggleFilter = (next: QuickFilter) =>
    setParams({
      filter: filter === next ? null : next,
      view: view === "analysis" ? null : view,
    });

  // Debounced search keeps typing responsive and the URL shareable.
  const [draft, setDraft] = useState(query);
  const searchRef = useRef<HTMLInputElement>(null);
  useEffect(() => {
    if (draft === query) return;
    const timer = window.setTimeout(() => setParams({ q: draft }), 200);
    return () => window.clearTimeout(timer);
  }, [draft, query, setParams]);
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== "/" || event.metaKey || event.ctrlKey || event.altKey)
        return;
      const target = event.target as HTMLElement | null;
      if (
        target?.closest(
          "input, textarea, select, [contenteditable=true], [role=dialog]",
        )
      )
        return;
      event.preventDefault();
      searchRef.current?.focus();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const step = useCallback(
    (delta: number) => {
      if (!selectedId) return;
      const index = visible.findIndex((item) => item.id === selectedId);
      if (index < 0) return;
      const next = visible[index + delta];
      if (next) open(next.id);
    },
    [selectedId, visible, open],
  );
  const position = selectedId
    ? visible.findIndex((item) => item.id === selectedId)
    : -1;

  return (
    <div className="space-y-5">
      {items.some(
        (c) =>
          c.currentLevel !== null &&
          c.scaleVersion &&
          c.scaleVersion !== methodId,
      ) && (
        <InlineNotice tone="caution">
          Some observations use an earlier scale version; compare definitions in
          Settings before interpreting averages across versions.
        </InlineNotice>
      )}
      <section
        aria-label="Assessment summary"
        className="rounded-lg border bg-card px-2"
      >
        <MetricStrip columns={6}>
          <Metric
            className="first:pl-3"
            label="Assessed"
            value={summary.assessed}
            unit={`/ ${summary.applicable}`}
            detail={
              summary.unassessed
                ? `${summary.unassessed} not assessed`
                : "All rated"
            }
            onSelect={() => toggleFilter("unassessed")}
            active={filter === "unassessed"}
          >
            <ProgressBar
              value={summary.assessed}
              max={summary.applicable}
              label="Assessment coverage"
            />
          </Metric>
          <Metric
            className="first:pl-3"
            label="Average maturity"
            value={summary.averageCurrent?.toFixed(1) ?? "—"}
            unit={
              summary.averageTarget != null
                ? `→ ${summary.averageTarget.toFixed(1)}`
                : undefined
            }
            detail={
              summary.averageTarget != null
                ? "Current → target"
                : "No targets set"
            }
            onSelect={() =>
              setParams({
                view: view === "analysis" ? null : "analysis",
                filter: null,
              })
            }
            active={view === "analysis"}
          />
          <Metric
            label="Below target"
            value={summary.belowTarget}
            detail={`${summary.levelsToClose} level${summary.levelsToClose === 1 ? "" : "s"} to close`}
            onSelect={() => toggleFilter("below")}
            active={filter === "below"}
          />
          <Metric
            label="High / critical risk"
            value={summary.highRisk}
            detail={`${summary.highPriority} high / critical priority`}
          />
          <Metric
            label="Review due"
            value={summary.reviewDue + summary.reviewOverdue}
            detail={`${summary.reviewOverdue} overdue`}
            onSelect={() => toggleFilter("review")}
            active={filter === "review"}
          />
          <Metric
            label="No owner"
            value={summary.noOwner}
            detail={
              summary.noTarget
                ? `${summary.noTarget} without a target`
                : "Every capability has a target"
            }
            onSelect={() => toggleFilter("no-owner")}
            active={filter === "no-owner"}
          />
        </MetricStrip>
      </section>

      <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
        <div
          role="tablist"
          aria-label="Capability views"
          className="inline-flex h-8 items-center gap-0.5 rounded-md bg-muted p-0.5"
          onKeyDown={(event) => {
            if (event.key !== "ArrowRight" && event.key !== "ArrowLeft") return;
            event.preventDefault();
            const index = views.findIndex((v) => v.id === view);
            const next =
              views[
                (index + (event.key === "ArrowRight" ? 1 : -1) + views.length) %
                  views.length
              ];
            setParams({ view: next.id === "assessment" ? null : next.id });
            (
              event.currentTarget.querySelectorAll("button")[
                views.indexOf(next)
              ] as HTMLButtonElement
            )?.focus();
          }}
        >
          {views.map((entry) => (
            <button
              key={entry.id}
              type="button"
              role="tab"
              aria-selected={view === entry.id}
              tabIndex={view === entry.id ? 0 : -1}
              onClick={() =>
                setParams({ view: entry.id === "assessment" ? null : entry.id })
              }
              className={cn(
                "flex h-full items-center rounded-[5px] px-3 text-dense font-medium whitespace-nowrap text-muted-foreground transition-colors hover:text-foreground",
                view === entry.id &&
                  "bg-card text-foreground shadow-[0_0_0_1px_var(--border),0_1px_2px_rgb(0_0_0/0.04)]",
              )}
            >
              {entry.label}
            </button>
          ))}
        </div>
        {view !== "analysis" ? (
          <>
            <label className="relative">
              <span className="sr-only">Search capabilities</span>
              <Search
                aria-hidden="true"
                className="pointer-events-none absolute top-1/2 left-2.5 size-3.5 -translate-y-1/2 text-subtle-foreground"
              />
              <input
                ref={searchRef}
                type="search"
                value={draft}
                onChange={(event) => setDraft(event.target.value)}
                onKeyDown={(event) => {
                  if (event.key === "Escape" && draft) {
                    event.preventDefault();
                    setDraft("");
                  }
                }}
                placeholder="Search capabilities"
                className="h-8 w-56 rounded-md border border-input bg-card pr-8 pl-8 text-dense outline-none placeholder:text-subtle-foreground focus-visible:border-ring focus-visible:ring-2 focus-visible:ring-ring/30"
              />
              {!draft ? (
                <Kbd className="pointer-events-none absolute top-1/2 right-2 -translate-y-1/2">
                  /
                </Kbd>
              ) : null}
            </label>
            <label className="sr-only" htmlFor="group-filter">
              Group
            </label>
            <select
              id="group-filter"
              value={group}
              onChange={(event) => setParams({ group: event.target.value })}
              className="h-8 rounded-md border border-input bg-card px-2 text-dense text-foreground"
            >
              <option value="">All groups</option>
              {displayGroups.map((entry) => (
                <option key={entry.code} value={entry.code}>
                  {entry.name}
                </option>
              ))}
            </select>
            <label className="sr-only" htmlFor="status-filter">
              Status filter
            </label>
            <select
              id="status-filter"
              value={filter}
              onChange={(event) =>
                setParams({
                  filter:
                    event.target.value === "all" ? null : event.target.value,
                })
              }
              className={cn(
                "h-8 rounded-md border bg-card px-2 text-dense",
                filter === "all"
                  ? "border-input text-foreground"
                  : "border-primary/40 bg-selected text-foreground",
              )}
            >
              {quickFilters.map((entry) => (
                <option key={entry.id} value={entry.id}>
                  {entry.id === "all" ? "All statuses" : entry.label}
                </option>
              ))}
            </select>
            {filter !== "all" || group || query ? (
              <button
                type="button"
                onClick={() => {
                  setDraft("");
                  setParams({ filter: null, group: null, q: null });
                }}
                className="h-8 rounded-md px-2 text-dense text-link hover:bg-hover"
              >
                Clear
              </button>
            ) : null}
            <span className="text-dense text-muted-foreground tabular">
              {visible.length} of {scoped.length} topics
            </span>
          </>
        ) : null}
        <div className="ml-auto flex items-center gap-3">
          <SaveIndicator
            state={save.state}
            message={
              save.state === "error"
                ? `${save.message}. The change was not kept.`
                : undefined
            }
          />
          <Button variant="outline" size="sm" onClick={exportCsv}>
            <Download aria-hidden="true" />
            Export CSV
          </Button>
        </div>
      </div>

      {view === "assessment" ? (
        <AssessmentView
          items={visible}
          canEdit={canEdit}
          now={now}
          selectedId={selectedId}
          onOpen={open}
          onUpdate={update}
        />
      ) : null}
      {view === "gaps" ? (
        <GapsView items={visible} now={now} onOpen={open} />
      ) : null}
      {view === "analysis" ? (
        <AnalysisView items={scoped} enterprise={!scope} onOpen={open} />
      ) : null}

      {archived.length > 0 && (
        <details className="rounded-lg border bg-card px-4 py-3 text-dense">
          <summary className="cursor-pointer font-medium text-foreground">
            Preserved legacy records ({archived.length})
          </summary>
          <p className="my-2 text-muted-foreground">
            These retired catalogue records retain their history and
            relationships. They are excluded from current assessment totals.
          </p>
          <ul className="space-y-1">
            {archived
              .filter((c) => !scope || c.pillarKeys.includes(scope.id))
              .map((c) => (
                <li key={c.id}>
                  <button
                    type="button"
                    className="text-link hover:underline"
                    onClick={() => open(c.id)}
                  >
                    {c.name}
                  </button>
                </li>
              ))}
          </ul>
        </details>
      )}
      <CapabilityPanel
        capability={selected}
        functions={functions}
        people={people}
        canEdit={canEdit && !selected?.archived}
        now={now}
        onClose={() => open(null)}
        onUpdate={update}
        onStep={step}
        position={
          position >= 0 ? { index: position, total: visible.length } : null
        }
      />
    </div>
  );
}
