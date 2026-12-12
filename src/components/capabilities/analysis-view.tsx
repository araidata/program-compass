"use client";

import { useState } from "react";
import Link from "next/link";
import { cn } from "@/lib/utils";
import {
  byGroup,
  byPillar,
  gap,
  type CapabilityView,
  type GroupSummary,
} from "@/lib/domain/capabilities";
import { useMethods } from "@/components/planning/method-provider";
import { useScopeOptions } from "@/components/use-scope";
import type { DomainLinks } from "./domain-links";

const EXPOSURE = ["Critical", "High", "Moderate", "Low"] as const;
const GAPS = [
  { label: "At target", short: "At target", test: (g: number) => g <= 0 },
  { label: "1 level below target", short: "1", test: (g: number) => g === 1 },
  { label: "2 levels below target", short: "2", test: (g: number) => g === 2 },
  { label: "3+ levels below target", short: "3+", test: (g: number) => g >= 3 },
];
const pct = (v: number | null) => `${((v ?? 0) / 6) * 100}%`;
const highExposure = (item: CapabilityView) =>
  item.riskExposure === "Critical" || item.riskExposure === "High";

/** Shading rises with both exposure and gap; at-target cells stay neutral. */
function severity(row: number, column: number) {
  if (column === 0) return "bg-muted text-foreground";
  const score = 4 - row + column;
  if (score >= 6) return "bg-critical text-white";
  if (score >= 4) return "bg-critical-subtle text-critical";
  return "bg-caution-subtle text-caution";
}

function Card({
  title,
  hint,
  className,
  children,
}: {
  title: string;
  hint: string;
  className?: string;
  children: React.ReactNode;
}) {
  return (
    <section className={cn("rounded-lg border bg-card px-5 py-4", className)}>
      <h2 className="text-[15px] font-semibold tracking-tight">{title}</h2>
      <p className="mb-3.5 text-meta text-subtle-foreground">{hint}</p>
      {children}
    </section>
  );
}

function Bars({ rows }: { rows: GroupSummary[] }) {
  return (
    <div className="divide-y divide-hairline">
      {rows.map((row) => (
        <div
          key={row.key}
          className="grid grid-cols-[minmax(130px,1fr)_2fr_80px] items-center gap-3 py-2 text-dense"
        >
          <span>
            <span className="block font-semibold">{row.name}</span>
            <span className="text-meta text-subtle-foreground">
              {row.count} domains · {row.belowTarget} below target
            </span>
          </span>
          <span className="relative h-2.5 rounded-full bg-muted">
            <span
              className="absolute inset-y-0 left-0 rounded-full bg-primary"
              style={{ width: pct(row.averageCurrent) }}
            />
            {row.averageTarget != null ? (
              <span
                aria-hidden="true"
                className="absolute -top-1 -bottom-1 -ml-px w-[2.5px] rounded-full bg-target"
                style={{ left: pct(row.averageTarget) }}
              />
            ) : null}
          </span>
          <span className="text-right text-muted-foreground tabular">
            <b className="text-dense text-foreground">
              {row.averageCurrent?.toFixed(1) ?? "—"}
            </b>{" "}
            / {row.averageTarget?.toFixed(1) ?? "—"}
          </span>
        </div>
      ))}
    </div>
  );
}

/**
 * Why we plan: where exposure and distance from target coincide, which
 * objectives rely on those gaps, and how maturity is spread today.
 */
export function AnalysisView({
  items,
  enterprise,
  links,
  onOpen,
}: {
  items: CapabilityView[];
  enterprise: boolean;
  links: DomainLinks;
  onOpen: (id: string) => void;
}) {
  const { levels } = useMethods();
  const pillars = useScopeOptions();
  const rated = items.filter((item) => item.applicable && gap(item) != null);
  const inCell = (row: number, column: number) =>
    rated
      .filter(
        (item) =>
          item.riskExposure === EXPOSURE[row] && GAPS[column].test(gap(item)!),
      )
      .sort((a, b) => gap(b)! - gap(a)! || a.name.localeCompare(b.name));
  const [cell, setCell] = useState<[number, number]>(() => {
    // Open on the most severe populated cell.
    for (const [r, c] of [
      [0, 3],
      [0, 2],
      [1, 3],
      [1, 2],
      [0, 1],
      [1, 1],
    ] as const)
      if (inCell(r, c).length) return [r, c];
    return [0, 3];
  });
  const selected = inCell(cell[0], cell[1]);
  const selectedIds = new Set(selected.map((item) => item.id));

  const gaps = items.filter(
    (item) => highExposure(item) && (gap(item) ?? 0) > 0,
  );
  const objectives = links.objectiveDomains
    .map((objective) => {
      const domains = gaps
        .filter((item) => objective.capabilityIds.includes(item.id))
        .sort(
          (a, b) =>
            (a.riskExposure === "Critical" ? 0 : 1) -
              (b.riskExposure === "Critical" ? 0 : 1) || gap(b)! - gap(a)!,
        );
      return {
        objective,
        domains,
        critical: domains.filter((d) => d.riskExposure === "Critical").length,
      };
    })
    .filter((entry) => entry.domains.length)
    .sort(
      (a, b) =>
        b.critical - a.critical ||
        b.domains.length - a.domains.length ||
        a.objective.title.localeCompare(b.objective.title),
    );

  const count = (key: "currentLevel" | "targetLevel", level: number) =>
    items.filter((item) => item.applicable && item[key] === level).length;
  const peak = Math.max(
    1,
    ...levels.flatMap((l) => [
      count("currentLevel", l.level),
      count("targetLevel", l.level),
    ]),
  );

  return (
    <div className="grid grid-cols-2 gap-4">
      <Card
        className="col-span-2"
        title="Where the risk is"
        hint="Each number is a count of domains. Rows: how exposed the business is. Columns: how far the domain is below its target. Red means high exposure and a large gap."
      >
        <div className="grid grid-cols-[minmax(0,1.1fr)_minmax(0,1fr)] gap-7">
          <div className="grid grid-cols-[20px_1fr] gap-1.5">
            <span className="rotate-180 text-center text-[11px] font-semibold tracking-wider text-subtle-foreground uppercase [writing-mode:vertical-rl]">
              Exposure
            </span>
            <div>
              <p className="mb-0.5 ml-[92px] text-center text-[11px] font-semibold tracking-wider text-subtle-foreground uppercase">
                Levels below target →
              </p>
              <div
                role="group"
                aria-label="Domains by exposure and levels below target"
                className="grid grid-cols-[88px_repeat(4,1fr)] gap-1"
              >
                <span />
                {GAPS.map((g) => (
                  <span
                    key={g.short}
                    className="py-1 text-center text-meta font-medium text-muted-foreground"
                  >
                    {g.short}
                  </span>
                ))}
                {EXPOSURE.map((exposure, row) => (
                  <div key={exposure} className="contents">
                    <span className="flex items-center text-dense font-semibold">
                      {exposure}
                    </span>
                    {GAPS.map((g, column) => {
                      const n = inCell(row, column).length;
                      const pressed = cell[0] === row && cell[1] === column;
                      return (
                        <button
                          key={g.short}
                          type="button"
                          aria-pressed={pressed}
                          aria-label={`${exposure} exposure, ${g.label}: ${n} domain${n === 1 ? "" : "s"}`}
                          onClick={() => setCell([row, column])}
                          className={cn(
                            "grid h-14 place-items-center rounded-lg text-xl font-bold tabular transition-transform hover:scale-[1.03]",
                            n
                              ? severity(row, column)
                              : "text-dense font-normal text-subtle-foreground ring-1 ring-hairline ring-inset",
                            pressed && "ring-2 ring-foreground ring-inset",
                          )}
                        >
                          {n}
                        </button>
                      );
                    })}
                  </div>
                ))}
              </div>
            </div>
          </div>
          <div className="max-h-[330px] overflow-auto border-l border-hairline pl-6">
            <p className="mb-2.5 text-[15px]">
              <b className="mr-0.5 text-xl">{selected.length}</b>{" "}
              {EXPOSURE[cell[0]].toLowerCase()}-exposure domain
              {selected.length === 1 ? " is" : "s are"}{" "}
              {cell[1] === 0 ? "at or above target" : GAPS[cell[1]].label}
            </p>
            {selected.length ? (
              <ul>
                {selected.map((item) => (
                  <li key={item.id}>
                    <button
                      type="button"
                      onClick={() => onOpen(item.id)}
                      className="flex w-full justify-between gap-3 rounded-md px-2 py-1.5 text-left text-dense hover:bg-hover"
                    >
                      <span>{item.name}</span>
                      <span className="whitespace-nowrap text-subtle-foreground tabular">
                        {item.currentLevel} → {item.targetLevel}
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-dense text-muted-foreground">None.</p>
            )}
          </div>
        </div>
      </Card>

      <Card
        className="col-span-2"
        title="Objectives for Critical Gaps"
        hint="Ranked by how many critical and high-exposure domains below target each objective relies on. Domains in the selected cell are outlined."
      >
        {!links.loaded ? (
          <p className="text-dense text-muted-foreground">Loading…</p>
        ) : links.error ? (
          <p className="text-dense text-muted-foreground">
            Objectives unavailable. Reload to retry.
          </p>
        ) : objectives.length === 0 &&
          links.objectiveDomains.length > 0 &&
          links.objectiveDomains.every((o) => o.capabilityIds.length === 0) ? (
          <div className="rounded-lg border border-dashed px-4 py-3.5 text-dense">
            <p className="font-medium">
              Objectives can’t be matched to gaps yet.
            </p>
            <p className="mt-1 text-muted-foreground">
              An objective reaches a domain through its initiatives.{" "}
              {links.objectiveDomains.length} objective
              {links.objectiveDomains.length === 1 ? "" : "s"} and{" "}
              {links.objectiveInitiatives.total} initiative
              {links.objectiveInitiatives.total === 1 ? "" : "s"} are recorded,
              but no initiative names the domain it improves.
            </p>
            <Link
              href="/roadmap"
              className="mt-2 inline-block font-medium text-link hover:underline"
            >
              Add domains to initiatives in the Roadmap
            </Link>
          </div>
        ) : objectives.length === 0 ? (
          <p className="text-dense text-muted-foreground">
            No active objective is linked to a high-exposure domain below
            target.
          </p>
        ) : (
          <div className="grid grid-cols-2 gap-2">
            {objectives.map((entry, index) => (
              <Link
                key={entry.objective.id}
                href={`/objectives?view=objectives&search=${encodeURIComponent(entry.objective.title)}`}
                className="group/obj grid grid-cols-[24px_1fr_auto] items-start gap-3 rounded-lg border px-3.5 py-3 transition-colors hover:border-primary hover:bg-hover"
              >
                <span
                  className={cn(
                    "grid size-6 place-items-center rounded-md text-meta font-bold",
                    index < 2 && entry.critical
                      ? "bg-critical text-white"
                      : "bg-muted text-muted-foreground",
                  )}
                >
                  {index + 1}
                </span>
                <span className="min-w-0">
                  <span className="mb-1.5 block text-dense font-semibold group-hover/obj:text-link group-hover/obj:underline group-hover/obj:underline-offset-2">
                    {entry.objective.title}
                  </span>
                  <span className="flex flex-wrap gap-1">
                    {entry.domains.map((item) => (
                      <span
                        key={item.id}
                        title={`${item.riskExposure} · ${item.currentLevel} → ${item.targetLevel}`}
                        className={cn(
                          "rounded px-1.5 py-px text-[11.5px]",
                          item.riskExposure === "Critical"
                            ? "bg-critical-subtle text-critical"
                            : "bg-caution-subtle text-caution",
                          selectedIds.has(item.id) &&
                            "ring-[1.5px] ring-foreground",
                        )}
                      >
                        {item.name}
                      </span>
                    ))}
                  </span>
                </span>
                <span className="text-right text-meta leading-relaxed text-subtle-foreground">
                  <b className="text-dense text-foreground">{entry.critical}</b>{" "}
                  critical
                  <br />
                  <b className="text-dense text-foreground">
                    {entry.domains.length - entry.critical}
                  </b>{" "}
                  high
                </span>
              </Link>
            ))}
          </div>
        )}
      </Card>

      <Card
        title="Maturity spread"
        hint="Domains at each level today and at target."
      >
        <div className="flex h-44 items-end gap-2.5 pt-4">
          {levels.map((level) => {
            const now = count("currentLevel", level.level);
            const goal = count("targetLevel", level.level);
            return (
              <div
                key={level.level}
                className="flex h-full flex-1 flex-col items-center justify-end gap-1.5"
              >
                <div className="flex w-full flex-1 items-end gap-[3px]">
                  {[
                    [now, "bg-primary", "today"],
                    [goal, "bg-foreground/15", "at target"],
                  ].map(([n, color, label]) => (
                    <span
                      key={label as string}
                      title={`${n} ${label}`}
                      className={cn(
                        "relative min-h-0.5 flex-1 rounded-t",
                        color as string,
                      )}
                      style={{ height: `${((n as number) / peak) * 100}%` }}
                    >
                      {n ? (
                        <b className="absolute inset-x-0 -top-4 text-center text-[11px] text-foreground tabular">
                          {n}
                        </b>
                      ) : null}
                    </span>
                  ))}
                </div>
                <span className="text-center text-[11px] leading-tight text-subtle-foreground">
                  <b className="block text-meta text-foreground">
                    {level.level}
                  </b>
                  {level.name}
                </span>
              </div>
            );
          })}
        </div>
        <p className="mt-3 flex gap-4 text-meta text-muted-foreground">
          <span>
            <span className="mr-1.5 inline-block size-2.5 rounded-sm bg-primary align-[-1px]" />
            Today
          </span>
          <span>
            <span className="mr-1.5 inline-block size-2.5 rounded-sm bg-foreground/15 align-[-1px]" />
            Target
          </span>
        </p>
      </Card>

      <Card title="By section" hint="Average maturity against target.">
        <Bars rows={byGroup(items).filter((row) => row.count > 0)} />
      </Card>

      {enterprise ? (
        <Card
          className="col-span-2"
          title="By pillar"
          hint="A domain shared by pillars counts in each."
        >
          <Bars
            rows={byPillar(
              items,
              pillars.map((pillar) => ({ key: pillar.id, name: pillar.name })),
            )}
          />
        </Card>
      ) : null}
    </div>
  );
}
