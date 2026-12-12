"use client";
import { useState } from "react";

/** Content key for comparing JSON-serializable records. */
export const contentKey = (value: unknown) => JSON.stringify(value);

type Stable<T> = { input: T; value: T; key: string | undefined };

/**
 * Next state for {@link useStableValue}: a new input with the same content as
 * the current value keeps the current object; changed content is used at once.
 */
export function stableNext<T>(state: Stable<T>, value: T): Stable<T> {
  if (state.input === value) return state;
  const key = contentKey(value);
  const same = key === (state.key ?? contentKey(state.value));
  return { input: value, value: same ? state.value : value, key };
}

/**
 * Keeps the previous object when a new one has identical JSON content, so a
 * refetch or router refresh that returns unchanged records does not restart
 * memoized calculations (schedules take ~1 s). Changed content is used at once.
 */
export function useStableValue<T>(value: T): T {
  const [state, setState] = useState<Stable<T>>(() => ({
    input: value,
    value,
    key: undefined,
  }));
  if (state.input === value) return state.value;
  const next = stableNext(state, value);
  setState(next);
  return next.value;
}

/** State updater that keeps the current records when content is unchanged. */
export const keepUnchanged =
  <T>(next: T) =>
  (prev: { value: T; key: string }) => {
    const key = contentKey(next);
    return key === prev.key ? prev : { value: next, key };
  };

/** True while a server render is recent enough that its records are current. */
export const isRecentRender = (renderedAt: string, nowMs: number) => {
  const age = nowMs - Date.parse(renderedAt);
  return age >= 0 && age < 15_000;
};

/**
 * Orders overlapping loads: each takes a ticket and only the most recently
 * started one applies its result, so a slower, older response never
 * overwrites newer records. Every request still runs; none is dropped.
 */
export function createLatestGate() {
  let issued = 0;
  return {
    begin: () => ++issued,
    isLatest: (ticket: number) => ticket === issued,
  };
}
