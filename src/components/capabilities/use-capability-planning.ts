"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import { useHistorical } from "@/components/planning/historical-provider";
import type {
  FieldValue,
  PlanningData,
  PlanningKind,
  PlanningRow,
  TeamEffort,
} from "@/lib/domain/planning";
import type { ImprovementPlan } from "@/lib/domain/improvements";

export type SaveState = "idle" | "saving" | "saved" | "error";
type Patch = Record<string, FieldValue>;
type Op = () => Promise<unknown>;

async function getJson<T>(url: string, signal?: AbortSignal): Promise<T> {
  const r = await fetch(url, { cache: "no-store", signal });
  if (!r.ok) throw new Error("Planning data unavailable. Reopen to retry.");
  return (await r.json()).data as T;
}

/**
 * Planning records shared by the capability slide-out tabs. All writes go
 * through one queue: each one reads the latest record (and revision) when it
 * runs, so quick successive edits never conflict, and edits in one tab are
 * never lost when switching to another.
 */
export function useCapabilityPlanning() {
  const historical = useHistorical();
  const [live, setLive] = useState<PlanningData | null>(null);
  const [plan, setPlan] = useState<ImprovementPlan | null>(null);
  const [error, setError] = useState("");
  const [saveState, setSaveState] = useState<SaveState>("idle");
  const dataRef = useRef<PlanningData | null>(null);
  const queue = useRef<Promise<unknown>>(Promise.resolve());
  const pending = useRef(0);

  const refresh = useCallback(async () => {
    const [data, nextPlan] = await Promise.all([
      getJson<PlanningData>("/api/planning"),
      getJson<ImprovementPlan>("/api/improvements/plan").catch(() => null),
    ]);
    dataRef.current = data;
    setLive(data);
    if (nextPlan) setPlan(nextPlan);
    return data;
  }, []);

  useEffect(() => {
    if (historical) return;
    const controller = new AbortController();
    Promise.all([
      getJson<PlanningData>("/api/planning", controller.signal),
      getJson<ImprovementPlan>(
        "/api/improvements/plan",
        controller.signal,
      ).catch(() => null),
    ])
      .then(([data, nextPlan]) => {
        dataRef.current = data;
        setLive(data);
        setPlan(nextPlan);
      })
      .catch((e) => {
        if (!controller.signal.aborted) setError(e.message);
      });
    return () => controller.abort();
  }, [historical]);

  const enqueue = useCallback(
    (op: Op) => {
      pending.current++;
      setSaveState("saving");
      setError("");
      const run = queue.current.then(async () => {
        try {
          const result = await op();
          await refresh();
          return result;
        } catch (e) {
          setError(e instanceof Error ? e.message : "Save failed");
          setSaveState("error");
          await refresh().catch(() => undefined);
          return undefined;
        } finally {
          pending.current--;
          if (pending.current === 0)
            setSaveState((s) => (s === "error" ? s : "saved"));
        }
      });
      queue.current = run.catch(() => undefined);
      return run;
    },
    [refresh],
  );

  async function send(url: string, method: string, body: unknown) {
    const r = await fetch(url, {
      method,
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
    const result = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error(result.error?.message ?? "Save failed");
    return result.data as { id: string };
  }

  /** Show an edit immediately; the queued save confirms or reverts it. */
  function optimistic(id: string, patch: Patch, efforts?: TeamEffort[]) {
    setLive((d) =>
      d
        ? {
            ...d,
            rows: d.rows.map((r) =>
              r.id === id
                ? {
                    ...r,
                    values: { ...r.values, ...patch },
                    ...(efforts ? { teamEfforts: efforts } : {}),
                  }
                : r,
            ),
          }
        : d,
    );
  }

  const update = useCallback(
    (
      kind: PlanningKind,
      id: string,
      patch: Patch,
      teamEfforts?: TeamEffort[],
    ) => {
      optimistic(id, patch, teamEfforts);
      return enqueue(async () => {
        const row = dataRef.current?.rows.find((r) => r.id === id);
        if (!row) throw new Error("Record no longer exists. Reload.");
        return send(`/api/planning/${id}`, "PATCH", {
          kind,
          values: { ...row.values, ...patch },
          revision: row.revision,
          ...(teamEfforts ? { teamEfforts } : {}),
        });
      });
    },

    [enqueue],
  );

  const create = useCallback(
    (kind: PlanningKind, values: Patch, teamEfforts?: TeamEffort[]) =>
      enqueue(() =>
        send("/api/planning", "POST", {
          kind,
          values,
          ...(teamEfforts ? { teamEfforts } : {}),
        }),
      ) as Promise<{ id: string } | undefined>,

    [enqueue],
  );

  const remove = useCallback(
    (kind: PlanningKind, id: string) => {
      setLive((d) =>
        d ? { ...d, rows: d.rows.filter((r) => r.id !== id) } : d,
      );
      return enqueue(() => {
        const row = dataRef.current?.rows.find((r) => r.id === id);
        return send(`/api/planning/${id}`, "DELETE", {
          kind,
          revision: row?.revision,
        });
      });
    },

    [enqueue],
  );

  /** Run several writes as one queued step (bulk edits, paste). */
  const batch = useCallback(
    (
      op: (helpers: {
        send: typeof send;
        latest: () => PlanningData | null;
      }) => Promise<unknown>,
      preview: { id: string; patch: Patch }[] = [],
    ) => {
      for (const p of preview) optimistic(p.id, p.patch);
      return enqueue(() => op({ send, latest: () => dataRef.current }));
    },
    [enqueue],
  );

  const data = historical
    ? ((historical.dataset?.planning as PlanningData | undefined) ?? null)
    : live;
  return {
    data,
    plan: historical ? null : plan,
    error,
    saveState,
    readOnly: !!historical,
    update,
    create,
    remove,
    batch,
    refresh,
  };
}
export type CapabilityPlanning = ReturnType<typeof useCapabilityPlanning>;

export const ids = (v: unknown) => (Array.isArray(v) ? (v as string[]) : []);
export const rowsOf = (
  data: PlanningData | null,
  kind: PlanningKind,
  capabilityId?: string,
): PlanningRow[] =>
  (data?.rows ?? []).filter(
    (r) =>
      r.kind === kind &&
      (!capabilityId || ids(r.values.capabilityIds).includes(capabilityId)),
  );
/** "Pillar · Team" option labels shortened to the team name. */
export const teamName = (label: string) => label.split(" · ").pop() ?? label;
