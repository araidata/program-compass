"use client";

import { initiativeInScope } from "@/lib/domain/context";
import { Fragment, useState } from "react";
import { ChevronDown, ChevronRight } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import {
  DataTable,
  EmptyRow,
  RowHeader,
  Td,
  Th,
  Tr,
} from "@/components/ui/table";
import { FilterSelect, SearchField, Toolbar } from "@/components/ui/toolbar";
import { ScopedLink } from "@/components/scoped-link";
import {
  costLines,
  resourceIdentity,
  type FinanceData,
  type Scenario,
} from "@/lib/domain/finance";
import {
  improvementLabor,
  improvementStage,
  priorityLabels,
  stageLabels,
} from "@/lib/domain/improvements";
import { useScope } from "@/components/use-scope";
import type { PlanRequirement } from "@/lib/domain/plan-requirements";
import type { PlanningData } from "@/lib/domain/planning";
import type { WorkforceData } from "@/lib/domain/workforce";
import { formatMoney } from "@/lib/domain/report-presentation";
import { humanize } from "@/lib/presentation/labels";

export type InvestmentResource = {
  id: string;
  key: string;
  title: string;
  detail: string;
  drivers: string | null;
};
export type InvestmentMember = {
  included: boolean;
  startDate: string;
  endDate: string;
  deferral: string;
};

/**
 * Improvements are the only decision. Each improvement brings the technology, new
 * positions and prerequisite work it records; commitments are counted automatically.
 */
export function InvestmentChooser({
  resources,
  members,
  requirements,
  onChange,
  onMany,
  data,
  planning,
  workforce,
  scenario,
  deferred = {},
  onDefer,
  priority = {},
  inheritedPriority = {},
  onPriority,
  delivery = {},
  readOnly = false,
  frozenLines,
}: {
  deferred?: Record<string, boolean>;
  /** Scenario priority (1–5, 5 highest); absent means the inherited default. */
  priority?: Record<string, number | null>;
  /** Default from the improvement or its objectives. */
  inheritedPriority?: Record<string, number | null>;
  onPriority?: (initiativeId: string, value: number | null) => void;
  /** Calculated finish and the first reason it is late or unscheduled. */
  delivery?: Record<
    string,
    {
      end: string | null;
      internalEnd?: string | null;
      late: boolean;
      reason: string | null;
    }
  >;
  onDefer?: (initiativeId: string, value: boolean) => void;
  resources: InvestmentResource[];
  members: Record<string, InvestmentMember>;
  requirements: PlanRequirement[];
  onChange: (key: string, patch: Partial<InvestmentMember>) => void;
  onMany?: (keys: string[], patch: Partial<InvestmentMember>) => void;
  data: FinanceData;
  planning: PlanningData;
  workforce: WorkforceData;
  scenario: Scenario;
  readOnly?: boolean;
  frozenLines?: ReturnType<typeof costLines>;
}) {
  const [query, setQuery] = useState("");
  const [selection, setSelection] = useState("");
  const [status, setStatus] = useState("");
  const [expanded, setExpanded] = useState<string | null>(null);
  const lines =
    frozenLines ??
    costLines(data, planning, workforce, {
      ...scenario,
      baselineAnnualCost: null,
    });
  const prerequisite = (id: string) =>
    requirements.find((r) => r.kind === "improvement" && r.id === id);
  const chosen = (key: string) => members[key]?.included ?? false;
  const included = (r: InvestmentResource) =>
    chosen(r.key) || !!prerequisite(r.id);
  // Pillar scope filters the list; plan totals stay enterprise-wide.
  const scope = useScope();
  const inScope = (id: string) => {
    if (!scope) return true;
    const row = planning.rows.find(
      (p) => p.id === id && p.kind === "initiative",
    );
    return !!row && initiativeInScope(row, planning, scope.id);
  };
  const matches = resources.filter(
    (r) =>
      inScope(r.id) &&
      (!status || r.detail === status) &&
      `${r.title} ${r.detail} ${r.drivers ?? ""}`
        .toLowerCase()
        .includes(query.toLowerCase()) &&
      (!selection || included(r) === (selection === "included")),
  );
  const counted = requirements.filter((r) => r.kind !== "improvement");
  const rowFor = (id: string) => planning.rows.find((p) => p.id === id);
  const positionFor = (id: string) =>
    workforce.positions.find((p) => p.id === id);
  const counts = (id: string) => counted.some((r) => r.id === id);

  /** What an improvement brings with it, in plain words. */
  function needs(id: string) {
    const v = rowFor(id)?.values ?? {};
    const list = (key: string) =>
      Array.isArray(v[key]) ? (v[key] as string[]) : [];
    const labor = (rowFor(id)?.teamEfforts ?? []).flatMap((e) =>
      e.positionId ? [e.positionId] : [],
    );
    const items: string[] = [];
    for (const tid of list("technologyIds")) {
      const t = rowFor(tid);
      if (!t) continue;
      const name = String(t.values.title);
      items.push(
        t.values.state === "existing"
          ? `Uses ${name}`
          : t.values.state === "retired"
            ? `${name} is retired`
            : counts(tid)
              ? `Adds ${name}`
              : `Adds ${name} or an alternative`,
      );
    }
    for (const pid of new Set([...list("positionIds"), ...labor])) {
      const p = positionFor(pid);
      if (!p) continue;
      items.push(
        p.status === "filled"
          ? `${p.title} (current staff)`
          : p.status === "vacant" || p.status === "approved_future"
            ? `${p.title} (${p.anticipatedFillDate ? `fill ${p.anticipatedFillDate}` : "vacant, no fill date"})`
            : `New position: ${p.title}`,
      );
    }
    for (const did of list("dependencyIds")) {
      const d = rowFor(did);
      if (d && d.values.status !== "completed")
        items.push(`After ${String(d.values.title)}`);
    }
    return items;
  }

  const selectedCount = resources.filter(included).length;
  return (
    <div className="space-y-4">
      <div className="flex items-start justify-between gap-6 border-b border-hairline pb-4">
        <div className="max-w-3xl space-y-1">
          <h3 className="text-section font-semibold">Choose initiatives</h3>
          <p className="text-dense text-muted-foreground">
            Current staff, existing technology and renewals are counted
            automatically. Each initiative brings the technology, new positions
            and prerequisite work recorded on it.
          </p>
        </div>
        <div className="shrink-0 text-right">
          <strong className="text-metric tabular">{selectedCount}</strong>
          <p className="text-meta text-muted-foreground">
            of {resources.length} in this plan
          </p>
        </div>
      </div>
      <Toolbar
        actions={
          <ScopedLink
            href="/roadmap"
            className="text-dense text-link underline"
          >
            Manage initiatives
          </ScopedLink>
        }
      >
        <SearchField
          label="Search initiatives"
          value={query}
          onChange={setQuery}
          className="w-52"
        />
        <FilterSelect
          label="Initiative selection"
          value={selection}
          onChange={setSelection}
        >
          <option value="">All initiatives</option>
          <option value="included">In this plan</option>
          <option value="excluded">Not in this plan</option>
        </FilterSelect>
        <FilterSelect
          label="Initiative status"
          value={status}
          onChange={setStatus}
        >
          <option value="">All statuses</option>
          {[...new Set(resources.map((r) => r.detail))].map((s) => (
            <option key={s} value={s}>
              {humanize(s)}
            </option>
          ))}
        </FilterSelect>
        <span className="text-meta text-muted-foreground">
          {matches.length} items
        </span>
        {onMany && (
          <>
            <Button
              variant="outline"
              size="sm"
              onClick={() =>
                onMany(
                  matches.map((r) => r.key),
                  { included: true },
                )
              }
            >
              Add all matching
            </Button>
            <Button
              variant="outline"
              size="sm"
              onClick={() =>
                onMany(
                  matches.map((r) => r.key),
                  { included: false },
                )
              }
            >
              Remove all matching
            </Button>
          </>
        )}
      </Toolbar>
      <DataTable
        caption="Initiatives"
        minWidth={640}
        tableClassName="table-fixed"
        className="max-h-[56vh] overflow-auto overscroll-contain [&_thead_th]:sticky [&_thead_th]:top-0 [&_thead_th]:z-10"
      >
        <thead>
          <tr>
            <Th className="w-12">
              <span className="sr-only">In this plan</span>
            </Th>
            <Th className="w-[36%]">Initiative and what it needs</Th>
            <Th className="w-36">Priority</Th>
            <Th className="w-[20%]">Own costs</Th>
            <Th>Effort and delivery</Th>
            <Th className="w-24">
              <span className="sr-only">Details</span>
            </Th>
          </tr>
        </thead>
        <tbody>
          {!matches.length && (
            <EmptyRow
              colSpan={6}
              title="No matching initiatives"
              description="Change the search or filters, or add an initiative on the Roadmap."
            />
          )}
          {matches.map((r) => {
            const row = rowFor(r.id);
            const costs = lines.filter((l) => resourceIdentity(l) === r.key);
            const labor = row
              ? improvementLabor({
                  teamId:
                    typeof row.values.teamId === "string"
                      ? row.values.teamId
                      : null,
                  effortHours:
                    typeof row.values.effortHours === "number"
                      ? row.values.effortHours
                      : null,
                  teamEfforts: row.teamEfforts,
                })
              : null;
            const team = workforce.teams?.find(
              (t) => t.id === row?.values.teamId,
            );
            const prereq = prerequisite(r.id);
            const isOpen = expanded === r.key;
            const brings = needs(r.id);
            return (
              <Fragment key={r.key}>
                <Tr selected={included(r)}>
                  <Td className="align-middle">
                    <input
                      type="checkbox"
                      disabled={readOnly || !!prereq}
                      className="size-4 accent-primary"
                      aria-label={`Include ${r.title}`}
                      checked={included(r)}
                      onChange={(e) =>
                        onChange(r.key, { included: e.target.checked })
                      }
                    />
                  </Td>
                  <RowHeader>
                    <p className="font-medium break-words">{r.title}</p>
                    <p className="mt-1 text-meta text-muted-foreground">
                      {row
                        ? stageLabels[improvementStage(row.values)]
                        : humanize(r.detail.split(" · ")[0])}
                      {r.drivers ? ` · ${r.drivers}` : ""}
                    </p>
                    {prereq && (
                      <p className="mt-1 text-meta text-muted-foreground">
                        Included as a prerequisite of{" "}
                        {prereq.requiredBy.join(", ")}
                      </p>
                    )}
                    {brings.length > 0 && (
                      <div className="mt-1 flex flex-wrap gap-1.5">
                        {brings.map((b) => (
                          <Badge key={b} tone="muted">
                            {b}
                          </Badge>
                        ))}
                      </div>
                    )}
                  </RowHeader>
                  <Td className="align-top">
                    <select
                      className="form-input h-8 w-full py-0 text-dense"
                      aria-label={`Priority for ${r.title} in this scenario`}
                      disabled={readOnly || !onPriority}
                      value={
                        priority[r.id] != null ? String(priority[r.id]) : ""
                      }
                      onChange={(e) =>
                        onPriority?.(
                          r.id,
                          e.target.value ? Number(e.target.value) : null,
                        )
                      }
                    >
                      <option value="">Default</option>
                      {[5, 4, 3, 2, 1].map((p) => (
                        <option key={p} value={p}>
                          {priorityLabels[p]}
                        </option>
                      ))}
                    </select>
                    {priority[r.id] == null && (
                      <p className="mt-1 text-meta text-muted-foreground">
                        {inheritedPriority[r.id] != null
                          ? `Default: ${priorityLabels[inheritedPriority[r.id]!]}`
                          : "No default set"}
                      </p>
                    )}
                  </Td>
                  <Td>
                    {costs.length ? (
                      <ul className="space-y-1 text-meta">
                        {costs.map((c) => (
                          <li key={c.identity}>
                            <strong className="font-medium">
                              {c.amount == null
                                ? "Unknown"
                                : formatMoney(c.amount, c.currency)}
                            </strong>{" "}
                            <span className="text-muted-foreground">
                              {humanize(c.category)} ·{" "}
                              {c.frequency === "once" ? "one-time" : "annual"}
                            </span>
                          </li>
                        ))}
                      </ul>
                    ) : (
                      <span className="text-meta text-muted-foreground">
                        No own costs
                      </span>
                    )}
                  </Td>
                  <Td className="text-meta">
                    {labor && (
                      <>
                        <strong className="font-medium">
                          {labor.totalHours == null
                            ? "Hours unknown"
                            : `${labor.totalHours.toLocaleString()} h`}
                        </strong>
                        <p className="mt-1 text-muted-foreground">
                          {labor.basis === "breakdown"
                            ? `${labor.lines.length} labor ${labor.lines.length === 1 ? "line" : "lines"}`
                            : (team?.name ?? "Team not assigned")}
                        </p>
                        <p className="text-muted-foreground">
                          {row?.values.targetPeriod
                            ? `Desired ${row.values.targetPeriod}`
                            : "No desired date"}
                        </p>
                      </>
                    )}
                    {included(r) && delivery[r.id] && (
                      <p
                        className={
                          delivery[r.id].late || !delivery[r.id].end
                            ? "mt-1 text-caution"
                            : "mt-1 text-foreground"
                        }
                      >
                        {deferred[r.id]
                          ? "Not in this plan period"
                          : delivery[r.id].end
                            ? `Calculated finish ${delivery[r.id].end}`
                            : delivery[r.id].internalEnd
                              ? `Internal work through ${delivery[r.id].internalEnd}; completion unconfirmed`
                              : "Not scheduled"}
                        {delivery[r.id].reason && !deferred[r.id] && (
                          <span className="block text-muted-foreground">
                            {(workforce.teams ?? []).reduce(
                              (text, t) => text.replaceAll(t.id, t.name),
                              delivery[r.id].reason!,
                            )}
                          </span>
                        )}
                      </p>
                    )}
                  </Td>
                  <Td>
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      aria-expanded={isOpen}
                      aria-controls={isOpen ? `investment-${r.id}` : undefined}
                      aria-label={`Details for ${r.title}`}
                      onClick={() => setExpanded(isOpen ? null : r.key)}
                    >
                      {isOpen ? (
                        <ChevronDown className="size-3.5" />
                      ) : (
                        <ChevronRight className="size-3.5" />
                      )}
                      Details
                    </Button>
                  </Td>
                </Tr>
                {isOpen && (
                  <tr id={`investment-${r.id}`}>
                    <td
                      colSpan={6}
                      className="border-b border-hairline bg-muted/40 px-5 py-4"
                    >
                      <div className="grid grid-cols-2 gap-6 text-dense">
                        <div className="space-y-3">
                          <h4 className="font-medium">Scope and timing</h4>
                          <p className="whitespace-pre-wrap text-muted-foreground">
                            {String(
                              row?.values.description ||
                                "No description entered.",
                            )}
                          </p>
                          <div className="grid grid-cols-2 gap-3">
                            <label>
                              Scenario start
                              <input
                                type="date"
                                disabled={readOnly}
                                className="form-input mt-1 w-full"
                                aria-label={`Scenario start for ${r.title}`}
                                value={members[r.key]?.startDate ?? ""}
                                onChange={(e) =>
                                  onChange(r.key, {
                                    included: chosen(r.key),
                                    startDate: e.target.value,
                                  })
                                }
                              />
                            </label>
                            <label>
                              Scenario finish
                              <input
                                type="date"
                                disabled={readOnly}
                                className="form-input mt-1 w-full"
                                aria-label={`Scenario end for ${r.title}`}
                                value={members[r.key]?.endDate ?? ""}
                                onChange={(e) =>
                                  onChange(r.key, {
                                    included: chosen(r.key),
                                    endDate: e.target.value,
                                  })
                                }
                              />
                            </label>
                          </div>
                          <p className="text-meta text-muted-foreground">
                            {members[r.key]?.startDate ||
                            members[r.key]?.endDate
                              ? "Scenario timing override. Required technology and new positions move with it."
                              : "Uses the initiative's own dates or target period."}
                          </p>
                          <Button
                            variant="ghost"
                            disabled={readOnly}
                            size="sm"
                            onClick={() =>
                              onChange(r.key, {
                                included: chosen(r.key),
                                startDate: "",
                                endDate: "",
                              })
                            }
                          >
                            Use the initiative&apos;s own dates
                          </Button>
                          <label className="flex items-center gap-2 text-dense">
                            <input
                              type="checkbox"
                              disabled={readOnly || !onDefer}
                              checked={Boolean(deferred[r.id])}
                              onChange={(e) =>
                                onDefer?.(r.id, e.target.checked)
                              }
                            />
                            Not in this plan period
                          </label>
                          {labor && labor.lines.length > 0 && (
                            <div>
                              <h4 className="font-medium">Labor breakdown</h4>
                              <ul className="mt-1 space-y-1 text-meta text-muted-foreground">
                                {labor.lines.map((l, i) => (
                                  <li key={i}>
                                    {workforce.teams?.find(
                                      (t) => t.id === l.teamId,
                                    )?.name ?? "Unassigned team"}
                                    {l.role ? ` · ${l.role}` : ""} ·{" "}
                                    {l.hours.toLocaleString()} h
                                  </li>
                                ))}
                              </ul>
                            </div>
                          )}
                        </div>
                        <label className="block text-meta font-medium">
                          Impact if not in this plan
                          <textarea
                            disabled={readOnly}
                            className="form-input mt-2 min-h-20 w-full"
                            aria-label={`Impact if ${r.title} is not in this plan`}
                            value={members[r.key]?.deferral ?? ""}
                            onChange={(e) =>
                              onChange(r.key, {
                                included: chosen(r.key),
                                deferral: e.target.value,
                              })
                            }
                          />
                        </label>
                      </div>
                    </td>
                  </tr>
                )}
              </Fragment>
            );
          })}
        </tbody>
      </DataTable>
      <section aria-labelledby="plan-requirements" className="space-y-2">
        <div className="flex items-baseline justify-between gap-4">
          <h3 id="plan-requirements" className="text-section font-semibold">
            Added for this plan
          </h3>
          <span className="text-meta text-muted-foreground">
            Technology and positions the selected initiatives need
          </span>
        </div>
        {counted.length ? (
          <ul className="divide-y divide-hairline rounded-md border border-hairline">
            {counted.map((q) => (
              <li
                key={q.key}
                className="flex flex-wrap items-baseline justify-between gap-x-6 gap-y-1 px-4 py-2.5 text-dense"
              >
                <div className="min-w-0">
                  <p className="font-medium">
                    {q.kind === "position" ? "New position: " : ""}
                    {q.title}
                  </p>
                  <p className="text-meta text-muted-foreground">
                    {q.requiredBy.length
                      ? `Needed by ${q.requiredBy.join(", ")}`
                      : "Added directly"}
                    {q.note ? ` · ${q.note}` : ""}
                  </p>
                </div>
                <span className="text-meta text-muted-foreground tabular">
                  {q.startDate ? `From ${q.startDate}` : "Start date unknown"}
                </span>
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-dense text-muted-foreground">
            The selected initiatives use existing technology and current staff.
          </p>
        )}
      </section>
    </div>
  );
}
