"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { useHistorical } from "@/components/planning/historical-provider";
import type {
  FieldValue,
  PlanningData,
  PlanningKind,
  PlanningRow,
  TeamEffort,
} from "@/lib/domain/planning";
import { buildImprovementPlan } from "@/lib/domain/improvement-plan";
import {
  PlanningSaveQueue,
  checkpointWrites,
  type PlanningEdit,
} from "@/lib/domain/planning-save-queue";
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
  const router = useRouter();
  const planVersion = useRef(0);
  const [plan, setPlan] = useState<ImprovementPlan | null>(null);
  const [store] = useState(
    () => new PlanningSaveQueue(() => getJson<PlanningData>("/api/planning")),
  );
  const [view, setView] = useState({
    data: store.data,
    error: store.error,
    state: store.state,
  });
  const refreshPlan = useCallback(async () => {
    const version = ++planVersion.current;
    try {
      const next = await getJson<ImprovementPlan>("/api/improvements/plan");
      if (version === planVersion.current) setPlan(next);
    } catch {
      if (version === planVersion.current) setPlan(null);
    }
  }, []);
  const refresh = useCallback(async () => {
    const data = await store.refresh();
    await refreshPlan();
    return data;
  }, [store, refreshPlan]);
  useEffect(() => {
    if (historical) return;
    let active = true;
    store.subscribe(() => {
      if (active)
        setView({ data: store.data, error: store.error, state: store.state });
    });
    Promise.resolve()
      .then(refresh)
      .catch((e) => store.fail(e));
    const onFocus = () => {
      if (store.state !== "saving" && store.state !== "error")
        void refresh().catch(() => undefined);
    };
    window.addEventListener("focus", onFocus);
    return () => {
      active = false;
      window.removeEventListener("focus", onFocus);
    };
  }, [historical, store, refresh]);
  const enqueue = useCallback(
    (op: Op, edits: PlanningEdit[] = []) =>
      store.enqueue(op, edits).then(async (result) => {
        await refreshPlan();
        if (store.state !== "error") router.refresh();
        return result;
      }),
    [store, refreshPlan, router],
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

  const update = useCallback(
    (
      kind: PlanningKind,
      id: string,
      patch: Patch,
      teamEfforts?: TeamEffort[],
    ) => {
      return enqueue(async () => {
        const row = store.confirmed?.rows.find((r) => r.id === id);
        if (!row) throw new Error("Record no longer exists. Reload.");
        return send(`/api/planning/${id}`, "PATCH", {
          kind,
          values: { ...row.values, ...patch },
          revision: row.revision,
          ...(teamEfforts ? { teamEfforts } : {}),
        });
      }, [{ id, patch, teamEfforts }]);
    },

    [enqueue, store],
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
      return enqueue(() => {
        const row = store.confirmed?.rows.find((r) => r.id === id);
        return send(`/api/planning/${id}`, "DELETE", {
          kind,
          revision: row?.revision,
        });
      }, [{ id, patch: {}, remove: true }]);
    },

    [enqueue, store],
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
      const resume = checkpointWrites(send);
      return enqueue(
        () =>
          resume((write) => op({ send: write, latest: () => store.confirmed })),
        preview,
      );
    },
    [enqueue, store],
  );

  const data = historical
    ? ((historical.dataset?.planning as PlanningData | undefined) ?? null)
    : view.data;
  return {
    data,
    plan: historical
      ? historical.dataset?.planning
        ? buildImprovementPlan(
            historical.dataset.planning,
            historical.dataset.workforce,
            historical.dataset.methods,
            historical.dataset.capturedAt.slice(0, 10),
          )
        : null
      : plan,
    error: view.error,
    saveState: view.state,
    retry: async () => {
      await store.retry();
      await refreshPlan();
      if (store.state !== "error") router.refresh();
    },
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
