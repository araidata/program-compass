"use client";
import { useEffect, useState, useSyncExternalStore } from "react";
import type { FinanceData, FinanceRow } from "@/lib/domain/finance";
import {
  readScenarioAssumptions,
  type ScenarioAssumptions,
} from "@/lib/domain/scenario-assumptions";

type Values = FinanceRow["values"];
export type ScenarioEdit = {
  /** Fields of the scenario itself, such as its name or first year. */
  values?: Values;
  assumptions?: Partial<ScenarioAssumptions>;
  /** Initiative id → what changes about it in this scenario. */
  items?: Record<string, Values & { title?: string }>;
  /** Fiscal year → funding available. */
  funding?: Record<string, string | null>;
};
type Dirty = {
  values: boolean;
  decisions: boolean;
  items: Set<string>;
  years: Set<number>;
};
type Snapshot = {
  data: FinanceData;
  saving: boolean;
  error: string;
  /** Someone else saved this scenario: only a reload can help. */
  conflict: boolean;
};
/** True once this tab has saved: a page opened again may hold older records. */
let savedHere = false;

export class SaveError extends Error {
  constructor(
    message: string,
    readonly status: number,
  ) {
    super(message);
  }
}
export async function send(url: string, method: string, body: unknown) {
  const text = JSON.stringify(body);
  const response = await fetch(url, {
    method,
    headers: { "Content-Type": "application/json" },
    body: text,
    // Leaving the page must not drop the last edit; browsers cap these at 64 KB.
    keepalive: text.length < 60_000,
  });
  const payload = await response.json().catch(() => null);
  if (!response.ok)
    throw new SaveError(
      payload?.error?.message ?? "The change could not be saved",
      response.status,
    );
  savedHere = true;
  return payload.data as { id: string; revision?: string };
}

/** Edits show at once and save by themselves, one at a time. */
class ScenarioStore {
  private snapshot: Snapshot;
  private listeners = new Set<() => void>();
  private dirty = new Map<string, Dirty>();
  private timer: ReturnType<typeof setTimeout> | undefined;
  private flushing: Promise<void> | null = null;

  constructor(data: FinanceData) {
    this.snapshot = { data, saving: false, error: "", conflict: false };
  }
  subscribe = (listener: () => void) => {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  };
  get = () => this.snapshot;
  private set(patch: Partial<Snapshot>) {
    this.snapshot = { ...this.snapshot, ...patch };
    this.listeners.forEach((l) => l());
  }
  private setRows(update: (rows: FinanceRow[]) => FinanceRow[]) {
    const { data } = this.snapshot;
    this.set({ data: { ...data, rows: update(data.rows) } });
  }
  unsaved = () => this.dirty.size > 0 || this.flushing !== null;

  edit = (id: string, edit: ScenarioEdit) => {
    const dirty = this.dirty.get(id) ?? {
      values: false,
      decisions: false,
      items: new Set<string>(),
      years: new Set<number>(),
    };
    this.dirty.set(id, dirty);
    dirty.values ||= !!edit.values;
    dirty.decisions ||= !!edit.assumptions;
    this.setRows((rows) => {
      const items = new Map(Object.entries(edit.items ?? {}));
      const funding = new Map(
        Object.entries(edit.funding ?? {}).map(([y, v]) => [Number(y), v]),
      );
      for (const key of items.keys()) dirty.items.add(key);
      for (const year of funding.keys()) dirty.years.add(year);
      const next = rows.map((r) => {
        if (r.kind === "scenario" && r.id === id)
          return {
            ...r,
            values: {
              ...r.values,
              ...edit.values,
              ...(edit.assumptions
                ? {
                    assumptions: JSON.stringify({
                      ...readScenarioAssumptions(r.values.assumptions),
                      ...edit.assumptions,
                    }),
                  }
                : {}),
            },
          };
        if (r.values.scenarioId !== id) return r;
        if (r.kind === "item" && items.has(String(r.values.initiativeId))) {
          const { title, ...change } = items.get(
            String(r.values.initiativeId),
          )!;
          void title;
          items.delete(String(r.values.initiativeId));
          return { ...r, values: { ...r.values, ...change } };
        }
        if (r.kind === "budget" && funding.has(Number(r.values.year))) {
          const amount = funding.get(Number(r.values.year))!;
          funding.delete(Number(r.values.year));
          return { ...r, values: { ...r.values, amount } };
        }
        return r;
      });
      for (const [initiativeId, change] of items)
        next.push({
          id: `new:${id}:${initiativeId}`,
          kind: "item",
          revision: "",
          values: {
            title: initiativeId,
            scenarioId: id,
            technologyId: null,
            positionId: null,
            included: false,
            startDate: null,
            endDate: null,
            source: "Scenario workspace",
            deferral: "",
            ...change,
            initiativeId,
          },
        });
      for (const [year, amount] of funding)
        next.push({
          id: `new:${id}:${year}`,
          kind: "budget",
          revision: "",
          values: {
            title: `FY ${year} funding`,
            scenarioId: id,
            year,
            amount,
            source: "Scenario funding limit",
          },
        });
      return next;
    });
    this.set({ saving: true });
    clearTimeout(this.timer);
    this.timer = setTimeout(() => void this.flush(), 600);
  };

  private async push(id: string, dirty: Dirty) {
    const own = () => this.snapshot.data.rows;
    const scenario = () =>
      own().find((r) => r.kind === "scenario" && r.id === id);
    const row = scenario();
    if (!row) return;
    const saved = (revision?: string) => {
      if (revision)
        this.setRows((rows) =>
          rows.map((r) =>
            r.kind === "scenario" && r.id === id ? { ...r, revision } : r,
          ),
        );
    };
    if (dirty.values) {
      const result = await send(`/api/finance/${id}`, "PATCH", {
        kind: "scenario",
        revision: row.revision,
        values: row.values,
      });
      dirty.values = false;
      saved(result.revision);
    }
    if (dirty.decisions || dirty.items.size || dirty.years.size) {
      const mine = own().filter((r) => r.values.scenarioId === id);
      const result = await send(
        `/api/finance/scenarios/${id}/decisions`,
        "PATCH",
        {
          revision: scenario()!.revision,
          ...(dirty.decisions
            ? { assumptions: String(scenario()!.values.assumptions ?? "{}") }
            : {}),
          items: mine
            .filter(
              (r) =>
                r.kind === "item" &&
                dirty.items.has(String(r.values.initiativeId)),
            )
            .map((r) => r.values),
          budgets: mine
            .filter(
              (r) =>
                r.kind === "budget" && dirty.years.has(Number(r.values.year)),
            )
            .map((r) => r.values),
        },
      );
      saved(result.revision);
    }
  }
  flush = (): Promise<void> => {
    clearTimeout(this.timer);
    this.flushing ??= (async () => {
      await null;
      this.set({ saving: true, error: "", conflict: false });
      while (this.dirty.size) {
        const [id, dirty] = [...this.dirty][0];
        this.dirty.delete(id);
        try {
          await this.push(id, dirty);
        } catch (e) {
          // Keep the edit: newer changes to the same scenario join it.
          const newer = this.dirty.get(id);
          if (newer) {
            dirty.values ||= newer.values;
            dirty.decisions ||= newer.decisions;
            newer.items.forEach((k) => dirty.items.add(k));
            newer.years.forEach((y) => dirty.years.add(y));
          }
          this.dirty.set(id, dirty);
          this.set({
            error:
              e instanceof SaveError
                ? e.message
                : "Can't reach the server. Your changes are kept here.",
            conflict: e instanceof SaveError && e.status === 409,
          });
          break;
        }
      }
      this.flushing = null;
      this.set({ saving: false });
    })();
    return this.flushing;
  };
  /** Save what is pending, do something on the server, then read the result. */
  run = async <T>(action: () => Promise<T>): Promise<T> => {
    await this.flush();
    if (this.snapshot.error) throw new Error(this.snapshot.error);
    const result = await action();
    await this.reload();
    return result;
  };
  reload = async () => {
    const response = await fetch("/api/finance", { cache: "no-store" });
    if (!response.ok)
      throw new Error("The saved scenarios couldn't be read. Reload the page.");
    const data = (await response.json()).data as FinanceData;
    // Edits made meanwhile stay, on top of the newest saved revision.
    for (const id of this.dirty.keys()) {
      const local = this.snapshot.data.rows;
      data.rows = [
        ...data.rows.filter((r) => r.id !== id && r.values.scenarioId !== id),
        ...local
          .filter((r) => r.id === id || r.values.scenarioId === id)
          .map((r) => ({
            ...r,
            revision:
              data.rows.find((s) => s.id === r.id)?.revision ?? r.revision,
          })),
      ];
    }
    this.set({ data });
  };
}

export function useScenarioStore(initial: FinanceData, live: boolean) {
  const [store] = useState(() => new ScenarioStore(initial));
  const state = useSyncExternalStore(store.subscribe, store.get, store.get);
  useEffect(() => {
    if (!live) return;
    if (savedHere) store.reload().catch(() => undefined);
    const leave = (e: BeforeUnloadEvent) => {
      if (!store.unsaved()) return;
      void store.flush();
      e.preventDefault();
    };
    const hide = () => {
      if (document.hidden && store.unsaved()) void store.flush();
    };
    const changed = () => {
      void store.reload().catch(() => undefined);
    };
    window.addEventListener("program-compass:planning-changed", changed);
    window.addEventListener("beforeunload", leave);
    document.addEventListener("visibilitychange", hide);
    return () => {
      window.removeEventListener("program-compass:planning-changed", changed);
      window.removeEventListener("beforeunload", leave);
      document.removeEventListener("visibilitychange", hide);
      if (store.unsaved()) void store.flush();
    };
  }, [store, live]);
  return { store, ...state };
}
export type { ScenarioStore };
