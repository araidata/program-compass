/** Owner-approved 0–6 maturity scale; null is independently unassessed. */
export const SCALE_VERSION = "strategic-maturity-3";
export const MIN_LEVEL = 0;
export const MAX_LEVEL = 6;

export const maturityLevels = [
  {
    level: 0,
    name: "Nonexistent",
    definition: "The capability has not been established or implemented.",
  },
  {
    level: 1,
    name: "Initial",
    definition:
      "The capability is informal, reactive, and dependent on individual effort. Outcomes are unpredictable.",
  },
  {
    level: 2,
    name: "Developing",
    definition:
      "The capability is established but lacks consistent processes, execution, or effectiveness.",
  },
  {
    level: 3,
    name: "Defined",
    definition:
      "The capability is formally established, standardized, repeatable, and supported by defined responsibilities and procedures.",
  },
  {
    level: 4,
    name: "Managed",
    definition:
      "The capability is actively monitored, measured, and validated against defined performance and effectiveness objectives.",
  },
  {
    level: 5,
    name: "Optimized",
    definition:
      "The capability is proactively improved, adapted to changing risks, and optimized for effectiveness, efficiency, and sustainability.",
  },
  {
    level: 6,
    name: "Pioneering",
    definition:
      "The capability pioneers and validates innovative practices, demonstrates sustained leading outcomes, and shares proven advances beyond the organization.",
  },
] as const;

export type Level = (typeof maturityLevels)[number]["level"];

export function levelName(level: number | null | undefined): string {
  if (level == null) return "Not assessed";
  return maturityLevels.find((entry) => entry.level === level)?.name ?? "—";
}

export function isLevel(value: unknown): value is Level {
  return (
    typeof value === "number" &&
    Number.isInteger(value) &&
    value >= MIN_LEVEL &&
    value <= MAX_LEVEL
  );
}

/**
 * Review cadence. PROVISIONAL: P-13 leaves the cadence value to Aaron. These
 * months match the reference application's observable rule.
 */
export const REVIEW_DUE_MONTHS = 6;
export const REVIEW_OVERDUE_MONTHS = 12;

export const levelFill: Record<number, string> = {
  0: "bg-level-0",
  1: "bg-level-1",
  2: "bg-level-2",
  3: "bg-level-3",
  4: "bg-level-4",
  5: "bg-level-5",
  6: "bg-level-6",
};

/** Ink that keeps AA contrast on each level fill. */
export const levelInk: Record<number, string> = {
  0: "text-level-ink-0",
  1: "text-level-ink-1",
  2: "text-level-ink-2",
  3: "text-level-ink-3",
  4: "text-level-ink-4",
  5: "text-level-ink-5",
  6: "text-level-ink-6",
};

export const maturityTicks = maturityLevels.map((l) => l.level);
