"use client";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import {
  planningAccountability,
  type PlanningData,
  type PlanningRow,
} from "@/lib/domain/planning";
import {
  improvementFromRow,
  improvementLabor,
  improvementStage,
  stageLabels,
} from "@/lib/domain/improvements";
import {
  planningConsiderations,
  type ConsiderationSection,
} from "@/lib/domain/planning-considerations";
import { laborUnitLabel } from "@/lib/domain/labor";
import { DependencyChain } from "./dependency-chain";
import { dateRange, currencyFormat, type RoadmapItem } from "./roadmap-model";

export type InitiativeSection = ConsiderationSection | "costs";
const levelStyle = {
  critical: ["bg-critical-subtle", "bg-critical", "!"],
  caution: ["bg-caution-subtle", "bg-caution", "!"],
  info: ["bg-neutral-subtle", "bg-muted-foreground", "i"],
} as const;

function Block({
  title,
  onEdit,
  children,
}: {
  title: string;
  onEdit?: () => void;
  children: React.ReactNode;
}) {
  return (
    <section className="group/block">
      <div className="mb-2 flex items-baseline gap-3">
        <h3 className="flex-1 text-section font-semibold">{title}</h3>
        {onEdit && (
          <button
            type="button"
            aria-label={`Edit ${title.toLowerCase()}`}
            className="text-dense font-medium text-link opacity-0 transition-opacity group-hover/block:opacity-100 hover:underline focus-visible:opacity-100"
            onClick={onEdit}
          >
            Edit
          </button>
        )}
      </div>
      {children}
    </section>
  );
}

/** Shared read-only content for the initiative panel and the List expansion. */
export function ImprovementFocus({
  row,
  data,
  item,
  items,
  link,
  onEdit,
  onOpen,
  showEdit = false,
}: {
  row: PlanningRow;
  data: PlanningData;
  item?: RoadmapItem;
  items: RoadmapItem[];
  link: (href: string) => string;
  onEdit?: (section?: InitiativeSection) => void;
  onOpen?: (row: PlanningRow) => void;
  showEdit?: boolean;
}) {
  const text = (key: string) => String(row.values[key] ?? "").trim();
  const ids = (key: string) =>
    Array.isArray(row.values[key]) ? (row.values[key] as string[]) : [];
  const names = (key: string) =>
    ids(key).flatMap((id) => {
      const found = data.rows.find((r) => r.id === id);
      return found ? [String(found.values.title)] : [];
    });
  const editing = (section: InitiativeSection) =>
    onEdit ? () => onEdit(section) : undefined;
  const hours = (n: number) =>
    n.toLocaleString("en-US", { maximumFractionDigits: 1 });
  const labor = improvementLabor(improvementFromRow(row));
  const team = data.options.teams?.find(
    (t) => t.id === row.values.teamId,
  )?.label;
  const accountable = planningAccountability(
    row.values,
    data.options.positions,
  );
  const efforts = [...(row.teamEfforts ?? [])].sort(
    (a, b) =>
      Number(b.contributionRole === "Responsible") -
        Number(a.contributionRole === "Responsible") || b.hours - a.hours,
  );
  const most = Math.max(1, ...efforts.map((e) => e.hours));
  const recurringLines = efforts.filter(
    (e) => e.recurringHoursPerMonth != null,
  );
  const ongoing = recurringLines.length
    ? recurringLines.reduce((n, e) => n + e.recurringHoursPerMonth!, 0)
    : row.values.recurringHoursPerMonth == null
      ? null
      : Number(row.values.recurringHoursPerMonth);
  const considerations = planningConsiderations(
    (item?.flags ?? []).filter(
      (f) => !/committ|fund|past|overdue|maturity/i.test(f),
    ),
  );
  const linked = [
    ["Deficiencies", names("issueIds")],
    ["Technology", names("technologyIds")],
    [
      "New positions",
      ids("positionIds").flatMap(
        (id) => data.options.positions.find((p) => p.id === id)?.label ?? [],
      ),
    ],
  ] as const;
  const oneTime = item?.oneTimeCost;
  const annual = item?.recurringCost;
  const perYear =
    annual != null ? `${currencyFormat(annual, item!.currency)} a year` : null;
  const facts: { label: string; value: string; note?: string | null }[] = [
    {
      label: "Status",
      value: stageLabels[improvementStage(row.values)] ?? text("status"),
    },
    {
      label: "Owner",
      value: team ?? accountable ?? "Not assigned",
      note: team && accountable !== team ? accountable : null,
    },
    {
      label: "Schedule",
      value: item
        ? dateRange(item)
        : [text("startDate"), text("endDate")].filter(Boolean).join(" to ") ||
          "Not scheduled",
      note: item?.unscheduled
        ? item.basis === "Internal work schedule"
          ? "Internal work only, finish unconfirmed"
          : "Finish unconfirmed"
        : item?.conditional
          ? "Depends on confirming resources"
          : text("targetPeriod")
            ? `Wanted by ${text("targetPeriod")}`
            : null,
    },
    {
      label: "Effort",
      value:
        labor.totalHours == null
          ? "Not estimated"
          : `${hours(labor.totalHours)} hours`,
      note: ongoing ? `then ${hours(ongoing)} a month` : null,
    },
    {
      label: "Cost",
      value:
        oneTime != null
          ? currencyFormat(oneTime, item!.currency)
          : (perYear ?? "Not entered"),
      note: oneTime != null && perYear ? `then ${perYear}` : null,
    },
  ];
  return (
    <div className="@container text-dense">
      <dl className="grid grid-cols-[auto_auto_auto_auto_auto] border-y border-hairline">
        {facts.map((f) => (
          <div
            key={f.label}
            className="mr-5 border-r border-hairline py-3 pr-5 last:mr-0 last:border-0 last:pr-0"
          >
            <dt className="text-meta text-muted-foreground">{f.label}</dt>
            <dd className="text-body font-semibold">
              {f.value}
              {f.note && (
                <span className="block text-meta font-normal text-muted-foreground">
                  {f.note}
                </span>
              )}
            </dd>
          </div>
        ))}
      </dl>
      <div className="grid @3xl:grid-cols-[minmax(0,1fr)_22rem]">
        <div className="space-y-7 py-5 @3xl:pr-8">
          <Block title="Expected outcome" onEdit={editing("basics")}>
            <p className="max-w-[68ch] text-[1rem] leading-relaxed whitespace-pre-wrap">
              {text("outcomes") || "Not described yet."}
            </p>
            {text("description") && (
              <p className="mt-2 max-w-[76ch] text-body whitespace-pre-wrap text-muted-foreground">
                {text("description")}
              </p>
            )}
          </Block>
          {considerations.length > 0 && (
            <Block title="Planning considerations">
              <ul className="space-y-0.5 overflow-hidden rounded-lg">
                {considerations.map((c, n) => {
                  const [surface, dot, mark] = levelStyle[c.level];
                  return (
                    <li
                      key={n}
                      className={cn("flex gap-3 px-3.5 py-2.5", surface)}
                    >
                      <span
                        aria-hidden="true"
                        className={cn(
                          "flex size-5 shrink-0 items-center justify-center rounded-full text-meta font-bold text-card",
                          dot,
                        )}
                      >
                        {mark}
                      </span>
                      <div className="min-w-0 flex-1">
                        <p className="text-body font-semibold">{c.title}</p>
                        {c.detail && (
                          <p className="max-w-[70ch] whitespace-pre-line text-muted-foreground">
                            {c.detail}
                          </p>
                        )}
                      </div>
                      {onEdit && c.section && (
                        <button
                          type="button"
                          className="shrink-0 self-start font-medium text-link hover:underline"
                          onClick={() => onEdit(c.section)}
                        >
                          {
                            {
                              basics: "Edit basics",
                              schedule: "Change dates",
                              teams: "Review teams",
                              dependencies: "Edit dependencies",
                              links: "Edit links",
                            }[c.section]
                          }
                        </button>
                      )}
                    </li>
                  );
                })}
              </ul>
            </Block>
          )}
          <Block title="Dependencies" onEdit={editing("dependencies")}>
            <DependencyChain
              id={row.id}
              title={text("title")}
              dependencyIds={ids("dependencyIds")}
              rows={data.rows}
              items={items}
              onOpen={onOpen}
            />
          </Block>
        </div>
        <div className="space-y-7 py-5 @3xl:border-l @3xl:border-hairline @3xl:pl-6">
          <Block title="Delivery teams" onEdit={editing("teams")}>
            {efforts.length ? (
              <>
                <ul className="divide-y divide-hairline">
                  {efforts.map((e, n) => {
                    const lead = e.contributionRole === "Responsible";
                    const unit = laborUnitLabel(
                      e,
                      data.options.teams ?? [],
                      data.options.pillars ?? [],
                    ).split(" · ");
                    return (
                      <li key={n} className="py-2.5 first:pt-0">
                        <div className="flex items-baseline gap-3 text-body">
                          <span className="min-w-0 flex-1 font-medium">
                            {unit.at(-1)}
                            {lead && (
                              <span className="ml-2 rounded bg-accent px-1.5 py-0.5 text-meta text-accent-foreground">
                                Lead
                              </span>
                            )}
                          </span>
                          <span className="font-semibold tabular">
                            {hours(e.hours)} h
                          </span>
                        </div>
                        <div
                          aria-hidden="true"
                          className="my-1.5 h-1.5 rounded-full bg-muted"
                        >
                          <div
                            className={cn(
                              "h-full rounded-full",
                              lead ? "bg-primary" : "bg-neutral",
                            )}
                            style={{ width: `${(e.hours / most) * 100}%` }}
                          />
                        </div>
                        <p className="text-meta text-muted-foreground">
                          {[
                            unit.slice(0, -1).join(" · "),
                            e.role,
                            e.recurringHoursPerMonth
                              ? `then ${hours(e.recurringHoursPerMonth)} h a month`
                              : e.recurringHoursPerMonth === 0
                                ? "No ongoing work"
                                : "Ongoing work not estimated",
                          ]
                            .filter(Boolean)
                            .join(" · ")}
                        </p>
                      </li>
                    );
                  })}
                </ul>
                <p className="flex justify-between border-t pt-2.5 text-body font-semibold">
                  <span>Total</span>
                  <span className="tabular">
                    {hours(efforts.reduce((n, e) => n + e.hours, 0))} h
                  </span>
                </p>
              </>
            ) : (
              <p className="text-muted-foreground">
                {team
                  ? `${team}. No team breakdown yet.`
                  : "No teams assigned yet."}
              </p>
            )}
          </Block>
          {text("deferral") && (
            <Block title="Impact if not done" onEdit={editing("basics")}>
              <p className="whitespace-pre-wrap">{text("deferral")}</p>
            </Block>
          )}
          {(ids("capabilityIds").length > 0 ||
            linked.some(([, list]) => list.length)) && (
            <Block title="Linked to" onEdit={editing("links")}>
              <dl className="grid grid-cols-[6rem_1fr] gap-x-3 gap-y-2">
                {ids("capabilityIds").length > 0 && (
                  <>
                    <dt className="text-muted-foreground">Domains</dt>
                    <dd>
                      {ids("capabilityIds").map((id) => (
                        <Link
                          key={id}
                          className="block text-link hover:underline"
                          href={link(`/capabilities?topic=${id}`)}
                        >
                          {data.options.capabilities.find((c) => c.id === id)
                            ?.label ?? "Domain"}
                        </Link>
                      ))}
                    </dd>
                  </>
                )}
                {linked
                  .filter(([, list]) => list.length)
                  .map(([label, list]) => (
                    <div key={label} className="contents">
                      <dt className="text-muted-foreground">{label}</dt>
                      <dd>
                        {list.map((name, n) => (
                          <span key={n} className="block">
                            {name}
                          </span>
                        ))}
                      </dd>
                    </div>
                  ))}
              </dl>
            </Block>
          )}
        </div>
      </div>
      {showEdit && onEdit && (
        <Button variant="outline" size="sm" onClick={() => onEdit()}>
          Edit initiative
        </Button>
      )}
    </div>
  );
}
