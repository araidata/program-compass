import test from "node:test";
import assert from "node:assert/strict";
import {
  createLatestGate,
  isRecentRender,
  keepUnchanged,
  stableNext,
} from "../../src/components/use-stable-value";

const records = (title: string, revision = "1") => ({
  rows: [{ id: "i", revision, values: { title, priority: 1 } }],
});
const held = <T>(value: T) => ({ value, key: JSON.stringify(value) });

test("refresh with identical content keeps the current records object", () => {
  const prev = held(records("A"));
  const next = keepUnchanged(records("A"))(prev);
  assert.equal(next, prev);
  assert.equal(next.value, prev.value);
});

test("refresh with any changed value replaces the records", () => {
  const prev = held(records("A"));
  for (const changed of [records("B"), records("A", "2"), { rows: [] }]) {
    const next = keepUnchanged(changed)(prev);
    assert.notEqual(next, prev);
    assert.equal(next.value, changed);
  }
});

test("a save then refresh picks up the saved revision", () => {
  let state = held(records("Before", "1"));
  state = keepUnchanged(records("After", "2"))(state);
  assert.equal(state.value.rows[0].values.title, "After");
  assert.equal(state.value.rows[0].revision, "2");
  // A follow-up refresh returning the same saved records changes nothing.
  const again = keepUnchanged(records("After", "2"))(state);
  assert.equal(again, state);
});

test("stable props keep identity only while content is unchanged", () => {
  const first = { budget: 10, teams: ["a"] };
  let state = {
    input: first,
    value: first,
    key: undefined as string | undefined,
  };
  const copy = { budget: 10, teams: ["a"] };
  state = stableNext(state, copy);
  assert.equal(state.value, first, "equal content keeps the earlier object");
  const changed = { budget: 11, teams: ["a"] };
  state = stableNext(state, changed);
  assert.equal(state.value, changed, "changed content is used immediately");
  const back = { budget: 10, teams: ["a"] };
  state = stableNext(state, back);
  assert.equal(state.value, back, "reverting is also a change");
  assert.equal(stableNext(state, back), state, "same input is a no-op");
});

test("only a just-rendered page skips its mount refresh", () => {
  const rendered = "2026-12-12T10:00:00.000Z";
  const at = (ms: number) => Date.parse(rendered) + ms;
  assert.equal(isRecentRender(rendered, at(0)), true);
  assert.equal(isRecentRender(rendered, at(14_999)), true);
  assert.equal(
    isRecentRender(rendered, at(15_000)),
    false,
    "older page refreshes",
  );
  assert.equal(isRecentRender(rendered, at(-1)), false, "clock skew refreshes");
  assert.equal(
    isRecentRender("not a date", at(0)),
    false,
    "unknown age refreshes",
  );
});

test("overlapping refreshes apply only the newest response", async () => {
  const gate = createLatestGate();
  let applied: string | undefined;
  const load = (value: string, delay: number) => {
    const ticket = gate.begin();
    return new Promise<void>((resolve) =>
      setTimeout(() => {
        if (gate.isLatest(ticket)) applied = value;
        resolve();
      }, delay),
    );
  };
  // A slow focus refresh starts, then a save's refresh finishes first.
  const focus = load("stale focus result", 30);
  const save = load("saved result", 5);
  await Promise.all([focus, save]);
  assert.equal(applied, "saved result");
});

test("every refresh request runs; a later one is never suppressed", async () => {
  const gate = createLatestGate();
  const applied: string[] = [];
  for (const value of ["one", "two", "three"]) {
    const ticket = gate.begin();
    await Promise.resolve();
    if (gate.isLatest(ticket)) applied.push(value);
  }
  assert.deepEqual(applied, ["one", "two", "three"]);
});
