"use client";
import { Fragment, useState } from "react";
import { ChevronDown, ChevronRight, Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Metric, MetricStrip } from "@/components/ui/metric";
import { DataTable, EmptyRow, Td, Th, Tr } from "@/components/ui/table";
import { FilterSelect, Toolbar } from "@/components/ui/toolbar";
import { DeleteRecordButton } from "@/components/planning/delete-record-button";
import { RowActions } from "@/components/ui/row-actions";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetTitle,
} from "@/components/ui/sheet";
import { cn } from "@/lib/utils";
import { teamCapacity, type TeamCapacity } from "@/lib/domain/team-capacity";
import type {
  BauView,
  PositionView,
  TeamView,
  WorkforceData,
} from "@/lib/domain/workforce";
import { positionStatusMeta, statusLabel } from "@/lib/domain/position-status";
import { useHistorical } from "@/components/planning/historical-provider";
import { activityDemand } from "@/lib/domain/capacity";
import { ScopedLink } from "@/components/scoped-link";
import { TeamLeadSelect } from "./team-lead-select";

type Draft =
  { kind: "team"; value: TeamView } | { kind: "bau"; value: BauView };

const hours = (n: number | null) =>
  n == null
    ? "Unknown"
    : Math.round(n).toLocaleString("en-US", { maximumFractionDigits: 0 });
const pct = (n: number | null) =>
  n === null ? "—" : `${Math.round(n * 100)}%`;

/**
 * Teams, their roles and recurring BAU load. Capacity comes from filled authorized
 * positions; BAU and scheduled initiative effort are subtracted to show what is left
 * and how many additional FTE the work needs.
 */
export function TeamsView({
  data,
  canEdit,
  scopeKey,
  onChanged,
  onEditPosition,
}: {
  data: WorkforceData;
  canEdit: boolean;
  scopeKey: string | null;
  onChanged: (message: string) => Promise<void>;
  onEditPosition: (p: PositionView) => void;
}) {
  const historical = useHistorical();
  const thisYear = Number(
    historical?.dataset?.capturedAt.slice(0, 4) ?? new Date().getFullYear(),
  );
  const [year, setYear] = useState(thisYear);
  const [open, setOpen] = useState<Set<string>>(new Set());
  const [draft, setDraft] = useState<Draft | null>(null);
  const [saving, setSaving] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [error, setError] = useState("");
  const [effortFrequency, setEffortFrequency] = useState(1);
  const [effortVolume, setEffortVolume] = useState(1);
  const [effortHours, setEffortHours] = useState(0);
  const [estimate, setEstimate] = useState({
    fixedHours: 0,
    growth: 1,
    outsourcedHours: 0,
    automatedHours: 0,
  });
  const estimated = activityDemand({
    volume: effortVolume,
    frequency: effortFrequency,
    hoursPerUnit: effortHours,
    projectHours: 0,
    productiveHoursPerFte: null,
    ...estimate,
  });
  const estimatedHours = estimated.hours ?? 0;
  const busy = saving || deleting;
  const teams = data.teams ?? [];
  const bauWork = data.bauWork ?? [];
  const defaultHours = data.defaultProductiveHours ?? null;
  function leadLabel(team: TeamView) {
    const position = data.positions.find((p) => p.id === team.leadPositionId);
    if (position) return position.title;
    return null;
  }

  const visible = teams.filter(
    (t) =>
      !scopeKey ||
      data.pillars.find((p) => p.id === t.pillarId)?.key === scopeKey,
  );
  const rows = visible.map((t) => ({
    team: t,
    cap: historical
      ? historical.dataset?.workforceResults?.teams[year]?.[t.id]
      : teamCapacity(
          t,
          {
            positions: data.positions,
            bauWork,
            efforts: data.teamEfforts ?? [],
            defaultProductiveHours: defaultHours,
          },
          year,
        ),
  }));
  const unassigned = data.positions.filter(
    (p) =>
      !p.teamId &&
      p.status !== "eliminated" &&
      (!scopeKey ||
        data.pillars.find((x) => x.id === p.pillarId)?.key === scopeKey),
  );
  const unavailable = rows.some((row) => !row.cap);
  const knownRows = rows.filter(
    (row): row is typeof row & { cap: TeamCapacity } => !!row.cap,
  );
  const totals = knownRows.reduce(
    (s, { cap }) => ({
      capacity: s.capacity + cap.capacityHours,
      bau: s.bau + cap.bauHours,
      initiative: s.initiative + cap.initiativeHours,
      fte: s.fte + (cap.fteNeeded ?? 0),
      missing: s.missing + cap.missingCapacity,
      unknownFte: s.unknownFte + (cap.fteNeeded == null ? 1 : 0),
    }),
    { capacity: 0, bau: 0, initiative: 0, fte: 0, missing: 0, unknownFte: 0 },
  );

  function toggle(id: string) {
    setOpen((s) => {
      const next = new Set(s);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }
  function newTeam() {
    setError("");
    setDraft({
      kind: "team",
      value: {
        id: "",
        revision: "",
        name: "",
        pillarId:
          data.pillars.find((p) => p.key === scopeKey)?.id ??
          data.pillars[0]?.id ??
          "",
        leadPositionId: null,
        description: "",
        active: true,
        responsibilityCount: 0,
      },
    });
  }
  function newBau(positionId: string | null, teamId?: string) {
    setError("");
    setDraft({
      kind: "bau",
      value: {
        id: "",
        revision: "",
        positionId,
        teamId: teamId ?? null,
        title: "",
        hoursPerYear: 0,
        notes: "",
        active: true,
      },
    });
  }
  async function save() {
    if (!draft || busy) return;
    setSaving(true);
    setError("");
    try {
      const { id, revision, ...rest } = draft.value;
      const values = { ...rest } as Record<string, unknown>;
      delete values.responsibilityCount;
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
      setDraft(null);
      await onChanged(draft.kind === "team" ? "Team saved" : "BAU work saved");
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not save");
    } finally {
      setSaving(false);
    }
  }

  const byPillar = data.pillars
    .map((p) => ({
      pillar: p,
      rows: knownRows.filter((r) => r.team.pillarId === p.id),
    }))
    .filter((g) => g.rows.length);

  if (unavailable)
    return (
      <p role="note">
        Team capacity was not captured for this year. Recorded positions and BAU
        remain available in the Positions view.
      </p>
    );
  return (
    <div className="space-y-4">
      <MetricStrip columns={4}>
        <Metric
          label="Team capacity"
          value={
            totals.missing
              ? `${hours(totals.capacity)} + unknown`
              : hours(totals.capacity)
          }
          unit="h"
          detail={`Filled roles, ${year}`}
        />
        <Metric
          label="Spent on BAU"
          value={
            totals.missing
              ? "Unknown"
              : pct(totals.capacity ? totals.bau / totals.capacity : null)
          }
          detail={`${hours(totals.bau)} h of recurring work`}
        />
        <Metric
          label="Operational work"
          value={hours(totals.bau)}
          unit="h"
          detail={`Annual hours, ${year}`}
        />
        <Metric
          label="Available before initiatives"
          value={
            totals.missing ? "Unknown" : hours(totals.capacity - totals.bau)
          }
          unit="h"
          detail="See Capacity Plan for delivery and staffing"
        />
      </MetricStrip>
      <p className="text-dense">
        <ScopedLink
          className="text-primary hover:underline"
          href="/roadmap/capacity"
        >
          Capacity Plan: delivery forecasts and staffing requirements →
        </ScopedLink>
      </p>
      <Toolbar
        actions={
          canEdit ? (
            <Button size="sm" onClick={newTeam}>
              <Plus aria-hidden="true" />
              Add team
            </Button>
          ) : null
        }
      >
        <FilterSelect
          label="Calendar year"
          value={String(year)}
          onChange={(v) => setYear(Number(v))}
        >
          {[0, 1, 2, 3, 4].map((i) => (
            <option key={i} value={thisYear + i}>
              {thisYear + i}
            </option>
          ))}
        </FilterSelect>
        <p className="text-meta text-muted-foreground">
          Capacity = filled positions × FTE × productive hours (default{" "}
          {hours(defaultHours)} h). Available = capacity − BAU. Initiative
          delivery and staffing requirements are calculated in Capacity Plan.
        </p>
      </Toolbar>
      <DataTable caption="Teams, BAU load and remaining capacity">
        <thead>
          <tr>
            <Th className="w-[24%]">Team</Th>
            <Th>Lead</Th>
            <Th align="right">Roles</Th>
            <Th align="right">FTE</Th>
            <Th align="right">Capacity h</Th>
            <Th align="right">BAU h</Th>
            <Th align="right">BAU %</Th>
            <Th align="right">Available h</Th>
            {canEdit && (
              <Th className="w-16" align="right">
                <span className="sr-only">Actions</span>
              </Th>
            )}
          </tr>
        </thead>
        <tbody>
          {byPillar.map(({ pillar, rows: group }) => (
            <Fragment key={pillar.id}>
              <tr>
                <th
                  colSpan={canEdit ? 9 : 8}
                  scope="colgroup"
                  className="border-b bg-muted/50 px-4 py-1.5 text-left text-meta font-medium text-muted-foreground"
                >
                  {pillar.name}
                </th>
              </tr>
              {group.map(({ team, cap }) => (
                <TeamRows
                  key={team.id}
                  team={team}
                  cap={cap}
                  expanded={open.has(team.id)}
                  onToggle={() => toggle(team.id)}
                  lead={leadLabel(team)}
                  bauWork={bauWork}
                  positions={data.positions}
                  canEdit={canEdit}
                  onEditTeam={() => {
                    setError("");
                    setDraft({
                      kind: "team",
                      value: {
                        ...team,
                        leadPositionId: team.leadPositionId ?? null,
                      },
                    });
                  }}
                  onEditPosition={onEditPosition}
                  onAddBau={newBau}
                  onEditBau={(b) => {
                    setError("");
                    setDraft({ kind: "bau", value: { ...b } });
                  }}
                  onDeleted={(what) => void onChanged(`${what} deleted`)}
                />
              ))}
            </Fragment>
          ))}
          {!rows.length && (
            <EmptyRow
              colSpan={canEdit ? 9 : 8}
              title="No teams yet"
              description="Add a team, then assign positions to it from the position editor."
            />
          )}
        </tbody>
      </DataTable>
      {unassigned.length > 0 && (
        <section className="space-y-2">
          <h2 className="text-section">Positions outside teams</h2>
          <p className="text-meta text-muted-foreground">
            Direct pillar and department positions retain their operational
            work. Capacity Plan includes their delivery pools.
          </p>
          {unassigned.map((p) => (
            <div key={p.id} className="border-t border-hairline py-2">
              <div className="flex items-center justify-between">
                <button
                  type="button"
                  className="text-dense font-medium hover:underline"
                  disabled={!canEdit}
                  onClick={() => onEditPosition(p)}
                >
                  {p.title}
                </button>
                {canEdit && (
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => newBau(p.id)}
                  >
                    Add work
                  </Button>
                )}
              </div>
              {bauWork
                .filter((b) => b.positionId === p.id)
                .map((b) => (
                  <div
                    key={b.id}
                    className="flex items-center justify-between py-1 text-dense"
                  >
                    <span>
                      {b.title} · {hours(b.hoursPerYear)} h / year
                      {!b.active && " · Inactive"}
                    </span>
                    {canEdit && (
                      <RowActions
                        name={b.title}
                        onEdit={() =>
                          setDraft({ kind: "bau", value: { ...b } })
                        }
                        url={`/api/workforce/${b.id}`}
                        body={{ kind: "bau", revision: b.revision }}
                        onDeleted={() =>
                          void onChanged("Operational work deleted")
                        }
                      />
                    )}
                  </div>
                ))}
            </div>
          ))}
        </section>
      )}
      <Sheet
        open={draft !== null}
        onOpenChange={(o) => {
          if (!o && !busy) setDraft(null);
        }}
      >
        <SheetContent className="overflow-y-auto p-5 data-[side=right]:w-[480px] data-[side=right]:sm:max-w-[480px]">
          <SheetTitle>
            {draft?.value.id ? "Edit" : "Add"}{" "}
            {draft?.kind === "team" ? "team" : "BAU work"}
          </SheetTitle>
          <SheetDescription>
            {draft?.kind === "team"
              ? "A team sits in one pillar. Its positions provide the capacity."
              : `Recurring work for ${data.positions.find((p) => p.id === draft?.value.positionId)?.title ?? "this role"}. Enter the hours it takes in a typical year.`}
          </SheetDescription>
          {draft && (
            <form
              className="mt-5 space-y-4 text-dense [&_label]:font-medium"
              onSubmit={(e) => {
                e.preventDefault();
                void save();
              }}
            >
              {draft.kind === "team" ? (
                <>
                  <label className="block">
                    Team name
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
                    Pillar
                    <select
                      required
                      className="form-input mt-1"
                      value={draft.value.pillarId}
                      onChange={(e) =>
                        setDraft({
                          ...draft,
                          value: { ...draft.value, pillarId: e.target.value },
                        })
                      }
                    >
                      {data.pillars.map((p) => (
                        <option key={p.id} value={p.id}>
                          {p.name}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label className="block">
                    Team lead
                    <TeamLeadSelect
                      className="form-input mt-1"
                      teamId={draft.value.id || "__new_team__"}
                      value={draft.value.leadPositionId}
                      positions={data.positions}
                      pillars={data.pillars}
                      onChange={(leadPositionId) =>
                        setDraft({
                          ...draft,
                          value: {
                            ...draft.value,
                            leadPositionId,
                          },
                        })
                      }
                    />
                  </label>
                  <label className="block">
                    What the team does
                    <textarea
                      rows={3}
                      maxLength={4000}
                      className="form-input mt-1"
                      value={draft.value.description}
                      onChange={(e) =>
                        setDraft({
                          ...draft,
                          value: {
                            ...draft.value,
                            description: e.target.value,
                          },
                        })
                      }
                    />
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
                    Work belongs to
                    <select
                      className="form-input mt-1"
                      value={
                        draft.value.positionId
                          ? `position:${draft.value.positionId}`
                          : `team:${draft.value.teamId ?? ""}`
                      }
                      onChange={(e) => {
                        const [kind, ...parts] = e.target.value.split(":");
                        const id = parts.join(":");
                        setDraft({
                          ...draft,
                          value: {
                            ...draft.value,
                            positionId: kind === "position" ? id : null,
                            teamId: kind === "team" ? id : null,
                          },
                        });
                      }}
                    >
                      <optgroup label="Teams">
                        {visible.map((t) => (
                          <option key={t.id} value={`team:${t.id}`}>
                            {t.name} · pooled work
                          </option>
                        ))}
                      </optgroup>
                      <optgroup label="Positions">
                        {data.positions
                          .filter(
                            (p) =>
                              !scopeKey ||
                              data.pillars.find((k) => k.id === p.pillarId)
                                ?.key === scopeKey,
                          )
                          .map((p) => (
                            <option key={p.id} value={`position:${p.id}`}>
                              {p.title}
                            </option>
                          ))}
                      </optgroup>
                    </select>
                  </label>
                  <label className="block">
                    Work
                    <input
                      required
                      maxLength={200}
                      placeholder="e.g. Firewall change reviews"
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
                    Hours per year
                    <input
                      required
                      type="number"
                      min="0.01"
                      max={draft.value.positionId ? 8784 : 99999999.99}
                      step="0.01"
                      className="form-input mt-1"
                      aria-label="Hours per year"
                      value={draft.value.hoursPerYear || ""}
                      onChange={(e) =>
                        setDraft({
                          ...draft,
                          value: {
                            ...draft.value,
                            hoursPerYear: Number(e.target.value),
                          },
                        })
                      }
                    />
                    <span className="mt-1 block font-normal text-meta text-muted-foreground">
                      4 h a week ≈ 200 h a year. A full year of one person is
                      about {hours(defaultHours)} productive hours.
                    </span>
                  </label>
                  <details className="pc-disclosure">
                    <summary>Estimate recurring effort</summary>
                    <div className="space-y-3 p-3">
                      <label className="block">
                        Frequency
                        <select
                          aria-label="Frequency"
                          className="form-input"
                          value={effortFrequency}
                          onChange={(e) =>
                            setEffortFrequency(Number(e.target.value))
                          }
                        >
                          <option value={1}>Annual / annual volume</option>
                          <option value={4}>Quarterly</option>
                          <option value={12}>Monthly</option>
                        </select>
                      </label>
                      <label className="block">
                        Occurrences per period
                        <input
                          className="form-input"
                          type="number"
                          min="0"
                          value={effortVolume}
                          onChange={(e) =>
                            setEffortVolume(Number(e.target.value))
                          }
                        />
                      </label>
                      <label className="block">
                        Hours per occurrence
                        <input
                          className="form-input"
                          type="number"
                          min="0"
                          step="0.25"
                          value={effortHours}
                          onChange={(e) =>
                            setEffortHours(Number(e.target.value))
                          }
                        />
                      </label>
                      <div className="grid grid-cols-2 gap-3">
                        {(
                          [
                            { key: "fixedHours", label: "Fixed annual hours" },
                            { key: "growth", label: "Growth multiplier" },
                            {
                              key: "outsourcedHours",
                              label: "Distinct outsourced hours",
                            },
                            {
                              key: "automatedHours",
                              label: "Distinct automated hours",
                            },
                          ] as const
                        ).map(({ key, label }) => (
                          <label key={key}>
                            {label}
                            <input
                              type="number"
                              min="0"
                              step="0.01"
                              className="form-input mt-1"
                              value={estimate[key]}
                              onChange={(e) =>
                                setEstimate({
                                  ...estimate,
                                  [key]: Number(e.target.value),
                                })
                              }
                            />
                          </label>
                        ))}
                      </div>
                      <p className="text-meta text-muted-foreground">
                        (Volume × frequency × hours + fixed hours) × growth −
                        outsourced − automated hours. Record each reduction
                        once.
                      </p>
                      <Button
                        type="button"
                        disabled={
                          estimatedHours <= 0 ||
                          estimatedHours >
                            (draft.value.positionId ? 8784 : 99999999.99)
                        }
                        onClick={() =>
                          setDraft({
                            ...draft,
                            value: {
                              ...draft.value,
                              hoursPerYear: estimatedHours,
                              notes:
                                `${draft.value.notes}\nEstimate: (${effortVolume} × ${effortFrequency} × ${effortHours} + ${estimate.fixedHours}) × ${estimate.growth} − ${estimate.outsourcedHours} − ${estimate.automatedHours} = ${estimatedHours} annual hours.`
                                  .trim()
                                  .slice(0, 4000),
                            },
                          })
                        }
                      >
                        Use {hours(estimatedHours)} annual hours
                      </Button>
                    </div>
                  </details>
                  <div className="grid grid-cols-2 gap-3">
                    {(["startDate", "endDate"] as const).map((key) => (
                      <label key={key}>
                        {key === "startDate"
                          ? "Applicable from"
                          : "Applicable through"}
                        <input
                          aria-label={
                            key === "startDate"
                              ? "Operational workload start"
                              : "Operational workload end"
                          }
                          className="form-input"
                          type="date"
                          value={draft.value[key] ?? ""}
                          onChange={(e) =>
                            setDraft({
                              ...draft,
                              value: {
                                ...draft.value,
                                [key]: e.target.value || null,
                              },
                            })
                          }
                        />
                      </label>
                    ))}
                  </div>
                  <label className="block">
                    Notes
                    <textarea
                      rows={3}
                      maxLength={4000}
                      className="form-input mt-1"
                      value={draft.value.notes}
                      onChange={(e) =>
                        setDraft({
                          ...draft,
                          value: { ...draft.value, notes: e.target.value },
                        })
                      }
                    />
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
                    Counts toward BAU load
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
                    label={draft.kind === "team" ? "team" : "BAU work"}
                    disabled={busy}
                    onBusy={setDeleting}
                    onError={setError}
                    onDeleted={() => {
                      setDraft(null);
                      void onChanged("Deleted");
                    }}
                  />
                )}
              </div>
            </form>
          )}
        </SheetContent>
      </Sheet>
    </div>
  );
}

function TeamRows({
  team,
  cap,
  expanded,
  onToggle,
  lead,
  bauWork,
  positions,
  canEdit,
  onEditTeam,
  onEditPosition,
  onAddBau,
  onEditBau,
  onDeleted,
}: {
  team: TeamView;
  cap: TeamCapacity;
  expanded: boolean;
  onToggle: () => void;
  lead: string | null;
  bauWork: BauView[];
  positions: PositionView[];
  canEdit: boolean;
  onEditTeam: () => void;
  onEditPosition: (p: PositionView) => void;
  onAddBau: (positionId: string | null, teamId?: string) => void;
  onEditBau: (b: BauView) => void;
  onDeleted: (what: string) => void;
}) {
  const negative = (n: number) => (n < 0 ? "text-critical font-medium" : "");
  const Chevron = expanded ? ChevronDown : ChevronRight;
  return (
    <>
      <Tr selected={expanded}>
        <Td>
          <div className="flex items-start gap-1.5">
            <button
              type="button"
              aria-expanded={expanded}
              aria-label={`${expanded ? "Collapse" : "Expand"} ${team.name}`}
              onClick={onToggle}
              className="mt-0.5 rounded-sm text-muted-foreground hover:text-foreground focus-visible:outline-2 focus-visible:outline-ring"
            >
              <Chevron className="size-4" aria-hidden="true" />
            </button>
            <div className="min-w-0">
              <button
                type="button"
                onClick={canEdit ? onEditTeam : onToggle}
                className="text-left font-medium text-foreground hover:text-primary hover:underline"
              >
                {team.name}
              </button>
              {!team.active && (
                <Badge tone="muted" className="ml-2">
                  Inactive
                </Badge>
              )}
              {team.description && (
                <p className="mt-0.5 line-clamp-2 text-meta text-muted-foreground">
                  {team.description}
                </p>
              )}
            </div>
          </div>
        </Td>
        <Td className="whitespace-nowrap text-muted-foreground">
          {lead ?? <span className="text-subtle-foreground">No lead</span>}
        </Td>
        <Td align="right" className="tabular whitespace-nowrap">
          {cap.filledRoles}
          {cap.openRoles > 0 && (
            <span className="text-caution"> +{cap.openRoles} open</span>
          )}
        </Td>
        <Td align="right" className="tabular">
          {cap.filledFte.toFixed(1)}
        </Td>
        <Td align="right" className="tabular">
          {cap.missingCapacity
            ? `${hours(cap.capacityHours)} + unknown`
            : hours(cap.capacityHours)}
        </Td>
        <Td align="right" className="tabular">
          {hours(cap.bauHours)}
        </Td>
        <Td
          align="right"
          className={cn(
            "tabular",
            (cap.bauPct ?? 0) > 1 && "text-critical font-medium",
          )}
        >
          {pct(cap.bauPct)}
        </Td>
        <Td
          align="right"
          className={cn("tabular", negative(cap.availableHours))}
        >
          {cap.missingCapacity ? "Unknown" : hours(cap.availableHours)}
        </Td>
        {canEdit && (
          <Td align="right">
            <RowActions
              name={team.name}
              onEdit={onEditTeam}
              url={`/api/workforce/${team.id}`}
              body={{ kind: "team", revision: team.revision }}
              onDeleted={() => onDeleted("Team")}
            />
          </Td>
        )}
      </Tr>
      {expanded && (
        <tr>
          <td
            colSpan={canEdit ? 9 : 8}
            className="border-b bg-muted/30 px-4 py-3 pl-10"
          >
            <div className="space-y-4">
              <table className="w-full text-dense">
                <caption className="mb-1 text-left text-meta font-medium text-muted-foreground">
                  Roles in {team.name}
                </caption>
                <thead className="text-meta text-muted-foreground">
                  <tr>
                    <th className="py-1 text-left font-medium">Role</th>
                    <th className="py-1 text-left font-medium">Status</th>
                    <th className="py-1 text-right font-medium">FTE</th>
                    <th className="py-1 text-right font-medium">Capacity h</th>
                    <th className="py-1 text-right font-medium">BAU h</th>
                    <th className="py-1 text-right font-medium">BAU %</th>
                    <th className="py-1 text-right font-medium">Available h</th>
                    <th className="py-1 pl-4 text-left font-medium">
                      BAU work
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {cap.roles.map((r) => {
                    const p = positions.find((x) => x.id === r.positionId)!;
                    const items = bauWork.filter(
                      (b) => b.positionId === r.positionId,
                    );
                    return (
                      <tr
                        key={r.positionId}
                        className="border-t border-hairline align-top"
                      >
                        <td className="py-1.5">
                          <button
                            type="button"
                            disabled={!canEdit}
                            onClick={() => onEditPosition(p)}
                            className="text-left font-medium hover:text-primary hover:underline disabled:no-underline disabled:hover:text-foreground"
                          >
                            {r.title}
                          </button>
                        </td>
                        <td className="py-1.5">
                          <Badge tone={positionStatusMeta[r.status].tone}>
                            {statusLabel(r.status)}
                          </Badge>
                        </td>
                        <td className="py-1.5 text-right tabular">
                          {r.fte.toFixed(2)}
                        </td>
                        <td
                          className={cn(
                            "py-1.5 text-right tabular",
                            !r.filled && "text-subtle-foreground",
                          )}
                          title={
                            r.filled ? undefined : "Not counted until filled"
                          }
                        >
                          {r.capacityKnown ? hours(r.capacityHours) : "Unknown"}
                        </td>
                        <td className="py-1.5 text-right tabular">
                          {hours(r.bauHours)}
                        </td>
                        <td
                          className={cn(
                            "py-1.5 text-right tabular",
                            (r.bauPct ?? 0) > 1 && "text-critical font-medium",
                          )}
                        >
                          {pct(r.bauPct)}
                        </td>
                        <td
                          className={cn(
                            "py-1.5 text-right tabular",
                            !r.filled
                              ? "text-subtle-foreground"
                              : r.availableHours < 0 &&
                                  "text-critical font-medium",
                          )}
                          title={
                            r.filled ? undefined : "Not counted until filled"
                          }
                        >
                          {r.capacityKnown
                            ? hours(r.availableHours)
                            : "Unknown"}
                        </td>
                        <td className="py-1.5 pl-4">
                          <ul className="space-y-0.5">
                            {items.map((b) => (
                              <li key={b.id} className="flex items-start gap-1">
                                <span className="min-w-0 flex-1">
                                  <button
                                    type="button"
                                    disabled={!canEdit}
                                    onClick={() => onEditBau(b)}
                                    className={cn(
                                      "text-left hover:text-primary hover:underline disabled:no-underline disabled:hover:text-foreground",
                                      !b.active &&
                                        "text-subtle-foreground line-through",
                                    )}
                                  >
                                    {b.title}
                                  </button>{" "}
                                  <span className="text-meta text-muted-foreground tabular">
                                    {hours(b.hoursPerYear)} h
                                    {(b.startDate || b.endDate) && (
                                      <span className="block">
                                        {b.startDate ?? "Ongoing"} –{" "}
                                        {b.endDate ?? "Ongoing"}
                                      </span>
                                    )}
                                  </span>
                                </span>
                                {canEdit && (
                                  <RowActions
                                    name={b.title}
                                    onEdit={() => onEditBau(b)}
                                    url={`/api/workforce/${b.id}`}
                                    body={{ kind: "bau", revision: b.revision }}
                                    onDeleted={() => onDeleted("BAU work")}
                                  />
                                )}
                              </li>
                            ))}
                          </ul>
                          {canEdit && (
                            <button
                              type="button"
                              onClick={() => onAddBau(r.positionId)}
                              className="mt-0.5 text-meta text-primary hover:underline"
                            >
                              + Add BAU work
                            </button>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                  {!cap.roles.length && (
                    <tr>
                      <td colSpan={8} className="py-2 text-muted-foreground">
                        No positions in this team. Open a position and choose
                        this team.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <p className="text-meta font-medium text-muted-foreground">
                    Team operational work
                  </p>
                  {canEdit && (
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => onAddBau(null, team.id)}
                    >
                      Add team work
                    </Button>
                  )}
                </div>
                <p className="text-meta text-muted-foreground">
                  Shared work is counted once for the team, independently of its
                  staffing.
                </p>
                {bauWork
                  .filter((b) => b.teamId === team.id && !b.positionId)
                  .map((b) => (
                    <div
                      key={b.id}
                      className="flex items-center justify-between border-t border-hairline py-2 text-dense"
                    >
                      <button
                        type="button"
                        disabled={!canEdit}
                        className="text-left hover:underline"
                        onClick={() => onEditBau(b)}
                      >
                        {b.title}
                        {!b.active && " · Inactive"}
                      </button>
                      <span className="tabular">
                        {hours(b.hoursPerYear)} h / year
                      </span>
                      {canEdit && (
                        <RowActions
                          name={b.title}
                          onEdit={() => onEditBau(b)}
                          url={`/api/workforce/${b.id}`}
                          body={{ kind: "bau", revision: b.revision }}
                          onDeleted={() => onDeleted("Operational work")}
                        />
                      )}
                    </div>
                  ))}
              </div>
            </div>
          </td>
        </tr>
      )}
    </>
  );
}
