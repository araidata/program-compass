"use client";
import { useCallback, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import {
  RecordEditor,
  type RecordDraft,
  type FieldSpec,
} from "@/components/planning/record-editor";
import { hoursText } from "@/components/strategy/work-bar";
import { useUrlFilters } from "@/components/use-url-filters";
import { useScope } from "@/components/use-scope";
import { useMethods } from "@/components/planning/method-provider";
import {
  objectiveDelivery,
  objectiveCapabilities,
  objectiveInScope,
  objectiveStatuses,
  type ContextData,
  type Objective,
} from "@/lib/domain/context";
import type { CapabilityView } from "@/lib/domain/capabilities";
import type { PlanningData } from "@/lib/domain/planning";
import { downloadCsv } from "@/lib/domain/csv";
import { targetYear } from "@/lib/domain/strategy-work";
import { ObjectivesList } from "./objectives-list";
import {
  ObjectiveDomains,
  type ObjectiveLinkChanges,
} from "./objective-domains";

export function ContextWorkspace({
  initial,
  capabilities,
  planning,
  timing,
  canEdit,
  asOf,
}: {
  initial: ContextData;
  capabilities: CapabilityView[];
  planning: PlanningData | null;
  timing?: { id: string; start: string | null; end: string | null }[];
  canEdit: boolean;
  asOf: string;
}) {
  const [data, setData] = useState(initial);
  const [previousInitial, setPreviousInitial] = useState(initial);
  if (initial !== previousInitial) {
    setPreviousInitial(initial);
    setData(initial);
  }
  const [draft, setDraft] = useState<RecordDraft | null>(null);
  const [status, setStatus] = useState("");
  const [links, setLinks] = useState<ObjectiveLinkChanges | null>(null);
  const trackLinks = useCallback(
    (c: ObjectiveLinkChanges) =>
      setLinks(
        c.initiativeDomains.length || c.objectiveDeficiencies.length ? c : null,
      ),
    [],
  );
  const router = useRouter();
  const scope = useScope();
  const { params, setFilters } = useUrlFilters();
  const methods = useMethods();
  const search = params.get("search") ?? "";
  const archived = params.get("archived") === "true";
  const [year, setYear] = useState("");
  const [groupBy, setGroupBy] = useState<"due" | "priority">("due");
  const scopeId = scope?.id ?? null;
  const objectives = useMemo(
    () =>
      data.objectives
        .filter(
          (o) =>
            (archived || o.active) &&
            `${o.title} ${o.desiredOutcome ?? ""} ${o.completionStatement ?? ""} ${o.rationale}`
              .toLowerCase()
              .includes(search.toLowerCase()) &&
            objectiveInScope(o, planning, scopeId),
        )
        .sort(
          (a, b) =>
            (b.priority ?? 0) - (a.priority ?? 0) ||
            a.title.localeCompare(b.title),
        ),
    [data.objectives, archived, search, planning, scopeId],
  );
  const years = useMemo(() => {
    const map = new Map<
      string,
      { count: number; achieved: number; hours: number }
    >();
    for (const o of objectives) {
      const key = targetYear(o.targetPeriod);
      const y = map.get(key) ?? { count: 0, achieved: 0, hours: 0 };
      y.count++;
      if (o.lifecycleStatus === "achieved") y.achieved++;
      y.hours += objectiveDelivery(
        o,
        planning,
        asOf,
        methods.values.fiscalStartMonth,
        timing,
        scopeId,
      ).resourceHours;
      map.set(key, y);
    }
    return [...map].sort(([a], [b]) => a.localeCompare(b));
  }, [objectives, planning, asOf, methods, timing, scopeId]);
  // A year that no longer has objectives must not leave the page empty.
  const activeYear = years.some(([y]) => y === year) ? year : "";
  const fields: FieldSpec[] = [
    { key: "title", label: "Objective", required: true },
    { key: "desiredOutcome", label: "Desired outcome", type: "textarea" },
    {
      key: "completionStatement",
      label: "Completion statement",
      type: "textarea",
    },
    {
      key: "responsibleTeamId",
      label: "Responsible team",
      type: "select",
      options: planning?.options.teams ?? [],
    },
    {
      key: "targetPeriod",
      label: "Target period",
      placeholder: "Q1 2027 or FY2028",
      help: "Desired deadline for this outcome. Delivery timing is derived from its initiatives.",
    },
    {
      key: "initiativeIds",
      label: "Directly associated initiatives",
      type: "multi",
      options: (planning?.rows ?? [])
        .filter((r) => r.kind === "initiative")
        .map((r) => ({ id: r.id, label: String(r.values.title) })),
      help: "Only direct initiatives contribute to delivery progress and committed effort.",
    },
    {
      key: "lifecycleStatus",
      label: "Status",
      type: "select",
      required: true,
      options: [
        { id: "not-started", label: "Active" },
        { id: "achieved", label: "Achieved" },
        { id: "deferred", label: "Deferred" },
      ],
      read: (v) =>
        v.lifecycleStatus === "achieved" || v.lifecycleStatus === "deferred"
          ? v.lifecycleStatus
          : "not-started",
      write: (v) => ({ lifecycleStatus: v ?? "not-started" }),
      help: "Progress is calculated from the associated initiatives. Mark Achieved once the outcome is confirmed.",
    },
    {
      key: "outcomeConfirmation",
      label: "Outcome confirmation",
      type: "textarea",
      help: "Record how the desired outcome was confirmed before selecting Achieved. Completed initiatives alone do not confirm achievement.",
    },
    {
      key: "priority",
      label: "Priority (optional, 5 highest)",
      help: "Default priority for associated initiatives in Planning & Funding; each scenario can reorder them.",
      type: "number",
      min: 1,
      max: 5,
    },
    { key: "active", label: "Active", type: "checkbox" },
  ];
  function edit(o?: Objective) {
    const { id, revision, ...values } = o ?? {
      id: "",
      revision: "",
      title: "",
      desiredOutcome: "",
      rationale: "",
      responsibleTeamId: null,
      completionStatement: "",
      ownerId: null,
      targetPeriod: null,
      lifecycleStatus: "not-started",
      outcomeConfirmation: "",
      priority: null,
      active: true,
      capabilityIds: [],
      deficiencyIds: [],
      initiativeIds: [],
    };
    const {
      ownerId: _ownerId,
      capabilityIds: _capabilityIds,
      ...editable
    } = values;
    void _ownerId;
    void _capabilityIds;
    setDraft({
      kind: "objective",
      id: id || undefined,
      revision,
      values: {
        ...editable,
        desiredOutcome: values.desiredOutcome ?? "",
        targetPeriod: values.targetPeriod ?? null,
        lifecycleStatus: values.lifecycleStatus ?? "not-started",
        outcomeConfirmation: values.outcomeConfirmation ?? "",
        initiativeIds:
          data.objectives.find((o) => o.id === id)?.initiativeIds ??
          (planning?.rows ?? [])
            .filter(
              (r) =>
                r.kind === "initiative" &&
                (r.values.objectiveIds as string[]).includes(id),
            )
            .map((r) => r.id),
      },
    });
  }
  async function saved() {
    setDraft(null);
    try {
      const r = await fetch("/api/context", { cache: "no-store" });
      const result = await r.json();
      if (!r.ok || !result.data) throw new Error();
      setData(result.data);
      setStatus("Saved");
      router.refresh();
    } catch {
      setStatus("Saved. Reload to refresh the workspace.");
    }
  }
  function exportCsv() {
    downloadCsv("strategic-objectives.csv", [
      [
        "Objective",
        "Desired outcome",
        "Business rationale",
        "Completion statement",
        "Responsible team",
        "Participating teams and positions",
        "Target period",
        "Lifecycle",
        "Delivery health",
        "Completed direct initiatives",
        "Direct delivery total",
        "Supporting domains",
        "Direct initiatives",
      ],
      ...objectives.map((o) => {
        const d = objectiveDelivery(
          o,
          planning,
          asOf,
          methods.values.fiscalStartMonth,
          timing,
          scope?.id ?? null,
        );
        return [
          o.title,
          o.desiredOutcome ?? "",
          o.rationale,
          o.completionStatement ?? "",
          planning?.options.teams?.find((t) => t.id === o.responsibleTeamId)
            ?.label ?? "",
          [
            ...d.resources.pillarIds.map(
              (id) =>
                planning?.options.pillars?.find((p) => p.id === id)?.label ??
                id,
            ),
            ...d.resources.teamIds.map(
              (id) =>
                planning?.options.teams?.find((t) => t.id === id)?.label ?? id,
            ),
            ...d.resources.positionIds.map(
              (id) => data.positions.find((p) => p.id === id)?.title ?? id,
            ),
          ].join("; "),
          o.targetPeriod ?? "",
          objectiveStatuses[o.lifecycleStatus ?? "not-started"],
          d.health,
          d.completed,
          d.total,
          capabilities
            .filter((c) => objectiveCapabilities(o, planning).includes(c.id))
            .map((c) => c.name)
            .join("; "),
          d.direct.map((r) => String(r.values.title)).join("; "),
        ];
      }),
    ]);
  }
  return (
    <div>
      {years.length > 0 && (
        <div
          className="years"
          style={{
            gridTemplateColumns: `repeat(${Math.min(years.length, 4)}, 1fr)`,
          }}
        >
          {years.map(([key, y]) => (
            <button
              key={key}
              type="button"
              aria-pressed={activeYear === key}
              onClick={() => setYear(activeYear === key ? "" : key)}
            >
              <strong>{key}</strong>
              <em>
                {y.count} objective{y.count === 1 ? "" : "s"}
                {key === "No date" ? "" : " due"}
              </em>
              <small>
                {y.achieved} achieved, {hoursText(y.hours)} hours planned
              </small>
            </button>
          ))}
        </div>
      )}
      <div className="bar">
        <input
          className="field"
          style={{ width: 260 }}
          aria-label="Search objectives"
          placeholder="Search objectives"
          value={search}
          onChange={(e) => setFilters({ search: e.target.value })}
        />
        <div className="seg" role="group" aria-label="Group objectives">
          {(["due", "priority"] as const).map((g) => (
            <button
              key={g}
              type="button"
              aria-pressed={groupBy === g}
              onClick={() => setGroupBy(g)}
            >
              {g === "due" ? "By due date" : "By priority"}
            </button>
          ))}
        </div>
        {(archived || data.objectives.some((o) => !o.active)) && (
          <label className="lbl flex items-center gap-2">
            <input
              type="checkbox"
              checked={archived}
              onChange={(e) =>
                setFilters({ archived: e.target.checked ? "true" : "" })
              }
            />
            Include archived
          </label>
        )}
        <span role="status" className="lbl">
          {status}
        </span>
        <span className="grow" />
        <button type="button" className="btn" onClick={exportCsv}>
          Export CSV
        </button>
        <button type="button" className="btn" onClick={() => window.print()}>
          Print
        </button>
        {canEdit && (
          <button type="button" className="btn p" onClick={() => edit()}>
            Add objective
          </button>
        )}
      </div>
      <ObjectivesList
        objectives={objectives}
        capabilities={capabilities}
        planning={planning}
        timing={timing}
        canEdit={canEdit}
        onEdit={edit}
        asOf={asOf}
        year={activeYear}
        groupBy={groupBy}
      />
      {draft && (
        <RecordEditor
          title={draft.id ? "Edit objective" : "Add objective"}
          draft={draft}
          fields={fields}
          endpoint="/api/context"
          onClose={() => setDraft(null)}
          onSaved={() => void saved()}
          onDeleted={() => void saved()}
          extraBody={links ?? undefined}
          extra={
            <ObjectiveDomains
              key={draft.id ?? "new"}
              objectiveId={draft.id}
              deficiencyIds={
                Array.isArray(draft.values.deficiencyIds)
                  ? (draft.values.deficiencyIds as string[])
                  : []
              }
              planning={planning}
              capabilities={capabilities}
              onChange={trackLinks}
            />
          }
        />
      )}
    </div>
  );
}
