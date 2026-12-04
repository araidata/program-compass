"use client";
import { TeamLeadSelect } from "@/components/workforce/team-lead-select";
import type { PositionView } from "@/lib/domain/workforce";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { DataTable, Td, Th, Tr } from "@/components/ui/table";

export type TeamRow = {
  id: string;
  name: string;
  pillarId: string;
  leadPositionId?: string | null;
  legacyLead?: string | null;
  description: string;
  active: boolean;
  revision: string;
  positionCount: number;
};
type Pillar = { id: string; name: string };
type Position = Pick<PositionView, "id" | "title" | "status" | "pillarId">;
type Values = Omit<TeamRow, "id" | "revision" | "positionCount" | "legacyLead">;

async function send(url: string, method: string, body: unknown) {
  const response = await fetch(url, {
    method,
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  if (response.ok) return;
  const result = await response.json().catch(() => null);
  throw new Error(result?.error?.message ?? "Unable to save");
}

/**
 * One place to rename pillars and teams and change each team's pillar, lead,
 * description and active state. Saves through the same APIs as the Workforce
 * Teams view, so names change everywhere they are shown.
 */
export function TeamSettings({
  pillars,
  teams,
  positions,
}: {
  pillars: Pillar[];
  teams: TeamRow[];
  positions: Position[];
}) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState("");
  const [error, setError] = useState("");
  async function run(action: () => Promise<void>, done: string) {
    setBusy(true);
    setStatus("");
    setError("");
    try {
      await action();
      setStatus(done);
      router.refresh();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Unable to save");
    } finally {
      setBusy(false);
    }
  }
  return (
    <section
      className="space-y-5 rounded-lg border bg-card p-5"
      aria-labelledby="teams-heading"
    >
      <div>
        <h2 id="teams-heading" className="text-section">
          Pillars and teams
        </h2>
        <p className="mt-1 text-dense text-muted-foreground">
          Names saved here are used on every page. Inactive teams stay on
          existing records but are not offered for new work. A team with
          positions, responsibilities, capabilities or initiative effort cannot
          be deleted; move those first or mark it inactive.
        </p>
      </div>
      {error && (
        <p role="alert" className="text-dense text-destructive">
          {error}
        </p>
      )}
      <p role="status" aria-live="polite" className="text-dense">
        {status}
      </p>
      {pillars.map((pillar) => (
        <PillarBlock
          key={pillar.id}
          pillar={pillar}
          pillars={pillars}
          positions={positions}
          teams={teams.filter((t) => t.pillarId === pillar.id)}
          busy={busy}
          run={run}
        />
      ))}
    </section>
  );
}

function PillarBlock({
  pillar,
  pillars,
  positions,
  teams,
  busy,
  run,
}: {
  pillar: Pillar;
  pillars: Pillar[];
  positions: Position[];
  teams: TeamRow[];
  busy: boolean;
  run: (action: () => Promise<void>, done: string) => Promise<void>;
}) {
  const [name, setName] = useState(pillar.name);
  const [adding, setAdding] = useState(false);
  return (
    <div className="space-y-2 border-t border-hairline pt-4">
      <form
        className="flex items-end gap-2"
        onSubmit={(event) => {
          event.preventDefault();
          void run(
            () => send(`/api/pillars/${pillar.id}`, "PATCH", { name }),
            `Pillar renamed to ${name.trim()}.`,
          );
        }}
      >
        <label className="block text-dense font-medium">
          Pillar name
          <input
            className="form-input mt-1 block w-80"
            value={name}
            onChange={(e) => setName(e.target.value)}
            aria-label={`Name for pillar ${pillar.name}`}
            maxLength={100}
            required
          />
        </label>
        <Button
          type="submit"
          size="sm"
          variant="outline"
          disabled={busy || name.trim() === pillar.name}
        >
          Rename pillar
        </Button>
      </form>
      <DataTable
        caption={`Teams in ${pillar.name}`}
        tableClassName="table-fixed"
      >
        <thead>
          <tr>
            <Th className="w-[20%]">Team name</Th>
            <Th className="w-[23%]">Pillar</Th>
            <Th className="w-[17%]">Team lead</Th>
            <Th>Description</Th>
            <Th align="center" className="w-16">
              Active
            </Th>
            <Th align="right" className="w-36">
              <span className="sr-only">Actions</span>
            </Th>
          </tr>
        </thead>
        <tbody>
          {teams.map((team) => (
            <TeamEditRow
              key={`${team.id}-${team.revision}`}
              team={team}
              pillars={pillars}
              positions={positions}
              busy={busy}
              run={run}
            />
          ))}
          {adding ? (
            <TeamEditRow
              team={null}
              defaultPillarId={pillar.id}
              pillars={pillars}
              positions={positions}
              busy={busy}
              run={async (action, done) => {
                await run(action, done);
                setAdding(false);
              }}
              onCancel={() => setAdding(false)}
            />
          ) : null}
          {!teams.length && !adding ? (
            <Tr>
              <Td colSpan={6} className="text-muted-foreground">
                No teams in this pillar.
              </Td>
            </Tr>
          ) : null}
        </tbody>
      </DataTable>
      {!adding && (
        <Button
          size="sm"
          variant="outline"
          disabled={busy}
          onClick={() => setAdding(true)}
        >
          Add team to {pillar.name}
        </Button>
      )}
    </div>
  );
}

function TeamEditRow({
  team,
  defaultPillarId,
  pillars,
  positions,
  busy,
  run,
  onCancel,
}: {
  team: TeamRow | null;
  defaultPillarId?: string;
  pillars: Pillar[];
  positions: Position[];
  busy: boolean;
  run: (action: () => Promise<void>, done: string) => Promise<void>;
  onCancel?: () => void;
}) {
  const initial: Values = team
    ? {
        name: team.name,
        pillarId: team.pillarId,
        leadPositionId:
          team.leadPositionId ?? (team.legacyLead ? undefined : null),
        description: team.description,
        active: team.active,
      }
    : {
        name: "",
        pillarId: defaultPillarId ?? pillars[0]?.id ?? "",
        leadPositionId: null,
        description: "",
        active: true,
      };
  const [values, setValues] = useState(initial);
  const changed = JSON.stringify(values) !== JSON.stringify(initial);
  const label = team?.name || "new team";
  const set = (patch: Partial<Values>) =>
    setValues((v) => ({ ...v, ...patch }));
  function save() {
    const body = {
      kind: "team",
      values: { ...values, name: values.name.trim() },
      ...(team ? { revision: team.revision } : {}),
    };
    void run(
      () =>
        team
          ? send(`/api/workforce/${team.id}`, "PATCH", body)
          : send("/api/workforce", "POST", body),
      team ? `Saved ${values.name.trim()}.` : `Added ${values.name.trim()}.`,
    );
  }
  return (
    <Tr>
      <Td>
        <input
          className="form-input w-full"
          value={values.name}
          onChange={(e) => set({ name: e.target.value })}
          aria-label={`Team name for ${label}`}
          maxLength={150}
          required
        />
        {team ? (
          <span className="mt-1 block text-meta text-muted-foreground">
            {team.positionCount} position{team.positionCount === 1 ? "" : "s"}
          </span>
        ) : null}
      </Td>
      <Td>
        <select
          className="form-input w-full"
          value={values.pillarId}
          onChange={(e) => set({ pillarId: e.target.value })}
          aria-label={`Pillar for ${label}`}
        >
          {pillars.map((p) => (
            <option key={p.id} value={p.id}>
              {p.name}
            </option>
          ))}
        </select>
      </Td>
      <Td>
        <TeamLeadSelect
          className="form-input w-full"
          value={values.leadPositionId}
          onChange={(leadPositionId) => set({ leadPositionId })}
          positions={positions}
          pillars={pillars}
          legacyLead={team?.legacyLead}
          aria-label={`Team lead for ${label}`}
        />
      </Td>
      <Td>
        <input
          className="form-input w-full"
          value={values.description}
          onChange={(e) => set({ description: e.target.value })}
          aria-label={`Description for ${label}`}
          maxLength={4000}
        />
      </Td>
      <Td align="center">
        <input
          type="checkbox"
          checked={values.active}
          onChange={(e) => set({ active: e.target.checked })}
          aria-label={`${label} is active`}
        />
      </Td>
      <Td align="right" className="whitespace-nowrap">
        <div className="flex justify-end gap-1">
          <Button
            size="sm"
            disabled={
              busy || !values.name.trim() || (team !== null && !changed)
            }
            onClick={save}
            aria-label={team ? `Save ${team.name}` : "Add team"}
          >
            {team ? "Save" : "Add"}
          </Button>
          {team ? (
            <Button
              size="sm"
              variant="ghost"
              disabled={busy}
              aria-label={`Delete ${team.name}`}
              onClick={() => {
                if (!window.confirm(`Delete the team ${team.name}?`)) return;
                void run(
                  () =>
                    send(`/api/workforce/${team.id}`, "DELETE", {
                      kind: "team",
                      revision: team.revision,
                    }),
                  `Deleted ${team.name}.`,
                );
              }}
            >
              Delete
            </Button>
          ) : (
            <Button size="sm" variant="ghost" onClick={onCancel}>
              Cancel
            </Button>
          )}
        </div>
      </Td>
    </Tr>
  );
}
