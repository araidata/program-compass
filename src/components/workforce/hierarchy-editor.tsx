"use client";
import { useState } from "react";
import { GripVertical, Pencil, Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { DeleteRecordButton } from "@/components/planning/delete-record-button";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetTitle,
} from "@/components/ui/sheet";
import type { TeamView, WorkforceData } from "@/lib/domain/workforce";
import { pillarColor } from "./pillar-color";

type Pillar = WorkforceData["pillars"][number];

/**
 * Department › Pillar › Team in one place. Drag a team to another pillar or a pillar to
 * another department, or use each row's menu; every change saves immediately.
 */
export function HierarchyEditor({
  open,
  data,
  onClose,
  onChanged,
  onEditTeam,
  onAddTeam,
}: {
  open: boolean;
  data: WorkforceData;
  onClose: () => void;
  onChanged: (message: string) => Promise<void>;
  onEditTeam: (team: TeamView) => void;
  onAddTeam: (pillarId: string) => void;
}) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [over, setOver] = useState<string | null>(null);
  const departments = data.departments ?? [];
  const live = data.positions.filter((p) => p.status !== "eliminated");

  async function send(
    url: string,
    method: string,
    body: unknown,
    message: string,
  ) {
    setBusy(true);
    setError("");
    try {
      const response = await fetch(url, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      const result = await response.json().catch(() => null);
      if (!response.ok)
        throw new Error(result?.error?.message ?? "Could not save");
      await onChanged(message);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not save");
    } finally {
      setBusy(false);
    }
  }
  const saveDepartment = (
    d: (typeof departments)[number],
    change: { name?: string; leadPositionId?: string | null },
  ) =>
    send(
      `/api/workforce/${d.id}`,
      "PATCH",
      {
        kind: "department",
        values: {
          name: d.name,
          description: d.description ?? "",
          leadPositionId: d.leadPositionId ?? null,
          ...change,
        },
        revision: d.revision,
      },
      "Department saved",
    );
  const savePillar = (
    p: Pillar,
    change: {
      name?: string;
      departmentId?: string | null;
      leadPositionId?: string | null;
    },
  ) =>
    send(
      `/api/workforce/${p.id}`,
      "PATCH",
      {
        kind: "pillar",
        values: {
          name: p.name,
          departmentId: p.departmentId ?? null,
          leadPositionId: p.leadPositionId ?? null,
          ...change,
        },
        revision: p.revision,
      },
      "departmentId" in change ? "Pillar moved" : "Pillar saved",
    );
  const moveTeam = (t: TeamView, pillarId: string) =>
    t.pillarId === pillarId
      ? Promise.resolve()
      : send(
          `/api/workforce/${t.id}`,
          "PATCH",
          {
            kind: "team",
            values: {
              name: t.name,
              pillarId,
              leadPositionId: t.leadPositionId ?? null,
              description: t.description,
              active: t.active,
            },
            revision: t.revision,
          },
          "Team moved",
        );
  function addDepartment() {
    let n = 1;
    while (departments.some((d) => d.name === `New department ${n}`)) n++;
    void send(
      "/api/workforce",
      "POST",
      {
        kind: "department",
        values: { name: `New department ${n}`, description: "" },
      },
      "Department added",
    );
  }
  function drop(
    e: React.DragEvent,
    target: { pillarId?: string; departmentId?: string | null },
  ) {
    e.preventDefault();
    setOver(null);
    const [kind, id] = e.dataTransfer.getData("text/plain").split(":");
    if (kind === "team" && target.pillarId) {
      const t = data.teams?.find((x) => x.id === id);
      if (t) void moveTeam(t, target.pillarId);
    }
    if (kind === "pillar" && target.departmentId !== undefined) {
      const p = data.pillars.find((x) => x.id === id);
      if (p && (p.departmentId ?? null) !== target.departmentId)
        void savePillar(p, { departmentId: target.departmentId });
    }
    e.stopPropagation();
  }
  const accepts = (e: React.DragEvent, kind: string, key: string) => {
    if (!e.dataTransfer.types.includes(`application/x-wf-${kind}`)) return;
    e.preventDefault();
    e.stopPropagation();
    setOver(key);
  };
  const text = (
    value: string,
    label: string,
    onSave: (v: string) => void,
    className = "",
  ) => (
    <input
      key={value}
      defaultValue={value}
      aria-label={label}
      maxLength={150}
      className={`field ${className}`}
      onBlur={(e) => {
        const v = e.target.value.trim();
        if (v && v !== value) onSave(v);
        else e.target.value = value;
      }}
      onKeyDown={(e) => {
        if (e.key === "Enter") e.currentTarget.blur();
        if (e.key === "Escape") {
          e.currentTarget.value = value;
          e.currentTarget.blur();
        }
      }}
    />
  );
  const leadSelect = (
    value: string | null | undefined,
    label: string,
    candidates: typeof live,
    onSave: (id: string | null) => void,
  ) => (
    <select
      className="field"
      aria-label={label}
      value={value ?? ""}
      onChange={(e) => onSave(e.target.value || null)}
    >
      <option value="">No lead</option>
      {candidates.map((p) => (
        <option key={p.id} value={p.id}>
          {p.title}
        </option>
      ))}
    </select>
  );
  const groups = [
    ...departments.map((d) => ({ id: d.id as string | null, department: d })),
    ...(data.pillars.some((p) => !p.departmentId)
      ? [{ id: null, department: null }]
      : []),
  ];

  return (
    <Sheet
      open={open}
      onOpenChange={(o) => {
        if (!o && !busy) onClose();
      }}
    >
      <SheetContent className="workforce-ui overflow-x-hidden overflow-y-auto p-5 data-[side=right]:w-[720px] data-[side=right]:sm:max-w-[720px]">
        <SheetTitle>Organization hierarchy</SheetTitle>
        <SheetDescription>
          Department › Pillar › Team. Drag a team to another pillar or a pillar
          to another department, or use the menus. Names save when you leave the
          field; every change saves immediately.
        </SheetDescription>
        {error && (
          <p role="alert" className="mt-3 text-dense text-critical">
            {error}
          </p>
        )}
        <fieldset disabled={busy} className="mt-4 space-y-3" aria-busy={busy}>
          {groups.map(({ id: departmentId, department: d }) => {
            const pillars = data.pillars.filter(
              (p) => (p.departmentId ?? null) === departmentId,
            );
            const direct = live.filter(
              (p) => d && p.departmentId === d.id && !p.pillarId && !p.teamId,
            );
            const key = `d:${departmentId ?? "none"}`;
            return (
              <section
                key={key}
                className={`wf-h-dept${over === key ? " is-over" : ""}`}
                aria-label={d?.name ?? "No department"}
                onDragOver={(e) => accepts(e, "pillar", key)}
                onDragLeave={() => setOver(null)}
                onDrop={(e) => drop(e, { departmentId })}
              >
                <div className="wf-h-row is-dept">
                  {d ? (
                    <>
                      {text(
                        d.name,
                        "Department name",
                        (name) => void saveDepartment(d, { name }),
                        "grow font-semibold",
                      )}
                      {leadSelect(
                        d.leadPositionId,
                        `${d.name} lead`,
                        direct,
                        (leadPositionId) =>
                          void saveDepartment(d, { leadPositionId }),
                      )}
                      {!pillars.length && !direct.length && (
                        <DeleteRecordButton
                          url={`/api/workforce/${d.id}`}
                          body={{ kind: "department", revision: d.revision }}
                          label="department"
                          disabled={busy}
                          onBusy={setBusy}
                          onError={setError}
                          onDeleted={() => void onChanged("Department deleted")}
                        />
                      )}
                    </>
                  ) : (
                    <span className="grow font-semibold">No department</span>
                  )}
                </div>
                {!pillars.length && (
                  <p className="wf-meta px-2 py-1">Drop a pillar here.</p>
                )}
                {pillars.map((p) => {
                  const teams = (data.teams ?? [])
                    .filter((t) => t.pillarId === p.id)
                    .sort((a, b) => a.name.localeCompare(b.name));
                  const pkey = `p:${p.id}`;
                  return (
                    <div
                      key={p.id}
                      className={`wf-h-pillar${over === pkey ? " is-over" : ""}`}
                      style={
                        {
                          "--c": pillarColor(data.pillars, p.id),
                        } as React.CSSProperties
                      }
                      draggable
                      onDragStart={(e) => {
                        e.dataTransfer.setData("text/plain", `pillar:${p.id}`);
                        e.dataTransfer.setData("application/x-wf-pillar", p.id);
                        e.stopPropagation();
                      }}
                      onDragOver={(e) => accepts(e, "team", pkey)}
                      onDrop={(e) => drop(e, { pillarId: p.id })}
                    >
                      <div className="wf-h-row">
                        <GripVertical className="wf-grip" aria-hidden="true" />
                        {text(
                          p.name,
                          "Pillar name",
                          (name) => void savePillar(p, { name }),
                          "grow font-medium",
                        )}
                        <select
                          className="field"
                          aria-label={`Department for ${p.name}`}
                          value={p.departmentId ?? ""}
                          onChange={(e) =>
                            void savePillar(p, {
                              departmentId: e.target.value || null,
                            })
                          }
                        >
                          <option value="">No department</option>
                          {departments.map((x) => (
                            <option key={x.id} value={x.id}>
                              {x.name}
                            </option>
                          ))}
                        </select>
                        {leadSelect(
                          p.leadPositionId,
                          `${p.name} lead`,
                          live.filter((x) => x.pillarId === p.id),
                          (leadPositionId) =>
                            void savePillar(p, { leadPositionId }),
                        )}
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() => onAddTeam(p.id)}
                        >
                          <Plus aria-hidden="true" />
                          Team
                        </Button>
                      </div>
                      {teams.map((t) => {
                        const n = live.filter((x) => x.teamId === t.id).length;
                        return (
                          <div
                            key={t.id}
                            className="wf-h-row is-team"
                            draggable
                            onDragStart={(e) => {
                              e.dataTransfer.setData(
                                "text/plain",
                                `team:${t.id}`,
                              );
                              e.dataTransfer.setData(
                                "application/x-wf-team",
                                t.id,
                              );
                              e.stopPropagation();
                            }}
                          >
                            <GripVertical
                              className="wf-grip"
                              aria-hidden="true"
                            />
                            <span className="grow truncate">
                              {t.name}
                              {!t.active && (
                                <span className="wf-meta"> · inactive</span>
                              )}
                            </span>
                            <span className="wf-meta tabular">
                              {n || "empty"}
                            </span>
                            <select
                              className="field"
                              aria-label={`Move ${t.name} to pillar`}
                              value={t.pillarId}
                              onChange={(e) => void moveTeam(t, e.target.value)}
                            >
                              {data.pillars.map((x) => (
                                <option key={x.id} value={x.id}>
                                  {x.name}
                                </option>
                              ))}
                            </select>
                            <button
                              type="button"
                              className="wf-icon"
                              aria-label={`Edit ${t.name}`}
                              onClick={() => onEditTeam(t)}
                            >
                              <Pencil className="size-3.5" aria-hidden="true" />
                            </button>
                          </div>
                        );
                      })}
                    </div>
                  );
                })}
              </section>
            );
          })}
        </fieldset>
        <div className="sticky bottom-0 -mx-5 mt-4 flex gap-2 border-t bg-popover px-5 py-3">
          <Button variant="outline" disabled={busy} onClick={addDepartment}>
            <Plus aria-hidden="true" />
            Department
          </Button>
          <span className="grow" />
          <Button onClick={onClose} disabled={busy}>
            Done
          </Button>
        </div>
        <p className="wf-meta mt-2">
          Pillars are fixed planning scopes, so they can be renamed and moved
          but not added here.
        </p>
      </SheetContent>
    </Sheet>
  );
}
