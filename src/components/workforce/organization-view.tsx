"use client";
import { useHistorical } from "@/components/planning/historical-provider";
import {
  workforceSetKey,
  workforceMetrics,
} from "@/lib/domain/captured-workforce";
import { Fragment, useState } from "react";
import { Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { DataTable, Td, Th, Tr } from "@/components/ui/table";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetTitle,
} from "@/components/ui/sheet";
import { ScopedLink } from "@/components/scoped-link";
import { DeleteRecordButton } from "@/components/planning/delete-record-button";
import {
  leaderEligible,
  organizationPositions,
  type OrganizationLevel,
} from "@/lib/domain/workforce-hierarchy";
import { statusLabel, today } from "@/lib/domain/position-status";

import type { PositionView, WorkforceData } from "@/lib/domain/workforce";
import type { PositionContext } from "./positions-view";

type Node = {
  id: string;
  name: string;
  leadPositionId?: string | null;
  revision?: string;
  description?: string;
  departmentId?: string | null;
};
type Draft = {
  kind: "department" | "pillar";
  id: string;
  name: string;
  revision: string;
  description: string;
  departmentId: string | null;
  leadPositionId: string | null;
};

export function OrganizationView({
  data,
  canEdit,
  scopeKey,
  showCompensation,
  onChanged,
  onAddPosition,
  onEditPosition,
}: {
  data: WorkforceData;
  canEdit: boolean;
  scopeKey: string | null;
  showCompensation: boolean;
  onChanged: (message: string) => Promise<void>;
  onAddPosition: (context: PositionContext) => void;
  onEditPosition: (position: PositionView) => void;
}) {
  const historical = useHistorical();
  const [draft, setDraft] = useState<Draft | null>(null);
  const [saving, setSaving] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [error, setError] = useState("");
  const [saved, setSaved] = useState("");
  const pillars = data.pillars.filter((p) => !scopeKey || p.key === scopeKey);
  const departments = (data.departments ?? []).filter(
    (d) => !scopeKey || pillars.some((p) => p.departmentId === d.id),
  );
  const columns = showCompensation ? 7 : 6;

  function edit(kind: Draft["kind"], node?: Node) {
    setError("");
    setDraft({
      kind,
      id: node?.id ?? "",
      name: node?.name ?? "",
      revision: node?.revision ?? "",
      description: node?.description ?? "",
      departmentId: node?.departmentId ?? null,
      leadPositionId: node?.leadPositionId ?? null,
    });
  }
  async function save() {
    if (!draft || saving || deleting) return;
    setSaving(true);
    setError("");
    try {
      const values =
        draft.kind === "department"
          ? {
              name: draft.name,
              description: draft.description,
              leadPositionId: draft.leadPositionId,
            }
          : {
              name: draft.name,
              departmentId: draft.departmentId,
              leadPositionId: draft.leadPositionId,
            };
      const response = await fetch(
        `/api/workforce${draft.id ? `/${draft.id}` : ""}`,
        {
          method: draft.id ? "PATCH" : "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            kind: draft.kind,
            values,
            ...(draft.id ? { revision: draft.revision } : {}),
          }),
        },
      );
      const result = await response.json();
      if (!response.ok)
        throw new Error(result.error?.message ?? "Could not save organization");
      await onChanged("Organization saved");
      setSaved("Organization saved");
      setDraft(null);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not save organization");
    } finally {
      setSaving(false);
    }
  }
  function rows(level: OrganizationLevel, node: Node, depth: number) {
    const all = organizationPositions(data, level, node.id);
    // At pillar scope, the department row reports only the selected subtree.
    const positions =
      scopeKey && level === "department"
        ? all.filter((p) => pillars.some((x) => x.id === p.pillarId))
        : all;
    const direct = positions.filter((p) =>
      level === "department"
        ? p.departmentId === node.id
        : level === "pillar"
          ? p.pillarId === node.id && !p.teamId
          : p.teamId === node.id,
    );
    const leader = data.positions.find((p) => p.id === node.leadPositionId);
    const metrics = historical
      ? historical.dataset?.workforceResults?.sets[workforceSetKey(positions)]
      : workforceMetrics(positions, data, today());
    const counts = metrics?.counts,
      capacity = metrics?.capacity,
      costGroups = metrics?.costGroups;
    const context: PositionContext =
      level === "department"
        ? { departmentId: node.id, pillarId: null, teamId: null }
        : level === "pillar"
          ? { departmentId: null, pillarId: node.id, teamId: null }
          : { teamId: node.id };
    return (
      <Fragment key={`${level}:${node.id}`}>
        <Tr>
          <Td>
            <div style={{ paddingLeft: depth * 20 }}>
              <span className="text-meta text-muted-foreground">
                {level === "department"
                  ? "Department"
                  : level === "pillar"
                    ? "Pillar"
                    : "Team"}
              </span>
              <div className="font-medium">{node.name}</div>
            </div>
          </Td>
          <Td>
            {leader ? (
              <button
                type="button"
                disabled={!canEdit}
                className="text-left text-primary hover:underline"
                onClick={() => onEditPosition(leader)}
              >
                {leader.title}
                <span className="block text-meta text-muted-foreground">
                  {statusLabel(leader.status)}
                </span>
              </button>
            ) : (
              <span className="text-muted-foreground">No leader assigned</span>
            )}
          </Td>
          <Td align="right">{positions.length}</Td>
          <Td align="right">
            {counts?.filledFte.toFixed(2) ?? "Not captured"}
          </Td>
          <Td align="right">
            {capacity
              ? Math.round(capacity.capacityHours).toLocaleString()
              : "Not captured"}
            {capacity && capacity.missingCapacity > 0 && (
              <span className="block text-meta text-caution">
                {capacity.missingCapacity} unknown
              </span>
            )}
          </Td>
          {showCompensation && (
            <Td align="right">
              {costGroups?.length
                ? costGroups.map(({ currency, costs }) => (
                    <div key={currency}>
                      {currency}{" "}
                      {costs.authorized.toLocaleString("en-US", {
                        minimumFractionDigits: 2,
                        maximumFractionDigits: 2,
                      })}
                      {costs.unknown.authorized > 0 && (
                        <span className="block text-meta text-caution">
                          {costs.unknown.authorized} unknown
                        </span>
                      )}
                    </div>
                  ))
                : metrics
                  ? "—"
                  : "Not captured"}
            </Td>
          )}
          <Td>
            <div className="flex flex-wrap justify-end gap-1">
              {level === "team" ? (
                <ScopedLink
                  className="text-meta text-primary hover:underline"
                  href="/workforce?view=teams"
                >
                  Team capacity
                </ScopedLink>
              ) : (
                canEdit && (
                  <Button
                    variant="ghost"
                    size="sm"
                    aria-label={`Edit ${node.name}`}
                    onClick={() => edit(level, node)}
                  >
                    Edit
                  </Button>
                )
              )}
              {canEdit && !(scopeKey && level === "department") && (
                <Button
                  variant="ghost"
                  size="sm"
                  aria-label={`Add position to ${node.name}`}
                  onClick={() => onAddPosition(context)}
                >
                  <Plus aria-hidden="true" />
                  Position
                </Button>
              )}
            </div>
          </Td>
        </Tr>
        {direct.length > 0 && !(scopeKey && level === "department") && (
          <Tr>
            <Td colSpan={columns}>
              <details
                className="text-dense"
                style={{ marginLeft: depth * 20 + 16 }}
              >
                <summary className="cursor-pointer text-muted-foreground">
                  {direct.length} direct{" "}
                  {direct.length === 1 ? "position" : "positions"}
                </summary>
                <ul className="mt-2 space-y-1">
                  {direct.map((p) => (
                    <li key={p.id}>
                      <button
                        type="button"
                        disabled={!canEdit}
                        onClick={() => onEditPosition(p)}
                        className="text-primary hover:underline"
                      >
                        {p.title}
                      </button>
                      <span className="ml-2 text-meta text-muted-foreground">
                        {statusLabel(p.status)}
                        {p.managerPositionId
                          ? ` · Reports to ${data.positions.find((x) => x.id === p.managerPositionId)?.title ?? "Unassigned"}`
                          : ""}
                      </span>
                    </li>
                  ))}
                </ul>
              </details>
            </Td>
          </Tr>
        )}
        {level === "department" &&
          pillars
            .filter((p) => p.departmentId === node.id)
            .map((p) => rows("pillar", p, depth + 1))}
        {level === "pillar" &&
          (data.teams ?? [])
            .filter((t) => t.pillarId === node.id)
            .map((t) => rows("team", t, depth + 1))}
      </Fragment>
    );
  }
  return (
    <div className="space-y-3">
      <div className="flex items-start justify-between gap-4">
        <p className="max-w-3xl text-dense text-muted-foreground">
          Department → Pillar → Team. A position can lead both its pillar and
          its team. Parent totals include descendant positions once; each row is
          a rollup, so do not add parent and child totals together.
          {scopeKey ? " Department totals show the selected pillar only." : ""}
        </p>
        {canEdit && !scopeKey && (
          <Button size="sm" onClick={() => edit("department")}>
            <Plus aria-hidden="true" />
            Add department
          </Button>
        )}
      </div>
      <p role="status" className="text-dense text-positive">
        {saved}
      </p>
      <DataTable caption="Workforce organization" minWidth={1000}>
        <thead>
          <tr>
            <Th>Organizational unit</Th>
            <Th>Leader</Th>
            <Th align="right">Positions</Th>
            <Th align="right">Filled FTE</Th>
            <Th align="right">Productive h / yr</Th>
            {showCompensation && <Th align="right">Authorized cost / yr</Th>}
            <Th align="right">Actions</Th>
          </tr>
        </thead>
        <tbody>
          {departments.map((d) => rows("department", d, 0))}
          {pillars
            .filter((p) => !p.departmentId)
            .map((p) => rows("pillar", p, 0))}
          {departments.length === 0 && pillars.length === 0 && (
            <Tr>
              <Td colSpan={columns}>
                No organizational units yet. Add a department to begin.
              </Td>
            </Tr>
          )}
        </tbody>
      </DataTable>
      <p className="text-meta text-muted-foreground">
        Set reporting lines in each position’s “Reports to position” field.
        Productive hours include filled positions; leadership assignment adds no
        extra capacity. Organizational departments do not change financial
        department settings.
      </p>
      <Sheet
        open={!!draft}
        onOpenChange={(open) => {
          if (!open && !saving && !deleting) setDraft(null);
        }}
      >
        <SheetContent className="overflow-y-auto p-5 data-[side=right]:w-[540px] data-[side=right]:sm:max-w-[540px]">
          <SheetTitle>
            {draft?.id ? `Edit ${draft.name}` : "Add department"}
          </SheetTitle>
          <SheetDescription>
            Assign organizational ownership and a position as leader.
          </SheetDescription>
          {draft && (
            <form
              className="mt-5 space-y-4"
              onSubmit={(e) => {
                e.preventDefault();
                void save();
              }}
            >
              <fieldset className="space-y-4" disabled={saving || deleting}>
                {draft.kind === "department" ? (
                  <>
                    <label className="block">
                      Department name
                      <input
                        required
                        maxLength={150}
                        className="form-input mt-1"
                        value={draft.name}
                        onChange={(e) =>
                          setDraft({ ...draft, name: e.target.value })
                        }
                      />
                    </label>
                    <label className="block">
                      Description
                      <textarea
                        maxLength={4000}
                        className="form-input mt-1"
                        value={draft.description}
                        onChange={(e) =>
                          setDraft({ ...draft, description: e.target.value })
                        }
                      />
                    </label>
                  </>
                ) : (
                  <>
                    <label className="block">
                      Pillar name
                      <input
                        required
                        maxLength={100}
                        className="form-input mt-1"
                        value={draft.name}
                        onChange={(e) =>
                          setDraft({ ...draft, name: e.target.value })
                        }
                      />
                    </label>
                    <label className="block">
                      Department
                      <select
                        className="form-input mt-1"
                        value={draft.departmentId ?? ""}
                        onChange={(e) =>
                          setDraft({
                            ...draft,
                            departmentId: e.target.value || null,
                          })
                        }
                      >
                        <option value="">No department</option>
                        {(data.departments ?? []).map((d) => (
                          <option key={d.id} value={d.id}>
                            {d.name}
                          </option>
                        ))}
                      </select>
                    </label>
                  </>
                )}
                <label className="block">
                  {draft.kind === "department"
                    ? "Department leader"
                    : "Pillar leader"}
                  <select
                    className="form-input mt-1"
                    disabled={!draft.id}
                    value={draft.leadPositionId ?? ""}
                    onChange={(e) =>
                      setDraft({
                        ...draft,
                        leadPositionId: e.target.value || null,
                      })
                    }
                  >
                    <option value="">No leader assigned</option>
                    {data.positions
                      .filter(
                        (p) =>
                          leaderEligible(p, draft.kind, draft.id) ||
                          p.id === draft.leadPositionId,
                      )
                      .map((p) => (
                        <option key={p.id} value={p.id}>
                          {p.title} · {statusLabel(p.status)}
                        </option>
                      ))}
                  </select>
                </label>
                <p className="text-meta text-muted-foreground">
                  {draft.kind === "pillar"
                    ? "Choose an existing position within this pillar, including a team lead. Leadership does not move the position or add headcount, cost or hours."
                    : "Choose a position sitting directly in this department. For a new department, save it first, then add or assign a position."}
                </p>
                {error && (
                  <p role="alert" className="text-dense text-critical">
                    {error}
                  </p>
                )}
                <div className="flex justify-end gap-2">
                  <Button
                    type="button"
                    variant="outline"
                    onClick={() => setDraft(null)}
                  >
                    Cancel
                  </Button>
                  <Button type="submit">{saving ? "Saving…" : "Save"}</Button>
                </div>
              </fieldset>
              {draft.kind === "department" && draft.id && (
                <DeleteRecordButton
                  url={`/api/workforce/${draft.id}`}
                  body={{ kind: "department", revision: draft.revision }}
                  label={draft.name}
                  onBusy={setDeleting}
                  onError={setError}
                  disabled={saving || deleting}
                  onDeleted={() => {
                    setDraft(null);
                    void onChanged("Department deleted");
                  }}
                />
              )}
            </form>
          )}
        </SheetContent>
      </Sheet>
    </div>
  );
}
