"use client";
import { useCallback, useEffect, useState } from "react";
import { X } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { ScopedLink } from "@/components/scoped-link";
import { DeleteRecordButton } from "@/components/planning/delete-record-button";
import { useHistorical } from "@/components/planning/historical-provider";
import type { PlanningData, PlanningRow } from "@/lib/domain/planning";
import { humanize, stateTone } from "@/lib/presentation/labels";

const statuses = ["open", "in-progress", "resolved", "deferred"] as const;
const inputClass = "form-input h-8 py-0 text-dense disabled:bg-muted/40";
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
  const [newTitle, setNewTitle] = useState("");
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
    const title = newTitle.trim();
    if (!title) return;
    await send("/api/planning", "POST", {
      kind: "issue",
      values: {
        title,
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
    setNewTitle("");
  }

  const open = rows.filter(
    (r) => !["resolved", "deferred"].includes(String(r.values.status)),
  ).length;
  return (
    <section
      aria-label="Deficiencies"
      className="border-t border-hairline px-6 py-5"
    >
      <div className="mb-1 flex items-center justify-between gap-2">
        <h3 className="text-section font-semibold text-foreground">
          Deficiencies ({open} open)
        </h3>
        <ScopedLink
          href={`/capabilities/planning?view=issue&capability=${capabilityId}`}
          className="text-meta text-link hover:underline"
        >
          All deficiencies
        </ScopedLink>
      </div>
      <p className="mb-3 text-meta text-muted-foreground">
        Record each specific gap in this capability. Business objectives and
        initiatives then show which deficiencies they address. Deficiencies do
        not change the maturity rating.
      </p>
      {error && (
        <p role="alert" className="mb-2 text-dense text-critical">
          {error}
        </p>
      )}
      {!data ? (
        <p className="text-dense text-muted-foreground">
          {historical
            ? "Deficiencies were not captured in this cycle."
            : error
              ? null
              : "Loading deficiencies…"}
        </p>
      ) : (
        <ul className="space-y-3">
          {rows.map((row) => (
            <DeficiencyCard
              key={row.id}
              row={row}
              disabled={!editable || busy}
              objectives={objectives}
              initiatives={initiatives}
              onSave={(patch) => void save(row, patch)}
              onDeleted={() => void load()}
              onError={setError}
            />
          ))}
          {!rows.length && (
            <li className="text-dense text-muted-foreground">
              No deficiencies recorded.
            </li>
          )}
        </ul>
      )}
      {editable && (
        <form
          className="mt-3 flex gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            void add();
          }}
        >
          <input
            aria-label="New deficiency"
            className={`${inputClass} flex-1`}
            placeholder="Describe a deficiency, e.g. No tested recovery procedure"
            maxLength={150}
            value={newTitle}
            disabled={busy}
            onChange={(e) => setNewTitle(e.target.value)}
          />
          <Button type="submit" size="sm" disabled={busy || !newTitle.trim()}>
            Add deficiency
          </Button>
        </form>
      )}
    </section>
  );
}

function DeficiencyCard({
  row,
  disabled,
  objectives,
  initiatives,
  onSave,
  onDeleted,
  onError,
}: {
  row: PlanningRow;
  disabled: boolean;
  objectives: { id: string; label: string }[];
  initiatives: { id: string; label: string }[];
  onSave: (patch: Record<string, unknown>) => void;
  onDeleted: () => void;
  onError: (message: string) => void;
}) {
  const title = String(row.values.title);
  const [draft, setDraft] = useState({
    title,
    description: String(row.values.description ?? ""),
  });
  const [synced, setSynced] = useState(row.revision);
  if (synced !== row.revision) {
    setSynced(row.revision);
    setDraft({ title, description: String(row.values.description ?? "") });
  }
  const objectiveIds = ids(row.values.objectiveIds);
  const initiativeIds = ids(row.values.initiativeIds);
  const addressed = objectiveIds.length + initiativeIds.length > 0;
  return (
    <li className="rounded-md border border-hairline p-4">
      <div className="grid grid-cols-[1fr_10rem_10rem] gap-3">
        <label className="block">
          <span className="mb-1 block text-meta font-medium text-muted-foreground">
            Deficiency
          </span>
          <input
            className={inputClass}
            value={draft.title}
            maxLength={150}
            disabled={disabled}
            onChange={(e) => setDraft({ ...draft, title: e.target.value })}
            onBlur={() => {
              const v = draft.title.trim();
              if (!v) setDraft({ ...draft, title });
              else if (v !== title) onSave({ title: v });
            }}
          />
        </label>
        <label className="block">
          <span className="mb-1 block text-meta font-medium text-muted-foreground">
            Status
          </span>
          <select
            aria-label={`Status for ${title}`}
            className={inputClass}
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
        <label className="block">
          <span className="mb-1 block text-meta font-medium text-muted-foreground">
            Due date
          </span>
          <input
            type="date"
            aria-label={`Due date for ${title}`}
            className={inputClass}
            value={
              typeof row.values.dueDate === "string" ? row.values.dueDate : ""
            }
            min={
              typeof row.values.openedDate === "string"
                ? row.values.openedDate
                : undefined
            }
            disabled={disabled}
            onChange={(e) => onSave({ dueDate: e.target.value || null })}
          />
        </label>
        <label className="col-span-3 block">
          <span className="mb-1 block text-meta font-medium text-muted-foreground">
            Description and consequence
          </span>
          <textarea
            aria-label={`Description for ${title}`}
            className="form-input resize-y text-dense leading-relaxed disabled:bg-muted/40"
            rows={2}
            maxLength={4000}
            value={draft.description}
            disabled={disabled}
            onChange={(e) =>
              setDraft({ ...draft, description: e.target.value })
            }
            onBlur={() => {
              const v = draft.description.trim();
              if (v !== String(row.values.description ?? ""))
                onSave({ description: v });
            }}
          />
        </label>
      </div>
      <div className="mt-3 grid grid-cols-2 gap-3">
        <LinkPicker
          label="Addressed by objectives"
          owner={title}
          selected={objectiveIds}
          options={objectives}
          disabled={disabled}
          onChange={(next) => onSave({ objectiveIds: next })}
        />
        <LinkPicker
          label="Addressed by initiatives"
          owner={title}
          selected={initiativeIds}
          options={initiatives}
          disabled={disabled}
          onChange={(next) => onSave({ initiativeIds: next })}
        />
      </div>
      <div className="mt-3 flex items-center gap-2">
        {addressed ? (
          <Badge tone={stateTone(row.values.status)}>
            {humanize(row.values.status)}
          </Badge>
        ) : (
          <Badge tone="caution">Not yet addressed</Badge>
        )}
        {!disabled && (
          <DeleteRecordButton
            url={`/api/planning/${row.id}`}
            body={{ kind: "issue", revision: row.revision }}
            label="deficiency"
            onDeleted={onDeleted}
            onError={onError}
          />
        )}
      </div>
    </li>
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
    <div>
      <span className="mb-1 block text-meta font-medium text-muted-foreground">
        {label}
      </span>
      <ul className="mb-1.5 flex flex-wrap gap-1.5">
        {selected.map((id) => (
          <li
            key={id}
            className="flex items-center gap-1 rounded-sm bg-muted px-2 py-0.5 text-dense"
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
        {!selected.length && (
          <li className="text-dense text-subtle-foreground">None</li>
        )}
      </ul>
      {!disabled && available.length > 0 && (
        <select
          aria-label={`${label} for ${owner}`}
          className={inputClass}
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
