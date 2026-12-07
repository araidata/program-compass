"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { Plus, Download, Printer } from "lucide-react";
import {
  RecordEditor,
  type RecordDraft,
  type FieldSpec,
} from "@/components/planning/record-editor";
import { Button } from "@/components/ui/button";
import { Metric, MetricStrip } from "@/components/ui/metric";
import { SearchField, Toolbar } from "@/components/ui/toolbar";
import { useUrlFilters } from "@/components/use-url-filters";
import { useScope } from "@/components/use-scope";
import { useMethods } from "@/components/planning/method-provider";
import {
  objectiveDelivery,
  objectiveStatuses,
  type ContextData,
  type Objective,
} from "@/lib/domain/context";
import type { CapabilityView } from "@/lib/domain/capabilities";
import type { PlanningData } from "@/lib/domain/planning";
import { downloadCsv } from "@/lib/domain/csv";
import { ObjectivesTable } from "./objectives-table";

export function ContextWorkspace({
  initial,
  capabilities,
  planning,
  canEdit,
  asOf,
}: {
  initial: ContextData;
  capabilities: CapabilityView[];
  planning: PlanningData | null;
  canEdit: boolean;
  asOf: string;
}) {
  const [data, setData] = useState(initial);
  const [draft, setDraft] = useState<RecordDraft | null>(null);
  const [status, setStatus] = useState("");
  const router = useRouter();
  const scope = useScope();
  const { params, setFilters } = useUrlFilters();
  const methods = useMethods();
  const search = params.get("search") ?? "";
  const archived = params.get("archived") === "true";
  const objectives = data.objectives
    .filter(
      (o) =>
        (archived || o.active) &&
        `${o.title} ${o.desiredOutcome ?? ""} ${o.rationale}`
          .toLowerCase()
          .includes(search.toLowerCase()) &&
        (!scope ||
          capabilities.some(
            (c) =>
              o.capabilityIds.includes(c.id) && c.pillarKeys.includes(scope.id),
          )),
    )
    .sort(
      (a, b) =>
        (b.priority ?? 0) - (a.priority ?? 0) || a.title.localeCompare(b.title),
    );
  const fields: FieldSpec[] = [
    { key: "title", label: "Objective", required: true },
    { key: "desiredOutcome", label: "Desired outcome", type: "textarea" },
    {
      key: "ownerId",
      label: "Accountable position",
      type: "select",
      options: data.positions.map((p) => ({ id: p.id, label: p.title })),
    },
    {
      key: "targetPeriod",
      label: "Target period",
      placeholder: "Q1 2027 or FY2028",
      help: "Linked capabilities without their own timing take the earliest target of their objectives.",
    },
    {
      key: "capabilityIds",
      label: "Supporting capabilities",
      type: "multi",
      options: capabilities.map((c) => ({ id: c.id, label: c.name })),
    },
    {
      key: "initiativeIds",
      label: "Directly associated improvements",
      type: "multi",
      options: (planning?.rows ?? [])
        .filter((r) => r.kind === "initiative")
        .map((r) => ({ id: r.id, label: String(r.values.title) })),
      help: "Only direct improvements contribute to delivery progress and committed effort.",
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
      help: "Progress is calculated from the associated improvements. Mark Achieved once the outcome is confirmed.",
    },
    {
      key: "outcomeConfirmation",
      label: "Outcome confirmation",
      type: "textarea",
      help: "Record how the desired outcome was confirmed before selecting Achieved. Completed improvements alone do not confirm achievement.",
    },
    {
      key: "priority",
      label: "Priority (optional, 5 highest)",
      help: "Default priority for associated improvements in Planning & Funding; each scenario can reorder them.",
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
    setDraft({
      kind: "objective",
      id: id || undefined,
      revision,
      values: {
        ...values,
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
        "Accountable position",
        "Target period",
        "Lifecycle",
        "Delivery health",
        "Completed direct improvements",
        "Direct delivery total",
        "Supporting capabilities",
        "Direct improvements",
      ],
      ...objectives.map((o) => {
        const d = objectiveDelivery(
          o,
          planning,
          asOf,
          methods.values.fiscalStartMonth,
        );
        return [
          o.title,
          o.desiredOutcome ?? "",
          o.rationale,
          data.positions.find((p) => p.id === o.ownerId)?.title ?? "",
          o.targetPeriod ?? "",
          objectiveStatuses[o.lifecycleStatus ?? "not-started"],
          d.health,
          d.completed,
          d.total,
          capabilities
            .filter((c) => o.capabilityIds.includes(c.id))
            .map((c) => c.name)
            .join("; "),
          d.direct.map((r) => String(r.values.title)).join("; "),
        ];
      }),
    ]);
  }
  return (
    <div className="space-y-4">
      <MetricStrip columns={4}>
        <Metric label="Strategic objectives" value={objectives.length} />
        <Metric
          label="In progress"
          value={
            objectives.filter((o) => o.lifecycleStatus === "in-progress").length
          }
        />
        <Metric
          label="Achieved"
          value={
            objectives.filter((o) => o.lifecycleStatus === "achieved").length
          }
        />
        <Metric
          label="Needs attention"
          value={
            objectives.filter((o) =>
              [
                "Blocked",
                "Overdue",
                "Schedule conflict",
                "Awaiting outcome confirmation",
              ].includes(
                objectiveDelivery(
                  o,
                  planning,
                  asOf,
                  methods.values.fiscalStartMonth,
                ).health,
              ),
            ).length
          }
          detail="Blocked, overdue, conflicting or awaiting confirmation"
        />
      </MetricStrip>
      <Toolbar
        actions={
          <>
            <Button size="sm" variant="outline" onClick={exportCsv}>
              <Download aria-hidden="true" />
              Export CSV
            </Button>
            <Button size="sm" variant="outline" onClick={() => window.print()}>
              <Printer aria-hidden="true" />
              Print
            </Button>
            {canEdit && (
              <Button size="sm" onClick={() => edit()}>
                <Plus aria-hidden="true" />
                Add objective
              </Button>
            )}
          </>
        }
      >
        <SearchField
          value={search}
          onChange={(value) => setFilters({ search: value })}
          placeholder="Search objectives"
          label="Search objectives"
        />
        <label className="flex items-center gap-2 text-dense">
          <input
            type="checkbox"
            checked={archived}
            onChange={(e) =>
              setFilters({ archived: e.target.checked ? "true" : "" })
            }
          />
          Include archived
        </label>
      </Toolbar>
      <p role="status" className="text-meta text-muted-foreground">
        {status}
      </p>
      <ObjectivesTable
        objectives={objectives}
        positions={data.positions}
        capabilities={capabilities}
        planning={planning}
        canEdit={canEdit}
        onEdit={edit}
        asOf={asOf}
      />
      <p className="text-meta text-muted-foreground">
        Progress counts completed directly associated improvements, excluding
        cancelled and deferred work. Capability maturity is separate.
        Achievement requires confirmation of the desired outcome.
      </p>
      {draft && (
        <RecordEditor
          title={draft.id ? "Edit objective" : "Add objective"}
          draft={draft}
          fields={fields}
          endpoint="/api/context"
          onClose={() => setDraft(null)}
          onSaved={() => void saved()}
          onDeleted={() => void saved()}
        />
      )}
    </div>
  );
}
