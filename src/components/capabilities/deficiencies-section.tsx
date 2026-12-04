"use client";
import { useCallback, useEffect, useId, useRef, useState } from "react";
import { ChevronRight, Pencil, X } from "lucide-react";
import { cn } from "@/lib/utils";
import { useHistorical } from "@/components/planning/historical-provider";
import type { PlanningData, PlanningRow } from "@/lib/domain/planning";
import { humanize } from "@/lib/presentation/labels";

const statuses = ["open", "in-progress", "resolved", "deferred"] as const;
const ids = (v: unknown) => (Array.isArray(v) ? (v as string[]) : []);

async function fetchPlanning(signal?: AbortSignal): Promise<PlanningData> {
  const r = await fetch("/api/planning", { cache: "no-store", signal });
  if (!r.ok) throw new Error("Deficiencies unavailable. Reopen to retry.");
  return (await r.json()).data;
}

/** Full planning-issue values for a PATCH; the schema accepts no partial updates. */
function payload(row: PlanningRow, patch: Record<string, unknown>) {
  const v = row.values;
  return {
    title: v.title,
    description: v.description ?? "",
    source: v.source ?? "",
    consequence: v.consequence ?? "",
    ownerId: v.ownerId ?? null,
    openedDate: v.openedDate ?? null,
    dueDate: v.dueDate ?? null,
    status: v.status,
    capabilityIds: ids(v.capabilityIds),
    requirementIds: ids(v.requirementIds),
    initiativeIds: ids(v.initiativeIds),
    objectiveIds: ids(v.objectiveIds),
    ...patch,
  };
}

/**
 * Specific deficiencies in one capability. Each is a planning deficiency record, so
 * objectives and initiatives can take it on; overall maturity stays a separate rating.
 */
export function DeficienciesSection({
  capabilityId,
  canEdit,
}: {
  capabilityId: string;
  canEdit: boolean;
}) {
  const historical = useHistorical();
  const [live, setLive] = useState<PlanningData | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [created, setCreated] = useState<string | null>(null);
  const load = useCallback(async () => setLive(await fetchPlanning()), []);
  useEffect(() => {
    if (historical) return;
    const controller = new AbortController();
    fetchPlanning(controller.signal)
      .then(setLive)
      .catch((e) => {
        if (!controller.signal.aborted) setError(e.message);
      });
    return () => controller.abort();
  }, [historical, capabilityId]);
  const data = historical ? (historical.dataset?.planning ?? null) : live;
  const editable = canEdit && !historical && data != null;
  const rows = (data?.rows ?? [])
    .filter(
      (r) =>
        r.kind === "issue" &&
        ids(r.values.capabilityIds).includes(capabilityId),
    )
    .sort(
      (a, b) =>
        Number(["resolved", "deferred"].includes(String(a.values.status))) -
          Number(["resolved", "deferred"].includes(String(b.values.status))) ||
        String(a.values.title).localeCompare(String(b.values.title)),
    );
  const initiatives = (data?.rows ?? [])
    .filter((r) => r.kind === "initiative")
    .map((r) => ({ id: r.id, label: String(r.values.title) }));
  const objectives = data?.options.objectives ?? [];

  async function send(url: string, method: string, body: unknown) {
    setBusy(true);
    setError("");
    try {
      const r = await fetch(url, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      const result = await r.json();
      if (!r.ok) throw new Error(result.error?.message ?? "Save failed");
      await load();
      return result.data as { id?: string } | undefined;
    } catch (e) {
      setError(e instanceof Error ? e.message : "Save failed");
      await load().catch(() => undefined);
    } finally {
      setBusy(false);
    }
  }
  const save = (row: PlanningRow, patch: Record<string, unknown>) =>
    send(`/api/planning/${row.id}`, "PATCH", {
      kind: "issue",
      values: payload(row, patch),
      revision: row.revision,
    });
  async function add() {
    const result = await send("/api/planning", "POST", {
      kind: "issue",
      values: {
        title: "New deficiency",
        description: "",
        source: "Capability assessment",
        consequence: "",
        ownerId: null,
        openedDate: null,
        dueDate: null,
        status: "open",
        capabilityIds: [capabilityId],
        requirementIds: [],
        initiativeIds: [],
        objectiveIds: [],
      },
    });
    if (result?.id) setCreated(result.id);
  }

  return (
    <section className="space-y-3 border-t px-5 py-4" aria-label="Deficiencies">
      <h3 className="text-xs font-semibold text-muted-foreground">
        Deficiencies ({rows.length})
      </h3>
      <p className="text-xs text-muted-foreground">
        Identify specific deficiencies while keeping one overall capability
        maturity assessment. Objectives and initiatives can address them.
      </p>
      {error && (
        <p role="alert" className="text-xs text-critical">
          {error}
        </p>
      )}
      {!data ? (
        <p className="text-xs text-muted-foreground">
          {historical
            ? "Deficiencies were not captured in this cycle."
            : error
              ? null
              : "Loading deficiencies…"}
        </p>
      ) : (
        rows.map((row) => (
          <DeficiencyItem
            key={row.id}
            row={row}
            startEditing={row.id === created}
            disabled={!editable || busy}
            objectives={objectives}
            initiatives={initiatives}
            onSave={(patch) => void save(row, patch)}
            onRemove={() =>
              void send(`/api/planning/${row.id}`, "DELETE", {
                kind: "issue",
                revision: row.revision,
              })
            }
          />
        ))
      )}
      {editable && (
        <button
          type="button"
          className="rounded border px-3 py-1 text-xs"
          disabled={busy}
          onClick={() => void add()}
        >
          Add deficiency
        </button>
      )}
    </section>
  );
}

function TextField({
  label,
  value,
  onCommit,
  disabled,
  maxLength = 4000,
  rows = 2,
}: {
  label: string;
  value: string;
  onCommit: (value: string) => void;
  disabled: boolean;
  maxLength?: number;
  rows?: number;
}) {
  const [draft, setDraft] = useState(value);
  const [previous, setPrevious] = useState(value);
  if (previous !== value) {
    setPrevious(value);
    setDraft(value);
  }
  return (
    <label className="block text-xs text-muted-foreground">
      {label}
      <textarea
        className="form-input mt-1 text-[13px] text-foreground"
        rows={rows}
        maxLength={maxLength}
        disabled={disabled}
        value={draft}
        onChange={(e) => setDraft(e.target.value)}
        onBlur={() => {
          if (draft.trim() !== value) onCommit(draft.trim());
        }}
      />
    </label>
  );
}

function DeficiencyItem({
  row,
  startEditing,
  disabled,
  objectives,
  initiatives,
  onSave,
  onRemove,
}: {
  row: PlanningRow;
  startEditing: boolean;
  disabled: boolean;
  objectives: { id: string; label: string }[];
  initiatives: { id: string; label: string }[];
  onSave: (patch: Record<string, unknown>) => void;
  onRemove: () => void;
}) {
  const bodyId = useId();
  const [open, setOpen] = useState(startEditing);
  const [editing, setEditing] = useState(startEditing);
  const [draft, setDraft] = useState(String(row.values.title));
  const [confirming, setConfirming] = useState(false);
  const active = useRef(startEditing);
  const title = String(row.values.title);
  const status = humanize(row.values.status);
  function startRename() {
    setDraft(title);
    active.current = true;
    setEditing(true);
  }
  /** Saves once: Enter, blur and Escape all end the edit, so later events are ignored. */
  function finish(save: boolean) {
    if (!active.current) return;
    active.current = false;
    const v = draft.trim();
    if (save && v && v !== title) onSave({ title: v });
    setEditing(false);
  }
  return (
    <div className="rounded border">
      <div className="flex items-center gap-1.5 px-3 py-2">
        {editing ? (
          <form
            className="flex flex-1 items-center gap-1.5"
            onSubmit={(e) => {
              e.preventDefault();
              finish(true);
            }}
          >
            <ChevronRight
              className={cn(
                "size-3.5 shrink-0 text-muted-foreground",
                open && "rotate-90",
              )}
              aria-hidden="true"
            />
            <input
              aria-label="Deficiency name"
              autoFocus
              onFocus={(e) => e.currentTarget.select()}
              className="form-input h-7 flex-1 py-0 text-xs font-medium"
              value={draft}
              maxLength={150}
              onChange={(e) => setDraft(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Escape") {
                  e.preventDefault();
                  e.stopPropagation();
                  finish(false);
                }
              }}
              onBlur={() => finish(true)}
            />
            <span className="text-xs text-muted-foreground">· {status}</span>
          </form>
        ) : (
          <button
            type="button"
            aria-expanded={open}
            aria-controls={bodyId}
            onClick={() => setOpen(!open)}
            className="flex min-w-0 flex-1 items-center gap-1.5 text-left text-xs font-medium"
          >
            <ChevronRight
              className={cn(
                "size-3.5 shrink-0 text-muted-foreground transition-transform",
                open && "rotate-90",
              )}
              aria-hidden="true"
            />
            <span className="truncate">
              {title} · {status}
            </span>
          </button>
        )}
        {!disabled && !editing && (
          <button
            type="button"
            aria-label={`Rename ${title}`}
            title="Rename"
            onClick={startRename}
            className="rounded p-1 text-muted-foreground hover:bg-muted hover:text-foreground"
          >
            <Pencil className="size-3.5" aria-hidden="true" />
          </button>
        )}
      </div>
      {open && (
        <div id={bodyId} className="space-y-3 border-t px-3 py-3">
          <TextField
            label="Description and consequence (optional)"
            value={String(row.values.description ?? "")}
            disabled={disabled}
            onCommit={(v) => onSave({ description: v })}
          />
          <div className="grid grid-cols-2 gap-3">
            <label className="block text-xs text-muted-foreground">
              Status
              <select
                aria-label={`Status for ${title}`}
                className="form-input mt-1 h-8 py-0 text-[13px] text-foreground"
                value={String(row.values.status)}
                disabled={disabled}
                onChange={(e) => onSave({ status: e.target.value })}
              >
                {statuses.map((s) => (
                  <option key={s} value={s}>
                    {humanize(s)}
                  </option>
                ))}
              </select>
            </label>
            <label className="block text-xs text-muted-foreground">
              Due date (optional)
              <input
                type="date"
                aria-label={`Due date for ${title}`}
                className="form-input mt-1 h-8 py-0 text-[13px] text-foreground"
                value={
                  typeof row.values.dueDate === "string"
                    ? row.values.dueDate
                    : ""
                }
                disabled={disabled}
                onChange={(e) => onSave({ dueDate: e.target.value || null })}
              />
            </label>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <LinkPicker
              label="Addressed by objectives"
              owner={title}
              selected={ids(row.values.objectiveIds)}
              options={objectives}
              disabled={disabled}
              onChange={(next) => onSave({ objectiveIds: next })}
            />
            <LinkPicker
              label="Addressed by initiatives"
              owner={title}
              selected={ids(row.values.initiativeIds)}
              options={initiatives}
              disabled={disabled}
              onChange={(next) => onSave({ initiativeIds: next })}
            />
          </div>
          {!disabled && (
            <div className="flex gap-3 text-xs">
              {confirming ? (
                <>
                  <button
                    type="button"
                    className="text-destructive"
                    onClick={onRemove}
                  >
                    Confirm remove
                  </button>
                  <button
                    type="button"
                    className="text-link"
                    onClick={() => setConfirming(false)}
                  >
                    Cancel
                  </button>
                </>
              ) : (
                <button
                  type="button"
                  className="text-destructive"
                  onClick={() => setConfirming(true)}
                  aria-label={`Remove ${title}`}
                >
                  Remove
                </button>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
}

function LinkPicker({
  label,
  owner,
  selected,
  options,
  disabled,
  onChange,
}: {
  label: string;
  owner: string;
  selected: string[];
  options: { id: string; label: string }[];
  disabled: boolean;
  onChange: (next: string[]) => void;
}) {
  const name = (id: string) => options.find((o) => o.id === id)?.label ?? id;
  const available = options.filter((o) => !selected.includes(o.id));
  return (
    <div className="text-xs text-muted-foreground">
      {label}
      <ul className="mt-1 mb-1.5 flex flex-wrap gap-1.5">
        {selected.map((id) => (
          <li
            key={id}
            className="flex items-center gap-1 rounded-sm bg-muted px-2 py-0.5 text-[13px] text-foreground"
          >
            {name(id)}
            {!disabled && (
              <button
                type="button"
                className="text-muted-foreground hover:text-foreground"
                aria-label={`Remove ${name(id)} from ${owner}`}
                onClick={() => onChange(selected.filter((v) => v !== id))}
              >
                <X className="size-3" aria-hidden="true" />
              </button>
            )}
          </li>
        ))}
        {!selected.length && <li>None</li>}
      </ul>
      {!disabled && available.length > 0 && (
        <select
          aria-label={`${label} for ${owner}`}
          className="form-input h-8 py-0 text-[13px] text-foreground"
          value=""
          onChange={(e) => {
            if (e.target.value) onChange([...selected, e.target.value]);
          }}
        >
          <option value="">Add…</option>
          {available.map((o) => (
            <option key={o.id} value={o.id}>
              {o.label}
            </option>
          ))}
        </select>
      )}
    </div>
  );
}
