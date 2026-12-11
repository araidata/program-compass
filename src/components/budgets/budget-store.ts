"use client";
import { useState, useSyncExternalStore } from "react";
import {
  lineageOf,
  type BudgetPosition,
  type BudgetReclass,
} from "@/lib/domain/budget-planner";
import type { BudgetLine, BudgetsData } from "@/lib/domain/budgets";

export type StaffingKind = "position" | "reclass";
export type StaffingRow = BudgetPosition | BudgetReclass;
type Saved = BudgetsData & { id?: string };
type Job = {
  key: string;
  /** Built when sent, so it always carries the latest edit and revision. */
  body: () => unknown;
  done?: (saved: Saved) => void;
};
type Snapshot = {
  data: BudgetsData;
  pending: boolean;
  touched: boolean;
  error: string | null;
};
const listOf = { position: "positions", reclass: "reclasses" } as const;

async function post(body: unknown): Promise<Saved> {
  const response = await fetch("/api/budgets", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
    // Leaving the page must not drop the last edit.
    keepalive: true,
  });
  const result = await response.json().catch(() => null);
  if (!response.ok)
    throw new Error(result?.error?.message ?? "The change could not be saved");
  return result.data as Saved;
}

/** Edits show at once and save one at a time, so each carries the revision before it. */
class BudgetStore {
  private snapshot: Snapshot;
  private listeners = new Set<() => void>();
  private revisions: Map<string, string>;
  private queue: Job[] = [];
  private failed = new Map<string, Job>();
  private running = false;

  constructor(data: BudgetsData) {
    this.snapshot = { data, pending: false, touched: false, error: null };
    this.revisions = new Map(data.lines.map((l) => [l.id, l.revision]));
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
  private change(patch: Partial<BudgetsData>) {
    this.set({ data: { ...this.snapshot.data, ...patch } });
  }
  private enqueue(job: Job) {
    this.failed.delete(job.key);
    this.queue = [...this.queue.filter((j) => j.key !== job.key), job];
    void this.pump();
  }
  private async pump() {
    if (this.running) return;
    this.running = true;
    this.set({ pending: true, touched: true });
    let job: Job | undefined;
    while ((job = this.queue.shift())) {
      const body = job.body();
      if (!body) continue;
      try {
        const saved = await post(body);
        // Keep each year's revision current, so deleting a year is not refused as stale.
        this.change({ plans: saved.plans });
        job.done?.(saved);
        if (!this.failed.size) this.set({ error: null });
      } catch (e) {
        if (!this.queue.some((j) => j.key === job!.key))
          this.failed.set(job.key, job);
        this.set({
          error:
            e instanceof Error ? e.message : "The change could not be saved",
        });
      }
    }
    this.running = false;
    this.set({ pending: false });
  }
  retry = () => {
    const jobs = [...this.failed.values()];
    this.failed.clear();
    this.set({ error: null });
    jobs.forEach((j) => this.enqueue(j));
  };
  unsaved = () => this.running || this.failed.size > 0;

  saveLine = (line: BudgetLine) => {
    const { lines } = this.snapshot.data;
    this.change({
      lines: lines.some((l) => l.id === line.id)
        ? lines.map((l) => (l.id === line.id ? line : l))
        : [...lines, line],
    });
    this.enqueue({
      key: `line:${line.id}`,
      body: () => {
        const latest = this.snapshot.data.lines.find((l) => l.id === line.id);
        if (!latest) return null;
        const { expenditureId, attribution, revision, id, ...values } = latest;
        void [expenditureId, attribution, revision];
        const saved = this.revisions.get(id);
        const root = lineageOf(latest);
        return saved
          ? { operation: "save", values: { ...values, id, revision: saved } }
          : {
              operation: "save",
              values,
              createId: id,
              ...(root === id ? {} : { carriedFrom: root }),
            };
      },
      done: (saved) => {
        const stored = saved.lines.find((l) => l.id === line.id);
        if (stored) this.revisions.set(line.id, stored.revision);
      },
    });
  };
  removeLine = (id: string) => {
    this.change({
      lines: this.snapshot.data.lines.filter((l) => l.id !== id),
    });
    this.enqueue({
      key: `line:${id}`,
      body: () => {
        const revision = this.revisions.get(id);
        return revision ? { operation: "delete", id, revision } : null;
      },
      done: () => this.revisions.delete(id),
    });
  };
  rows = (kind: StaffingKind, planId: string) =>
    ((this.snapshot.data[listOf[kind]] ?? []) as StaffingRow[])
      .filter((r) => r.planId === planId)
      .sort((a, b) => a.sortOrder - b.sortOrder);
  private setRows(kind: StaffingKind, rows: StaffingRow[]) {
    this.change({ [listOf[kind]]: rows });
  }
  private all = (kind: StaffingKind) =>
    (this.snapshot.data[listOf[kind]] ?? []) as StaffingRow[];
  saveRow = (kind: StaffingKind, row: StaffingRow) => {
    const all = this.all(kind);
    this.setRows(
      kind,
      all.some((r) => r.id === row.id)
        ? all.map((r) => (r.id === row.id ? row : r))
        : [...all, row],
    );
    this.enqueue({
      key: `${kind}:${row.id}`,
      body: () => {
        const values = this.all(kind).find((r) => r.id === row.id);
        return values && { operation: "staffing-save", kind, values };
      },
    });
  };
  removeRow = (kind: StaffingKind, id: string) => {
    this.setRows(
      kind,
      this.all(kind).filter((r) => r.id !== id),
    );
    this.enqueue({
      key: `${kind}:${id}`,
      body: () => ({ operation: "staffing-delete", kind, id }),
    });
  };
  orderRows = (kind: StaffingKind, planId: string, ids: string[]) => {
    this.setRows(
      kind,
      this.all(kind).map((r) =>
        r.planId === planId ? { ...r, sortOrder: ids.indexOf(r.id) } : r,
      ),
    );
    this.enqueue({
      key: `order:${kind}:${planId}`,
      body: () => ({
        operation: "staffing-order",
        kind,
        planId,
        ids: this.rows(kind, planId).map((r) => r.id),
      }),
    });
  };
  /** A new year waits for earlier edits, so a copy includes them. */
  createPlan = (
    startYear: number,
    copy: { copyFrom: string; percent: number } | null,
    created: (id: string) => void,
  ) =>
    this.enqueue({
      key: "plan",
      body: () => ({ operation: "plan", startYear, ...copy }),
      done: (saved) => {
        for (const line of saved.lines)
          if (line.planId === saved.id)
            this.revisions.set(line.id, line.revision);
        this.change({
          plans: saved.plans,
          lines: [
            ...this.snapshot.data.lines,
            ...saved.lines.filter((l) => l.planId === saved.id),
          ],
        });
        created(saved.id!);
      },
    });
  /** Removes a year with everything in it, after earlier edits have saved. */
  deletePlan = (id: string, deleted: () => void) =>
    this.enqueue({
      key: `delete-plan:${id}`,
      body: () => {
        const plan = this.snapshot.data.plans.find((p) => p.id === id);
        return plan
          ? { operation: "delete-plan", id, revision: plan.revision }
          : null;
      },
      done: (saved) => {
        const gone = (r: { planId: string }) => r.planId !== id;
        this.change({
          plans: saved.plans,
          lines: this.snapshot.data.lines.filter(gone),
          positions: this.snapshot.data.positions?.filter(gone),
          reclasses: this.snapshot.data.reclasses?.filter(gone),
        });
        deleted();
      },
    });
}

export function useBudgetStore(initial: BudgetsData) {
  const [store] = useState(() => new BudgetStore(initial));
  const snapshot = useSyncExternalStore(store.subscribe, store.get, store.get);
  return { store, ...snapshot };
}
export type BudgetStoreHandle = ReturnType<typeof useBudgetStore>["store"];
