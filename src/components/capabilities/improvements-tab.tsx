"use client";
import { Fragment, useMemo, useState } from "react";
import { ChevronRight, Plus, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import {
  forecastLabels,
  formatAmount,
  improvementFromRow,
  improvementLabor,
  investment,
  parseHours,
  parsePastedRows,
  parsePeriod,
  parsePriority,
  periodOptions,
  priorityLabels,
  quarterLabel,
  quarterOf,
  readProductOptions,
  readinessLabels,
  statusLabels,
  improvementStatuses,
  technologyCost,
  technologyFromRow,
  type ProductOption,
} from "@/lib/domain/improvements";
import type { CapabilityView } from "@/lib/domain/capabilities";
import type { PlanningRow, TeamEffort } from "@/lib/domain/planning";
import {
  CellInput,
  CellSelect,
  TextBlock,
  hours as fmtHours,
  money,
  numOrNull,
} from "./planning-cells";
import { DeleteButton, newImprovement } from "./deficiencies-tab";
import {
  ids,
  rowsOf,
  teamName,
  type CapabilityPlanning,
} from "./use-capability-planning";

const statusOptions = improvementStatuses.map((s) => ({
  value: s,
  label: statusLabels[s],
}));
const priorityOptions = [5, 4, 3, 2, 1].map((p) => ({
  value: String(p),
  label: priorityLabels[p],
}));
const forecastTone: Record<string, string> = {
  scheduled: "text-positive",
  completed: "text-muted-foreground",
  late: "text-caution",
};

/** Match a pasted team name ("SAE", "SecOps", "GRC") to a configured team. */
export function matchTeam(
  text: string,
  teams: { id: string; label: string }[],
): string | null {
  const raw = text.toLowerCase().replace(/[^a-z0-9]/g, "");
  if (!raw) return null;
  // Common abbreviations that initials alone do not produce.
  const aliases: Record<string, string> = {
    secops: "securityoperations",
    soc: "securityoperations",
    sae: "securityarchitectureengineering",
    saande: "securityarchitectureengineering",
    grc: "governanceriskcompliance",
  };
  const q = aliases[raw] ?? raw;
  const forms = (name: string) => {
    const words = name.split(/[^A-Za-z0-9]+/).filter(Boolean);
    return [
      name.toLowerCase().replace(/[^a-z0-9]/g, ""),
      words
        .map((w) => w[0])
        .join("")
        .toLowerCase(),
      words
        .map((w) => w.slice(0, 3))
        .join("")
        .toLowerCase(),
    ];
  };
  // The team's own name first, then its pillar ("SAE" → first SAE team).
  for (const t of teams) if (forms(teamName(t.label)).includes(q)) return t.id;
  for (const t of teams)
    if (forms(t.label.split(" · ")[0]).includes(q)) return t.id;
  const partial = teams.find((t) =>
    teamName(t.label).toLowerCase().includes(text.trim().toLowerCase()),
  );
  return partial?.id ?? null;
}

export function ImprovementsTab({
  item,
  planning,
  canEdit,
  expanded,
  setExpanded,
  fiscalStartMonth,
}: {
  item: CapabilityView;
  planning: CapabilityPlanning;
  canEdit: boolean;
  expanded: string | null;
  setExpanded: (id: string | null) => void;
  fiscalStartMonth: number;
}) {
  const { data, plan } = planning;
  const editable = canEdit && !planning.readOnly && data != null;
  const teams = useMemo(
    () => (data?.options.teams ?? []).filter((t) => t.active),
    [data],
  );
  const teamOptions = teams.map((t) => ({
    value: t.id,
    label: teamName(t.label),
  }));
  const periods = periodOptions(
    plan?.currentQ ??
      quarterOf(new Date().toISOString().slice(0, 10), fiscalStartMonth),
    6,
  );
  const rows = rowsOf(data, "initiative", item.id).sort(
    (a, b) =>
      Number(b.values.priority) - Number(a.values.priority) ||
      String(a.values.title).localeCompare(String(b.values.title)),
  );
  const technologies = rowsOf(data, "technology").map(technologyFromRow);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [draft, setDraft] = useState({ title: "", team: "", hours: "" });
  const liveSelected = [...selected].filter((id) =>
    rows.some((r) => r.id === id),
  );

  function periodChoices(current: string) {
    const list =
      current && !periods.includes(current) ? [current, ...periods] : periods;
    return list.map((p) => ({ value: p, label: p }));
  }
  function addRows(text: string) {
    const lines = parsePastedRows(text);
    if (!lines.length) return;
    planning.batch(async ({ send }) => {
      for (const [title, team, hrs, priority, target, status] of lines) {
        const values = newImprovement(
          item,
          title.slice(0, 150),
          {
            ...(team
              ? {
                  teamId:
                    matchTeam(team, teams) ??
                    item.accountableFunctionId ??
                    null,
                }
              : {}),
            effortHours: parseHours(hrs),
            ...(parsePriority(priority)
              ? { priority: parsePriority(priority) }
              : {}),
            ...(parsePeriod(target, fiscalStartMonth)
              ? { targetPeriod: parsePeriod(target, fiscalStartMonth)!.label }
              : {}),
            ...(improvementStatuses.find(
              (s) =>
                statusLabels[s].toLowerCase() === (status ?? "").toLowerCase(),
            )
              ? {
                  status: improvementStatuses.find(
                    (s) =>
                      statusLabels[s].toLowerCase() === status.toLowerCase(),
                  ),
                }
              : {}),
          },
          fiscalStartMonth,
        );
        await send("/api/planning", "POST", { kind: "initiative", values });
      }
    });
  }
  function quickAdd() {
    if (!draft.title.trim()) return;
    const h = parseHours(draft.hours);
    planning.create(
      "initiative",
      newImprovement(
        item,
        draft.title.trim().slice(0, 150),
        {
          ...(draft.team ? { teamId: draft.team } : {}),
          effortHours: h,
        },
        fiscalStartMonth,
      ),
    );
    setDraft({ title: "", team: draft.team, hours: "" });
  }
  function bulk(patch: Record<string, string | number | null>) {
    const targets = liveSelected;
    planning.batch(
      async ({ send, latest }) => {
        for (const id of targets) {
          const row = latest()?.rows.find((r) => r.id === id);
          if (!row) continue;
          await send(`/api/planning/${id}`, "PATCH", {
            kind: "initiative",
            values: { ...row.values, ...patch },
            revision: row.revision,
          });
        }
      },
      targets.map((id) => ({ id, patch })),
    );
  }

  if (!data)
    return (
      <p className="px-6 py-6 text-dense text-muted-foreground">
        {planning.error ||
          (planning.readOnly
            ? "Improvements were not captured in this cycle."
            : "Loading improvements…")}
      </p>
    );
  const allChecked = rows.length > 0 && liveSelected.length === rows.length;
  return (
    <section className="px-6 py-4" aria-label="Improvements">
      {editable && liveSelected.length > 0 ? (
        <div
          role="toolbar"
          aria-label="Change selected improvements"
          className="mb-2 flex flex-wrap items-center gap-2 rounded-md bg-selected px-2 py-1.5 text-meta"
        >
          <span className="font-medium">{liveSelected.length} selected</span>
          <BulkSelect
            label="Team"
            options={teamOptions}
            onPick={(v) => bulk({ teamId: v })}
          />
          <BulkSelect
            label="Priority"
            options={priorityOptions}
            onPick={(v) => bulk({ priority: Number(v) })}
          />
          <BulkSelect
            label="Status"
            options={statusOptions}
            onPick={(v) => bulk({ status: v })}
          />
          <BulkSelect
            label="Target"
            options={periods.map((p) => ({ value: p, label: p }))}
            onPick={(v) => bulk({ targetPeriod: v })}
          />
          <button
            type="button"
            className="ml-auto text-link hover:underline"
            onClick={() => setSelected(new Set())}
          >
            Clear selection
          </button>
        </div>
      ) : (
        <p className="mb-2 text-meta text-muted-foreground">
          {rows.length
            ? "Edit cells directly. Expand a row for labor, technology, costs and schedule."
            : null}
        </p>
      )}
      <table className="w-full table-fixed border-collapse text-dense">
        <colgroup>
          <col className="w-7" />
          <col className="w-7" />
          <col />
          <col className="w-28" />
          <col className="w-16" />
          <col className="w-24" />
          <col className="w-24" />
          <col className="w-[6.5rem]" />
          <col className="w-24" />
          <col className="w-24" />
          <col className="w-8" />
        </colgroup>
        <thead>
          <tr className="border-b border-hairline text-left text-meta text-muted-foreground">
            <th scope="col" className="py-1.5">
              {editable && rows.length > 0 && (
                <input
                  type="checkbox"
                  aria-label="Select all improvements"
                  checked={allChecked}
                  onChange={() =>
                    setSelected(
                      allChecked ? new Set() : new Set(rows.map((r) => r.id)),
                    )
                  }
                />
              )}
            </th>
            <th scope="col" className="sr-only">
              Details
            </th>
            <th scope="col" className="py-1.5 pl-1.5 font-medium">
              Improvement
            </th>
            <th scope="col" className="py-1.5 pl-1.5 font-medium">
              Responsible team
            </th>
            <th scope="col" className="py-1.5 pr-1.5 text-right font-medium">
              Hours
            </th>
            <th scope="col" className="py-1.5 pl-1.5 font-medium">
              Priority
            </th>
            <th scope="col" className="py-1.5 pl-1.5 font-medium">
              Target
            </th>
            <th scope="col" className="py-1.5 pl-1.5 font-medium">
              Status
            </th>
            <th scope="col" className="py-1.5 pl-1.5 font-medium">
              Investment
            </th>
            <th scope="col" className="py-1.5 pl-1.5 font-medium">
              Forecast
            </th>
            <th scope="col" className="sr-only">
              Remove
            </th>
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => {
            const imp = improvementFromRow(row);
            const labor = improvementLabor(imp);
            const inv = investment([imp], technologies);
            const forecast = plan?.forecasts[row.id];
            const isOpen = expanded === row.id;
            const v = row.values;
            return (
              <Fragment key={row.id}>
                <tr
                  className={cn(
                    "border-b border-hairline align-middle",
                    isOpen && "bg-muted/40",
                    ["completed", "deferred", "cancelled"].includes(
                      imp.status,
                    ) && "text-muted-foreground",
                  )}
                >
                  <td>
                    {editable && (
                      <input
                        type="checkbox"
                        aria-label={`Select ${imp.title}`}
                        checked={selected.has(row.id)}
                        onChange={() => {
                          const next = new Set(selected);
                          if (next.has(row.id)) next.delete(row.id);
                          else next.add(row.id);
                          setSelected(next);
                        }}
                      />
                    )}
                  </td>
                  <td>
                    <button
                      type="button"
                      aria-expanded={isOpen}
                      aria-label={`Details for ${imp.title}`}
                      onClick={() => setExpanded(isOpen ? null : row.id)}
                      className="grid size-7 place-items-center rounded text-muted-foreground hover:bg-muted"
                    >
                      <ChevronRight
                        className={cn(
                          "size-3.5 transition-transform",
                          isOpen && "rotate-90",
                        )}
                      />
                    </button>
                  </td>
                  <td>
                    <CellInput
                      label={`Name of ${imp.title}`}
                      value={imp.title}
                      disabled={!editable}
                      onCommit={(t) =>
                        t &&
                        planning.update("initiative", row.id, {
                          title: t.slice(0, 150),
                        })
                      }
                    />
                  </td>
                  <td>
                    {labor.basis === "breakdown" ? (
                      <button
                        type="button"
                        className="truncate px-1.5 text-left text-meta text-link hover:underline"
                        onClick={() => setExpanded(row.id)}
                        title="Labor is split across teams; edit in the details"
                      >
                        {[
                          ...new Set(
                            labor.lines.map(
                              (l) =>
                                teamOptions.find((t) => t.value === l.teamId)
                                  ?.label ?? "Team",
                            ),
                          ),
                        ].join(", ")}
                      </button>
                    ) : (
                      <CellSelect
                        label={`Responsible team for ${imp.title}`}
                        value={imp.teamId ?? ""}
                        placeholder="—"
                        options={teamOptions}
                        disabled={!editable}
                        onChange={(teamId) =>
                          planning.update("initiative", row.id, {
                            teamId: teamId || null,
                          })
                        }
                      />
                    )}
                  </td>
                  <td>
                    {labor.basis === "breakdown" ? (
                      <span
                        className="block px-1.5 text-right tabular"
                        title="Sum of the labor breakdown"
                      >
                        {Math.round(labor.totalHours ?? 0).toLocaleString()}
                      </span>
                    ) : (
                      <CellInput
                        label={`Estimated hours for ${imp.title}`}
                        value={
                          imp.effortHours == null ? "" : String(imp.effortHours)
                        }
                        placeholder="—"
                        align="right"
                        disabled={!editable}
                        onCommit={(t) => {
                          const n = numOrNull(t);
                          if (n == null || (n >= 0 && !Number.isNaN(n)))
                            planning.update("initiative", row.id, {
                              effortHours: n,
                            });
                        }}
                      />
                    )}
                  </td>
                  <td>
                    <CellSelect
                      label={`Priority for ${imp.title}`}
                      value={String(imp.priority)}
                      options={priorityOptions}
                      disabled={!editable}
                      onChange={(p) =>
                        planning.update("initiative", row.id, {
                          priority: Number(p),
                        })
                      }
                    />
                  </td>
                  <td>
                    <CellSelect
                      label={`Target period for ${imp.title}`}
                      value={imp.targetPeriod ?? ""}
                      placeholder="—"
                      options={periodChoices(imp.targetPeriod ?? "")}
                      disabled={!editable}
                      onChange={(p) =>
                        planning.update("initiative", row.id, {
                          targetPeriod: p || null,
                        })
                      }
                    />
                  </td>
                  <td>
                    <CellSelect
                      label={`Status for ${imp.title}`}
                      value={imp.status === "on-hold" ? "blocked" : imp.status}
                      options={
                        imp.status === "cancelled"
                          ? [
                              ...statusOptions,
                              { value: "cancelled", label: "Cancelled" },
                            ]
                          : statusOptions
                      }
                      disabled={!editable}
                      onChange={(status) =>
                        planning.update("initiative", row.id, { status })
                      }
                    />
                  </td>
                  <td
                    className="truncate px-1.5 text-meta"
                    title="One-time investment (annual recurring in details)"
                  >
                    {imp.technologyIds.length ||
                    imp.oneTimeCost != null ||
                    imp.recurringCost != null ? (
                      formatAmount(inv.oneTime, money, "None")
                    ) : (
                      <span className="text-muted-foreground">None</span>
                    )}
                  </td>
                  <td
                    className={cn(
                      "truncate px-1.5 text-meta",
                      forecast && forecastTone[forecast.state],
                    )}
                  >
                    {forecast ? (
                      <span
                        title={[
                          forecastLabels[forecast.state],
                          ...forecast.reasons,
                        ].join(" — ")}
                      >
                        {forecast.endQ != null
                          ? quarterLabel(forecast.endQ)
                          : forecastLabels[forecast.state]}
                      </span>
                    ) : (
                      <span className="text-muted-foreground">—</span>
                    )}
                  </td>
                  <td>
                    {editable && (
                      <DeleteButton
                        label={`Delete improvement ${imp.title}`}
                        onConfirm={() => planning.remove("initiative", row.id)}
                      />
                    )}
                  </td>
                </tr>
                {isOpen && (
                  <tr className="border-b border-hairline bg-muted/40">
                    <td colSpan={11} className="px-3 pb-4 pt-1">
                      <ImprovementDetail
                        row={row}
                        item={item}
                        planning={planning}
                        editable={editable}
                        teams={teamOptions}
                        periods={periodChoices(String(v.targetPeriod ?? ""))}
                      />
                    </td>
                  </tr>
                )}
              </Fragment>
            );
          })}
          {!rows.length && (
            <tr>
              <td
                colSpan={11}
                className="py-6 text-center text-muted-foreground"
              >
                No improvements yet. Add the efforts needed to reach the target
                state below, or paste rows from a spreadsheet.
              </td>
            </tr>
          )}
        </tbody>
        {editable && (
          <tfoot>
            <tr>
              <td />
              <td className="pt-2 text-muted-foreground">
                <Plus className="mx-auto size-3.5" />
              </td>
              <td className="pt-2">
                <input
                  aria-label="New improvement"
                  value={draft.title}
                  maxLength={150}
                  placeholder="New improvement — Enter to add, or paste rows from Excel"
                  className="form-input h-8 py-0 text-dense"
                  onChange={(e) =>
                    setDraft({ ...draft, title: e.target.value })
                  }
                  onKeyDown={(e) =>
                    e.key === "Enter" && (e.preventDefault(), quickAdd())
                  }
                  onPaste={(e) => {
                    const text = e.clipboardData.getData("text");
                    if (/[\n\t]/.test(text.trim())) {
                      e.preventDefault();
                      addRows(text);
                    }
                  }}
                />
              </td>
              <td className="pt-2 pl-1">
                <select
                  aria-label="Team for new improvement"
                  value={draft.team || item.accountableFunctionId || ""}
                  onChange={(e) => setDraft({ ...draft, team: e.target.value })}
                  className="form-input h-8 py-0 text-dense"
                >
                  <option value="">No team</option>
                  {teamOptions.map((t) => (
                    <option key={t.value} value={t.value}>
                      {t.label}
                    </option>
                  ))}
                </select>
              </td>
              <td className="pt-2 pl-1">
                <input
                  aria-label="Hours for new improvement"
                  value={draft.hours}
                  inputMode="decimal"
                  placeholder="h"
                  className="form-input h-8 py-0 text-right text-dense"
                  onChange={(e) =>
                    setDraft({ ...draft, hours: e.target.value })
                  }
                  onKeyDown={(e) =>
                    e.key === "Enter" && (e.preventDefault(), quickAdd())
                  }
                />
              </td>
              <td colSpan={6} className="pt-2 pl-1">
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  disabled={!draft.title.trim()}
                  onClick={quickAdd}
                >
                  Add
                </Button>
                <span className="ml-2 text-meta text-muted-foreground">
                  Paste columns: Improvement, Team, Hours, Priority, Target,
                  Status
                </span>
              </td>
            </tr>
          </tfoot>
        )}
      </table>
    </section>
  );
}

function BulkSelect({
  label,
  options,
  onPick,
}: {
  label: string;
  options: { value: string; label: string }[];
  onPick: (value: string) => void;
}) {
  return (
    <select
      aria-label={`Set ${label.toLowerCase()} for selected`}
      value=""
      onChange={(e) => e.target.value && onPick(e.target.value)}
      className="h-7 rounded border border-hairline bg-card px-1 text-meta"
    >
      <option value="">{label}…</option>
      {options.map((o) => (
        <option key={o.value} value={o.value}>
          {o.label}
        </option>
      ))}
    </select>
  );
}

function Sub({
  title,
  children,
  aside,
}: {
  title: string;
  children: React.ReactNode;
  aside?: React.ReactNode;
}) {
  return (
    <section className="space-y-1.5">
      <div className="flex items-center justify-between gap-2">
        <h4 className="text-meta font-semibold text-foreground">{title}</h4>
        {aside}
      </div>
      {children}
    </section>
  );
}
function LinkButton({
  children,
  onClick,
}: {
  children: React.ReactNode;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="inline-flex items-center gap-1 text-meta text-link hover:underline"
    >
      <Plus className="size-3" />
      {children}
    </button>
  );
}

function ImprovementDetail({
  row,
  item,
  planning,
  editable,
  teams,
  periods,
}: {
  row: PlanningRow;
  item: CapabilityView;
  planning: CapabilityPlanning;
  editable: boolean;
  teams: { value: string; label: string }[];
  periods: { value: string; label: string }[];
}) {
  const { data, plan } = planning;
  const imp = improvementFromRow(row);
  const v = row.values;
  const labor = improvementLabor(imp);
  const efforts: TeamEffort[] =
    row.teamEfforts?.map((e) => ({ ...e, role: e.role ?? "" })) ?? [];
  const set = (patch: Record<string, string | number | null | string[]>) =>
    planning.update("initiative", row.id, patch);
  const setEfforts = (next: TeamEffort[]) =>
    planning.update("initiative", row.id, {}, next);
  const deficiencies = rowsOf(data, "issue", item.id);
  const others = rowsOf(data, "initiative").filter((r) => r.id !== row.id);
  const techRows = rowsOf(data, "technology");
  const linkedTech = techRows.filter((t) => imp.technologyIds.includes(t.id));
  const forecast = plan?.forecasts[row.id];
  const ready = plan?.readiness[row.id];
  const [showRecurring, setShowRecurring] = useState(
    imp.recurringHoursPerMonth != null,
  );
  const [showCosts, setShowCosts] = useState(
    imp.oneTimeCost != null || imp.recurringCost != null,
  );
  const [showDeps, setShowDeps] = useState(imp.dependencyIds.length > 0);
  const [showDates, setShowDates] = useState(!!imp.startDate || !!imp.endDate);
  const [linkTech, setLinkTech] = useState(false);
  const enhancement = imp.enhancementCapabilityIds?.includes(item.id) ?? false;
  const teamLabel = (id: string | null) =>
    teams.find((t) => t.value === id)?.label ?? "Unassigned";

  function addTechnology() {
    planning.batch(async ({ send, latest }) => {
      const created = await send("/api/planning", "POST", {
        kind: "technology",
        values: {
          title: "Technology requirement",
          vendor: "",
          category: "",
          description: "",
          source: `Improvement: ${imp.title}`.slice(0, 4000),
          alternatives: "",
          decision: "acquisition",
          deploymentState: "planned",
          retirementDate: null,
          alternativeIds: [],
          deficiencyType: "technology",
          state: "proposed",
          ownerId: null,
          coveragePercent: null,
          utilizationPercent: null,
          startDate: null,
          renewalDate: null,
          annualLicenseCost: null,
          annualOperatingCost: null,
          implementationCost: null,
          productOptions: [],
          selectedOption: null,
          currency: "USD",
          capabilityIds: [item.id],
          requirementIds: [],
          responsibilityIds: [],
          dependencyIds: [],
        },
      });
      const current = latest()?.rows.find((r) => r.id === row.id);
      if (!current) return;
      await send(`/api/planning/${row.id}`, "PATCH", {
        kind: "initiative",
        values: {
          ...current.values,
          technologyIds: [...ids(current.values.technologyIds), created.id],
        },
        revision: current.revision,
      });
    });
  }

  return (
    <div className="grid grid-cols-2 gap-x-6 gap-y-4 pt-2">
      <div className="space-y-4">
        <TextBlock
          label="Description and expected outcome"
          value={String(v.description ?? "")}
          disabled={!editable}
          placeholder="What will be done and what it achieves"
          onCommit={(description) => set({ description })}
        />
        <Sub title="Deficiencies addressed">
          {deficiencies.length ? (
            <div className="flex flex-col gap-1">
              {deficiencies.map((d) => (
                <label key={d.id} className="flex items-start gap-2 text-dense">
                  <input
                    type="checkbox"
                    className="mt-0.5"
                    disabled={!editable}
                    checked={imp.issueIds.includes(d.id)}
                    onChange={(e) =>
                      set({
                        issueIds: e.target.checked
                          ? [...imp.issueIds, d.id]
                          : imp.issueIds.filter((x) => x !== d.id),
                      })
                    }
                  />
                  {String(d.values.title)}
                </label>
              ))}
            </div>
          ) : (
            <p className="text-meta text-muted-foreground">
              No deficiencies recorded. Improvements can stand on their own.
            </p>
          )}
          <label className="flex items-center gap-2 pt-1 text-meta text-muted-foreground">
            <input
              type="checkbox"
              disabled={!editable}
              checked={enhancement}
              onChange={(e) =>
                set({
                  enhancementCapabilityIds: e.target.checked
                    ? [...(imp.enhancementCapabilityIds ?? []), item.id]
                    : (imp.enhancementCapabilityIds ?? []).filter(
                        (c) => c !== item.id,
                      ),
                })
              }
            />
            Longer-term enhancement — not needed to reach the current target
            maturity
          </label>
        </Sub>
        <Sub
          title="Prerequisites"
          aside={
            !showDeps && editable ? (
              <LinkButton onClick={() => setShowDeps(true)}>
                Add prerequisite
              </LinkButton>
            ) : null
          }
        >
          {showDeps ? (
            <div className="flex flex-wrap items-center gap-1">
              {imp.dependencyIds.map((id) => (
                <span
                  key={id}
                  className="inline-flex items-center gap-0.5 rounded bg-card px-1.5 py-0.5 text-meta"
                >
                  {String(
                    others.find((o) => o.id === id)?.values.title ?? "Unknown",
                  )}
                  {editable && (
                    <button
                      type="button"
                      aria-label="Remove prerequisite"
                      onClick={() =>
                        set({
                          dependencyIds: imp.dependencyIds.filter(
                            (d) => d !== id,
                          ),
                        })
                      }
                    >
                      <X className="size-3" />
                    </button>
                  )}
                </span>
              ))}
              {editable && (
                <select
                  aria-label="Add a prerequisite improvement"
                  value=""
                  onChange={(e) =>
                    e.target.value &&
                    set({
                      dependencyIds: [...imp.dependencyIds, e.target.value],
                    })
                  }
                  className="h-7 max-w-64 rounded border border-hairline bg-card px-1 text-meta"
                >
                  <option value="">Choose prerequisite…</option>
                  {others
                    .filter((o) => !imp.dependencyIds.includes(o.id))
                    .map((o) => (
                      <option key={o.id} value={o.id}>
                        {String(o.values.title)}
                      </option>
                    ))}
                </select>
              )}
            </div>
          ) : (
            <p className="text-meta text-muted-foreground">None</p>
          )}
        </Sub>
        <TextBlock
          label="Notes (optional)"
          value={String(v.justification ?? "")}
          disabled={!editable}
          placeholder="Estimate basis, assumptions or constraints"
          onCommit={(justification) => set({ justification })}
        />
      </div>

      <div className="space-y-4">
        <Sub
          title="Labor"
          aside={
            editable && labor.basis !== "breakdown" ? (
              <LinkButton
                onClick={() =>
                  setEfforts([
                    {
                      // Seed with the summary estimate; the breakdown then replaces it.
                      teamId: imp.teamId ?? teams[0]?.value ?? "",
                      role: "",
                      hours:
                        imp.effortHours && imp.effortHours > 0
                          ? imp.effortHours
                          : 40,
                      startDate: null,
                      endDate: null,
                      notes: "",
                    },
                  ])
                }
              >
                Add labor breakdown
              </LinkButton>
            ) : null
          }
        >
          {labor.basis === "breakdown" ? (
            <LaborBreakdown
              efforts={efforts}
              teams={teams}
              editable={editable}
              onChange={setEfforts}
            />
          ) : (
            <p className="text-dense">
              {labor.totalHours == null
                ? "No estimate yet."
                : `${fmtHours(labor.totalHours)} · ${teamLabel(imp.teamId)}`}
              <span className="block text-meta text-muted-foreground">
                {labor.totalHours == null
                  ? "Enter hours in the table when known; the improvement stays in the plan as conceptual."
                  : "Team-level estimate; role-specific requirements are undetermined."}
              </span>
            </p>
          )}
        </Sub>

        <Sub
          title="Technology"
          aside={
            editable ? (
              <span className="flex gap-3">
                <LinkButton onClick={() => setLinkTech(true)}>
                  Link existing
                </LinkButton>
                <LinkButton onClick={addTechnology}>
                  Technology requirement
                </LinkButton>
              </span>
            ) : null
          }
        >
          {linkTech && (
            <select
              autoFocus
              aria-label="Link technology from the inventory"
              value=""
              onBlur={() => setLinkTech(false)}
              onChange={(e) => {
                if (e.target.value)
                  set({
                    technologyIds: [...imp.technologyIds, e.target.value],
                  });
                setLinkTech(false);
              }}
              className="h-7 w-full rounded border border-hairline bg-card px-1 text-meta"
            >
              <option value="">Choose technology…</option>
              {techRows
                .filter((t) => !imp.technologyIds.includes(t.id))
                .map((t) => (
                  <option key={t.id} value={t.id}>
                    {String(t.values.title)} · {String(t.values.state)}
                  </option>
                ))}
            </select>
          )}
          {linkedTech.length ? (
            linkedTech.map((t) => (
              <TechnologyEditor
                key={t.id}
                row={t}
                planning={planning}
                editable={editable}
                onUnlink={() =>
                  set({
                    technologyIds: imp.technologyIds.filter((x) => x !== t.id),
                  })
                }
              />
            ))
          ) : (
            <p className="text-meta text-muted-foreground">
              No technology required.
            </p>
          )}
        </Sub>

        <Sub
          title="Other costs"
          aside={
            !showCosts && editable ? (
              <LinkButton onClick={() => setShowCosts(true)}>
                Services or other costs
              </LinkButton>
            ) : null
          }
        >
          {showCosts ? (
            <div className="grid grid-cols-2 gap-2">
              <MoneyField
                label="One-time (services, contractors)"
                value={imp.oneTimeCost}
                disabled={!editable}
                onCommit={(n) => set({ oneTimeCost: n })}
              />
              <MoneyField
                label="Annual recurring"
                value={imp.recurringCost}
                disabled={!editable}
                onCommit={(n) => set({ recurringCost: n })}
              />
            </div>
          ) : (
            <p className="text-meta text-muted-foreground">
              None beyond technology.
            </p>
          )}
        </Sub>

        <Sub
          title="Ongoing operational effort"
          aside={
            !showRecurring && editable ? (
              <LinkButton onClick={() => setShowRecurring(true)}>
                Recurring hours
              </LinkButton>
            ) : null
          }
        >
          {showRecurring ? (
            <RecurringField
              value={imp.recurringHoursPerMonth}
              team={teamLabel(imp.teamId ?? labor.lines[0]?.teamId ?? null)}
              disabled={!editable}
              onCommit={(n) => set({ recurringHoursPerMonth: n })}
            />
          ) : (
            <p className="text-meta text-muted-foreground">
              No change to operational workload.
            </p>
          )}
        </Sub>

        <Sub title="Schedule">
          <div className="grid grid-cols-2 gap-2">
            <label className="block">
              <span className="mb-1 block text-meta font-medium text-muted-foreground">
                Desired completion
              </span>
              <select
                className="form-input h-8 py-0 text-dense"
                value={imp.targetPeriod ?? ""}
                disabled={!editable}
                onChange={(e) => set({ targetPeriod: e.target.value || null })}
              >
                <option value="">Not set</option>
                {periods.map((p) => (
                  <option key={p.value} value={p.value}>
                    {p.label}
                  </option>
                ))}
              </select>
            </label>
            <div>
              <span className="mb-1 block text-meta font-medium text-muted-foreground">
                Forecast completion
              </span>
              <p
                className={cn(
                  "text-dense",
                  forecast && forecastTone[forecast.state],
                )}
              >
                {forecast
                  ? forecast.endQ != null
                    ? `${quarterLabel(forecast.endQ)} (start ${quarterLabel(forecast.startQ!)})`
                    : forecastLabels[forecast.state]
                  : "Calculating…"}
              </p>
            </div>
          </div>
          {forecast?.reasons.length ? (
            <ul className="list-disc pl-4 text-meta text-muted-foreground">
              {forecast.reasons.map((r) => (
                <li key={r}>{r}</li>
              ))}
            </ul>
          ) : null}
          {ready && (
            <p className="text-meta text-muted-foreground">
              Planning readiness:{" "}
              <span className="font-medium text-foreground">
                {readinessLabels[ready.level]}
              </span>
              {ready.missing.length
                ? ` — missing ${ready.missing.join(", ").toLowerCase()}`
                : ""}
            </p>
          )}
          {showDates ? (
            <div className="grid grid-cols-2 gap-2">
              <DateField
                label="Committed start"
                value={imp.startDate}
                disabled={!editable}
                onCommit={(d) => set({ startDate: d })}
              />
              <DateField
                label="Committed completion"
                value={imp.endDate}
                disabled={!editable}
                onCommit={(d) => set({ endDate: d })}
              />
            </div>
          ) : editable ? (
            <LinkButton onClick={() => setShowDates(true)}>
              Committed dates
            </LinkButton>
          ) : null}
        </Sub>
      </div>
    </div>
  );
}

function LaborBreakdown({
  efforts,
  teams,
  editable,
  onChange,
}: {
  efforts: TeamEffort[];
  teams: { value: string; label: string }[];
  editable: boolean;
  onChange: (next: TeamEffort[]) => void;
}) {
  const total = efforts.reduce((s, e) => s + e.hours, 0);
  const patch = (i: number, p: Partial<TeamEffort>) =>
    onChange(efforts.map((e, n) => (n === i ? { ...e, ...p } : e)));
  return (
    <table className="w-full table-fixed text-dense">
      <thead>
        <tr className="text-left text-meta text-muted-foreground">
          <th className="font-medium">Team</th>
          <th className="font-medium">Role (optional)</th>
          <th className="w-20 text-right font-medium">Hours</th>
          <th className="w-7" />
        </tr>
      </thead>
      <tbody>
        {efforts.map((e, i) => (
          <tr key={`${e.teamId}-${e.role}-${i}`}>
            <td>
              <CellSelect
                label="Labor team"
                value={e.teamId}
                options={teams}
                disabled={!editable}
                onChange={(teamId) => patch(i, { teamId })}
              />
            </td>
            <td>
              <CellInput
                label="Role"
                value={e.role}
                placeholder="Whole team"
                disabled={!editable}
                onCommit={(role) => patch(i, { role: role.slice(0, 100) })}
              />
            </td>
            <td>
              <CellInput
                label="Labor hours"
                value={String(e.hours)}
                align="right"
                disabled={!editable}
                onCommit={(t) => {
                  const n = numOrNull(t);
                  if (n != null && n > 0) patch(i, { hours: n });
                }}
              />
            </td>
            <td>
              {editable && (
                <button
                  type="button"
                  aria-label="Remove labor line"
                  className="grid size-7 place-items-center text-muted-foreground hover:text-foreground"
                  onClick={() => onChange(efforts.filter((_, n) => n !== i))}
                >
                  <X className="size-3.5" />
                </button>
              )}
            </td>
          </tr>
        ))}
      </tbody>
      <tfoot>
        <tr className="border-t border-hairline">
          <td colSpan={2} className="pt-1">
            {editable && (
              <LinkButton
                onClick={() =>
                  onChange([
                    ...efforts,
                    {
                      teamId: teams[0]?.value ?? "",
                      role: "",
                      hours: 40,
                      startDate: null,
                      endDate: null,
                      notes: "",
                    },
                  ])
                }
              >
                Add team or role
              </LinkButton>
            )}
          </td>
          <td className="pt-1 text-right font-medium tabular">
            {Math.round(total).toLocaleString()}
          </td>
          <td />
        </tr>
        {efforts.some((e) => !e.role) && (
          <tr>
            <td colSpan={4} className="text-meta text-muted-foreground">
              Lines without a role are team-level; role requirements stay
              undetermined.
            </td>
          </tr>
        )}
      </tfoot>
    </table>
  );
}

function MoneyField({
  label,
  value,
  disabled,
  onCommit,
}: {
  label: string;
  value: number | null;
  disabled: boolean;
  onCommit: (n: number | null) => void;
}) {
  return (
    <label className="block">
      <span className="mb-0.5 block text-meta text-muted-foreground">
        {label}
      </span>
      <CellInput
        label={label}
        value={value == null ? "" : String(value)}
        placeholder="Unknown"
        align="right"
        disabled={disabled}
        className="border-hairline bg-card"
        onCommit={(t) => {
          const n = numOrNull(t);
          if (n == null || (n >= 0 && !Number.isNaN(n))) onCommit(n);
        }}
      />
    </label>
  );
}
function DateField({
  label,
  value,
  disabled,
  onCommit,
}: {
  label: string;
  value: string | null;
  disabled: boolean;
  onCommit: (d: string | null) => void;
}) {
  return (
    <label className="block">
      <span className="mb-0.5 block text-meta text-muted-foreground">
        {label}
      </span>
      <input
        type="date"
        className="form-input h-8 py-0 text-dense"
        value={value ?? ""}
        disabled={disabled}
        onChange={(e) => onCommit(e.target.value || null)}
      />
    </label>
  );
}
function RecurringField({
  value,
  team,
  disabled,
  onCommit,
}: {
  value: number | null;
  team: string;
  disabled: boolean;
  onCommit: (n: number | null) => void;
}) {
  const saving = (value ?? 0) < 0;
  const magnitude = value == null ? "" : String(Math.abs(value));
  return (
    <div className="flex items-center gap-2 text-dense">
      <select
        aria-label="Adds or saves operational hours"
        className="form-input h-8 w-28 py-0 text-dense"
        value={saving ? "save" : "add"}
        disabled={disabled}
        onChange={(e) =>
          value != null &&
          onCommit(Math.abs(value) * (e.target.value === "save" ? -1 : 1))
        }
      >
        <option value="add">Adds</option>
        <option value="save">Saves</option>
      </select>
      <span className="w-20">
        <CellInput
          label="Recurring hours per month"
          value={magnitude}
          placeholder="0"
          align="right"
          disabled={disabled}
          className="border-hairline bg-card"
          onCommit={(t) => {
            const n = numOrNull(t);
            if (n == null) onCommit(null);
            else if (n >= 0) onCommit(saving ? -n : n);
          }}
        />
      </span>
      <span className="text-muted-foreground">
        hours / month for {team} once operational
      </span>
    </div>
  );
}

const techStateOptions = [
  { value: "proposed", label: "New purchase" },
  { value: "existing", label: "Existing technology" },
];
const decisionOptions = [
  { value: "acquisition", label: "New" },
  { value: "replacement", label: "Replacement" },
  { value: "expansion", label: "Expansion" },
  { value: "optimization", label: "Optimization" },
];

function TechnologyEditor({
  row,
  planning,
  editable,
  onUnlink,
}: {
  row: PlanningRow;
  planning: CapabilityPlanning;
  editable: boolean;
  onUnlink: () => void;
}) {
  const v = row.values;
  const options = readProductOptions(v.productOptions);
  const cost = technologyCost(v);
  const existing = v.state === "existing";
  const set = (
    patch: Record<string, string | number | null | ProductOption[]>,
  ) => planning.update("technology", row.id, patch);
  const setOptions = (
    next: ProductOption[],
    selected = v.selectedOption as string | null,
  ) =>
    set({
      productOptions: next,
      selectedOption: next.some((o) => o.name === selected) ? selected : null,
    });
  const [newOption, setNewOption] = useState("");
  return (
    <div className="space-y-2 rounded-md border border-hairline bg-card p-2.5">
      <div className="flex items-center gap-1">
        <span className="min-w-0 flex-1">
          <CellInput
            label="Technology requirement"
            value={String(v.title)}
            disabled={!editable}
            className="font-medium"
            onCommit={(t) => t && set({ title: t.slice(0, 150) })}
          />
        </span>
        {editable && (
          <button
            type="button"
            aria-label={`Unlink ${String(v.title)}`}
            title="Unlink from this improvement (the technology record is kept)"
            className="grid size-7 shrink-0 place-items-center text-muted-foreground hover:text-foreground"
            onClick={onUnlink}
          >
            <X className="size-3.5" />
          </button>
        )}
      </div>
      <div className="flex gap-2">
        <span className="w-40">
          <CellSelect
            label="Technology type"
            value={existing ? "existing" : "proposed"}
            options={techStateOptions}
            disabled={!editable}
            className="border-hairline"
            onChange={(state) => set({ state })}
          />
        </span>
        {!existing && (
          <span className="w-32">
            <CellSelect
              label="Technology decision"
              value={String(v.decision ?? "acquisition")}
              options={decisionOptions}
              disabled={!editable}
              className="border-hairline"
              onChange={(decision) => set({ decision })}
            />
          </span>
        )}
      </div>
      {existing ? (
        <p className="text-meta text-muted-foreground">
          Existing technology: its current costs stay in the baseline and are
          not counted again.
        </p>
      ) : (
        <>
          {!options.length && (
            <div className="grid grid-cols-2 gap-2">
              <MoneyField
                label="Estimated one-time cost"
                value={
                  v.implementationCost == null
                    ? null
                    : Number(v.implementationCost)
                }
                disabled={!editable}
                onCommit={(n) => set({ implementationCost: n })}
              />
              <MoneyField
                label="Estimated annual cost"
                value={
                  v.annualLicenseCost == null
                    ? null
                    : Number(v.annualLicenseCost)
                }
                disabled={!editable}
                onCommit={(n) => set({ annualLicenseCost: n })}
              />
            </div>
          )}
          {options.length > 0 && (
            <table className="w-full table-fixed text-dense">
              <thead>
                <tr className="text-left text-meta text-muted-foreground">
                  <th className="w-14 font-medium">Planned</th>
                  <th className="font-medium">Product option</th>
                  <th className="w-24 text-right font-medium">One-time</th>
                  <th className="w-24 text-right font-medium">Annual</th>
                  <th className="w-7" />
                </tr>
              </thead>
              <tbody>
                {options.map((o, i) => (
                  <tr key={o.name}>
                    <td className="text-center">
                      <input
                        type="radio"
                        name={`selected-${row.id}`}
                        aria-label={`Plan with ${o.name}`}
                        disabled={!editable}
                        checked={v.selectedOption === o.name}
                        onChange={() => set({ selectedOption: o.name })}
                      />
                    </td>
                    <td>
                      <CellInput
                        label="Product name"
                        value={o.name}
                        disabled={!editable}
                        onCommit={(name) => {
                          if (
                            !name ||
                            options.some((x, n) => n !== i && x.name === name)
                          )
                            return;
                          setOptions(
                            options.map((x, n) =>
                              n === i ? { ...x, name } : x,
                            ),
                            v.selectedOption === o.name
                              ? name
                              : (v.selectedOption as string | null),
                          );
                        }}
                      />
                    </td>
                    {(["oneTimeCost", "annualCost"] as const).map((k) => (
                      <td key={k}>
                        <CellInput
                          label={`${o.name} ${k === "oneTimeCost" ? "one-time" : "annual"} cost`}
                          value={o[k] == null ? "" : String(o[k])}
                          placeholder="?"
                          align="right"
                          disabled={!editable}
                          onCommit={(t) => {
                            const n = numOrNull(t);
                            if (n == null || (n >= 0 && !Number.isNaN(n)))
                              setOptions(
                                options.map((x, m) =>
                                  m === i ? { ...x, [k]: n } : x,
                                ),
                              );
                          }}
                        />
                      </td>
                    ))}
                    <td>
                      {editable && (
                        <button
                          type="button"
                          aria-label={`Remove ${o.name}`}
                          className="grid size-7 place-items-center text-muted-foreground hover:text-foreground"
                          onClick={() =>
                            setOptions(options.filter((_, n) => n !== i))
                          }
                        >
                          <X className="size-3.5" />
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
          {editable && (
            <form
              className="flex gap-2"
              onSubmit={(e) => {
                e.preventDefault();
                const name = newOption.trim().slice(0, 150);
                if (!name || options.some((o) => o.name === name)) return;
                setOptions([
                  ...options,
                  { name, oneTimeCost: null, annualCost: null, notes: "" },
                ]);
                setNewOption("");
              }}
            >
              <input
                aria-label="Add product option"
                value={newOption}
                onChange={(e) => setNewOption(e.target.value)}
                placeholder="Add a candidate product (e.g. Axonius)"
                className="form-input h-7 flex-1 py-0 text-meta"
              />
              <Button
                type="submit"
                size="xs"
                variant="outline"
                disabled={!newOption.trim()}
              >
                Add option
              </Button>
            </form>
          )}
          <p className="text-meta text-muted-foreground">
            {cost.basis === "selected-option"
              ? `Planned with ${cost.product}: ${cost.oneTime == null ? "one-time undetermined" : money(cost.oneTime) + " one-time"}, ${cost.annual == null ? "annual undetermined" : money(cost.annual) + " / year"}. Other options are not costed.`
              : options.length
                ? "No product selected: the plan uses the requirement-level estimate, which is undetermined until entered."
                : cost.oneTime == null && cost.annual == null
                  ? "Costs undetermined — they are reported as unknown, not zero."
                  : "Requirement-level estimate used in the five-year plan."}
          </p>
          {options.length > 0 && !v.selectedOption && (
            <div className="grid grid-cols-2 gap-2">
              <MoneyField
                label="Requirement estimate · one-time"
                value={
                  v.implementationCost == null
                    ? null
                    : Number(v.implementationCost)
                }
                disabled={!editable}
                onCommit={(n) => set({ implementationCost: n })}
              />
              <MoneyField
                label="Requirement estimate · annual"
                value={
                  v.annualLicenseCost == null
                    ? null
                    : Number(v.annualLicenseCost)
                }
                disabled={!editable}
                onCommit={(n) => set({ annualLicenseCost: n })}
              />
            </div>
          )}
        </>
      )}
    </div>
  );
}
