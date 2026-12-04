import test from "node:test";
import assert from "node:assert/strict";
import {
  PlanningSaveQueue,
  checkpointWrites,
} from "../../src/lib/domain/planning-save-queue";
import type { PlanningData } from "../../src/lib/domain/planning";

const data = (title = "Original", revision = "1"): PlanningData => ({
  rows: [
    { id: "i", kind: "initiative", revision, values: { title, priority: 1 } },
  ],
  options: {
    people: [],
    functions: [],
    positions: [],
    capabilities: [],
    requirements: [],
    objectives: [],
  },
});
const deferred = <T>() => {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>((r) => {
    resolve = r;
  });
  return { promise, resolve };
};

test("bulk retry preserves successful creates and resumes at the failed subrequest", async () => {
  const calls: string[] = [];
  let offline = true;
  const resume = checkpointWrites(async (url) => {
    calls.push(url);
    if (url === "/link" && offline) throw new Error("Offline");
    return { id: "created-once" };
  });
  const run = () =>
    resume(async (write) => {
      const created = await write("/create", "POST", {});
      await write("/link", "PATCH", { id: created.id });
      return created.id;
    });
  await assert.rejects(run, /Offline/);
  offline = false;
  assert.equal(await run(), "created-once");
  assert.deepEqual(calls, ["/create", "/link", "/link"]);
});

test("a refresh replays later edits while writes use confirmed revisions", async () => {
  let server = data();
  const pause = deferred<void>();
  const queue = new PlanningSaveQueue(async () => structuredClone(server));
  await queue.refresh();
  const first = queue.enqueue(async () => {
    await pause.promise;
    server = data("First", "2");
  }, [{ id: "i", patch: { title: "First" } }]);
  const second = queue.enqueue(async () => {
    assert.equal(queue.confirmed?.rows[0].revision, "2");
    assert.equal(queue.data?.rows[0].values.title, "Second");
    server = data("Second", "3");
  }, [{ id: "i", patch: { title: "Second" } }]);
  await queue.refresh();
  assert.equal(queue.data?.rows[0].values.title, "Second");
  pause.resolve();
  await Promise.all([first, second]);
  assert.equal(queue.confirmed?.rows[0].revision, "3");
  assert.equal(queue.state, "saved");
});

test("failed input and later edits survive and retry in order", async () => {
  let server = data();
  let attempts = 0;
  const queue = new PlanningSaveQueue(async () => structuredClone(server));
  await queue.refresh();
  await queue.enqueue(async () => {
    if (++attempts === 1) throw new Error("Offline");
    server = data("Retained", "2");
  }, [{ id: "i", patch: { title: "Retained" } }]);
  assert.equal(queue.state, "error");
  const later = queue.enqueue(async () => {
    assert.equal(queue.confirmed?.rows[0].revision, "2");
    server.rows[0].values.priority = 5;
  }, [{ id: "i", patch: { priority: 5 } }]);
  assert.equal(queue.data?.rows[0].values.title, "Retained");
  assert.equal(queue.data?.rows[0].values.priority, 5);
  await queue.retry();
  await later;
  assert.equal(attempts, 2);
  assert.equal(queue.state, "saved");
  assert.equal(queue.data?.rows[0].values.priority, 5);
});

test("late reads cannot replace a newer refresh", async () => {
  const slow = deferred<PlanningData>();
  let calls = 0;
  const queue = new PlanningSaveQueue(() =>
    ++calls === 1 ? slow.promise : Promise.resolve(data("New", "2")),
  );
  const old = queue.refresh();
  await queue.refresh();
  slow.resolve(data());
  await old;
  assert.equal(queue.data?.rows[0].values.title, "New");
});

test("a failed refresh after a successful create never repeats the mutation", async () => {
  let failRead = false,
    creates = 0;
  const queue = new PlanningSaveQueue(async () => {
    if (failRead) throw new Error("Read failed");
    return data();
  });
  await queue.refresh();
  await queue.enqueue(async () => {
    creates++;
    failRead = true;
    return { id: "new" };
  });
  assert.equal(queue.state, "error");
  failRead = false;
  await queue.retry();
  assert.equal(creates, 1);
  assert.equal(queue.state, "saved");
});
