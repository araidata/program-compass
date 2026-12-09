"use client";
import { workforceSetKey } from "@/lib/domain/captured-workforce";
import { CompensationToggle } from "@/components/compensation-visibility";
import { PositionCompensation } from "./position-compensation";
import { OrganizationView } from "./organization-view";
import dynamic from "next/dynamic";
import { positionDepartmentId } from "@/lib/domain/workforce-hierarchy";
import { TeamsView } from "./teams-view";
import {
  PositionsView,
  type PositionContext,
  type PositionGrouping,
} from "./positions-view";
import { PositionStatusFields } from "./position-status-fields";
import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useUrlFilters, useHydrated } from "@/components/use-url-filters";
import { Download, Plus, Printer } from "lucide-react";
import { Button } from "@/components/ui/button";
import { DeleteRecordButton } from "@/components/planning/delete-record-button";
import { Metric, MetricStrip } from "@/components/ui/metric";
import { DataTable, EmptyRow, Td, Th, Tr } from "@/components/ui/table";
import {
  Count,
  FilterSelect,
  SearchField,
  Toolbar,
  ViewTabs,
} from "@/components/ui/toolbar";
import { MaturityBar } from "@/components/analytics/visuals";
import {
  Sheet,
  SheetContent,
  SheetTitle,
  SheetDescription,
} from "@/components/ui/sheet";
import { useScope } from "@/components/use-scope";
import { useHistorical } from "@/components/planning/historical-provider";
import { domainResources } from "@/lib/domain/context";
import {
  descendants,
  type WorkforceData,
  type PositionView,
} from "@/lib/domain/workforce";
import { downloadCsv } from "@/lib/domain/csv";
import {
  headcount,
  personnelCosts,
  positionStatuses,
  statusLabel,
  today,
} from "@/lib/domain/position-status";
import { withScope } from "@/lib/pillars";

type Draft = { kind: "position"; value: PositionView };
const OrgChartView = dynamic(() =>
  import("./org-chart-view").then((m) => m.OrgChartView),
);
export function WorkforceWorkspace({
  initial,
  canEdit,
}: {
  initial: WorkforceData;
  canEdit: boolean;
}) {
  const [showCompensation, setShowCompensation] = useState(false);
  const [data, setData] = useState(initial);
  const [draft, setDraft] = useState<Draft | null>(null);
  const [saving, setSaving] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const busy = saving || deleting;
  const [error, setError] = useState("");
  const [saved, setSaved] = useState("");
  const { params, setFilters } = useUrlFilters();
  const hydrated = useHydrated();
  const router = useRouter();
  const scope = useScope();
  const historical = useHistorical();
  const view =
    params.get("view") === "chart"
      ? "chart"
      : params.get("view") === "organization"
        ? "organization"
        : params.get("view") === "ownership"
          ? "ownership"
          : params.get("view") === "positions"
            ? "positions"
            : "teams";
  const search = params.get("search") ?? "";
  const positionId = params.get("position") ?? "";
  const rollup = params.get("rollup") === "true";
  const statusFilter = params.get("status") ?? "";
  const positionGroup: PositionGrouping =
    params.get("group") === "pillar" || params.get("group") === "none"
      ? (params.get("group") as PositionGrouping)
      : "team";
  const positionPillars = data.pillars.filter(
    (p) => !scope || p.key === scope.id,
  );
  const pillarParam = params.get("positionPillar") ?? "";
  const pillarFilter =
    (!scope && pillarParam === "__none") ||
    positionPillars.some((p) => p.id === pillarParam)
      ? pillarParam
      : "";
  const positionTeams = (data.teams ?? []).filter(
    (t) =>
      positionPillars.some((p) => p.id === t.pillarId) &&
      (!pillarFilter || t.pillarId === pillarFilter),
  );
  const teamParam = params.get("team") ?? "";
  const teamFilter =
    teamParam === "__none" || positionTeams.some((t) => t.id === teamParam)
      ? teamParam
      : "";
  const scopedPositions = data.positions.filter(
    (p) =>
      (!scope ||
        data.pillars.find((x) => x.id === p.pillarId)?.key === scope.id) &&
      p.title.toLowerCase().includes(search.toLowerCase()) &&
      (view !== "positions" ||
        ((!pillarFilter ||
          (pillarFilter === "__none"
            ? p.pillarId === null
            : p.pillarId === pillarFilter)) &&
          (!teamFilter ||
            (teamFilter === "__none" ? !p.teamId : p.teamId === teamFilter)))),
  );
  // Metrics use the scoped set; the status filter narrows only the table.
  const visiblePositions = scopedPositions.filter(
    (p) =>
      !statusFilter ||
      (statusFilter === "review"
        ? !!p.statusReview
        : p.status === statusFilter),
  );
  const ownerIds = positionId
    ? rollup
      ? descendants(
          data.positions.map((p) => ({
            id: p.id,
            managerId: p.managerPositionId ?? null,
          })),
          positionId,
        )
      : new Set([positionId])
    : null;
  const owned = data.ownership
    .map((c) =>
      historical
        ? {
            ...c,
            positionIds: domainResources(
              c.id,
              historical.dataset?.planning ?? null,
            ).positionIds,
          }
        : c,
    )
    .filter(
      (c) =>
        (!scope || c.pillarKeys.includes(scope.id)) &&
        (!ownerIds || c.positionIds?.some((id) => ownerIds.has(id))) &&
        `${c.code} ${c.name}`.toLowerCase().includes(search.toLowerCase()),
    );
  function filter(key: string, value: string) {
    setFilters({ [key]: value });
  }
  function add(kind: "position", context: PositionContext = {}) {
    setError("");
    const teamId =
      context.teamId !== undefined
        ? context.teamId
        : view === "positions" && teamFilter && teamFilter !== "__none"
          ? teamFilter
          : null;
    const team = data.teams?.find((t) => t.id === teamId);
    const pillarId =
      context.pillarId !== undefined
        ? context.pillarId
        : (team?.pillarId ??
          (view === "positions" && pillarFilter
            ? pillarFilter === "__none"
              ? null
              : pillarFilter
            : (data.pillars.find((p) => p.key === scope?.id)?.id ??
              data.pillars[0]?.id ??
              "")));
    setDraft({
      kind,
      value: {
        id: "",
        revision: "",
        title: "",
        departmentId: context.departmentId ?? null,
        pillarId: context.departmentId ? null : pillarId,
        status: "proposed",
        effectiveDate: null,
        anticipatedFillDate: null,
        triggerCondition: null,
        fte: 1,
        annualCost: null,
        currency: "USD",
        startYear: null,
        justification: null,
        teamId: context.departmentId ? null : teamId,
        productiveHours: null,
      },
    });
  }
  async function reload(message: string) {
    setDraft(null);
    setSaved(message);
    try {
      const refreshed = await fetch("/api/workforce", { cache: "no-store" });
      const payload = await refreshed.json();
      if (!refreshed.ok || !payload.data) throw new Error();
      setData(payload.data);
      router.refresh();
    } catch {
      setError(`${message}. Reload to refresh the workspace.`);
    }
  }
  async function save() {
    if (!draft || busy) return;
    setSaving(true);
    setError("");
    try {
      const { id, revision, ...values } = draft.value;
      // The review note is server-owned; saving clears it.
      if ("statusReview" in values) delete values.statusReview;
      const response = await fetch(`/api/workforce${id ? `/${id}` : ""}`, {
        method: id ? "PATCH" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          kind: draft.kind,
          values,
          ...(id ? { revision } : {}),
        }),
      });
      const result = await response.json();
      if (!response.ok)
        throw new Error(result.error?.message ?? "Could not save");
      await reload("Saved");
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not save");
    } finally {
      setSaving(false);
    }
  }
  function exportView() {
    if (view === "ownership")
      downloadCsv("ownership.csv", [
        [
          "Domain",
          "Name",
          "Contributing positions",
          "Target date",
          "Current",
          "Target",
        ],
        ...owned.map((c) => [
          c.code,
          c.name,
          (c.positionIds ?? [])
            .map((id) => data.positions.find((p) => p.id === id)?.title ?? id)
            .join("; "),
          c.targetDate,
          c.currentLevel,
          c.targetLevel,
        ]),
      ]);
    else
      downloadCsv("positions.csv", [
        [
          "ID",
          "Title",
          "Department",
          "Pillar",
          "Team",
          "Position status",
          "Status needs review",
          "Effective date",
          "Anticipated fill date",
          "Target implementation year",
          "Triggering condition",
          "FTE",
          ...(showCompensation
            ? [
                "Job grade",
                "Annual salary (1.0 FTE)",
                "Annual cost",
                "Currency",
              ]
            : []),
          "Justification",
        ],
        ...visiblePositions.map((p) => [
          p.id,
          p.title,
          data.departments?.find((d) => d.id === positionDepartmentId(data, p))
            ?.name,
          data.pillars.find((x) => x.id === p.pillarId)?.name,
          data.teams?.find((t) => t.id === p.teamId)?.name ?? "No team",
          statusLabel(p.status),
          p.statusReview ?? "",
          p.effectiveDate,
          p.anticipatedFillDate,
          p.startYear,
          p.triggerCondition,
          p.fte,
          ...(showCompensation
            ? [p.jobGradeCode, p.annualSalary, p.annualCost, p.currency]
            : []),
          p.justification,
        ]),
      ]);
  }
  const asOf = historical?.dataset?.capturedAt.slice(0, 10) ?? today();
  const frozenMetrics =
    historical?.dataset?.workforceResults?.sets[
      workforceSetKey(scopedPositions)
    ];
  const metricsUnavailable = !!historical && !frozenMetrics;
  const counts =
    frozenMetrics?.counts ?? headcount(historical ? [] : scopedPositions, asOf);
  const costs =
    frozenMetrics?.costs ??
    personnelCosts(historical ? [] : scopedPositions, asOf);
  const needsReview = scopedPositions.filter((p) => p.statusReview).length;
  const money = (n: number) =>
    n.toLocaleString("en-US", { maximumFractionDigits: 0 });
  const unknownNote = (n: number) => (n ? ` · ${n} without a cost` : "");
  const tab = view;
  const isOrganization = view === "organization";
  const isChart = view === "chart";
  const isTeams = view === "teams";
  const rowsShown = (view === "positions" ? visiblePositions : owned).length;
  return (
    <fieldset
      disabled={!hydrated}
      aria-label="Workforce workspace"
      className="min-w-0 space-y-5"
    >
      <div className={isChart ? "hidden" : "space-y-3"}>
        {metricsUnavailable ? (
          <p role="note">
            Workforce metrics were not captured. Recorded positions and
            relationships remain available below.
          </p>
        ) : (
          <section aria-label="Position summary">
            <MetricStrip columns={4}>
              <Metric
                label="Authorized FTE"
                value={counts.authorizedFte.toFixed(2)}
                detail="Filled, vacant and approved positions"
              />
              <Metric
                label="Filled FTE"
                value={counts.filledFte.toFixed(2)}
                detail="The only positions that supply hours"
              />
              <Metric
                label="Vacant FTE"
                value={counts.vacantFte.toFixed(2)}
                detail="Supply no hours until filled"
              />
              <Metric
                label="Future and proposed FTE"
                value={(counts.futureFte + counts.proposedFte).toFixed(2)}
                detail={`${counts.futureFte.toFixed(2)} approved · ${counts.proposedFte.toFixed(2)} proposed`}
              />
            </MetricStrip>
          </section>
        )}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <CompensationToggle
            visible={showCompensation}
            onChange={setShowCompensation}
          />
          <p className="text-meta text-muted-foreground">
            Only filled positions supply working hours.
            {needsReview > 0 && (
              <>
                {" "}
                <button
                  type="button"
                  className="font-medium text-caution hover:underline"
                  onClick={() =>
                    setFilters({ view: "positions", status: "review" })
                  }
                >
                  {needsReview} migrated{" "}
                  {needsReview === 1 ? "position needs" : "positions need"} a
                  status review.
                </button>
              </>
            )}
          </p>
        </div>
        {showCompensation && !metricsUnavailable ? (
          <section aria-label="Compensation summary">
            <MetricStrip columns={4}>
              <Metric
                label="Authorized personnel budget"
                value={money(costs.authorized)}
                unit="USD / yr"
                detail={`Includes ${money(costs.vacant)} for vacancies${unknownNote(costs.unknown.authorized)}`}
              />
              <Metric
                label="Filled-position cost"
                value={money(costs.occupied)}
                unit="USD / yr"
                detail={`Filled positions only${unknownNote(costs.unknown.occupied)}`}
              />
              <Metric
                label="Projected future personnel cost"
                value={money(costs.projected)}
                unit="USD / yr"
                detail={`Approved future and proposed${unknownNote(costs.unknown.projected)}`}
              />
              <Metric
                label="Conditional positions"
                value={money(costs.conditional)}
                unit="USD / yr"
                detail={`${counts.conditionalFte.toFixed(2)} FTE · not in projections`}
              />
            </MetricStrip>
          </section>
        ) : null}
      </div>
      <div className="space-y-3">
        <Toolbar
          actions={
            isTeams || isOrganization || isChart ? null : (
              <>
                <Button variant="outline" size="sm" onClick={exportView}>
                  <Download aria-hidden="true" />
                  Export CSV
                </Button>
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => window.print()}
                >
                  <Printer aria-hidden="true" />
                  Print
                </Button>
                {canEdit && view !== "ownership" && (
                  <Button size="sm" onClick={() => add("position")}>
                    <Plus aria-hidden="true" />
                    Add position
                  </Button>
                )}
                {canEdit && view === "ownership" && (
                  <Button size="sm" onClick={() => add("position")}>
                    <Plus aria-hidden="true" />
                    Add position
                  </Button>
                )}
              </>
            )
          }
        >
          <ViewTabs
            label="Workforce view"
            value={tab}
            options={[
              { value: "organization", label: "Organization" },
              { value: "chart", label: "Org Chart" },
              { value: "teams", label: "Teams and capacity" },
              { value: "positions", label: "Positions" },
              { value: "ownership", label: "Domain contributions" },
            ]}
            onChange={(v) => filter("view", v)}
          />
        </Toolbar>
        {!isTeams && !isOrganization && !isChart && (
          <Toolbar>
            <SearchField
              label="Search"
              value={search}
              onChange={(v) => filter("search", v)}
              placeholder={
                view === "ownership" ? "Search domains" : "Search positions"
              }
            />
            {view === "ownership" && (
              <>
                <FilterSelect
                  label="Position"
                  value={positionId}
                  onChange={(v) => filter("position", v)}
                >
                  <option value="">All positions and unassigned</option>
                  {data.positions.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.title}
                    </option>
                  ))}
                </FilterSelect>
                <label className="flex items-center gap-2 text-dense text-muted-foreground">
                  <input
                    type="checkbox"
                    className="size-4 accent-primary"
                    checked={rollup}
                    onChange={(e) =>
                      filter("rollup", e.target.checked ? "true" : "")
                    }
                  />
                  Include reports
                </label>
              </>
            )}
            {view === "positions" && (
              <>
                <FilterSelect
                  label="Pillar"
                  value={pillarFilter}
                  onChange={(value) =>
                    setFilters({ positionPillar: value, team: "" })
                  }
                >
                  <option value="">
                    All pillars{scope ? " in scope" : ""}
                  </option>
                  {!scope && (
                    <option value="__none">
                      Enterprise leadership (cross-pillar)
                    </option>
                  )}
                  {positionPillars.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name}
                    </option>
                  ))}
                </FilterSelect>
                <FilterSelect
                  label="Team"
                  value={teamFilter}
                  onChange={(value) => filter("team", value)}
                >
                  <option value="">All teams</option>
                  <option value="__none">No team</option>
                  {positionTeams.map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.name}
                      {t.active ? "" : " (inactive)"}
                    </option>
                  ))}
                </FilterSelect>
                <FilterSelect
                  label="Status"
                  value={statusFilter}
                  onChange={(v) => filter("status", v)}
                >
                  <option value="">All statuses</option>
                  {positionStatuses.map((s) => (
                    <option key={s} value={s}>
                      {statusLabel(s)}
                    </option>
                  ))}
                  <option value="review">Needs status review</option>
                </FilterSelect>
                <FilterSelect
                  label="Group positions"
                  value={positionGroup}
                  onChange={(value) => filter("group", value)}
                >
                  <option value="team">Group by team</option>
                  <option value="pillar">Group by pillar</option>
                  <option value="none">No grouping</option>
                </FilterSelect>
                {(search || pillarFilter || teamFilter || statusFilter) && (
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() =>
                      setFilters({
                        search: "",
                        positionPillar: "",
                        team: "",
                        status: "",
                      })
                    }
                  >
                    Clear filters
                  </Button>
                )}
              </>
            )}
            <Count>{rowsShown} shown</Count>
            <p role="status" className="text-dense text-positive">
              {saved}
            </p>
          </Toolbar>
        )}
      </div>
      {view === "positions" && (
        <p className="text-meta text-muted-foreground">
          Position totals follow pillar, team and search filters. Status narrows
          the table only. Expand a group to manage its positions, or add a
          position directly to that group.
        </p>
      )}
      {!draft && error && (
        <p role="alert" className="text-dense text-critical">
          {error}
        </p>
      )}
      <p className="print-only text-xs">
        View: {view} · Scope: {scope?.name ?? "Enterprise"} · Search:{" "}
        {search || "All"}
        {view === "positions"
          ? ` · Pillar: ${pillarFilter === "__none" ? "Enterprise leadership" : (data.pillars.find((p) => p.id === pillarFilter)?.name ?? "All")} · Team: ${teamFilter === "__none" ? "No team" : (data.teams?.find((t) => t.id === teamFilter)?.name ?? "All")} · Status: ${statusFilter || "All"}`
          : ""}
        {positionId
          ? ` · Position: ${data.positions.find((p) => p.id === positionId)?.title ?? "Unknown"} · ${rollup ? "Includes reports" : "Direct assignments"}`
          : ""}
      </p>
      {isChart ? (
        <OrgChartView
          key={scope?.id ?? "enterprise"}
          data={data}
          scopeKey={scope?.id ?? null}
          canEdit={canEdit}
          onOpenPosition={(p) => {
            setError("");
            setDraft({ kind: "position", value: { ...p } });
          }}
        />
      ) : isOrganization ? (
        <OrganizationView
          data={data}
          canEdit={canEdit}
          scopeKey={scope?.id ?? null}
          showCompensation={showCompensation}
          onChanged={reload}
          onAddPosition={(context) => add("position", context)}
          onEditPosition={(p) => {
            setError("");
            setDraft({ kind: "position", value: { ...p } });
          }}
        />
      ) : isTeams ? (
        <>
          <p role="status" className="text-dense text-positive">
            {saved}
          </p>
          <TeamsView
            data={data}
            canEdit={canEdit}
            scopeKey={scope?.id ?? null}
            onChanged={reload}
            onEditPosition={(p) => {
              setError("");
              setDraft({ kind: "position", value: { ...p } });
            }}
          />
        </>
      ) : view === "positions" ? (
        <PositionsView
          showCompensation={showCompensation}
          data={data}
          positions={visiblePositions}
          groupBy={positionGroup}
          canEdit={canEdit}
          onEdit={(p) => {
            setError("");
            setDraft({ kind: "position", value: { ...p } });
          }}
          onAdd={(context) => add("position", context)}
          onDeleted={() => void reload("Deleted")}
        />
      ) : (
        <>
          <DataTable caption="Domain contributions">
            <thead>
              <tr>
                <Th className="w-[38%]">Domain</Th>
                <Th>Contributing positions</Th>
                <Th className="w-56">Current → target</Th>
                <Th>Due</Th>
              </tr>
            </thead>
            <tbody>
              {owned.map((c) => (
                <Tr key={c.id}>
                  <Td>
                    <Link
                      className="hover:underline"
                      href={withScope(`/capabilities?topic=${c.id}`, scope)}
                    >
                      {c.name}
                    </Link>
                  </Td>
                  <Td>
                    {(c.positionIds ?? [])
                      .map(
                        (id) =>
                          data.positions.find((p) => p.id === id)?.title ?? id,
                      )
                      .join(" · ") || (
                      <span className="text-subtle-foreground">Unassigned</span>
                    )}
                  </Td>
                  <Td>
                    <div className="flex items-center gap-3">
                      <MaturityBar
                        current={c.currentLevel}
                        target={c.targetLevel}
                        size="sm"
                        className="flex-1"
                      />
                      <span className="w-20 text-right text-meta whitespace-nowrap text-muted-foreground tabular">
                        {c.currentLevel ?? "Unknown"} →{" "}
                        {c.targetLevel ?? "No target"}
                      </span>
                    </div>
                  </Td>
                  <Td className="whitespace-nowrap">
                    {c.targetDate ?? (
                      <span className="text-subtle-foreground">No date</span>
                    )}
                  </Td>
                </Tr>
              ))}
              {!owned.length && (
                <EmptyRow
                  colSpan={4}
                  title="No matching domains"
                  description="Contributions are derived from the positions associated with initiatives that impact each domain."
                />
              )}
            </tbody>
          </DataTable>
          <p className="text-meta text-muted-foreground">
            Contributions are derived through initiatives; they do not allocate
            hours or staffing. Rollup counts each domain once across the
            reporting subtree.
          </p>
        </>
      )}
      <Sheet
        open={draft !== null}
        onOpenChange={(open) => {
          if (!open && !busy) setDraft(null);
        }}
      >
        <SheetContent className="overflow-y-auto p-5 data-[side=right]:w-[540px] data-[side=right]:sm:max-w-[540px]">
          <SheetTitle>
            {draft?.value.id ? "Edit" : "Add"} {draft?.kind}
          </SheetTitle>
          <SheetDescription>
            Save position planning records. Login accounts are managed
            separately.
          </SheetDescription>
          {draft && (
            <form
              className="mt-5 space-y-4 text-dense [&_label]:font-medium [&_label>span]:font-normal"
              onSubmit={(e) => {
                e.preventDefault();
                void save();
              }}
            >
              <>
                <label className="block">
                  Position title
                  <input
                    required
                    maxLength={150}
                    className="form-input mt-1"
                    value={draft.value.title}
                    onChange={(e) =>
                      setDraft({
                        ...draft,
                        value: { ...draft.value, title: e.target.value },
                      })
                    }
                  />
                </label>
                <PositionStatusFields
                  value={draft.value}
                  onChange={(value) => setDraft({ ...draft, value })}
                />
                <label className="block">
                  Department
                  <select
                    className="form-input mt-1"
                    value={draft.value.departmentId ?? ""}
                    onChange={(e) =>
                      setDraft({
                        ...draft,
                        value: {
                          ...draft.value,
                          departmentId: e.target.value || null,
                          ...(e.target.value
                            ? { pillarId: null, teamId: null }
                            : {}),
                        },
                      })
                    }
                  >
                    <option value="">Through pillar / unassigned</option>
                    {(data.departments ?? []).map((d) => (
                      <option key={d.id} value={d.id}>
                        {d.name}
                      </option>
                    ))}
                  </select>
                  <span className="mt-1 block text-meta font-normal text-muted-foreground">
                    Choose a department only for positions sitting directly at
                    department level, such as the CIO.
                  </span>
                </label>
                <label className="block">
                  Pillar
                  <select
                    className="form-input mt-1"
                    value={draft.value.pillarId ?? ""}
                    onChange={(e) =>
                      setDraft({
                        ...draft,
                        value: {
                          ...draft.value,
                          departmentId: null,
                          pillarId: e.target.value || null,
                          teamId:
                            data.teams?.find((t) => t.id === draft.value.teamId)
                              ?.pillarId === e.target.value
                              ? draft.value.teamId
                              : null,
                        },
                      })
                    }
                  >
                    <option value="">
                      {draft.value.departmentId
                        ? "Department level (no pillar)"
                        : "Enterprise leadership (cross-pillar)"}
                    </option>
                    {data.pillars.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.name}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="block">
                  Team
                  <select
                    className="form-input mt-1"
                    value={draft.value.teamId ?? ""}
                    onChange={(e) => {
                      const teamId = e.target.value || null;
                      const team = data.teams?.find((t) => t.id === teamId);
                      setDraft({
                        ...draft,
                        value: {
                          ...draft.value,
                          teamId,
                          departmentId: team ? null : draft.value.departmentId,
                          pillarId: team ? team.pillarId : draft.value.pillarId,
                        },
                      });
                    }}
                  >
                    <option value="">
                      No team (excluded from team capacity)
                    </option>
                    {(data.teams ?? [])
                      .filter(
                        (t) =>
                          (t.active || t.id === draft.value.teamId) &&
                          (!draft.value.pillarId ||
                            t.pillarId === draft.value.pillarId),
                      )
                      .map((t) => (
                        <option key={t.id} value={t.id}>
                          {t.name}
                        </option>
                      ))}
                  </select>
                </label>
                <label className="block">
                  Productive hours per year at 1.0 FTE
                  <input
                    type="number"
                    min="0"
                    max="8784"
                    step="1"
                    placeholder={`Default ${data.defaultProductiveHours ?? "unknown; configure in Settings"}`}
                    className="form-input mt-1"
                    value={draft.value.productiveHours ?? ""}
                    onChange={(e) =>
                      setDraft({
                        ...draft,
                        value: {
                          ...draft.value,
                          productiveHours:
                            e.target.value === ""
                              ? null
                              : Number(e.target.value),
                        },
                      })
                    }
                  />
                  <span className="mt-1 block font-normal text-meta text-muted-foreground">
                    Paid hours minus holidays, leave, training and admin. Leave
                    blank to use the default. Enter 0 for no delivery capacity.
                  </span>
                </label>
                <label className="block">
                  Reports to position
                  <select
                    className="form-input mt-1"
                    value={draft.value.managerPositionId ?? ""}
                    onChange={(e) =>
                      setDraft({
                        ...draft,
                        value: {
                          ...draft.value,
                          managerPositionId: e.target.value || null,
                        },
                      })
                    }
                  >
                    <option value="">External leadership / unassigned</option>
                    {data.positions
                      .filter((p) => p.id !== draft.value.id)
                      .map((p) => (
                        <option value={p.id} key={p.id}>
                          {p.title}
                        </option>
                      ))}
                  </select>
                </label>
                <label className="block">
                  Position FTE
                  <input
                    required
                    type="number"
                    min="0.01"
                    max="1"
                    step="0.01"
                    className="form-input mt-1"
                    value={draft.value.fte}
                    onChange={(e) =>
                      setDraft({
                        ...draft,
                        value: {
                          ...draft.value,
                          fte: Number(e.target.value),
                        },
                      })
                    }
                  />
                </label>
                <CompensationToggle
                  visible={showCompensation}
                  onChange={setShowCompensation}
                />
                {showCompensation && (
                  <PositionCompensation
                    position={draft.value}
                    grades={data.jobGrades ?? []}
                    onChange={(value) => setDraft({ ...draft, value })}
                  />
                )}
              </>
              {error && (
                <p role="alert" className="text-critical">
                  {error}
                </p>
              )}
              <div className="sticky bottom-0 -mx-5 flex gap-2 border-t bg-popover px-5 py-3">
                <Button type="submit" disabled={busy}>
                  {saving ? "Saving…" : "Save"}
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  disabled={busy}
                  onClick={() => setDraft(null)}
                >
                  Cancel
                </Button>
                {canEdit && draft.value.id && (
                  <DeleteRecordButton
                    url={`/api/workforce/${draft.value.id}`}
                    body={{ kind: draft.kind, revision: draft.value.revision }}
                    label={draft.kind}
                    disabled={busy}
                    onBusy={setDeleting}
                    onError={setError}
                    onDeleted={() => void reload("Deleted")}
                  />
                )}
              </div>
            </form>
          )}
        </SheetContent>
      </Sheet>
    </fieldset>
  );
}
