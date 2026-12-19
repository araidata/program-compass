"use client";
import { useEffect, useMemo, useRef, useState } from "react";
import type { FinanceData, FinanceRow } from "@/lib/domain/finance";
import type { PlanningData } from "@/lib/domain/planning";
import {
  scenarioOutcome,
  type ScenarioOutcome,
} from "@/lib/domain/scenario-outcome";
import { readScenarioAssumptions } from "@/lib/domain/scenario-assumptions";
import type { WorkforceData } from "@/lib/domain/workforce";
import type { SnapshotDataset } from "@/lib/server/snapshots";
import type { WorkerBase } from "./scenario-calculation";

export type Outcome = {
  outcome: ScenarioOutcome | null;
  error: string;
  /** The latest edit is still being calculated. */
  updating: boolean;
};
type Result = { sig: string; outcome: ScenarioOutcome | null; error: string };
type Job = { key: string; sig: string; rows: FinanceRow[] };
type Reply = { job: number; outcome?: ScenarioOutcome; error?: string };

/** Runs calculations off the page; falls back to the page if it cannot start. */
class Runner {
  private worker: Worker | null = null;
  private base: WorkerBase | null = null;
  private ready = false;
  private job = 0;
  private waiting: {
    job: number;
    rows: FinanceRow[];
    resolve: (r: Reply) => void;
  } | null = null;
  constructor() {
    try {
      this.worker = new Worker(
        new URL("./scenario-worker.ts", import.meta.url),
        {
          type: "module",
        },
      );
      this.worker.onmessage = (e: MessageEvent<Reply | { ready: true }>) => {
        if ("ready" in e.data) {
          this.ready = true;
          if (this.base) this.worker?.postMessage({ base: this.base });
          if (this.waiting)
            this.worker?.postMessage({
              job: this.waiting.job,
              rows: this.waiting.rows,
            });
        } else if (e.data.job === this.waiting?.job) {
          const { resolve } = this.waiting;
          this.waiting = null;
          resolve(e.data);
        }
      };
      this.worker.onerror = () => {
        this.worker?.terminate();
        this.worker = null;
        const waiting = this.waiting;
        this.waiting = null;
        if (waiting) void this.run(waiting.rows).then(waiting.resolve);
      };
    } catch {
      this.worker = null;
    }
  }
  setBase(base: WorkerBase) {
    this.base = base;
    if (this.ready) this.worker?.postMessage({ base });
  }
  async run(rows: FinanceRow[]): Promise<Reply> {
    const job = ++this.job;
    if (this.worker)
      return new Promise((resolve) => {
        this.waiting = { job, rows, resolve };
        if (this.ready) this.worker!.postMessage({ job, rows });
      });
    try {
      const { calculate } = await import("./scenario-calculation");
      return { job, outcome: calculate(this.base!, rows) };
    } catch (e) {
      return {
        job,
        error: e instanceof Error ? e.message : "Calculation failed",
      };
    }
  }
  stop() {
    this.worker?.terminate();
  }
}
const ownedBy = (r: FinanceRow, id: string) =>
  (r.kind === "scenario" && r.id === id) || r.values.scenarioId === id;
/** Names and labels do not change dates, so editing them recalculates nothing. */
const signature = (rows: FinanceRow[]) =>
  JSON.stringify(
    rows
      .filter((r) => r.kind !== "item" || r.values.included)
      .map(({ kind, values }) => ({
        ...values,
        kind,
        title: 0,
        source: 0,
        deferral: 0,
        active: 0,
        isDefault: 0,
      })),
  );

/** Calculated dates, team time and spending for each scenario; the first id goes first. */
export function useOutcomes(
  data: FinanceData,
  planning: PlanningData,
  workforce: WorkforceData,
  ids: string[],
  dataset: SnapshotDataset | null | undefined,
) {
  const [results, setResults] = useState<ReadonlyMap<string, Result>>(
    () => new Map(),
  );
  const [runner, setRunner] = useState<Runner | null>(null);
  const busy = useRef(false);
  const frozen = dataset !== undefined;
  const wanted = ids.join(" ");
  const jobs = useMemo<Job[]>(() => {
    if (frozen) return [];
    return wanted.split(" ").flatMap((id) => {
      const rows = data.rows.filter((r) => ownedBy(r, id));
      const scenario = rows.find((r) => r.kind === "scenario");
      if (!scenario) return [];
      const list: Job[] = [{ key: id, sig: signature(rows), rows }];
      const assumptions = readScenarioAssumptions(scenario.values.assumptions);
      if (assumptions.addedPeople?.length) {
        // The same scenario without its added people, to show what they change.
        const plain = rows.map((r) =>
          r === scenario
            ? {
                ...r,
                values: {
                  ...r.values,
                  assumptions: JSON.stringify({
                    ...assumptions,
                    addedPeople: [],
                  }),
                },
              }
            : r,
        );
        list.push({ key: `${id}:base`, sig: signature(plain), rows: plain });
      }
      return list;
    });
  }, [data.rows, wanted, frozen]);

  useEffect(() => {
    if (frozen) return;
    const created = new Runner();
    busy.current = false;
    // eslint-disable-next-line react-hooks/set-state-in-effect -- a worker exists only in the browser
    setRunner(created);
    return () => created.stop();
  }, [frozen]);
  const { methods, renewals, annualBudgets } = data;
  useEffect(() => {
    runner?.setBase({
      data: {
        methods,
        renewals,
        annualBudgets,
        rows: data.rows.filter((r) => r.kind === "cost"),
      },
      planning,
      workforce,
      today: new Date().toISOString().slice(0, 10),
    });
    // Scenario edits travel with each job; only shared records need resending.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [runner, methods, renewals, annualBudgets, planning, workforce]);
  useEffect(() => {
    if (!runner) return;
    const next = jobs.find((j) => results.get(j.key)?.sig !== j.sig);
    if (!next || busy.current) return;
    let stopped = false;
    // A pause lets a run of ticks settle into one calculation.
    const timer = setTimeout(
      () => {
        busy.current = true;
        void runner.run(next.rows).then((reply) => {
          busy.current = false;
          setResults((before) =>
            new Map(before).set(next.key, {
              sig: next.sig,
              outcome: reply.outcome ?? null,
              error: reply.error ?? "",
            }),
          );
        });
      },
      results.has(next.key) ? 200 : 0,
    );
    return () => {
      if (!stopped) clearTimeout(timer);
      stopped = true;
    };
  }, [jobs, results, runner]);

  return useMemo(() => {
    const read = (key: string): Outcome => {
      if (dataset !== undefined) {
        const report = dataset?.scenarioResults?.[key];
        const schedule = dataset?.scenarioSchedules?.[key];
        return {
          outcome:
            report && schedule
              ? scenarioOutcome(report, schedule, undefined, dataset?.planning)
              : null,
          error: "",
          updating: false,
        };
      }
      const job = jobs.find((j) => j.key === key);
      const result = results.get(key);
      return {
        outcome: result?.outcome ?? null,
        error: result?.error ?? "",
        updating: !!job && result?.sig !== job.sig,
      };
    };
    return { get: read, without: (id: string) => read(`${id}:base`) };
  }, [dataset, jobs, results]);
}
export type Outcomes = ReturnType<typeof useOutcomes>;
