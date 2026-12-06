"use client";
import { MAX_LEVEL, maturityTicks } from "@/lib/domain/maturity";
import { useState } from "react";
import Link from "next/link";
import { Tooltip } from "@/components/ui/tooltip";
import { Segmented } from "@/components/ui/segmented";
import { pillars, type Pillar } from "@/lib/pillars";
import { cn } from "@/lib/utils";
import { pillarColor } from "./roadmap-model";
import type { CoverageTotals } from "./roadmap-summary";

export type CoverageRow = {
  capability: {
    id: string;
    label: string;
    current: number | null;
    target: number | null;
    pillars: string[];
  };
  projected: number | null;
  potential: number | null;
};

type Outcome =
  "met" | "closed" | "ifApproved" | "partial" | "uncovered" | "unknown";

const outcomeLabel: Record<Outcome, string> = {
  met: "At target",
  closed: "Closed by plan",
  ifApproved: "Closed if approved",
  partial: "Partly covered",
  uncovered: "No planned advancement",
  unknown: "Not assessed",
};
const outcomeTone: Record<Outcome, string> = {
  met: "bg-positive",
  closed: "bg-positive/70",
  ifApproved: "bg-primary",
  partial: "bg-primary/45",
  uncovered: "gap-band",
  unknown: "unassessed-fill",
};

function outcomeOf(r: CoverageRow): Outcome {
  const { current, target } = r.capability;
  if (current === null || target === null) return "unknown";
  if (current >= target) return "met";
  if ((r.projected ?? current) >= target) return "closed";
  if ((r.potential ?? current) >= target) return "ifApproved";
  if ((r.potential ?? current) > current) return "partial";
  return "uncovered";
}
const remainingOf = (r: CoverageRow) =>
  r.capability.current === null || r.capability.target === null
    ? null
    : Math.max(0, r.capability.target - (r.projected ?? r.capability.current));

const pos = (level: number) => `${(level / MAX_LEVEL) * 100}%`;

/** Capability maturity gaps and how much of each the roadmap closes. */
export function GapCoverage({
  rows,
  totals,
  scope,
  levelNames,
  link,
}: {
  rows: CoverageRow[];
  totals: CoverageTotals;
  scope: Pillar | null;
  levelNames: string[];
  link: (href: string) => string;
}) {
  const [filter, setFilter] = useState<"open" | "all">("open");
  const withOutcome = rows.map((r) => ({
    ...r,
    outcome: outcomeOf(r),
    remaining: remainingOf(r),
  }));
  const counts = withOutcome.reduce<Record<Outcome, number>>(
    (acc, r) => ({ ...acc, [r.outcome]: (acc[r.outcome] ?? 0) + 1 }),
    {} as Record<Outcome, number>,
  );
  const open = withOutcome.filter(
    (r) => r.outcome !== "met" && r.outcome !== "unknown",
  );
  const visible = filter === "open" ? open : withOutcome;
  const groups = (
    scope
      ? [{ id: scope.id, name: scope.name }]
      : [
          ...pillars.map((p) => ({ id: p.id as string, name: p.name })),
          { id: "", name: "Cross-cutting" },
        ]
  )
    .map((p) => ({
      ...p,
      color: pillarColor(
        (pillars.find((x) => x.id === p.id)?.id ?? null) as Pillar["id"] | null,
      ),
      rows: visible
        .filter((r) =>
          scope ? true : (r.capability.pillars[0] ?? "") === p.id,
        )
        .sort(
          (a, b) =>
            (b.remaining ?? -1) - (a.remaining ?? -1) ||
            a.capability.label.localeCompare(b.capability.label),
        ),
    }))
    .filter((g) => g.rows.length);
  const order: Outcome[] = [
    "met",
    "closed",
    "ifApproved",
    "partial",
    "uncovered",
    "unknown",
  ];
  const headline =
    totals.openLevels === 0
      ? "Every assessed capability is at or above target."
      : totals.potentialLevels === 0
        ? `${totals.openLevels} maturity levels remain open across ${open.length} capabilities, with no eligible absolute maturity advancement by this date.`
        : `The approved plan closes ${totals.approvedLevels} of ${totals.openLevels} open maturity levels by ${totals.horizonYear}; approving all proposed work would close ${totals.potentialLevels}.`;

  return (
    <section aria-labelledby="gap-coverage" className="min-w-0 space-y-3">
      <div className="grid gap-4 rounded-xl border bg-card px-5 py-4 lg:grid-cols-[minmax(0,1fr)_minmax(320px,420px)]">
        <div>
          <h2
            id="gap-coverage"
            className="text-[11px] font-medium tracking-wide text-muted-foreground uppercase"
          >
            Planned maturity coverage · {totals.horizonYear}
          </h2>
          <p className="mt-1 text-section leading-snug font-semibold text-foreground">
            {headline}
          </p>
          {totals.potentialLevels === 0 && totals.openLevels > 0 && (
            <p className="mt-1 text-meta text-caution">
              Configure Expected Maturity Upon Completion and its prerequisites
              in the improvement editor to show eligible coverage here.
            </p>
          )}
        </div>
        <div className="self-center">
          <div className="flex h-3 gap-[2px] overflow-hidden rounded-full">
            {order
              .filter((o) => counts[o])
              .map((o) => (
                <span
                  key={o}
                  title={`${outcomeLabel[o]}: ${counts[o]}`}
                  className={cn("h-full rounded-[2px]", outcomeTone[o])}
                  style={{ width: `${(counts[o] / rows.length) * 100}%` }}
                />
              ))}
          </div>
          <ul className="mt-2 flex flex-wrap gap-x-3 gap-y-1 text-meta text-muted-foreground">
            {order
              .filter((o) => counts[o])
              .map((o) => (
                <li key={o} className="flex items-center gap-1.5">
                  <span
                    className={cn("size-2.5 rounded-[3px]", outcomeTone[o])}
                  />
                  {outcomeLabel[o]}
                  <span className="font-semibold text-foreground tabular">
                    {counts[o]}
                  </span>
                </li>
              ))}
          </ul>
        </div>
      </div>

      <div className="overflow-clip rounded-xl border bg-card">
        <div className="sticky top-12 z-10 grid grid-cols-[260px_minmax(0,1fr)_72px_150px] items-end gap-4 border-b bg-card/95 px-5 pt-3 pb-2 backdrop-blur">
          <span className="text-[11px] font-medium tracking-wide text-muted-foreground uppercase">
            Capability
          </span>
          <div className="relative h-8">
            {maturityTicks.map((l) => (
              <span
                key={l}
                title={levelNames[l]}
                className="absolute bottom-0 -translate-x-1/2 text-center"
                style={{ left: pos(l) }}
              >
                <span className="block text-dense font-semibold text-foreground tabular">
                  {l}
                </span>
                <span className="block max-w-20 truncate text-[10px] text-subtle-foreground">
                  {levelNames[l] ?? ""}
                </span>
              </span>
            ))}
          </div>
          <span className="text-right text-[11px] font-medium tracking-wide text-muted-foreground uppercase">
            Gap
          </span>
          <div className="flex justify-end">
            <Segmented
              size="sm"
              label="Capabilities shown"
              value={filter}
              onChange={setFilter}
              options={[
                { value: "open", label: "Open gaps" },
                { value: "all", label: "All" },
              ]}
              className="print-hidden"
            />
          </div>
        </div>
        <ul className="flex items-center gap-4 border-b border-hairline px-5 py-2 text-meta text-muted-foreground">
          <li className="flex items-center gap-1.5">
            <span className="size-2.5 rounded-full border-2 border-foreground/60 bg-card" />
            Current
          </li>
          <li className="flex items-center gap-1.5">
            <span className="size-2.5 rounded-full bg-primary" />
            Projected (approved plan)
          </li>
          <li className="flex items-center gap-1.5">
            <span className="size-2.5 rounded-full border-2 border-dashed border-primary" />
            If all proposed work is approved
          </li>
          <li className="flex items-center gap-1.5">
            <span className="h-3 w-0.5 bg-foreground" />
            Target
          </li>
          <li className="flex items-center gap-1.5">
            <span className="gap-band h-2 w-5 rounded-sm" />
            Remaining gap
          </li>
        </ul>
        {groups.map((g) => (
          <div
            key={g.id || "cross"}
            style={{ "--lane": g.color } as React.CSSProperties}
            className="border-b border-border/70 last:border-b-0"
          >
            {!scope && (
              <div className="flex items-center gap-2 bg-muted/40 px-5 py-2">
                <span className="size-2 rounded-full bg-[var(--lane)]" />
                <span className="text-dense font-semibold">{g.name}</span>
                <span className="text-meta text-muted-foreground tabular">
                  {g.rows.length} capabilities ·{" "}
                  {g.rows.reduce((s, r) => s + (r.remaining ?? 0), 0)} levels
                  open
                </span>
              </div>
            )}
            <ul className="divide-y divide-hairline">
              {g.rows.map((r) => {
                const { current, target } = r.capability;
                const projected = r.projected ?? current;
                const potential = r.potential ?? projected;
                const known = current !== null && target !== null;
                return (
                  <li
                    key={r.capability.id}
                    className="grid min-h-11 grid-cols-[260px_minmax(0,1fr)_72px_150px] items-center gap-4 px-5 py-1.5 hover:bg-hover/60"
                  >
                    <Link
                      href={link(`/capabilities?topic=${r.capability.id}`)}
                      className="truncate text-dense font-medium text-foreground hover:text-primary hover:underline"
                      title={r.capability.label}
                    >
                      {r.capability.label}
                    </Link>
                    <Tooltip
                      content={
                        <span className="tabular">
                          Current {current ?? "unknown"} · Target{" "}
                          {target ?? "unknown"} · Projected{" "}
                          {projected ?? "unknown"} · If approved{" "}
                          {potential ?? "unknown"}
                        </span>
                      }
                    >
                      <div
                        tabIndex={0}
                        aria-label={`${r.capability.label}: current ${current ?? "unknown"}, target ${target ?? "unknown"}, projected ${projected ?? "unknown"}`}
                        className="relative h-6"
                      >
                        <span className="absolute inset-x-0 top-1/2 h-px bg-border" />
                        {maturityTicks.map((l) => (
                          <span
                            key={l}
                            aria-hidden="true"
                            className="absolute top-1/2 h-1.5 w-px -translate-y-1/2 bg-border"
                            style={{ left: pos(l) }}
                          />
                        ))}
                        {!known ? (
                          <span className="unassessed-fill absolute inset-x-0 top-1/2 h-1.5 -translate-y-1/2 rounded-full opacity-60" />
                        ) : (
                          <>
                            {target! > projected! && (
                              <span
                                className="gap-band absolute top-1/2 h-2 -translate-y-1/2 rounded-sm"
                                style={{
                                  left: pos(projected!),
                                  width: `${((target! - projected!) / MAX_LEVEL) * 100}%`,
                                }}
                              />
                            )}
                            {projected! > current! && (
                              <span
                                className="absolute top-1/2 h-1 -translate-y-1/2 rounded-full bg-primary"
                                style={{
                                  left: pos(current!),
                                  width: `${((projected! - current!) / MAX_LEVEL) * 100}%`,
                                }}
                              />
                            )}
                            {potential! > projected! && (
                              <span
                                className="absolute top-1/2 h-0 -translate-y-1/2 border-t-2 border-dashed border-primary"
                                style={{
                                  left: pos(projected!),
                                  width: `${((potential! - projected!) / MAX_LEVEL) * 100}%`,
                                }}
                              />
                            )}
                            <span
                              className="absolute top-1/2 h-4 w-0.5 -translate-x-1/2 -translate-y-1/2 rounded-full bg-foreground"
                              style={{ left: pos(target!) }}
                            />
                            {potential! > projected! && (
                              <span
                                className="absolute top-1/2 size-3 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-dashed border-primary bg-card"
                                style={{ left: pos(potential!) }}
                              />
                            )}
                            {projected! > current! && (
                              <span
                                className="absolute top-1/2 size-3 -translate-x-1/2 -translate-y-1/2 rounded-full bg-primary shadow-sm"
                                style={{ left: pos(projected!) }}
                              />
                            )}
                            <span
                              className="absolute top-1/2 size-3 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-foreground/60 bg-card"
                              style={{ left: pos(current!) }}
                            />
                          </>
                        )}
                      </div>
                    </Tooltip>
                    <span
                      className={cn(
                        "text-right text-dense font-semibold tabular",
                        r.remaining ? "text-caution" : "text-muted-foreground",
                      )}
                    >
                      {r.remaining === null
                        ? "—"
                        : r.remaining
                          ? `−${r.remaining}`
                          : "0"}
                    </span>
                    <span className="flex justify-end">
                      <span
                        className={cn(
                          "inline-flex h-5 items-center rounded-full px-2 text-[11px] font-medium whitespace-nowrap",
                          r.outcome === "met" || r.outcome === "closed"
                            ? "bg-positive-subtle text-positive"
                            : r.outcome === "uncovered"
                              ? "bg-caution-subtle text-caution"
                              : r.outcome === "unknown"
                                ? "bg-muted text-muted-foreground"
                                : "bg-selected text-primary",
                        )}
                      >
                        {outcomeLabel[r.outcome]}
                      </span>
                    </span>
                  </li>
                );
              })}
            </ul>
          </div>
        ))}
        {!groups.length && (
          <p className="px-5 py-12 text-center text-dense text-muted-foreground">
            {filter === "open"
              ? "No open gaps. Every assessed capability is at or above target."
              : "No applicable capabilities in this scope."}
          </p>
        )}
      </div>

      <details className="pc-disclosure">
        <summary>Coverage values as a table</summary>
        <table className="pc-table mt-2">
          <caption>Planned maturity coverage by capability</caption>
          <thead>
            <tr>
              <th>Capability</th>
              <th>Current</th>
              <th>Target</th>
              <th>Projected {totals.horizonYear}</th>
              <th>If all proposed work is approved</th>
              <th>Remaining gap</th>
            </tr>
          </thead>
          <tbody>
            {withOutcome.map((r) => (
              <tr key={r.capability.id}>
                <th scope="row">{r.capability.label}</th>
                <td>{r.capability.current ?? "Unknown"}</td>
                <td>{r.capability.target ?? "Unknown"}</td>
                <td>{r.projected ?? "Unknown"}</td>
                <td>{r.potential ?? "Unknown"}</td>
                <td>{r.remaining ?? "Unknown"}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </details>
    </section>
  );
}
