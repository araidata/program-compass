"use client";
import { Fragment, useId, useState } from "react";
import {
  ArrowDown,
  ArrowUp,
  ArrowUpDown,
  ChevronDown,
  ChevronRight,
  Plus,
} from "lucide-react";
import { pillarColor } from "./pillar-color";
import { ScopedLink } from "@/components/scoped-link";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { RowActions } from "@/components/ui/row-actions";
import { DataTable, EmptyRow, Td, Th, Tr } from "@/components/ui/table";
import {
  positionDepartmentId,
  positionGroup,
} from "@/lib/domain/workforce-hierarchy";
import { positionStatusMeta, statusLabel } from "@/lib/domain/position-status";
import type { WorkforceData, PositionView } from "@/lib/domain/workforce";

export type PositionContext = {
  departmentId?: string | null;
  pillarId?: string | null;
  teamId?: string | null;
};
export type PositionGrouping = "team" | "pillar" | "none";
type SortKey = "title" | "department" | "pillar" | "team" | "status" | "fte";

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

export function PositionsView({
  data,
  showCompensation,
  positions,
  groupBy,
  canEdit,
  onEdit,
  onAdd,
  onDeleted,
}: {
  data: WorkforceData;
  showCompensation: boolean;
  positions: PositionView[];
  groupBy: PositionGrouping;
  canEdit: boolean;
  onEdit: (position: PositionView) => void;
  onAdd: (context: PositionContext) => void;
  onDeleted: () => void;
}) {
  const [collapsed, setCollapsed] = useState<Set<string>>(new Set());
  const prefix = useId();
  const [sort, setSort] = useState<{ key: SortKey; dir: 1 | -1 }>({
    key: "title",
    dir: 1,
  });
  const sortValue = (p: PositionView, key: SortKey): string | number =>
    key === "title"
      ? p.title
      : key === "fte"
        ? p.fte
        : key === "status"
          ? statusLabel(p.status)
          : key === "pillar"
            ? (data.pillars.find((x) => x.id === p.pillarId)?.name ?? "~")
            : key === "team"
              ? (data.teams?.find((t) => t.id === p.teamId)?.name ?? "~")
              : (data.departments?.find(
                  (d) => d.id === positionDepartmentId(data, p),
                )?.name ?? "~");
  const sorted = [...positions].sort((a, b) => {
    const x = sortValue(a, sort.key),
      y = sortValue(b, sort.key);
    const order =
      typeof x === "number" && typeof y === "number"
        ? x - y
        : String(x).localeCompare(String(y));
    return order * sort.dir || a.title.localeCompare(b.title);
  });
  const sortTh = (
    k: SortKey,
    children: string,
    className?: string,
    align?: "left" | "right",
  ) => {
    const active = sort.key === k;
    const Icon = !active ? ArrowUpDown : sort.dir > 0 ? ArrowUp : ArrowDown;
    return (
      <Th
        key={k}
        className={className}
        align={align}
        aria-sort={
          active ? (sort.dir > 0 ? "ascending" : "descending") : "none"
        }
      >
        <button
          type="button"
          className="inline-flex items-center gap-1 hover:text-foreground"
          onClick={() =>
            setSort({ key: k, dir: active ? (sort.dir > 0 ? -1 : 1) : 1 })
          }
        >
          {children}
          <Icon className="size-3" aria-hidden="true" />
        </button>
      </Th>
    );
  };
  const groups = new Map<
    string,
    {
      id: string;
      label: string;
      pillar: string;
      context: PositionContext;
      positions: PositionView[];
    }
  >();
  for (const position of sorted) {
    const group = positionGroup(data, position, groupBy);
    const id = group.id;
    if (!groups.has(id)) groups.set(id, { ...group, positions: [] });
    groups.get(id)!.positions.push(position);
  }
  const ordered = [...groups.values()].sort(
    (a, b) =>
      (a.pillar || a.label).localeCompare(b.pillar || b.label) ||
      a.label.localeCompare(b.label),
  );
  const columns = (canEdit ? 8 : 7) + (showCompensation ? 2 : 0);
  return (
    <div className="space-y-3">
      {groupBy !== "none" && ordered.length > 0 && (
        <div className="print-hidden flex justify-end gap-2">
          <Button
            variant="ghost"
            size="sm"
            onClick={() => setCollapsed(new Set())}
          >
            Expand all
          </Button>
          <Button
            variant="ghost"
            size="sm"
            onClick={() => setCollapsed(new Set(ordered.map((g) => g.id)))}
          >
            Collapse all
          </Button>
        </div>
      )}
      <DataTable caption="Positions">
        <thead>
          <tr>
            {sortTh("title", "Position", "w-[30%]")}
            {sortTh("department", "Department")}
            {sortTh("pillar", "Pillar")}
            {sortTh("team", "Team")}
            {sortTh("status", "Status")}
            <Th>Planning detail</Th>
            {sortTh("fte", "FTE", undefined, "right")}
            {showCompensation && (
              <>
                <Th>Job grade</Th>
                <Th align="right">Fully Burdened Employee Cost</Th>
              </>
            )}
            {canEdit && (
              <Th className="w-16" align="right">
                <span className="sr-only">Actions</span>
              </Th>
            )}
          </tr>
        </thead>

        {ordered.map((group, index) => (
          <Fragment key={group.id}>
            {groupBy !== "none" && (
              <tbody>
                <tr className="bg-muted/40">
                  <td
                    colSpan={columns}
                    className="border-b border-l-4 px-4 py-2"
                    style={{
                      borderLeftColor: pillarColor(
                        data.pillars,
                        group.positions[0]?.pillarId ?? null,
                      ),
                    }}
                  >
                    <div className="flex items-center justify-between gap-4">
                      <button
                        type="button"
                        aria-expanded={!collapsed.has(group.id)}
                        aria-label={`${collapsed.has(group.id) ? "Expand" : "Collapse"} ${group.label}`}
                        aria-controls={`${prefix}-${index}`}
                        onClick={() =>
                          setCollapsed((current) => {
                            const next = new Set(current);
                            if (next.has(group.id)) next.delete(group.id);
                            else next.add(group.id);
                            return next;
                          })
                        }
                        className="flex min-w-0 items-center gap-2 text-left text-dense font-medium text-foreground hover:text-primary focus-visible:outline-2 focus-visible:outline-ring"
                      >
                        {collapsed.has(group.id) ? (
                          <ChevronRight
                            aria-hidden="true"
                            className="size-4 shrink-0"
                          />
                        ) : (
                          <ChevronDown
                            aria-hidden="true"
                            className="size-4 shrink-0"
                          />
                        )}
                        <span>
                          {group.label}
                          {group.pillar && (
                            <span className="ml-2 font-normal text-muted-foreground">
                              {group.pillar}
                            </span>
                          )}
                        </span>
                        <span className="shrink-0 text-meta font-normal text-muted-foreground">
                          {group.positions.length}{" "}
                          {group.positions.length === 1
                            ? "position"
                            : "positions"}{" "}
                          ·{" "}
                          {group.positions
                            .reduce((sum, p) => sum + p.fte, 0)
                            .toFixed(2)}{" "}
                          FTE
                        </span>
                      </button>
                      {canEdit && (
                        <Button
                          variant="ghost"
                          size="sm"
                          className="print-hidden shrink-0"
                          aria-label={`Add position to ${group.label}`}
                          onClick={() => onAdd(group.context)}
                        >
                          <Plus aria-hidden="true" />
                          Add position
                        </Button>
                      )}
                    </div>
                  </td>
                </tr>
              </tbody>
            )}
            <tbody
              id={`${prefix}-${index}`}
              className={
                groupBy !== "none" && collapsed.has(group.id)
                  ? "hidden print:table-row-group"
                  : undefined
              }
            >
              {group.positions.map((p) => (
                <Tr key={p.id}>
                  <Td>
                    <button
                      type="button"
                      className="text-left font-medium text-foreground hover:text-primary hover:underline disabled:no-underline disabled:hover:text-foreground"
                      onClick={() => onEdit(p)}
                    >
                      {p.title}
                    </button>
                    {[
                      ...(data.departments ?? []).map((d) => ({
                        ...d,
                        role: "Department lead",
                      })),
                      ...data.pillars.map((pillar) => ({
                        ...pillar,
                        role: "Pillar lead",
                      })),
                      ...(data.teams ?? []).map((team) => ({
                        ...team,
                        role: "Team lead",
                      })),
                    ]
                      .filter((unit) => unit.leadPositionId === p.id)
                      .map((unit) => (
                        <p
                          key={`${unit.role}:${unit.id}`}
                          className="mt-0.5 text-meta text-muted-foreground"
                        >
                          {unit.role} · {unit.name}
                        </p>
                      ))}
                    {p.managerPositionId && (
                      <p className="mt-0.5 text-meta text-muted-foreground">
                        Reports to{" "}
                        {data.positions.find(
                          (x) => x.id === p.managerPositionId,
                        )?.title ?? "unassigned position"}
                      </p>
                    )}
                    <ScopedLink
                      className="mt-0.5 block text-meta text-primary hover:underline"
                      href="/roadmap/capacity"
                    >
                      Review team staffing requirements
                    </ScopedLink>
                  </Td>
                  <Td className="text-muted-foreground">
                    {data.departments?.find(
                      (d) => d.id === positionDepartmentId(data, p),
                    )?.name ?? "—"}
                  </Td>
                  <Td className="text-muted-foreground">
                    {data.pillars.find((x) => x.id === p.pillarId)?.name ??
                      (p.departmentId
                        ? "Department level"
                        : "Enterprise leadership")}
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
                  {showCompensation && (
                    <>
                      <Td>{p.jobGradeCode ?? "Ungraded"}</Td>
                      <Td align="right" className="whitespace-nowrap">
                        {p.annualCost == null ? (
                          <span className="text-subtle-foreground">
                            Unknown
                          </span>
                        ) : (
                          `${p.annualCost.toLocaleString("en-US")} ${p.currency}`
                        )}
                      </Td>
                    </>
                  )}
                  {canEdit && (
                    <Td align="right">
                      <RowActions
                        name={p.title}
                        onEdit={() => onEdit(p)}
                        url={`/api/workforce/${p.id}`}
                        body={{ kind: "position", revision: p.revision }}
                        onDeleted={onDeleted}
                      />
                    </Td>
                  )}
                </Tr>
              ))}
            </tbody>
          </Fragment>
        ))}
        {!positions.length && (
          <tbody>
            <EmptyRow
              colSpan={columns}
              title="No matching positions"
              description="Adjust or clear the filters, or add a position for this pillar and team."
            />
          </tbody>
        )}
      </DataTable>
    </div>
  );
}
