"use client";
import { useCallback, useEffect, useState } from "react";
import { X } from "lucide-react";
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
    await send("/api/planning", "POST", {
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
  disabled,
  objectives,
  initiatives,
  onSave,
  onRemove,
}: {
  row: PlanningRow;
  disabled: boolean;
  objectives: { id: string; label: string }[];
  initiatives: { id: string; label: string }[];
  onSave: (patch: Record<string, unknown>) => void;
  onRemove: () => void;
}) {
  const [confirming, setConfirming] = useState(false);
  const title = String(row.values.title);
  const status = humanize(row.values.status);
  return (
    <details className="rounded border p-3">
      <summary className="cursor-pointer text-xs font-medium">
        {title} · {status}
      </summary>
      <div className="mt-3 space-y-3">
        <TextField
          label="Deficiency name"
          value={title}
          maxLength={150}
          rows={1}
          disabled={disabled}
          onCommit={(v) => {
            if (v) onSave({ title: v });
          }}
        />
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
                typeof row.values.dueDate === "string" ? row.values.dueDate : ""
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
    </details>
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
