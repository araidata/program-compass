import type { FieldValue, PlanningData, TeamEffort } from "./planning";

export type PlanningEdit = {
  id: string;
  patch: Record<string, FieldValue>;
  teamEfforts?: TeamEffort[];
  remove?: boolean;
};
type Job = {
  run: () => Promise<unknown>;
  edits: PlanningEdit[];
  resolve: (result: unknown) => void;
};

/** A failed bulk write resumes after confirmed subrequests, preserving created IDs. */
export function checkpointWrites<T>(
  send: (url: string, method: string, body: unknown) => Promise<T>,
) {
  const completed: { url: string; method: string; result: T }[] = [];
  return async <R>(operation: (write: typeof send) => Promise<R>) => {
    let cursor = 0;
    return operation(async (url, method, body) => {
      const index = cursor++;
      const prior = completed[index];
      if (prior) {
        if (prior.url !== url || prior.method !== method)
          throw new Error(
            "Bulk edit changed while retrying. Reopen to review.",
          );
        return prior.result;
      }
      const result = await send(url, method, body);
      completed[index] = { url, method, result };
      return result;
    });
  };
}

/** Confirmed rows/revisions never include previews. Failed jobs pause in place for retry. */
export class PlanningSaveQueue {
  confirmed: PlanningData | null = null;
  error = "";
  state: "idle" | "saving" | "saved" | "error" = "idle";
  private jobs: Job[] = [];
  private running = false;
  private refreshVersion = 0;
  private needsRefresh = false;
  onChange = () => {};
  constructor(private readonly load: () => Promise<PlanningData>) {}

  subscribe(listener: () => void) {
    this.onChange = listener;
  }
  fail(error: unknown) {
    this.error =
      error instanceof Error ? error.message : "Planning data unavailable";
    this.state = "error";
    this.onChange();
  }

  get data(): PlanningData | null {
    if (!this.confirmed) return null;
    let rows = this.confirmed.rows;
    for (const job of this.jobs)
      for (const edit of job.edits) {
        rows = edit.remove
          ? rows.filter((r) => r.id !== edit.id)
          : rows.map((r) =>
              r.id === edit.id
                ? {
                    ...r,
                    values: { ...r.values, ...edit.patch },
                    ...(edit.teamEfforts !== undefined
                      ? { teamEfforts: edit.teamEfforts }
                      : {}),
                  }
                : r,
            );
      }
    return { ...this.confirmed, rows };
  }

  async refresh() {
    const version = ++this.refreshVersion;
    const data = await this.load();
    if (version === this.refreshVersion) {
      this.confirmed = data;
      this.onChange();
    }
    return data;
  }

  enqueue(run: Job["run"], edits: PlanningEdit[] = []) {
    const result = new Promise<unknown>((resolve) =>
      this.jobs.push({ run, edits, resolve }),
    );
    this.onChange();
    if (!this.error) void this.drain();
    return result;
  }

  async retry() {
    this.error = "";
    try {
      await this.refresh();
    } catch (e) {
      this.fail(e);
      return;
    }
    return this.drain();
  }

  private async drain() {
    if (this.running) return;
    this.running = true;
    this.state = "saving";
    this.onChange();
    let activeJob: Job | undefined;
    try {
      if (this.needsRefresh) {
        await this.refresh();
        this.needsRefresh = false;
      }
      while (this.jobs.length) {
        const job = this.jobs[0];
        activeJob = job;
        const result = await job.run();
        activeJob = undefined;
        // A confirmed mutation must never be repeated merely because its GET failed.
        this.jobs.shift();
        this.needsRefresh = true;
        try {
          await this.refresh();
        } finally {
          job.resolve(result);
        }
        this.needsRefresh = false;
      }
      this.state = "saved";
    } catch (e) {
      this.error = e instanceof Error ? e.message : "Save failed";
      this.state = "error";
      // Callers may release transient busy states; the job/draft stays queued.
      activeJob?.resolve(undefined);
    } finally {
      this.running = false;
      this.onChange();
    }
  }
}
