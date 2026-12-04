"use client";
import { WorkforceAssessmentPanel } from "./workforce-assessment";
import { StaffingDecisionBrief } from "./staffing-decision-brief";
import { TeamsView } from "./teams-view";
import { PositionStatusFields } from "./position-status-fields";
import { ScopedLink } from "@/components/scoped-link";
import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useUrlFilters, useHydrated } from "@/components/use-url-filters";
import { Download, Plus, Printer } from "lucide-react";
import { Button } from "@/components/ui/button";
import { DeleteRecordButton } from "@/components/planning/delete-record-button";
import { RowActions } from "@/components/ui/row-actions";
import { Badge } from "@/components/ui/badge";
import { Metric, MetricStrip } from "@/components/ui/metric";
import { Section } from "@/components/ui/section";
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
import {
  descendants,
  positionAnnualCost,
  type WorkforceData,
  type PersonView,
  type PositionView,
} from "@/lib/domain/workforce";
import { downloadCsv } from "@/lib/domain/csv";
import {
  headcount,
  personnelCosts,
  positionStatuses,
  positionStatusMeta,
  statusLabel,
  today,
} from "@/lib/domain/position-status";
import { withScope } from "@/lib/pillars";

const readableDate = (d: string) =>
  new Date(`${d}T00:00:00Z`).toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
    timeZone: "UTC",
  });
/** The status-specific planning facts worth showing in a table row. */
function statusDetail(p: PositionView): string | null {
  const parts: string[] = [];
  if (p.status === "approved_future" && p.effectiveDate)
    parts.push(`Effective ${readableDate(p.effectiveDate)}`);
  if (
    (p.status === "vacant" || p.status === "approved_future") &&
    p.anticipatedFillDate
  )
    parts.push(`Fill by ${readableDate(p.anticipatedFillDate)}`);
  if (p.status === "proposed" || p.status === "conditional")
    parts.push(p.startYear ? `Target ${p.startYear}` : "No target year");
  if (p.status === "conditional" && p.triggerCondition)
    parts.push(`Trigger: ${p.triggerCondition}`);
  if (p.status === "eliminated" && p.effectiveDate)
    parts.push(`Eliminated ${readableDate(p.effectiveDate)}`);
  return parts.length ? parts.join(" · ") : null;
}

type Draft =
  | { kind: "person"; value: PersonView }
  | { kind: "position"; value: PositionView };
export function WorkforceWorkspace({
  initial,
  canEdit,
}: {
  initial: WorkforceData;
  canEdit: boolean;
}) {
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
  const view =
    params.get("view") === "people"
      ? "people"
      : params.get("view") === "ownership"
        ? "ownership"
        : params.get("view") === "positions"
          ? "positions"
          : "teams";
  const search = params.get("search") ?? "";
  const personId = params.get("person") ?? "";
  const rollup = params.get("rollup") === "true";
  const statusFilter = params.get("status") ?? "";
  const scopedPositions = data.positions.filter(
    (p) =>
      (!scope ||
        data.pillars.find((x) => x.id === p.pillarId)?.key === scope.id) &&
      p.title.toLowerCase().includes(search.toLowerCase()),
  );
  // Metrics use the scoped set; the status filter narrows only the table.
  const visiblePositions = scopedPositions.filter(
    (p) =>
      !statusFilter ||
      (statusFilter === "review"
        ? !!p.statusReview
        : p.status === statusFilter),
  );
  const people = data.people.filter(
    (p) =>
      p.name.toLowerCase().includes(search.toLowerCase()) &&
      (!scope ||
        data.ownership.some(
          (c) => c.ownerPersonId === p.id && c.pillarKeys.includes(scope.id),
        )),
  );
  const ownerIds = personId
    ? rollup
      ? descendants(data.people, personId)
      : new Set([personId])
    : null;
  const owned = data.ownership.filter(
    (c) =>
      (!scope || c.pillarKeys.includes(scope.id)) &&
      (!ownerIds || (c.ownerPersonId && ownerIds.has(c.ownerPersonId))) &&
      `${c.code} ${c.name}`.toLowerCase().includes(search.toLowerCase()),
  );
  function filter(key: string, value: string) {
    setFilters({ [key]: value });
  }
  function add(kind: "person" | "position") {
    setError("");
    setDraft(
      kind === "person"
        ? {
            kind,
            value: {
              id: "",
              revision: "",
              name: "",
              title: "",
              managerId: null,
              active: true,
            },
          }
        : {
            kind,
            value: {
              id: "",
              revision: "",
              title: "",
              pillarId:
                data.pillars.find((p) => p.key === scope?.id)?.id ??
                data.pillars[0]?.id ??
                "",
              status: "proposed",
              effectiveDate: null,
              anticipatedFillDate: null,
              triggerCondition: null,
              fte: 1,
              annualCost: null,
              currency: "USD",
              startYear: null,
              justification: null,
              teamId: null,
              productiveHours: null,
            },
          },
    );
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
    if (view === "people")
      downloadCsv("people.csv", [
        ["ID", "Name", "Title", "Manager", "Active"],
        ...people.map((p) => [
          p.id,
          p.name,
          p.title,
          data.people.find((x) => x.id === p.managerId)?.name,
          p.active,
        ]),
      ]);
    else if (view === "ownership")
      downloadCsv("ownership.csv", [
        ["Capability", "Name", "Owner", "Target date", "Current", "Target"],
        ...owned.map((c) => [
          c.code,
          c.name,
          data.people.find((p) => p.id === c.ownerPersonId)?.name,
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
          "Pillar",
          "Position status",
          "Status needs review",
          "Effective date",
          "Anticipated fill date",
          "Target implementation year",
          "Triggering condition",
          "FTE",
          "Annual cost",
          "Currency",
          "Justification",
        ],
        ...visiblePositions.map((p) => [
          p.id,
          p.title,
          data.pillars.find((x) => x.id === p.pillarId)?.name,
          statusLabel(p.status),
          p.statusReview ?? "",
          p.effectiveDate,
          p.anticipatedFillDate,
          p.startYear,
          p.triggerCondition,
          p.fte,
          p.annualCost,
          p.currency,
          p.justification,
        ]),
      ]);
  }
  const asOf = today();
  const counts = headcount(scopedPositions, asOf);
  const costs = personnelCosts(scopedPositions, asOf);
  const needsReview = scopedPositions.filter((p) => p.statusReview).length;
  const money = (n: number) =>
    n.toLocaleString("en-US", { maximumFractionDigits: 0 });
  const unknownNote = (n: number) => (n ? ` · ${n} without a cost` : "");
  const isSource = params.get("view") === "source";
  const tab = isSource ? "source" : view;
  const isTeams = !isSource && view === "teams";
  const rowsShown = (
    view === "people" ? people : view === "positions" ? visiblePositions : owned
  ).length;
  return (
    <fieldset
      disabled={!hydrated}
      aria-label="Workforce workspace"
      className="min-w-0 space-y-8"
    >
      <StaffingDecisionBrief data={data} />
      <div className="space-y-4">
        <MetricStrip columns={4}>
          <Metric
            label="Authorized FTE"
            value={counts.authorizedFte.toFixed(2)}
            detail="Filled, vacant and approved positions in effect"
          />
          <Metric
            label="Filled FTE"
            value={counts.filledFte.toFixed(2)}
            detail="The only positions that supply resource hours"
          />
          <Metric
            label="Vacant FTE"
            value={counts.vacantFte.toFixed(2)}
            detail="Authorized, no resource hours until filled"
          />
          <Metric
            label="Future and proposed FTE"
            value={(counts.futureFte + counts.proposedFte).toFixed(2)}
            detail={`${counts.futureFte.toFixed(2)} approved · ${counts.proposedFte.toFixed(2)} proposed · ${counts.conditionalFte.toFixed(2)} conditional apart`}
          />
        </MetricStrip>
        <MetricStrip columns={3}>
          <Metric
            label="Authorized personnel budget"
            value={money(costs.authorized)}
            unit="USD / yr"
            detail={`Includes ${money(costs.vacant)} for vacancies${unknownNote(costs.unknown.authorized)}`}
          />
          <Metric
            label="Occupied-position cost"
            value={money(costs.occupied)}
            unit="USD / yr"
            detail={`Filled positions only${unknownNote(costs.unknown.occupied)}`}
          />
          <Metric
            label="Projected future personnel cost"
            value={money(costs.projected)}
            unit="USD / yr"
            detail={`Approved – future and proposed · ${money(costs.conditional)} conditional excluded${unknownNote(costs.unknown.projected)}`}
          />
        </MetricStrip>
        <p className="text-meta text-muted-foreground">
          Position Status decides how each position counts: only Filled
          positions supply resource hours; vacant, future, proposed and
          conditional positions never add available hours.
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
      <div className="space-y-3">
        <Toolbar
          actions={
            isSource || isTeams ? null : (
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
                  <Button
                    size="sm"
                    onClick={() =>
                      add(view === "people" ? "person" : "position")
                    }
                  >
                    <Plus aria-hidden="true" />
                    {view === "people" ? "Add person" : "Add position"}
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
              { value: "teams", label: "Teams and capacity" },
              { value: "positions", label: "Positions" },
              { value: "people", label: "People and reporting lines" },
              { value: "ownership", label: "Assigned capabilities" },
              { value: "source", label: "Source model & sensitivity" },
            ]}
            onChange={(v) => filter("view", v)}
          />
        </Toolbar>
        {!isSource && !isTeams && (
          <Toolbar>
            <SearchField
              label="Search"
              value={search}
              onChange={(v) => filter("search", v)}
              placeholder={
                view === "people"
                  ? "Search people"
                  : view === "ownership"
                    ? "Search capabilities"
                    : "Search positions"
              }
            />
            {view === "ownership" && (
              <>
                <FilterSelect
                  label="Person"
                  value={personId}
                  onChange={(v) => filter("person", v)}
                >
                  <option value="">All people and unassigned</option>
                  {data.people.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name}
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
            )}
            <Count>{rowsShown} shown</Count>
            <p role="status" className="text-dense text-positive">
              {saved}
            </p>
          </Toolbar>
        )}
      </div>
      {!draft && error && (
        <p role="alert" className="text-dense text-critical">
          {error}
        </p>
      )}
      <p className="print-only text-xs">
        View: {view} · Scope: {scope?.name ?? "Enterprise"} · Search:{" "}
        {search || "All"}
        {personId
          ? ` · Person: ${data.people.find((p) => p.id === personId)?.name ?? "Unknown"} · ${rollup ? "Includes reports" : "Direct assignments"}`
          : ""}
      </p>
      {isTeams ? (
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
      ) : isSource ? (
        <Section
          title="Source assumptions and illustrative sensitivity calculations"
          description="The imported staffing model and its sensitivity calculations. Connected positions, responsibilities, technology and funding are edited in the main planning views."
        >
          <WorkforceAssessmentPanel
            initial={data.assessments ?? []}
            canEdit={canEdit}
            capabilities={data.ownership}
            people={data.people}
          />
        </Section>
      ) : view === "positions" ? (
        <DataTable caption="Positions">
          <thead>
            <tr>
              <Th className="w-[34%]">Position</Th>
              <Th>Pillar</Th>
              <Th>Team</Th>
              <Th>Status</Th>
              <Th>Planning detail</Th>
              <Th align="right">FTE</Th>
              <Th align="right">Annual cost</Th>
              {canEdit && (
                <Th className="w-16" align="right">
                  <span className="sr-only">Actions</span>
                </Th>
              )}
            </tr>
          </thead>
          <tbody>
            {visiblePositions.map((p) => (
              <Tr key={p.id}>
                <Td>
                  <button
                    type="button"
                    className="text-left font-medium text-foreground hover:text-primary hover:underline disabled:no-underline disabled:hover:text-foreground"
                    disabled={!canEdit}
                    onClick={() => {
                      setError("");
                      setDraft({ kind: "position", value: { ...p } });
                    }}
                  >
                    {p.title}
                  </button>
                  {p.managerPositionId && (
                    <p className="mt-0.5 text-meta text-muted-foreground">
                      Reports to{" "}
                      {data.positions.find((x) => x.id === p.managerPositionId)
                        ?.title ?? "unassigned position"}
                    </p>
                  )}
                  <ScopedLink
                    className="mt-0.5 block text-meta text-primary hover:underline"
                    href={`/workforce/planning?view=justifications#position-${p.id}`}
                  >
                    Read staffing case and linked responsibilities
                  </ScopedLink>
                </Td>
                <Td className="text-muted-foreground">
                  {data.pillars.find((x) => x.id === p.pillarId)?.name ??
                    "Enterprise leadership"}
                </Td>
                <Td className="text-muted-foreground">
                  {data.teams?.find((t) => t.id === p.teamId)?.name ?? (
                    <span className="text-subtle-foreground">No team</span>
                  )}
                </Td>
                <Td>
                  <Badge tone={positionStatusMeta[p.status].tone}>
                    {statusLabel(p.status)}
                  </Badge>
                  {p.statusReview && (
                    <p
                      className="mt-1 text-meta font-medium text-caution"
                      title={p.statusReview}
                    >
                      Needs review
                    </p>
                  )}
                </Td>
                <Td className="text-muted-foreground">
                  {statusDetail(p) ? (
                    <span className="line-clamp-2" title={statusDetail(p)!}>
                      {statusDetail(p)}
                    </span>
                  ) : (
                    <span className="text-subtle-foreground">—</span>
                  )}
                </Td>
                <Td align="right">{p.fte.toFixed(2)}</Td>
                <Td align="right" className="whitespace-nowrap">
                  {p.annualCost == null ? (
                    <span className="text-subtle-foreground">Unknown</span>
                  ) : (
                    `${p.annualCost.toLocaleString("en-US")} ${p.currency}`
                  )}
                </Td>
                {canEdit && (
                  <Td align="right">
                    <RowActions
                      name={p.title}
                      onEdit={() => {
                        setError("");
                        setDraft({ kind: "position", value: { ...p } });
                      }}
                      url={`/api/workforce/${p.id}`}
                      body={{ kind: "position", revision: p.revision }}
                      onDeleted={() => void reload("Deleted")}
                    />
                  </Td>
                )}
              </Tr>
            ))}
            {!visiblePositions.length && (
              <EmptyRow
                colSpan={canEdit ? 8 : 7}
                title="No matching positions"
                description="Add positions and set each one's status to begin resource planning."
              />
            )}
          </tbody>
        </DataTable>
      ) : view === "people" ? (
        <DataTable caption="People and reporting lines">
          <thead>
            <tr>
              <Th className="w-[28%]">Person</Th>
              <Th>Title</Th>
              <Th>Reports to</Th>
              <Th>State</Th>
              <Th>Assigned capabilities</Th>
              {canEdit && (
                <Th className="w-16" align="right">
                  <span className="sr-only">Actions</span>
                </Th>
              )}
            </tr>
          </thead>
          <tbody>
            {people.map((p) => (
              <Tr key={p.id}>
                <Td>
                  <button
                    type="button"
                    className="text-left font-medium text-foreground hover:text-primary hover:underline disabled:no-underline disabled:hover:text-foreground"
                    disabled={!canEdit}
                    onClick={() => {
                      setError("");
                      setDraft({ kind: "person", value: { ...p } });
                    }}
                  >
                    {p.name}
                  </button>
                  <ScopedLink
                    className="mt-0.5 block text-meta text-primary hover:underline"
                    href={`/capabilities/planning?view=responsibility&owner=${p.id}`}
                  >
                    Responsibilities and deficiencies
                  </ScopedLink>
                </Td>
                <Td className="text-muted-foreground">{p.title}</Td>
                <Td>
                  {data.people.find((x) => x.id === p.managerId)?.name ?? (
                    <span className="text-subtle-foreground">No manager</span>
                  )}
                </Td>
                <Td>
                  <Badge tone={p.active ? "positive" : "muted"}>
                    {p.active ? "Active" : "Inactive"}
                  </Badge>
                </Td>
                <Td>
                  <button
                    type="button"
                    className="text-primary hover:underline"
                    onClick={() => {
                      setFilters({ view: "ownership", person: p.id });
                    }}
                  >
                    {
                      data.ownership.filter((c) => c.ownerPersonId === p.id)
                        .length
                    }{" "}
                    direct
                  </button>
                </Td>
                {canEdit && (
                  <Td align="right">
                    <RowActions
                      name={p.name}
                      onEdit={() => {
                        setError("");
                        setDraft({ kind: "person", value: { ...p } });
                      }}
                      url={`/api/workforce/${p.id}`}
                      body={{ kind: "person", revision: p.revision }}
                      onDeleted={() => void reload("Deleted")}
                    />
                  </Td>
                )}
              </Tr>
            ))}
            {!people.length && (
              <EmptyRow
                colSpan={canEdit ? 6 : 5}
                title="No matching people"
                description="Add personnel to assign accountability."
              />
            )}
          </tbody>
        </DataTable>
      ) : (
        <>
          <DataTable caption="Assigned capabilities">
            <thead>
              <tr>
                <Th className="w-[38%]">Capability</Th>
                <Th>Owner</Th>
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
                    {data.people.find((p) => p.id === c.ownerPersonId)
                      ?.name ?? (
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
                  title="No matching capabilities"
                  description="Assign people from capability details to build this worklist."
                />
              )}
            </tbody>
          </DataTable>
          <p className="text-meta text-muted-foreground">
            Assigned record counts describe accountability, not hours or
            staffing demand. Rollup counts each capability once across the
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
            Save personnel and position planning records. Login accounts are
            managed separately.
          </SheetDescription>
          {draft && (
            <form
              className="mt-5 space-y-4 text-dense [&_label]:font-medium [&_label>span]:font-normal"
              onSubmit={(e) => {
                e.preventDefault();
                void save();
              }}
            >
              {draft.kind === "person" ? (
                <>
                  <label className="block">
                    Name
                    <input
                      required
                      maxLength={150}
                      className="form-input mt-1"
                      value={draft.value.name}
                      onChange={(e) =>
                        setDraft({
                          ...draft,
                          value: { ...draft.value, name: e.target.value },
                        })
                      }
                    />
                  </label>
                  <label className="block">
                    Title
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
                  <label className="block">
                    Reports to
                    <select
                      className="form-input mt-1"
                      value={draft.value.managerId ?? ""}
                      onChange={(e) =>
                        setDraft({
                          ...draft,
                          value: {
                            ...draft.value,
                            managerId: e.target.value || null,
                          },
                        })
                      }
                    >
                      <option value="">No manager</option>
                      {data.people
                        .filter((p) => p.id !== draft.value.id)
                        .map((p) => (
                          <option key={p.id} value={p.id}>
                            {p.name}
                          </option>
                        ))}
                    </select>
                  </label>
                  <label className="flex gap-2">
                    <input
                      type="checkbox"
                      checked={draft.value.active}
                      onChange={(e) =>
                        setDraft({
                          ...draft,
                          value: { ...draft.value, active: e.target.checked },
                        })
                      }
                    />
                    Active
                  </label>
                </>
              ) : (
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
                    Pillar
                    <select
                      className="form-input mt-1"
                      value={draft.value.pillarId ?? ""}
                      onChange={(e) =>
                        setDraft({
                          ...draft,
                          value: {
                            ...draft.value,
                            pillarId: e.target.value || null,
                            teamId:
                              data.teams?.find(
                                (t) => t.id === draft.value.teamId,
                              )?.pillarId === e.target.value
                                ? draft.value.teamId
                                : null,
                          },
                        })
                      }
                    >
                      <option value="">
                        Enterprise leadership (cross-pillar)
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
                            pillarId: team
                              ? team.pillarId
                              : draft.value.pillarId,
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
                      min="1"
                      max="8784"
                      step="1"
                      placeholder={`Default ${data.defaultProductiveHours ?? 1500}`}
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
                      Paid hours minus holidays, leave, training and admin.
                      Leave blank to use the default.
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
                  <label className="block">
                    Fully burdened annual cost
                    <input
                      type="number"
                      min="0"
                      max="10000000000"
                      step="0.01"
                      className="form-input mt-1"
                      value={positionAnnualCost(draft.value) ?? ""}
                      readOnly={
                        draft.value.annualSalary != null ||
                        draft.value.benefitsRate != null
                      }
                      onChange={(e) =>
                        setDraft({
                          ...draft,
                          value: {
                            ...draft.value,
                            annualCost:
                              e.target.value === ""
                                ? null
                                : Number(e.target.value),
                          },
                        })
                      }
                    />
                  </label>
                  {(
                    [
                      {
                        key: "annualSalary",
                        label: "Annual salary per full-time position",
                        step: "0.01",
                        max: 10000000000,
                      },
                      {
                        key: "benefitsRate",
                        label:
                          "Incremental benefits / overhead rate (0.30 means 30%)",
                        step: "0.0001",
                        max: 3,
                      },
                    ] as const
                  ).map((field) => (
                    <label className="block" key={field.key}>
                      {field.label}
                      <input
                        className="form-input mt-1"
                        type="number"
                        min="0"
                        max={field.max}
                        step={field.step}
                        value={draft.value[field.key] ?? ""}
                        onChange={(e) =>
                          setDraft({
                            ...draft,
                            value: {
                              ...draft.value,
                              [field.key]:
                                e.target.value === ""
                                  ? null
                                  : Number(e.target.value),
                            },
                          })
                        }
                      />
                    </label>
                  ))}
                  <p className="text-meta text-muted-foreground">
                    When salary and benefits are entered, loaded annual cost is
                    salary × position FTE × (1 + benefits). Both are editable
                    planning assumptions; unknown inputs stay incomplete. Clear
                    both to use a separately sourced fully burdened amount.
                  </p>
                  <label className="block">
                    Currency
                    <input
                      required
                      pattern="[A-Z]{3}"
                      maxLength={3}
                      className="form-input mt-1"
                      value={draft.value.currency}
                      onChange={(e) =>
                        setDraft({
                          ...draft,
                          value: {
                            ...draft.value,
                            currency: e.target.value.toUpperCase(),
                          },
                        })
                      }
                    />
                  </label>
                </>
              )}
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
