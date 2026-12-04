"use client";
import { useState } from "react";
import { ChevronUp } from "lucide-react";
import { cn } from "@/lib/utils";
import {
  formatAmount,
  quarterLabel,
  type CapabilitySummary,
} from "@/lib/domain/improvements";
import { hours, money } from "./planning-cells";

/** Collapsible footer; every value is derived from the capability's improvements. */
export function PlanningSummary({
  summary,
  loading,
}: {
  summary: CapabilitySummary | null;
  loading: boolean;
}) {
  const [open, setOpen] = useState(false);
  if (!summary)
    return (
      <footer className="shrink-0 border-t border-hairline bg-popover px-6 py-2 text-meta text-muted-foreground">
        {loading
          ? "Calculating planning summary…"
          : "Planning summary unavailable."}
      </footer>
    );
  const s = summary;
  const variance =
    s.varianceQuarters == null
      ? null
      : s.varianceQuarters > 0
        ? `${s.varianceQuarters} quarter${s.varianceQuarters === 1 ? "" : "s"} late`
        : "On time";
  const forecast =
    s.forecastEndQ != null
      ? quarterLabel(s.forecastEndQ)
      : s.improvementCount === 0
        ? "No improvements"
        : s.improvementCount === s.completed
          ? "Complete"
          : `${s.unforecast} not forecastable`;
  const items: [string, string, string?][] = [
    [
      "Implementation",
      `${hours(s.totalHours)}${s.unestimated ? ` + ${s.unestimated} unestimated` : ""}`,
    ],
    ["One-time investment", formatAmount(s.oneTime, money)],
    ["Annual recurring", formatAmount(s.annual, money)],
    [
      "Operational workload",
      s.recurringHoursPerMonth
        ? `${s.recurringHoursPerMonth > 0 ? "+" : "−"}${Math.abs(Math.round(s.recurringHoursPerMonth))} h / month`
        : "No change",
    ],
    ["Progress", `${s.completed} of ${s.improvementCount} complete`],
    [
      "Desired",
      s.desiredEndQ != null ? quarterLabel(s.desiredEndQ) : "Not set",
    ],
    [
      "Forecast",
      forecast,
      variance && s.varianceQuarters! > 0 ? "text-caution" : undefined,
    ],
  ];
  return (
    <footer
      aria-label="Planning summary"
      className="shrink-0 border-t border-hairline bg-popover"
    >
      <button
        type="button"
        aria-expanded={open}
        onClick={() => setOpen(!open)}
        className="flex w-full items-center gap-4 px-6 py-2 text-left text-meta hover:bg-muted/50"
      >
        <span className="font-semibold text-foreground">Planning summary</span>
        <span className="truncate text-muted-foreground">
          {hours(s.totalHours)} · {formatAmount(s.oneTime, money)} one-time ·{" "}
          {formatAmount(s.annual, money)} / yr · {s.completed}/
          {s.improvementCount} done · forecast {forecast}
          {variance ? ` (${variance})` : ""}
        </span>
        <ChevronUp
          className={cn(
            "ml-auto size-3.5 shrink-0 text-muted-foreground transition-transform",
            !open && "rotate-180",
          )}
        />
      </button>
      {open && (
        <dl className="grid grid-cols-4 gap-x-6 gap-y-2 px-6 pb-3">
          {items.map(([label, value, tone]) => (
            <div key={label}>
              <dt className="text-meta text-muted-foreground">{label}</dt>
              <dd className={cn("text-dense font-medium tabular", tone)}>
                {value}
              </dd>
            </div>
          ))}
          <div>
            <dt className="text-meta text-muted-foreground">
              Schedule variance
            </dt>
            <dd className="text-dense font-medium">{variance ?? "—"}</dd>
          </div>
        </dl>
      )}
    </footer>
  );
}
