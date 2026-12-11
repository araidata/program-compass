"use client";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { DeleteRecordButton } from "@/components/planning/delete-record-button";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetTitle,
} from "@/components/ui/sheet";
import { teamCapacity } from "@/lib/domain/team-capacity";
import type { TeamView, WorkforceData } from "@/lib/domain/workforce";
import { TeamLeadSelect } from "./team-lead-select";
import { applyTeamBau } from "./team-bau";

/** A new team, preset to a pillar. */
export function blankTeam(pillarId: string): TeamView {
  return {
    id: "",
    revision: "",
    name: "",
    pillarId,
    leadPositionId: null,
    description: "",
    active: true,
    responsibilityCount: 0,
  };
}

/** Edit a team: name, pillar, lead, purpose and its BAU share of capacity. */
export function TeamSheet({
  data,
  team,
  year,
  canEdit,
  onClose,
  onChanged,
}: {
  data: WorkforceData;
  team: TeamView | null;
  year: number;
  canEdit: boolean;
  onClose: () => void;
  onChanged: (message: string) => Promise<void>;
}) {
  return (
    <Sheet
      open={team !== null}
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
    >
      <SheetContent className="overflow-y-auto p-5 data-[side=right]:w-[460px] data-[side=right]:sm:max-w-[460px]">
        <SheetTitle>{team?.id ? "Edit team" : "Add team"}</SheetTitle>
        <SheetDescription>
          A team sits in one pillar. Its filled positions provide the capacity.
        </SheetDescription>
        {team && (
          <TeamForm
            key={team.id || team.pillarId}
            data={data}
            initial={team}
            year={year}
            canEdit={canEdit}
            onClose={onClose}
            onChanged={onChanged}
          />
        )}
      </SheetContent>
    </Sheet>
  );
}

function TeamForm({
  data,
  initial,
  year,
  canEdit,
  onClose,
  onChanged,
}: {
  data: WorkforceData;
  initial: TeamView;
  year: number;
  canEdit: boolean;
  onClose: () => void;
  onChanged: (message: string) => Promise<void>;
}) {
  const [team, setTeam] = useState(initial);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const cap = initial.id
    ? teamCapacity(
        initial,
        {
          positions: data.positions,
          bauWork: data.bauWork ?? [],
          efforts: data.teamEfforts ?? [],
          defaultProductiveHours: data.defaultProductiveHours ?? null,
        },
        year,
      )
    : null;
  const startShare = cap?.bauPct == null ? null : Math.round(cap.bauPct * 100);
  const [share, setShare] = useState(startShare ?? 0);
  const members = data.positions.filter(
    (p) => p.teamId === initial.id && p.status !== "eliminated",
  );
  async function save() {
    setBusy(true);
    setError("");
    try {
      const { id, revision, ...values } = team;
      const body = { ...values } as Record<string, unknown>;
      delete body.responsibilityCount;
      const response = await fetch(`/api/workforce${id ? `/${id}` : ""}`, {
        method: id ? "PATCH" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          kind: "team",
          values: body,
          ...(id ? { revision } : {}),
        }),
      });
      const result = await response.json();
      if (!response.ok)
        throw new Error(result.error?.message ?? "Could not save the team");
      let message = "Team saved";
      if (id && startShare !== null && share !== startShare) {
        const skipped = await applyTeamBau(data, [id], share / 100, year);
        if (skipped.length)
          message = `Team saved. Its other BAU already exceeds ${share}%.`;
      }
      onClose();
      await onChanged(message);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not save the team");
    } finally {
      setBusy(false);
    }
  }
  const departments = data.departments ?? [];
  const pillarOptions = (departmentId: string | null) =>
    data.pillars
      .filter((p) => (p.departmentId ?? null) === departmentId)
      .map((p) => (
        <option key={p.id} value={p.id}>
          {p.name}
        </option>
      ));
  return (
    <form
      className="mt-5 space-y-4 text-dense [&_label]:font-medium"
      onSubmit={(e) => {
        e.preventDefault();
        void save();
      }}
    >
      <fieldset disabled={!canEdit || busy} className="space-y-4">
        <label className="block">
          Team name
          <input
            required
            maxLength={150}
            className="form-input mt-1"
            value={team.name}
            onChange={(e) => setTeam({ ...team, name: e.target.value })}
          />
        </label>
        <label className="block">
          Pillar
          <select
            required
            className="form-input mt-1"
            value={team.pillarId}
            onChange={(e) => setTeam({ ...team, pillarId: e.target.value })}
          >
            {departments.map((d) => (
              <optgroup key={d.id} label={d.name}>
                {pillarOptions(d.id)}
              </optgroup>
            ))}
            {pillarOptions(null).length > 0 && (
              <optgroup label="No department">{pillarOptions(null)}</optgroup>
            )}
          </select>
        </label>
        <label className="block">
          Team lead
          <TeamLeadSelect
            className="form-input mt-1"
            teamId={team.id || "__new_team__"}
            value={team.leadPositionId}
            positions={data.positions}
            pillars={data.pillars}
            onChange={(leadPositionId) => setTeam({ ...team, leadPositionId })}
          />
          {!team.id && (
            <span className="mt-1 block font-normal text-meta text-muted-foreground">
              Choose a lead after positions are assigned to the team.
            </span>
          )}
        </label>
        <label className="block">
          What the team does
          <textarea
            rows={3}
            maxLength={4000}
            className="form-input mt-1"
            value={team.description}
            onChange={(e) => setTeam({ ...team, description: e.target.value })}
          />
        </label>
        {cap && startShare !== null && (
          <label className="block">
            BAU share of capacity:{" "}
            <span className="tabular font-semibold">{share}%</span>
            <input
              type="range"
              min={0}
              max={100}
              step={5}
              value={share}
              onChange={(e) => setShare(Number(e.target.value))}
              className="mt-2 w-full accent-[var(--work-ops)]"
              aria-label="BAU share of capacity"
            />
            <span className="mt-1 block font-normal text-meta text-muted-foreground">
              {Math.round(cap.capacityHours).toLocaleString("en-US")} h capacity
              in {year} · {members.length} position
              {members.length === 1 ? "" : "s"}. Saving sets the team&apos;s BAU
              allowance; position BAU is kept.
            </span>
          </label>
        )}
        <label className="flex gap-2">
          <input
            type="checkbox"
            checked={team.active}
            onChange={(e) => setTeam({ ...team, active: e.target.checked })}
          />
          Active
        </label>
      </fieldset>
      {error && (
        <p role="alert" className="text-critical">
          {error}
        </p>
      )}
      <div className="sticky bottom-0 -mx-5 flex items-center gap-2 border-t bg-popover px-5 py-3">
        {canEdit && (
          <Button type="submit" disabled={busy}>
            {busy ? "Saving…" : "Save team"}
          </Button>
        )}
        <Button
          type="button"
          variant="outline"
          disabled={busy}
          onClick={onClose}
        >
          {canEdit ? "Cancel" : "Close"}
        </Button>
        {canEdit &&
          team.id &&
          (members.length ? (
            <span className="ml-auto text-meta text-muted-foreground">
              Move its {members.length} positions to delete it
            </span>
          ) : (
            <DeleteRecordButton
              url={`/api/workforce/${team.id}`}
              body={{ kind: "team", revision: team.revision }}
              label="team"
              disabled={busy}
              onBusy={setBusy}
              onError={setError}
              onDeleted={() => {
                onClose();
                void onChanged("Team deleted");
              }}
            />
          ))}
      </div>
    </form>
  );
}
