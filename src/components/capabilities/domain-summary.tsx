"use client";

import { cn } from "@/lib/utils";
import {
  gap,
  matchesFilter,
  mean,
  type CapabilityView,
  type QuickFilter,
} from "@/lib/domain/capabilities";

const pct = (value: number, of: number) => `${of ? (value / of) * 100 : 0}%`;

function Figure({
  label,
  value,
  detail,
  bar,
  pressed,
  onClick,
}: {
  label: string;
  value: string;
  detail: string;
  bar: React.ReactNode;
  pressed?: boolean;
  onClick?: () => void;
}) {
  const body = (
    <>
      <span className="text-[11px] font-semibold tracking-wider text-subtle-foreground uppercase">
        {label}
      </span>
      <span className="flex items-baseline gap-2">
        <span className="text-[28px] leading-none font-bold tracking-tight tabular">
          {value}
        </span>
        <span className="text-dense text-subtle-foreground">{detail}</span>
      </span>
      <span className="relative flex h-2 rounded-full bg-muted">{bar}</span>
    </>
  );
  const frame =
    "flex flex-col gap-2 rounded-lg border bg-card px-4 py-3.5 text-left";
  return onClick ? (
    <button
      type="button"
      aria-pressed={pressed}
      onClick={onClick}
      className={cn(
        frame,
        "transition-colors hover:bg-hover",
        pressed && "ring-2 ring-primary",
      )}
    >
      {body}
    </button>
  ) : (
    <div className={frame}>{body}</div>
  );
}

/** Where the program stands: three figures, two of them filters. */
export function DomainSummary({
  items,
  filter,
  onFilter,
}: {
  items: CapabilityView[];
  filter: QuickFilter;
  onFilter: (id: QuickFilter) => void;
}) {
  const applicable = items.filter((item) => item.applicable);
  const now = new Date();
  const below = items.filter((item) => matchesFilter(item, "below", now));
  const exposed = items.filter((item) =>
    matchesFilter(item, "exposure-gap", now),
  );
  const critical = exposed.filter(
    (item) => item.riskExposure === "Critical",
  ).length;
  const current = mean(
    applicable.flatMap((item) =>
      item.currentLevel == null ? [] : [item.currentLevel],
    ),
  );
  const target = mean(
    applicable.flatMap((item) =>
      item.targetLevel == null ? [] : [item.targetLevel],
    ),
  );
  const assessed = applicable.filter((item) => gap(item) != null).length;
  return (
    <section aria-label="Program posture" className="grid grid-cols-3 gap-3">
      <Figure
        label="Below target"
        value={String(below.length)}
        detail={`/ ${assessed} domains`}
        pressed={filter === "below"}
        onClick={() => onFilter("below")}
        bar={
          <span
            className="rounded-full bg-caution"
            style={{ width: pct(below.length, assessed) }}
          />
        }
      />
      <Figure
        label="High-exposure gaps"
        value={String(exposed.length)}
        detail={`${critical} critical · ${exposed.length - critical} high`}
        pressed={filter === "exposure-gap"}
        onClick={() => onFilter("exposure-gap")}
        bar={
          <>
            <span
              className="rounded-l-full bg-critical"
              style={{ width: pct(critical, below.length) }}
            />
            <span
              className="bg-critical/45"
              style={{ width: pct(exposed.length - critical, below.length) }}
            />
          </>
        }
      />
      <Figure
        label="Average maturity"
        value={current?.toFixed(1) ?? "—"}
        detail={`/ ${target?.toFixed(1) ?? "—"} target`}
        bar={
          <>
            <span
              className="rounded-full bg-primary"
              style={{ width: pct(current ?? 0, 6) }}
            />
            {target != null ? (
              <span
                aria-hidden="true"
                className="absolute -top-1 -bottom-1 -ml-px w-[2.5px] rounded-full bg-target"
                style={{ left: pct(target, 6) }}
              />
            ) : null}
          </>
        }
      />
    </section>
  );
}
