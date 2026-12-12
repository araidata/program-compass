"use client";

import Link from "next/link";
import { cn } from "@/lib/utils";
import type { PlanningRow } from "@/lib/domain/planning";
import {
  lifecycleLabel,
  technologyLifecycle,
  type TechnologyLifecycle,
} from "@/lib/domain/technology";

/** The nine lifecycles folded into four stages a reader scans left to right. */
const STAGES: {
  label: string;
  lifecycles: TechnologyLifecycle[];
  dot: string;
}[] = [
  {
    label: "Considering",
    lifecycles: ["evaluating", "candidate", "cataloged"],
    dot: "border-subtle-foreground bg-subtle-foreground",
  },
  {
    label: "Committed",
    lifecycles: ["implementing", "planned"],
    dot: "border-caution bg-caution",
  },
  {
    label: "In use",
    lifecycles: ["operational"],
    dot: "border-positive bg-positive",
  },
  {
    label: "Not adopted / retiring",
    lifecycles: ["retiring", "not-selected", "retired"],
    dot: "border-border bg-border",
  },
];
const SHOWN = 3;

const coverage = (v: unknown) =>
  typeof v === "number" && Number.isFinite(v)
    ? Math.max(0, Math.min(100, v))
    : null;

/**
 * Technology linked to a domain, placed on a four-stage track. Read-only:
 * each item opens the Technology page; nothing here changes maturity.
 */
export function TechnologyTrack({
  capabilityId,
  technologies,
  pending,
}: {
  capabilityId: string;
  technologies: PlanningRow[];
  pending: React.ReactNode;
}) {
  const all = `/technology?capability=${encodeURIComponent(capabilityId)}`;
  const staged = STAGES.map((stage) => ({
    ...stage,
    items: technologies
      .map((r) => ({ row: r, lifecycle: technologyLifecycle(r.values) }))
      .filter((t) => stage.lifecycles.includes(t.lifecycle))
      .sort(
        (a, b) =>
          stage.lifecycles.indexOf(a.lifecycle) -
            stage.lifecycles.indexOf(b.lifecycle) ||
          String(a.row.values.title).localeCompare(String(b.row.values.title)),
      ),
  }));

  return (
    <section
      aria-label="Technology"
      className="border-t border-hairline px-5 pt-3.5 pb-4"
    >
      <div className="mb-2.5 flex items-baseline justify-between">
        <h4 className="text-[11px] font-semibold tracking-wider text-subtle-foreground uppercase">
          Technology{technologies.length ? ` · ${technologies.length}` : ""}
        </h4>
        {!pending && technologies.length > 0 && (
          <Link
            href={all}
            className="rounded px-1.5 py-0.5 text-meta font-medium text-link hover:bg-muted"
          >
            Open in Technology →
          </Link>
        )}
      </div>
      {pending ??
        (technologies.length === 0 ? (
          <div className="flex items-center justify-between text-dense text-muted-foreground">
            <span>No technology is linked to this domain.</span>
            <Link
              href={all}
              className="rounded-md border bg-card px-2.5 py-1 text-meta font-medium text-foreground hover:bg-muted"
            >
              Link technology
            </Link>
          </div>
        ) : (
          <ol className="grid grid-cols-4 gap-x-[18px]">
            {staged.map((stage, i) => (
              <li key={stage.label} className="relative min-w-0 pt-5">
                <span
                  aria-hidden
                  className={cn(
                    "absolute top-[5px] left-0 h-px bg-border",
                    i < STAGES.length - 1 ? "-right-[18px]" : "right-0",
                  )}
                />
                <span
                  aria-hidden
                  className={cn(
                    "absolute top-0 left-0 size-[11px] rounded-full border-2 bg-card",
                    stage.items.length ? stage.dot : stage.dot.split(" ")[0],
                  )}
                />
                <div className="flex items-baseline gap-1.5 text-meta font-semibold">
                  {stage.label}
                  {stage.items.length > 0 && (
                    <span className="font-medium text-subtle-foreground tabular-nums">
                      {stage.items.length}
                    </span>
                  )}
                </div>
                <ul className="mt-1.5">
                  {stage.items.length === 0 && (
                    <li className="py-1 text-meta text-subtle-foreground/70">
                      —
                    </li>
                  )}
                  {stage.items.slice(0, SHOWN).map(({ row, lifecycle }) => {
                    const title = String(row.values.title);
                    const vendor = String(row.values.vendor ?? "");
                    const cover =
                      lifecycle === "operational"
                        ? coverage(row.values.coveragePercent)
                        : null;
                    return (
                      <li key={row.id}>
                        <Link
                          href={`/technology?search=${encodeURIComponent(title)}`}
                          title={vendor ? `${title} · ${vendor}` : title}
                          className="-mx-2 flex min-w-0 items-center gap-2 rounded-md px-2 py-1 hover:bg-hover"
                        >
                          <span
                            className={cn(
                              "min-w-0 shrink truncate text-dense font-medium",
                              i === STAGES.length - 1 &&
                                "text-muted-foreground",
                            )}
                          >
                            {title}
                          </span>
                          <span className="min-w-0 flex-[1_1000_0] overflow-hidden text-meta whitespace-nowrap text-subtle-foreground">
                            {vendor}
                          </span>
                          {lifecycle === "operational" ? (
                            cover != null && (
                              <span
                                className="h-[3px] w-[34px] flex-none overflow-hidden rounded-sm bg-muted"
                                title={`${Math.round(cover)}% coverage`}
                              >
                                <span
                                  className="block h-full bg-positive"
                                  style={{ width: `${cover}%` }}
                                />
                              </span>
                            )
                          ) : (
                            <span className="flex-none rounded bg-muted px-1.5 text-[10.5px] font-semibold text-muted-foreground">
                              {lifecycle === "not-selected"
                                ? "Not adopted"
                                : lifecycleLabel(lifecycle)}
                            </span>
                          )}
                        </Link>
                      </li>
                    );
                  })}
                  {stage.items.length > SHOWN && (
                    <li>
                      <Link
                        href={all}
                        className="py-1 text-meta text-subtle-foreground hover:text-link"
                      >
                        +{stage.items.length - SHOWN} more
                      </Link>
                    </li>
                  )}
                </ul>
              </li>
            ))}
          </ol>
        ))}
    </section>
  );
}
