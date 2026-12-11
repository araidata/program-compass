"use client";
import { useState } from "react";
import { ChevronDown, ChevronRight, Pencil, Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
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
import { applyTeamBau } from "./team-bau";
import { pillarColor } from "./pillar-color";

type Draft = { kind: "bau"; value: BauView };

const hours = (n: number | null) =>
  n == null
    ? "Unknown"
    : Math.round(n).toLocaleString("en-US", { maximumFractionDigits: 0 });
const pct = (n: number | null) =>
  n === null ? "—" : `${Math.round(n * 100)}%`;
const quick = [10, 20, 30, 40];

/**
 * Teams grouped by pillar with their BAU share of capacity. Tick teams, or a whole
 * pillar, to set BAU for all of them at once; expand a team for its roles and BAU work.
 */
export function TeamsView({
  data,
  canEdit,
  scopeKey,
  year,
  onYear,
  onChanged,
  onEditPosition,
  onEditTeam,
  onAddTeam,
}: {
  data: WorkforceData;
  canEdit: boolean;
  scopeKey: string | null;
  year: number;
  onYear: (year: number) => void;
  onChanged: (message: string) => Promise<void>;
  onEditPosition: (p: PositionView) => void;
  onEditTeam: (team: TeamView) => void;
  onAddTeam: (pillarId: string) => void;
}) {
  const historical = useHistorical();
  const thisYear = Number(
    historical?.dataset?.capturedAt.slice(0, 4) ?? new Date().getFullYear(),
  );
  const [open, setOpen] = useState<Set<string>>(new Set());
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [bulkShare, setBulkShare] = useState(25);
  const [draft, setDraft] = useState<Draft | null>(null);
  const [saving, setSaving] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [applying, setApplying] = useState(false);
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
  const busy = saving || deleting || applying;
  const teams = data.teams ?? [];
  const bauWork = data.bauWork ?? [];
  const defaultHours = data.defaultProductiveHours ?? null;
  const leadLabel = (team: TeamView) =>
    data.positions.find((p) => p.id === team.leadPositionId)?.title ?? null;

  const pillars = data.pillars.filter((p) => !scopeKey || p.key === scopeKey);
  const visible = teams.filter((t) => pillars.some((p) => p.id === t.pillarId));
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
  const knownRows = rows.filter(
    (row): row is typeof row & { cap: TeamCapacity } => !!row.cap,
  );

  function toggle(set: Set<string>, ids: string[], on: boolean) {
    const next = new Set(set);
    for (const id of ids) {
      if (on) next.add(id);
      else next.delete(id);
    }
    return next;
  }
  async function setBau(teamIds: string[], share: number) {
    if (busy || !teamIds.length) return;
    setApplying(true);
    setError("");
    try {
      const skipped = await applyTeamBau(data, teamIds, share / 100, year);
      setSelected(new Set());
      await onChanged(
        skipped.length
          ? `BAU set to ${share}%. Skipped ${skipped.length} team${skipped.length === 1 ? "" : "s"} with no capacity or more BAU already recorded: ${skipped.join(", ")}.`
          : `BAU set to ${share}% for ${teamIds.length} team${teamIds.length === 1 ? "" : "s"}`,
      );
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not set BAU");
      await onChanged("Some BAU changes may not have saved");
    } finally {
      setApplying(false);
    }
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
      const { id, revision, ...values } = draft.value;
      const response = await fetch(`/api/workforce${id ? `/${id}` : ""}`, {
        method: id ? "PATCH" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          kind: "bau",
          values,
          ...(id ? { revision } : {}),
        }),
      });
      const result = await response.json();
      if (!response.ok)
        throw new Error(result.error?.message ?? "Could not save");
      setDraft(null);
      await onChanged("BAU work saved");
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not save");
    } finally {
      setSaving(false);
    }
  }

  if (rows.some((row) => !row.cap))
    return (
      <p role="note">
        Team capacity was not captured for this year. Recorded positions and BAU
        remain available in the Positions view.
      </p>
    );
  const groups = pillars.map((pillar) => ({
    pillar,
    color: pillarColor(data.pillars, pillar.id),
    rows: knownRows
      .filter((r) => r.team.pillarId === pillar.id)
      .sort((a, b) => a.team.name.localeCompare(b.team.name)),
  }));
  return (
    <div className="wf-teams space-y-3">
      <div className="wf-bar">
        <label className="wf-meta flex items-center gap-2">
          Calendar year
          <select
            className="field"
            value={String(year)}
            onChange={(e) => onYear(Number(e.target.value))}
          >
            {[0, 1, 2, 3, 4].map((i) => (
              <option key={i} value={thisYear + i}>
                {thisYear + i}
              </option>
            ))}
          </select>
        </label>
        <p className="wf-meta grow">
          {canEdit
            ? "Tick teams, or a whole pillar, to set BAU for all of them at once. "
            : ""}
          Capacity = filled positions × FTE × productive hours (default{" "}
          {hours(defaultHours)} h). Free = capacity − BAU.
        </p>
        <span className="wf-legend">
          <i style={{ background: "var(--wf-bau)" }} /> BAU
          <i style={{ background: "var(--pri)" }} /> Free for initiatives
        </span>
      </div>
      {error && (
        <p role="alert" className="text-dense text-critical">
          {error}
        </p>
      )}
      {groups.map(({ pillar, color, rows: group }) => {
        const ids = group
          .filter((r) => r.cap.capacityHours > 0)
          .map((r) => r.team.id);
        const all = ids.length > 0 && ids.every((id) => selected.has(id));
        const cap = group.reduce((s, r) => s + r.cap.capacityHours, 0);
        const bau = group.reduce((s, r) => s + r.cap.bauHours, 0);
        const filled = group.reduce((s, r) => s + r.cap.filledRoles, 0);
        return (
          <section
            key={pillar.id}
            className="wf-group"
            style={{ "--c": color } as React.CSSProperties}
            aria-label={pillar.name}
          >
            <header className="wf-group-head">
              {canEdit && (
                <input
                  type="checkbox"
                  aria-label={`Select all teams in ${pillar.name}`}
                  checked={all}
                  disabled={!ids.length}
                  onChange={(e) =>
                    setSelected(toggle(selected, ids, e.target.checked))
                  }
                />
              )}
              <h3>{pillar.name}</h3>
              <span className="wf-meta">
                {group.length} team{group.length === 1 ? "" : "s"} · {filled}{" "}
                filled · {hours(cap)} h · BAU {pct(cap ? bau / cap : null)}
              </span>
              <span className="grow" />
              {canEdit && ids.length > 0 && (
                <span
                  className="wf-quick"
                  aria-label={`Set BAU for every team in ${pillar.name}`}
                >
                  <span className="wf-meta">Whole pillar</span>
                  {quick.map((v) => (
                    <button
                      key={v}
                      type="button"
                      disabled={busy}
                      onClick={() => void setBau(ids, v)}
                    >
                      {v}%
                    </button>
                  ))}
                </span>
              )}
              {canEdit && (
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => onAddTeam(pillar.id)}
                >
                  <Plus aria-hidden="true" />
                  Team
                </Button>
              )}
            </header>
            {group.length === 0 ? (
              <p className="wf-empty">No teams in this pillar yet.</p>
            ) : (
              <div role="table" aria-label={`Teams in ${pillar.name}`}>
                <div role="row" className="wf-row wf-row-head">
                  <span role="columnheader">
                    <span className="sr-only">Select</span>
                  </span>
                  <span role="columnheader">Team</span>
                  <span role="columnheader">Lead</span>
                  <span role="columnheader">People</span>
                  <span role="columnheader">Time split</span>
                  <span role="columnheader" className="text-right">
                    BAU
                  </span>
                  <span role="columnheader">
                    <span className="sr-only">Actions</span>
                  </span>
                </div>
                {group.map(({ team, cap }) => {
                  const expanded = open.has(team.id);
                  const Chevron = expanded ? ChevronDown : ChevronRight;
                  const share = cap.bauPct ?? 0;
                  const over = share > 1;
                  return (
                    <div key={team.id} role="rowgroup">
                      <div
                        role="row"
                        className={cn("wf-row", expanded && "is-open")}
                      >
                        <span role="cell">
                          {canEdit && (
                            <input
                              type="checkbox"
                              aria-label={`Select ${team.name}`}
                              disabled={cap.capacityHours <= 0}
                              checked={selected.has(team.id)}
                              onChange={(e) =>
                                setSelected(
                                  toggle(selected, [team.id], e.target.checked),
                                )
                              }
                            />
                          )}
                        </span>
                        <span role="cell" className="min-w-0">
                          <button
                            type="button"
                            className="wf-team-name"
                            aria-expanded={expanded}
                            onClick={() =>
                              setOpen(toggle(open, [team.id], !expanded))
                            }
                          >
                            <Chevron
                              className="size-4 shrink-0"
                              aria-hidden="true"
                            />
                            <span className="truncate">{team.name}</span>
                          </button>
                          {!team.active && (
                            <Badge tone="muted" className="ml-6">
                              Inactive
                            </Badge>
                          )}
                          {team.description && (
                            <span className="wf-desc">{team.description}</span>
                          )}
                        </span>
                        <span
                          role="cell"
                          className={leadLabel(team) ? "truncate" : "wf-muted"}
                        >
                          {leadLabel(team) ?? "No lead"}
                        </span>
                        <span role="cell" className="tabular">
                          {cap.filledRoles}
                          {cap.openRoles > 0 && (
                            <span className="text-caution">
                              {" "}
                              +{cap.openRoles} open
                            </span>
                          )}
                        </span>
                        <span role="cell">
                          {cap.capacityHours > 0 ? (
                            <>
                              <span
                                className="wf-split"
                                role="img"
                                aria-label={`${pct(cap.bauPct)} BAU, ${hours(cap.availableHours)} hours free`}
                              >
                                <i
                                  style={{
                                    width: `${Math.min(share, 1) * 100}%`,
                                    background: over
                                      ? "var(--danger, #e5484d)"
                                      : "var(--wf-bau)",
                                  }}
                                />
                                <i
                                  style={{ flex: 1, background: "var(--pri)" }}
                                />
                              </span>
                              <span className="wf-meta tabular">
                                {hours(cap.bauHours)} h BAU ·{" "}
                                <span
                                  className={
                                    cap.availableHours < 0
                                      ? "text-critical"
                                      : ""
                                  }
                                >
                                  {hours(cap.availableHours)} h free
                                </span>
                                {cap.missingCapacity
                                  ? " · some hours unknown"
                                  : ""}
                              </span>
                            </>
                          ) : (
                            <span className="wf-muted">
                              No filled positions
                            </span>
                          )}
                        </span>
                        <span
                          role="cell"
                          className={cn(
                            "wf-pct tabular",
                            over
                              ? "text-critical"
                              : share >= 0.4 && "text-caution",
                          )}
                        >
                          {cap.capacityHours > 0 ? pct(cap.bauPct) : "—"}
                        </span>
                        <span role="cell" className="wf-row-actions">
                          {canEdit && cap.capacityHours > 0 && (
                            <span className="wf-quick">
                              {[10, 25, 40].map((v) => (
                                <button
                                  key={v}
                                  type="button"
                                  disabled={busy}
                                  aria-label={`Set ${team.name} BAU to ${v}%`}
                                  onClick={() => void setBau([team.id], v)}
                                >
                                  {v}
                                </button>
                              ))}
                            </span>
                          )}
                          <button
                            type="button"
                            className="wf-icon"
                            aria-label={`${canEdit ? "Edit" : "View"} ${team.name}`}
                            onClick={() => onEditTeam(team)}
                          >
                            <Pencil className="size-3.5" aria-hidden="true" />
                          </button>
                        </span>
                      </div>
                      {expanded && (
                        <TeamDetail
                          team={team}
                          cap={cap}
                          bauWork={bauWork}
                          positions={data.positions}
                          canEdit={canEdit}
                          onEditPosition={onEditPosition}
                          onAddBau={newBau}
                          onEditBau={(b) => {
                            setError("");
                            setDraft({ kind: "bau", value: { ...b } });
                          }}
                          onDeleted={(what) =>
                            void onChanged(`${what} deleted`)
                          }
                        />
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </section>
        );
      })}
      {unassigned.length > 0 && (
        <section className="wf-group" aria-label="Positions outside teams">
          <header className="wf-group-head">
            <h3>Positions outside teams</h3>
            <span className="wf-meta">
              Direct pillar and department positions keep their own BAU work.
            </span>
          </header>
          {unassigned.map((p) => (
            <div key={p.id} className="wf-loose">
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
      {canEdit && selected.size > 0 && (
        <div
          className="wf-bulk"
          role="region"
          aria-label="Set BAU for selected teams"
        >
          <b>
            {selected.size} team{selected.size === 1 ? "" : "s"} selected
          </b>
          <label className="wf-meta flex items-center gap-2">
            Set BAU to
            <input
              type="range"
              min={0}
              max={80}
              step={5}
              value={bulkShare}
              onChange={(e) => setBulkShare(Number(e.target.value))}
              aria-label="BAU share for selected teams"
            />
          </label>
          <span className="wf-bulk-value tabular">{bulkShare}%</span>
          <span className="wf-quick">
            {quick.map((v) => (
              <button key={v} type="button" onClick={() => setBulkShare(v)}>
                {v}%
              </button>
            ))}
          </span>
          <Button
            size="sm"
            disabled={busy}
            onClick={() => void setBau([...selected], bulkShare)}
          >
            {applying ? "Applying…" : "Apply"}
          </Button>
          <Button
            size="sm"
            variant="outline"
            onClick={() => setSelected(new Set())}
          >
            Clear
          </Button>
        </div>
      )}
      <Sheet
        open={draft !== null}
        onOpenChange={(o) => {
          if (!o && !busy) setDraft(null);
        }}
      >
        <SheetContent className="overflow-y-auto p-5 data-[side=right]:w-[480px] data-[side=right]:sm:max-w-[480px]">
          <SheetTitle>{draft?.value.id ? "Edit" : "Add"} BAU work</SheetTitle>
          <SheetDescription>
            Recurring work in a typical year. Team work is counted once for the
            team; position work belongs to that role.
          </SheetDescription>
          {draft && (
            <form
              className="mt-5 space-y-4 text-dense [&_label]:font-medium"
              onSubmit={(e) => {
                e.preventDefault();
                void save();
              }}
            >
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
                        onChange={(e) => setEffortHours(Number(e.target.value))}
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
                      outsourced − automated hours. Record each reduction once.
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
                    body={{ kind: "bau", revision: draft.value.revision }}
                    label="BAU work"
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

function TeamDetail({
  team,
  cap,
  bauWork,
  positions,
  canEdit,
  onEditPosition,
  onAddBau,
  onEditBau,
  onDeleted,
}: {
  team: TeamView;
  cap: TeamCapacity;
  bauWork: BauView[];
  positions: PositionView[];
  canEdit: boolean;
  onEditPosition: (p: PositionView) => void;
  onAddBau: (positionId: string | null, teamId?: string) => void;
  onEditBau: (b: BauView) => void;
  onDeleted: (what: string) => void;
}) {
  return (
    <div className="wf-detail">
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
              <th className="py-1 pl-4 text-left font-medium">BAU work</th>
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
                    title={r.filled ? undefined : "Not counted until filled"}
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
                        : r.availableHours < 0 && "text-critical font-medium",
                    )}
                    title={r.filled ? undefined : "Not counted until filled"}
                  >
                    {r.capacityKnown ? hours(r.availableHours) : "Unknown"}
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
                  No positions in this team. Open a position and choose this
                  team.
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
    </div>
  );
}
