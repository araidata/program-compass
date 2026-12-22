"use client";
import { useSyncExternalStore } from "react";
import { markings, papers, type Marking, type Paper } from "./design-export";

// Display preferences for Solution Design, remembered on this device only.
const listeners = new Set<() => void>();
function subscribe(listener: () => void) {
  listeners.add(listener);
  window.addEventListener("storage", listener);
  const motion = matchMedia("(prefers-reduced-motion: reduce)");
  motion.addEventListener("change", listener);
  return () => {
    listeners.delete(listener);
    window.removeEventListener("storage", listener);
    motion.removeEventListener("change", listener);
  };
}
function write(key: string, value: string) {
  localStorage.setItem(key, value);
  listeners.forEach((l) => l());
}

const WIDE_KEY = "pc.design.doc-wide";
/** Text pages fill the panel instead of a reading column. */
export function useWideText() {
  const wide = useSyncExternalStore(
    subscribe,
    () => localStorage.getItem(WIDE_KEY) === "1",
    () => false,
  );
  return [wide, (next: boolean) => write(WIDE_KEY, next ? "1" : "0")] as const;
}

const MOTION_KEY = "pc.design.flow-motion";
/**
 * Moving dashes on key and suggested flows. Until the user chooses, this
 * follows the system's reduce-motion setting; a choice here overrides it.
 */
export function useFlowMotion() {
  const choice = useSyncExternalStore(
    subscribe,
    () => localStorage.getItem(MOTION_KEY) ?? "",
    () => "",
  );
  const reduced = useSyncExternalStore(
    subscribe,
    () => matchMedia("(prefers-reduced-motion: reduce)").matches,
    () => false,
  );
  const on = choice === "on" || (choice !== "off" && !reduced);
  return [
    on,
    (next: boolean) => write(MOTION_KEY, next ? "on" : "off"),
  ] as const;
}

const PAPER_KEY = "pc.design.export-paper";
const MARKING_KEY = "pc.design.export-marking";
/** Last page size and footer marking used to export a diagram. */
export function useExportOptions() {
  const paper = useSyncExternalStore(
    subscribe,
    () => localStorage.getItem(PAPER_KEY),
    () => null,
  );
  const marking = useSyncExternalStore(
    subscribe,
    () => localStorage.getItem(MARKING_KEY),
    () => null,
  );
  return {
    paper: papers.find((p) => p === paper) ?? "tabloid",
    setPaper: (next: Paper) => write(PAPER_KEY, next),
    marking: markings.find((m) => m === marking) ?? "",
    setMarking: (next: Marking) => write(MARKING_KEY, next),
  };
}
