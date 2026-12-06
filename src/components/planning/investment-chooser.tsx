"use client";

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
import {
  FilterSelect,
  SearchField,
  Toolbar,
  ViewTabs,
} from "@/components/ui/toolbar";
import { ScopedLink } from "@/components/scoped-link";
import {
  costLines,
  resourceIdentity,
  type FinanceData,
  type Scenario,
} from "@/lib/domain/finance";
import { improvementLabor } from "@/lib/domain/improvements";
import type { PlanningData } from "@/lib/domain/planning";
import type { WorkforceData } from "@/lib/domain/workforce";
import { formatMoney } from "@/lib/domain/report-presentation";
import { humanize } from "@/lib/presentation/labels";

export type InvestmentResource = {
  id: string;
  key: string;
  kind: string;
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

const categories = [
  { value: "initiativeId", label: "Improvements", href: "/roadmap" },
  { value: "technologyId", label: "Technology", href: "/technology" },
  { value: "positionId", label: "Staff", href: "/workforce" },
] as const;

export function InvestmentChooser({
  resources,
  members,
  onChange,
  onMany,
  data,
  planning,
  workforce,
  scenario,
  showCompensation,
  readOnly = false,
}: {
  resources: InvestmentResource[];
  members: Record<string, InvestmentMember>;
  onChange: (key: string, patch: Partial<InvestmentMember>) => void;
  onMany?: (keys: string[], patch: Partial<InvestmentMember>) => void;
  data: FinanceData;
  planning: PlanningData;
  workforce: WorkforceData;
  scenario: Scenario;
  showCompensation: boolean;
  readOnly?: boolean;
}) {
  const [category, setCategory] = useState<string>("initiativeId");
  const [query, setQuery] = useState("");
  const [selection, setSelection] = useState("");
  const [status, setStatus] = useState("");
  const [expanded, setExpanded] = useState<string | null>(null);
  // Keep source estimates visible when the plan uses a single reported baseline.
  const lines = costLines(data, planning, workforce, {
    ...scenario,
    baselineAnnualCost: null,
  });
  const baseline = (key: string) =>
    lines.some((l) => resourceIdentity(l) === key && l.baseline);
  const included = (key: string) => members[key]?.included ?? baseline(key);
  const active = categories.find((c) => c.value === category)!;
  const matches = resources.filter(
    (r) =>
      r.kind === category &&
      (!status || r.detail === status) &&
      `${r.title} ${r.detail} ${r.drivers ?? ""}`
        .toLowerCase()
        .includes(query.toLowerCase()) &&
      (!selection || included(r.key) === (selection === "included")),
  );
  const selectedCount = resources.filter((r) => included(r.key)).length;
  return (
    <div className="space-y-4">
      <div className="flex items-start justify-between gap-6 border-b border-hairline pb-4">
        <div className="max-w-3xl space-y-1">
          <h3 className="text-section font-semibold">
            Build your investment mix
          </h3>
          <p className="text-dense text-muted-foreground">
            Choose work, technology and positions separately. Linked resources
            are shown in Details; selecting an improvement does not include them
            automatically.
          </p>
          <p className="text-meta text-muted-foreground">
            Hours inform capacity, not salary costs. Keep separately budgeted
            technology and staff out of improvement cost estimates.
          </p>
        </div>
        <div className="shrink-0 text-right">
          <strong className="text-metric tabular">{selectedCount}</strong>
          <p className="text-meta text-muted-foreground">
            included across all tabs
          </p>
        </div>
      </div>
      <ViewTabs
        label="Investment categories"
        value={category}
        onChange={(value) => {
          setCategory(value);
          setStatus("");
        }}
        options={categories.map((c) => ({
          value: c.value,
          label: `${c.label} (${resources.filter((r) => r.kind === c.value && included(r.key)).length}/${resources.filter((r) => r.kind === c.value).length})`,
        }))}
      />
      <Toolbar
        actions={
          <ScopedLink
            href={active.href}
            className="text-dense text-link underline"
          >
            Manage {active.label.toLowerCase()}
          </ScopedLink>
        }
      >
        <SearchField
          label="Search investments"
          value={query}
          onChange={setQuery}
          className="w-52"
        />
        <FilterSelect
          label="Investment selection"
          value={selection}
          onChange={setSelection}
        >
          <option value="">All items</option>
          <option value="included">Included</option>
          <option value="excluded">Excluded</option>
        </FilterSelect>
        <span className="text-meta text-muted-foreground">
          {matches.length} items
        </span>
        <FilterSelect
          label="Investment status"
          value={status}
          onChange={setStatus}
        >
          <option value="">All statuses</option>
          {[
            ...new Set(
              resources.filter((r) => r.kind === category).map((r) => r.detail),
            ),
          ].map((s) => (
            <option key={s} value={s}>
              {humanize(s)}
            </option>
          ))}
        </FilterSelect>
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
              Include all matching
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
              Exclude all matching
            </Button>
          </>
        )}
      </Toolbar>
      <div role="tabpanel" aria-label={active.label}>
        <DataTable
          caption={`${active.label} investments`}
          minWidth={640}
          tableClassName="table-fixed"
          className="max-h-[56vh] overflow-auto overscroll-contain [&_thead_th]:sticky [&_thead_th]:top-0 [&_thead_th]:z-10"
        >
          <thead>
            <tr>
              <Th className="w-12">
                <span className="sr-only">Include</span>
              </Th>
              <Th className="w-[32%]">
                {active.label === "Staff" ? "Position" : "Investment"}
              </Th>
              <Th className="w-[25%]">Cost inputs</Th>
              <Th>
                {" "}
                {category === "positionId"
                  ? "Position capacity"
                  : "Delivery effort"}
              </Th>
              <Th className="w-24">
                <span className="sr-only">Details</span>
              </Th>
            </tr>
          </thead>
          <tbody>
            {!matches.length && (
              <EmptyRow
                colSpan={5}
                title="No matching investments"
                description="Change the search or selection filter, or add an item using the Manage link."
              />
            )}
            {matches.map((r) => {
              const row = planning.rows.find((p) => p.id === r.id);
              const position = workforce.positions.find((p) => p.id === r.id);
              const costs = lines.filter((l) => resourceIdentity(l) === r.key);
              const isBaseline = baseline(r.key);
              const labor =
                row?.kind === "initiative"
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
              const isOpen = expanded === r.key;
              const productiveHours =
                position?.productiveHours ?? workforce.defaultProductiveHours;
              const team = workforce.teams?.find(
                (t) => t.id === (position?.teamId ?? row?.values.teamId),
              );
              const linkedIds =
                row?.kind === "initiative"
                  ? [
                      ...(Array.isArray(row.values.technologyIds)
                        ? (row.values.technologyIds as string[])
                        : []),
                      ...(Array.isArray(row.values.positionIds)
                        ? (row.values.positionIds as string[])
                        : []),
                      ...(Array.isArray(row.values.dependencyIds)
                        ? (row.values.dependencyIds as string[])
                        : []),
                      ...(row.teamEfforts ?? []).flatMap((e) =>
                        e.positionId ? [e.positionId] : [],
                      ),
                    ]
                  : [];
              const linked = resources.filter((resource) =>
                linkedIds.includes(resource.id),
              );
              return (
                <Fragment key={r.key}>
                  <Tr selected={included(r.key)}>
                    <Td className="align-middle">
                      <input
                        type="checkbox"
                        disabled={readOnly}
                        className="size-4 accent-primary"
                        aria-label={`Include ${r.title}`}
                        checked={included(r.key)}
                        onChange={(e) =>
                          onChange(r.key, { included: e.target.checked })
                        }
                      />
                    </Td>
                    <RowHeader>
                      <p className="font-medium break-words">{r.title}</p>
                      <p className="mt-1 text-meta text-muted-foreground">
                        {humanize(r.detail.split(" · ")[0])}
                        {!position && r.detail.includes(" · ")
                          ? ` · ${humanize(r.detail.split(" · ")[1])}`
                          : ""}
                      </p>
                      <div className="mt-1 flex flex-wrap items-center gap-2">
                        {isBaseline && <Badge tone="muted">Baseline</Badge>}
                        {r.drivers && !position && (
                          <span className="text-meta text-muted-foreground">
                            {r.drivers}
                          </span>
                        )}
                      </div>
                    </RowHeader>
                    <Td>
                      {position && !showCompensation ? (
                        <span className="text-meta text-muted-foreground">
                          Compensation hidden
                        </span>
                      ) : costs.length ? (
                        <ul className="space-y-1 text-meta">
                          {costs.map((c) => (
                            <li key={c.identity}>
                              <strong className="font-medium">
                                {c.amount == null
                                  ? "Unknown"
                                  : formatMoney(c.amount, c.currency)}
                              </strong>{" "}
                              <span className="text-muted-foreground">
                                {c.saving ? "saving · " : ""}
                                {c.category === "salary"
                                  ? "Fully burdened"
                                  : humanize(c.category)}{" "}
                                ·{" "}
                                {c.frequency === "once" ? "one-time" : "annual"}
                              </span>
                            </li>
                          ))}
                        </ul>
                      ) : (
                        <span className="text-meta text-muted-foreground">
                          No active cost lines
                        </span>
                      )}
                    </Td>
                    <Td className="text-meta">
                      {position ? (
                        <>
                          <strong className="font-medium">
                            {position.fte} FTE
                          </strong>
                          <p className="mt-1 text-muted-foreground">
                            {productiveHours == null
                              ? "Productive hours unknown"
                              : `${(productiveHours * position.fte).toLocaleString()} productive h/year`}
                          </p>
                          <p className="text-muted-foreground">
                            {team?.name ?? "No team"}
                          </p>
                          {position.status !== "filled" && (
                            <p className="mt-1 text-muted-foreground">
                              No staffed capacity
                            </p>
                          )}
                        </>
                      ) : labor ? (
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
                              : "Desired period not set"}
                          </p>
                        </>
                      ) : (
                        <span className="text-muted-foreground">
                          Effort recorded on linked improvements
                        </span>
                      )}
                    </Td>
                    <Td>
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        aria-expanded={isOpen}
                        aria-controls={
                          isOpen ? `investment-${r.id}` : undefined
                        }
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
                        colSpan={5}
                        className="border-b border-hairline bg-muted/40 px-5 py-4"
                      >
                        <div className="grid grid-cols-2 gap-6 text-dense">
                          <div className="space-y-3">
                            <div>
                              <h4 className="font-medium">Scope & timing</h4>
                              <p className="mt-1 whitespace-pre-wrap text-muted-foreground">
                                {String(
                                  row?.values.description ||
                                    position?.justification ||
                                    "No description entered.",
                                )}
                              </p>
                              <div className="mt-3 grid grid-cols-2 gap-3">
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
                                        included: included(r.key),
                                        startDate: e.target.value,
                                      })
                                    }
                                  />
                                </label>
                                <label>
                                  Scenario end / retirement
                                  <input
                                    type="date"
                                    disabled={readOnly}
                                    className="form-input mt-1 w-full"
                                    aria-label={`Scenario end for ${r.title}`}
                                    value={members[r.key]?.endDate ?? ""}
                                    onChange={(e) =>
                                      onChange(r.key, {
                                        included: included(r.key),
                                        endDate: e.target.value,
                                      })
                                    }
                                  />
                                </label>
                              </div>
                              <p className="mt-1 text-meta text-muted-foreground">
                                {members[r.key]?.startDate ||
                                members[r.key]?.endDate
                                  ? "Scenario timing override"
                                  : "Inherited timing"}{" "}
                                · Financial assumption; delivery feasibility has
                                not been calculated.
                              </p>
                              <Button
                                variant="ghost"
                                disabled={readOnly}
                                size="sm"
                                onClick={() =>
                                  onChange(r.key, {
                                    included: included(r.key),
                                    startDate: "",
                                    endDate: "",
                                  })
                                }
                              >
                                Restore inherited timing
                              </Button>
                              <p className="mt-2 text-meta text-muted-foreground">
                                Cost activation:{" "}
                                {members[r.key]?.startDate ||
                                  costs[0]?.startDate ||
                                  "Unknown"}{" "}
                                · Ends:{" "}
                                {members[r.key]?.endDate ||
                                  costs[0]?.endDate ||
                                  "Not specified"}
                              </p>
                              {isBaseline && (
                                <p className="mt-1 text-meta text-muted-foreground">
                                  Included by default in the baseline.
                                  {scenario.baselineAnnualCost != null
                                    ? " Source costs are covered by the reported baseline, except approved future positions starting later."
                                    : ""}
                                </p>
                              )}
                            </div>
                            {row?.kind === "technology" && (
                              <p className="text-meta text-muted-foreground">
                                {row.values.selectedOption &&
                                row.values.state !== "existing"
                                  ? `Selected product: ${row.values.selectedOption}. Replaces technology estimates.`
                                  : "Using technology cost estimates."}{" "}
                                Unselected product alternatives are excluded.
                              </p>
                            )}
                            {labor && (
                              <div>
                                <h4 className="font-medium">Labor breakdown</h4>
                                {labor.lines.length ? (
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
                                ) : (
                                  <p className="text-meta text-muted-foreground">
                                    No labor estimate entered.
                                  </p>
                                )}
                              </div>
                            )}
                          </div>
                          <div className="space-y-3">
                            {row?.kind === "initiative" && (
                              <div>
                                <h4 className="font-medium">
                                  Required investments
                                </h4>
                                {linked.length ? (
                                  <ul className="mt-1 space-y-1 text-meta text-muted-foreground">
                                    {linked.map((l) => (
                                      <li key={l.key}>
                                        {l.title} ·{" "}
                                        {included(l.key)
                                          ? "Included"
                                          : "Excluded"}
                                        {baseline(l.key) ? " (baseline)" : ""}
                                      </li>
                                    ))}
                                  </ul>
                                ) : (
                                  <p className="text-meta text-muted-foreground">
                                    No technology or positions linked.
                                  </p>
                                )}
                                {linked.length > 0 && onMany && (
                                  <Button
                                    variant="outline"
                                    size="sm"
                                    className="mt-2"
                                    onClick={() =>
                                      onMany(
                                        linked.map((l) => l.key),
                                        { included: true },
                                      )
                                    }
                                  >
                                    Include required investments
                                  </Button>
                                )}
                                <p className="mt-2 text-meta text-muted-foreground">
                                  Each shared resource is budgeted once. Review
                                  improvement estimates for expenses already
                                  entered under Technology or Staff.
                                </p>
                              </div>
                            )}
                            <label className="block text-meta font-medium">
                              Consequence of exclusion or deferral
                              <textarea
                                disabled={readOnly}
                                className="form-input mt-2 min-h-20 w-full"
                                aria-label={`Consequence of exclusion or deferral for ${r.title}`}
                                value={members[r.key]?.deferral ?? ""}
                                onChange={(e) =>
                                  onChange(r.key, {
                                    included: included(r.key),
                                    deferral: e.target.value,
                                  })
                                }
                              />
                            </label>
                          </div>
                        </div>
                      </td>
                    </tr>
                  )}
                </Fragment>
              );
            })}
          </tbody>
        </DataTable>
      </div>
      <p className="text-meta text-muted-foreground">
        Source cost inputs are shown before timing and escalation. Unknown
        amounts remain incomplete; scenario totals update above as selections
        change.
      </p>
    </div>
  );
}
