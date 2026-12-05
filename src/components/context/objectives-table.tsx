"use client";
import { Fragment, useState } from "react";
import Link from "next/link";
import { ChevronDown, ChevronRight } from "lucide-react";
import { useMethods } from "@/components/planning/method-provider";
import { ScopedLink } from "@/components/scoped-link";
import { Badge, type Tone } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { RowActions } from "@/components/ui/row-actions";
import { DataTable, EmptyRow, Td, Th, Tr } from "@/components/ui/table";
import { useScope } from "@/components/use-scope";
import { withScope } from "@/lib/pillars";
import { cn } from "@/lib/utils";
import {
  objectiveCapabilities,
  type Objective,
  type Threat,
} from "@/lib/domain/context";
import type { CapabilityView } from "@/lib/domain/capabilities";
import {
  projectedLevel,
  type PlanningData,
  type PlanningRow,
} from "@/lib/domain/planning";
import { humanize, stateTone } from "@/lib/presentation/labels";

type Readiness = {
  state: string;
  minimum: number | null;
  mean: number | null;
  missing: number;
  total: number;
};

/** Hours of an initiative: the sum of its team estimates, otherwise the summary estimate. */
export function initiativeHours(r: PlanningRow) {
  if (r.teamEfforts?.length)
    return r.teamEfforts.reduce((s, e) => s + e.hours, 0);
  return typeof r.values.effortHours === "number" ? r.values.effortHours : null;
}
/** Open initiatives linked to the objective, raising one of its capabilities or addressing one of its deficiencies. */
export function closingInitiatives(
  planning: PlanningData | null,
  objectiveId: string,
  capabilityIds: string[],
  deficiencyIds: string[] = [],
) {
  return (planning?.rows ?? []).filter(
    (r) =>
      r.kind === "initiative" &&
      !["cancelled", "completed"].includes(String(r.values.status)) &&
      ((r.values.objectiveIds as string[] | undefined)?.includes(objectiveId) ||
        (r.values.issueIds as string[] | undefined)?.some((id) =>
          deficiencyIds.includes(id),
        ) ||
        r.uplifts?.some(
          (u) => capabilityIds.includes(u.capabilityId) && u.uplift > 0,
        )),
  );
}
/** Unresolved deficiencies in the objective's capabilities, plus any it explicitly addresses. */
export function objectiveDeficiencies(
  planning: PlanningData | null,
  objective: Objective,
  capabilityIds: string[],
) {
  return (planning?.rows ?? []).filter(
    (r) =>
      r.kind === "issue" &&
      (objective.deficiencyIds?.includes(r.id) ||
        (!["resolved", "deferred"].includes(String(r.values.status)) &&
          (r.values.capabilityIds as string[]).some((id) =>
            capabilityIds.includes(id),
          ))),
  );
}
/** A deficiency is addressed once an objective or an initiative takes it on. */
export const deficiencyAddressed = (r: PlanningRow) =>
  ((r.values.objectiveIds as string[] | undefined)?.length ?? 0) > 0 ||
  ((r.values.initiativeIds as string[] | undefined)?.length ?? 0) > 0;
const fmt = (n: number) => Math.round(n).toLocaleString("en-US");

/**
 * Business objectives as one sortable-by-priority table. Each row answers: how far
 * are the capabilities this objective needs from target, what work is planned to
 * close that gap, how many hours it takes, and which teams carry it.
 */
export function ObjectivesTable({
  objectives,
  threats,
  positions,
  capabilities,
  planning,
  canEdit,
  ready,
  readinessTone,
  onEdit,
  onDeleted,
}: {
  objectives: Objective[];
  threats: Threat[];
  positions: { id: string; title: string }[];
  capabilities: CapabilityView[];
  planning: PlanningData | null;
  canEdit: boolean;
  ready: (ids: string[], items: CapabilityView[]) => Readiness;
  readinessTone: (state: string) => Tone;
  onEdit: (o: Objective) => void;
  onDeleted: () => void;
}) {
  const methods = useMethods();
  const [open, setOpen] = useState<Set<string>>(new Set());
  const teamName = (id: string) =>
    planning?.options.teams?.find((t) => t.id === id)?.label ?? "Team";
  const rows = objectives
    .map((o) => {
      const ids = objectiveCapabilities(o, threats);
      const caps = capabilities.filter(
        (c) => ids.includes(c.id) && c.applicable,
      );
      const lagging = caps.filter(
        (c) =>
          c.currentLevel !== null &&
          c.targetLevel !== null &&
          c.currentLevel < c.targetLevel,
      );
      const projected = lagging.map((c) => ({
        c,
        level: planning
          ? projectedLevel(
              c.currentLevel,
              planning.rows,
              c.id,
              "9999-12-31",
              methods.values,
            )
          : null,
      }));
      const deficiencies = objectiveDeficiencies(planning, o, ids);
      const initiatives = closingInitiatives(
        planning,
        o.id,
        ids,
        deficiencies.map((d) => d.id),
      );
      const hours = initiatives.reduce(
        (s, r) => s + (initiativeHours(r) ?? 0),
        0,
      );
      const teams = [
        ...new Set(
          initiatives.flatMap((r) =>
            (r.teamEfforts ?? []).map((e) => e.teamId),
          ),
        ),
      ];
      return {
        o,
        ids,
        caps,
        lagging,
        projected,
        reached: projected.filter(
          (p) => p.level !== null && p.level >= (p.c.targetLevel ?? 0),
        ).length,
        initiatives,
        deficiencies,
        hours,
        unestimated: initiatives.filter((r) => initiativeHours(r) === null)
          .length,
        teams,
        r: ready(ids, capabilities),
      };
    })
    .sort(
      (a, b) =>
        b.o.priority - a.o.priority || a.o.title.localeCompare(b.o.title),
    );

  function toggle(id: string) {
    setOpen((s) => {
      const next = new Set(s);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }
  return (
    <DataTable caption="Business objectives">
      <thead>
        <tr>
          <Th className="w-12" align="center">
            Priority
          </Th>
          <Th className="min-w-48">Objective</Th>
          <Th>Owner</Th>
          <Th>Readiness</Th>
          <Th>Capability gap</Th>
          <Th>Planned work</Th>
          <Th className="min-w-24">Teams</Th>
          {canEdit && (
            <Th className="w-16" align="right">
              <span className="sr-only">Actions</span>
            </Th>
          )}
        </tr>
      </thead>
      <tbody>
        {rows.map((row) => {
          const expanded = open.has(row.o.id);
          const Chevron = expanded ? ChevronDown : ChevronRight;
          return (
            <Fragment key={row.o.id}>
              <Tr selected={expanded}>
                <Td align="center" className="font-semibold tabular">
                  {row.o.priority}
                </Td>
                <Td>
                  <div className="flex items-start gap-1.5">
                    <button
                      type="button"
                      aria-expanded={expanded}
                      aria-controls={`objective-${row.o.id}`}
                      onClick={() => toggle(row.o.id)}
                      className="mt-0.5 shrink-0 rounded-sm text-muted-foreground hover:text-foreground"
                      aria-label={`${expanded ? "Hide" : "Show"} details for ${row.o.title}`}
                    >
                      <Chevron className="size-4" aria-hidden="true" />
                    </button>
                    <div className="min-w-0">
                      <button
                        type="button"
                        onClick={() => toggle(row.o.id)}
                        className="text-left font-medium text-foreground hover:text-primary hover:underline"
                      >
                        {row.o.title}
                      </button>
                      {!row.o.active && (
                        <Badge tone="muted" className="ml-2">
                          Inactive
                        </Badge>
                      )}
                    </div>
                  </div>
                </Td>
                <Td className="whitespace-nowrap text-muted-foreground">
                  {positions.find((p) => p.id === row.o.ownerId)?.title ?? (
                    <span className="text-subtle-foreground">Unassigned</span>
                  )}
                </Td>
                <Td className="whitespace-nowrap">
                  <Badge tone={readinessTone(row.r.state)}>{row.r.state}</Badge>
                </Td>
                <Td className="min-w-32 text-dense">
                  {row.lagging.length ? (
                    <>
                      <span className="whitespace-nowrap text-caution tabular">
                        {row.lagging.length} of {row.caps.length} below target
                      </span>
                      <span
                        className={cn(
                          "block text-meta tabular",
                          row.reached < row.lagging.length
                            ? "text-caution"
                            : "text-muted-foreground",
                        )}
                      >
                        {row.reached} reach target with planned work
                      </span>
                    </>
                  ) : (
                    <span className="text-muted-foreground">
                      {row.caps.length ? "All at target" : "No capabilities"}
                    </span>
                  )}
                  {row.deficiencies.length > 0 && (
                    <span
                      className={cn(
                        "block text-meta tabular",
                        row.deficiencies.some((d) => !deficiencyAddressed(d))
                          ? "text-caution"
                          : "text-muted-foreground",
                      )}
                    >
                      {row.deficiencies.length}{" "}
                      {row.deficiencies.length === 1
                        ? "deficiency"
                        : "deficiencies"}{" "}
                      · {row.deficiencies.filter(deficiencyAddressed).length}{" "}
                      addressed
                    </span>
                  )}
                </Td>
                <Td className="min-w-32 text-dense">
                  {row.initiatives.length ? (
                    <>
                      <span className="whitespace-nowrap tabular">
                        {row.initiatives.length} initiative
                        {row.initiatives.length === 1 ? "" : "s"} ·{" "}
                        {fmt(row.hours)} h
                      </span>
                      {row.unestimated > 0 && (
                        <span className="block text-meta text-caution">
                          {row.unestimated} without an estimate
                        </span>
                      )}
                    </>
                  ) : (
                    <span
                      className={cn(
                        row.lagging.length
                          ? "font-medium text-critical"
                          : "text-subtle-foreground",
                      )}
                    >
                      None planned
                    </span>
                  )}
                </Td>
                <Td className="text-dense">
                  {row.teams.length ? (
                    <ul className="space-y-0.5">
                      {row.teams.map((id) => (
                        <li key={id}>{teamName(id)}</li>
                      ))}
                    </ul>
                  ) : row.initiatives.length ? (
                    <span className="text-caution">No team assigned</span>
                  ) : (
                    <span className="text-subtle-foreground">—</span>
                  )}
                </Td>
                {canEdit && (
                  <Td align="right">
                    <RowActions
                      name={row.o.title}
                      onEdit={() => onEdit(row.o)}
                      url={`/api/context/${row.o.id}`}
                      body={{ kind: "objective", revision: row.o.revision }}
                      warning="Linked capabilities, improvements and deficiencies stay."
                      onDeleted={onDeleted}
                    />
                  </Td>
                )}
              </Tr>
              {expanded && (
                <tr id={`objective-${row.o.id}`}>
                  <td
                    colSpan={canEdit ? 8 : 7}
                    className="border-b bg-muted/30 px-4 py-4 pl-12"
                  >
                    <ObjectiveDetail
                      row={row}
                      threats={threats}
                      capabilities={capabilities}
                      canEdit={canEdit}
                      onEdit={() => onEdit(row.o)}
                      teamName={teamName}
                      initiativeTitle={(id) =>
                        String(
                          planning?.rows.find((r) => r.id === id)?.values
                            .title ?? "",
                        )
                      }
                    />
                  </td>
                </tr>
              )}
            </Fragment>
          );
        })}
        {!rows.length && (
          <EmptyRow
            colSpan={canEdit ? 8 : 7}
            title="No objectives to show"
            description="Add a business objective and the capabilities it needs to set investment priorities."
          />
        )}
      </tbody>
    </DataTable>
  );
}

function ObjectiveDetail({
  row,
  threats,
  capabilities,
  canEdit,
  onEdit,
  teamName,
  initiativeTitle,
}: {
  row: {
    o: Objective;
    ids: string[];
    caps: CapabilityView[];
    projected: { c: CapabilityView; level: number | null }[];
    initiatives: PlanningRow[];
    deficiencies: PlanningRow[];
    r: Readiness;
  };
  threats: Threat[];
  capabilities: CapabilityView[];
  canEdit: boolean;
  onEdit: () => void;
  teamName: (id: string) => string;
  initiativeTitle: (id: string) => string;
}) {
  const scope = useScope();
  const linkedThreats = threats.filter(
    (t) => t.active && t.objectiveIds.includes(row.o.id),
  );
  const source = (id: string) => {
    if (row.o.capabilityIds.includes(id)) return "Needed by this objective";
    const names = linkedThreats
      .filter((t) => t.capabilityIds.includes(id))
      .map((t) => t.title);
    return names.length ? `Defends against ${names.join(", ")}` : "";
  };
  const capName = (id: string) =>
    capabilities.find((c) => c.id === id)?.name ?? "Capability";
  const shown = capabilities.filter((c) => row.ids.includes(c.id));
  return (
    <div className="space-y-5 text-dense">
      <div className="flex items-start justify-between gap-6">
        <p className="max-w-[90ch] whitespace-pre-wrap text-muted-foreground">
          {row.o.rationale || "No rationale recorded."}
        </p>
        {canEdit && (
          <Button variant="outline" size="sm" onClick={onEdit}>
            Edit objective
          </Button>
        )}
      </div>

      <table className="w-full">
        <caption className="mb-1 text-left text-meta font-medium text-muted-foreground">
          Capabilities this objective depends on
        </caption>
        <thead className="text-meta text-muted-foreground">
          <tr>
            <th className="py-1 text-left font-medium">Capability</th>
            <th className="py-1 text-right font-medium">Current</th>
            <th className="py-1 text-right font-medium">Target</th>
            <th className="py-1 text-right font-medium">After planned work</th>
            <th className="py-1 pl-6 text-left font-medium">Why it counts</th>
            <th className="py-1 text-left font-medium">
              <span className="sr-only">Links</span>
            </th>
          </tr>
        </thead>
        <tbody>
          {shown.map((c) => {
            const behind =
              c.currentLevel !== null &&
              c.targetLevel !== null &&
              c.currentLevel < c.targetLevel;
            const p = row.projected.find((x) => x.c.id === c.id);
            return (
              <tr key={c.id} className="border-t border-hairline">
                <td className="py-1.5">
                  <Link
                    className="hover:text-primary hover:underline"
                    href={withScope(`/capabilities?topic=${c.id}`, scope)}
                  >
                    {c.name}
                  </Link>
                  {!c.applicable && (
                    <span className="ml-2 text-meta text-subtle-foreground">
                      Not applicable
                    </span>
                  )}
                </td>
                <td
                  className={cn(
                    "py-1.5 text-right tabular",
                    behind && "text-caution font-medium",
                  )}
                >
                  {c.currentLevel ?? "Not assessed"}
                </td>
                <td className="py-1.5 text-right tabular">
                  {c.targetLevel ?? "—"}
                </td>
                <td className="py-1.5 text-right tabular">
                  {!behind
                    ? "—"
                    : p?.level === null || p?.level === undefined
                      ? "Unknown"
                      : p.level}
                </td>
                <td className="py-1.5 pl-6 text-muted-foreground">
                  {source(c.id)}
                </td>
                <td className="py-1.5 text-right whitespace-nowrap">
                  <ScopedLink
                    href={`/capabilities/planning?view=issue&capability=${c.id}`}
                    className="text-meta text-primary hover:underline"
                  >
                    Deficiencies
                  </ScopedLink>
                </td>
              </tr>
            );
          })}
          {!shown.length && (
            <tr>
              <td colSpan={6} className="py-2 text-muted-foreground">
                No capabilities linked. Edit the objective to choose the
                capabilities it needs.
              </td>
            </tr>
          )}
        </tbody>
      </table>

      <table className="w-full">
        <caption className="mb-1 text-left text-meta font-medium text-muted-foreground">
          Capability deficiencies
        </caption>
        <thead className="text-meta text-muted-foreground">
          <tr>
            <th className="py-1 text-left font-medium">Deficiency</th>
            <th className="py-1 text-left font-medium">Capability</th>
            <th className="py-1 text-left font-medium">Status</th>
            <th className="py-1 text-left font-medium">Addressed by</th>
          </tr>
        </thead>
        <tbody>
          {row.deficiencies.map((d) => {
            const byObjective = row.o.deficiencyIds?.includes(d.id);
            const work = (d.values.initiativeIds as string[])
              .map((id) => initiativeTitle(id))
              .filter(Boolean);
            return (
              <tr key={d.id} className="border-t border-hairline align-top">
                <td className="py-1.5 font-medium">{String(d.values.title)}</td>
                <td className="py-1.5 text-muted-foreground">
                  {(d.values.capabilityIds as string[])
                    .map(capName)
                    .join(", ") || "—"}
                </td>
                <td className="py-1.5 whitespace-nowrap">
                  <Badge tone={stateTone(d.values.status)}>
                    {humanize(d.values.status)}
                  </Badge>
                </td>
                <td className="py-1.5">
                  {byObjective || work.length ? (
                    <ul>
                      {byObjective && <li>This objective</li>}
                      {work.map((t) => (
                        <li key={t}>{t}</li>
                      ))}
                    </ul>
                  ) : (
                    <span className="text-caution">Not yet addressed</span>
                  )}
                </td>
              </tr>
            );
          })}
          {!row.deficiencies.length && (
            <tr>
              <td colSpan={4} className="py-2 text-muted-foreground">
                No open deficiencies recorded for these capabilities. Record
                them on the capability&apos;s detail panel.
              </td>
            </tr>
          )}
        </tbody>
      </table>

      <table className="w-full">
        <caption className="mb-1 text-left text-meta font-medium text-muted-foreground">
          Work planned to close the gap
        </caption>
        <thead className="text-meta text-muted-foreground">
          <tr>
            <th className="py-1 text-left font-medium">Improvement</th>
            <th className="py-1 text-left font-medium">Status</th>
            <th className="py-1 text-left font-medium">Completes</th>
            <th className="py-1 text-left font-medium">Raises</th>
            <th className="py-1 text-left font-medium">Team effort</th>
            <th className="py-1 text-right font-medium">Total h</th>
          </tr>
        </thead>
        <tbody>
          {row.initiatives.map((r) => {
            const uplifts = (r.uplifts ?? []).filter(
              (u) => row.ids.includes(u.capabilityId) && u.uplift > 0,
            );
            const hours = initiativeHours(r);
            return (
              <tr key={r.id} className="border-t border-hairline align-top">
                <td className="py-1.5">
                  <ScopedLink
                    href={`/roadmap?view=initiative&search=${encodeURIComponent(String(r.values.title))}`}
                    className="font-medium hover:text-primary hover:underline"
                  >
                    {String(r.values.title)}
                  </ScopedLink>
                </td>
                <td className="py-1.5 whitespace-nowrap">
                  <Badge tone={stateTone(r.values.status)}>
                    {humanize(r.values.status)}
                  </Badge>{" "}
                  <span className="text-meta text-muted-foreground">
                    {humanize(r.values.investmentState)}
                  </span>
                </td>
                <td className="py-1.5 whitespace-nowrap text-muted-foreground">
                  {typeof r.values.endDate === "string"
                    ? r.values.endDate
                    : "No date"}
                </td>
                <td className="py-1.5">
                  {uplifts.length ? (
                    <ul>
                      {uplifts.map((u) => (
                        <li key={u.capabilityId}>
                          {capName(u.capabilityId)}{" "}
                          <span className="text-meta text-muted-foreground">
                            +{u.uplift}
                          </span>
                        </li>
                      ))}
                    </ul>
                  ) : (
                    <span className="text-subtle-foreground">
                      No uplift recorded
                    </span>
                  )}
                </td>
                <td className="py-1.5">
                  {r.teamEfforts?.length ? (
                    <ul>
                      {r.teamEfforts.map((e) => (
                        <li key={e.teamId}>
                          {teamName(e.teamId)}{" "}
                          <span className="text-meta text-muted-foreground tabular">
                            {fmt(e.hours)} h
                          </span>
                        </li>
                      ))}
                    </ul>
                  ) : (
                    <span className="text-caution">No team assigned</span>
                  )}
                </td>
                <td className="py-1.5 text-right tabular">
                  {hours === null ? (
                    <span className="text-caution">Not estimated</span>
                  ) : (
                    fmt(hours)
                  )}
                </td>
              </tr>
            );
          })}
          {!row.initiatives.length && (
            <tr>
              <td colSpan={6} className="py-2 text-muted-foreground">
                No initiative addresses these capabilities yet.{" "}
                <Link
                  href={withScope("/roadmap", scope)}
                  className="text-primary hover:underline"
                >
                  Plan one on the Roadmap
                </Link>
                .
              </td>
            </tr>
          )}
        </tbody>
      </table>

      <div>
        <p className="mb-1 text-meta font-medium text-muted-foreground">
          Business threats affecting this objective
        </p>
        {linkedThreats.length ? (
          <ul className="space-y-0.5">
            {linkedThreats.map((t) => (
              <li key={t.id}>
                {t.title}
                {t.likelihood && t.impact ? (
                  <span className="ml-2 text-meta text-muted-foreground">
                    Likelihood {t.likelihood}/5 · impact {t.impact}/5
                  </span>
                ) : null}
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-subtle-foreground">None linked.</p>
        )}
      </div>
    </div>
  );
}
