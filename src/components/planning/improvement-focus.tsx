"use client";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import {
  planningAccountability,
  type PlanningData,
  type PlanningRow,
} from "@/lib/domain/planning";
import {
  improvementFromRow,
  improvementLabor,
} from "@/lib/domain/improvements";
import { laborUnitLabel } from "@/lib/domain/labor";
import { dateRange, currencyFormat, type RoadmapItem } from "./roadmap-model";

/** Shared read-only content for the timeline overview and compact List expansion. */
export function ImprovementFocus({
  row,
  data,
  item,
  link,
  onEdit,
}: {
  row: PlanningRow;
  data: PlanningData;
  item?: RoadmapItem;
  link: (href: string) => string;
  onEdit?: () => void;
}) {
  const text = (key: string) => String(row.values[key] ?? "").trim();
  const ids = (key: string) =>
    Array.isArray(row.values[key]) ? (row.values[key] as string[]) : [];
  const labor = improvementLabor(improvementFromRow(row));
  const owner = [
    data.options.teams?.find((t) => t.id === row.values.teamId)?.label,
    planningAccountability(row.values, data.options.positions),
  ]
    .filter(Boolean)
    .join(" · ");
  const dependencies = ids("dependencyIds")
    .map((id) => data.rows.find((r) => r.id === id))
    .filter((r) => !!r);
  const technologies = ids("technologyIds")
    .map((id) => data.rows.find((r) => r.id === id))
    .filter((r) => !!r);
  const teamNames = [
    ...new Set(
      (row.teamEfforts ?? []).map((e) =>
        laborUnitLabel(e, data.options.teams ?? [], data.options.pillars ?? []),
      ),
    ),
  ];
  const cost = [
    item?.oneTimeCost != null
      ? `${currencyFormat(item.oneTimeCost, item.currency)} implementation`
      : null,
    item?.recurringCost != null
      ? `${currencyFormat(item.recurringCost, item.currency)} / year`
      : null,
  ].filter(Boolean);
  return (
    <div className="space-y-5 text-dense">
      {text("description") && (
        <section>
          <h3 className="mb-1 text-meta font-semibold text-muted-foreground">
            Purpose
          </h3>
          <p className="whitespace-pre-wrap leading-relaxed">
            {text("description")}
          </p>
        </section>
      )}
      {text("outcomes") && (
        <section className="border-l-4 border-primary pl-4">
          <h3 className="mb-1 text-meta font-semibold text-muted-foreground">
            Expected outcome
          </h3>
          <p className="whitespace-pre-wrap leading-relaxed">
            {text("outcomes")}
          </p>
        </section>
      )}
      <dl className="grid grid-cols-[130px_1fr] gap-x-4 gap-y-3 border-y py-4">
        <dt className="text-muted-foreground">Accountable owner</dt>
        <dd>{owner || "Owner to be assigned"}</dd>
        <dt className="text-muted-foreground">Implementation</dt>
        <dd>
          {item
            ? dateRange(item)
            : [text("startDate"), text("endDate")]
                .filter(Boolean)
                .join(" – ") || "Dates to be refined"}
          {item?.unscheduled && (
            <p className="mt-1 text-meta text-muted-foreground">
              {item.basis === "Internal work schedule"
                ? "Internal work dates - overall completion unconfirmed"
                : "Planning window - delivery depends on resolving resource needs"}
            </p>
          )}
        </dd>
        <dt className="text-muted-foreground">Delivery teams</dt>
        <dd>
          {(item?.teams.length ? item.teams : teamNames).join(", ") ||
            "Assignment to be refined"}
        </dd>
        <dt className="text-muted-foreground">Total initiative effort</dt>
        <dd>
          {labor.totalHours == null
            ? "Estimate to be refined"
            : `${labor.totalHours.toLocaleString("en-US")} hours`}
        </dd>
        <dt className="text-muted-foreground">Estimated cost</dt>
        <dd>{cost.length ? cost.join(" · ") : "Cost estimate not entered"}</dd>
      </dl>
      {technologies.length > 0 && (
        <section>
          <h3 className="mb-1 text-meta font-semibold text-muted-foreground">
            Technology
          </h3>
          <p>{technologies.map((r) => String(r.values.title)).join(", ")}</p>
        </section>
      )}
      {dependencies.length > 0 && (
        <section>
          <h3 className="mb-1 text-meta font-semibold text-muted-foreground">
            Depends on
          </h3>
          <ul className="space-y-1">
            {dependencies.map((r) => (
              <li key={r.id}>{String(r.values.title)}</li>
            ))}
          </ul>
        </section>
      )}
      {!!item?.flags.length && (
        <section>
          <h3 className="mb-1 text-meta font-semibold text-muted-foreground">
            Planning considerations
          </h3>
          <ul className="space-y-1">
            {item.flags
              .filter((f) => !/committ|fund|past|overdue|maturity/i.test(f))
              .map((f, n) => (
                <li key={n}>{f}</li>
              ))}
          </ul>
        </section>
      )}
      {ids("capabilityIds").length > 0 && (
        <section>
          <h3 className="mb-2 text-meta font-semibold text-muted-foreground">
            Supports
          </h3>
          <div className="flex flex-wrap gap-2">
            {ids("capabilityIds").map((id) => (
              <Link
                className="rounded border px-2 py-1 text-primary hover:underline"
                key={id}
                href={link(`/capabilities?topic=${id}`)}
              >
                {data.options.capabilities.find((c) => c.id === id)?.label ??
                  "Domain"}
              </Link>
            ))}
          </div>
        </section>
      )}
      {onEdit && (
        <Button variant="outline" size="sm" onClick={onEdit}>
          Edit initiative
        </Button>
      )}
    </div>
  );
}
