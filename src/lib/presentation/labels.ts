import type { Tone } from "@/components/ui/badge";

/** Display label for a stored enum value: "in-progress" → "In progress". */
export function humanize(value: unknown): string {
  if (value === null || value === undefined || value === "") return "—";
  const text = String(value)
    .replace(/([a-z])([A-Z])/g, "$1 $2")
    .replace(/[-_]+/g, " ")
    .trim()
    .toLowerCase();
  const label = text.replace(
    /\b(capability|capabilities|improvement|improvements)\b/g,
    (word) =>
      ({
        capability: "domain",
        capabilities: "domains",
        improvement: "initiative",
        improvements: "initiatives",
      })[word]!,
  );
  return label.charAt(0).toUpperCase() + label.slice(1);
}

const positive = new Set([
  "completed",
  "complete",
  "active",
  "existing",
  "approved",
  "funded",
  "resolved",
  "closed",
  "established",
  "filled",
]);
const accent = new Set(["in-progress", "in progress", "underway", "deploying"]);
const caution = new Set([
  "open",
  "pending",
  "conditional",
  "vacant",
  "at-risk",
  "blocked",
  "unfunded",
]);
const muted = new Set([
  "cancelled",
  "retired",
  "inactive",
  "deferred",
  "not-applicable",
  "rejected",
  "superseded",
]);

/** Semantic tone for a workflow/lifecycle state. Unknown states stay neutral. */
export function stateTone(value: unknown): Tone {
  const v = String(value ?? "").toLowerCase();
  if (positive.has(v)) return "positive";
  if (accent.has(v)) return "accent";
  if (caution.has(v)) return "caution";
  if (muted.has(v)) return "muted";
  return "neutral";
}
