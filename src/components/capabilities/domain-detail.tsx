"use client";

import Link from "next/link";
import { ArrowUpRight } from "lucide-react";
import { cn } from "@/lib/utils";
import type { CapabilityView } from "@/lib/domain/capabilities";
import { useMethods } from "@/components/planning/method-provider";
import { useScopeOptions } from "@/components/use-scope";
import type { DomainLinks } from "./domain-links";

export type PanelTab = "assessment" | "deficiencies";

const date = (value: unknown) =>
  typeof value === "string" && value
    ? new Date(`${value.slice(0, 10)}T00:00:00`).toLocaleDateString("en-US", {
        month: "short",
        day: "numeric",
        year: "numeric",
      })
    : null;
const STATUS: Record<string, string> = {
  proposed: "Proposed",
  planned: "Planned",
  "in-progress": "In progress",
  blocked: "Blocked",
  completed: "Completed",
  deferred: "Deferred",
};

function Section({
  title,
  children,
}: {
  title: string;
  children: React.ReactNode;
}) {
  return (
    <section>
      <h3 className="mb-2 text-[11px] font-semibold tracking-wider text-subtle-foreground uppercase">
        {title}
      </h3>
      {children}
    </section>
  );
}

function Missing({ children }: { children: React.ReactNode }) {
  return <span className="font-medium text-caution">{children}</span>;
}

function LinkCard({
  href,
  badge,
  title,
  meta,
  status,
}: {
  href: string;
  badge: string;
  title: string;
  meta: React.ReactNode;
  status?: string;
}) {
  return (
    <Link
      href={href}
      className="group/link mb-1.5 flex items-start gap-2.5 rounded-lg border bg-card px-3 py-2 transition-colors hover:border-primary hover:bg-hover"
    >
      <span
        aria-hidden="true"
        className="mt-px grid size-5 shrink-0 place-items-center rounded-[5px] bg-muted text-[10px] font-bold text-muted-foreground"
      >
        {badge}
      </span>
      <span className="min-w-0 flex-1">
        <span className="block text-dense font-medium group-hover/link:text-link group-hover/link:underline group-hover/link:underline-offset-2">
          {title}
          {status ? (
            <span className="ml-1.5 rounded bg-muted px-1.5 text-[10.5px] font-semibold text-muted-foreground">
              {status}
            </span>
          ) : null}
        </span>
        <span className="block text-meta text-subtle-foreground">{meta}</span>
      </span>
      <ArrowUpRight
        aria-hidden="true"
        className="size-3.5 shrink-0 text-subtle-foreground group-hover/link:text-link"
      />
    </Link>
  );
}

/** Inline row expansion: maturity path, target, links and deficiencies. */
export function DomainDetail({
  item,
  links,
  canEdit,
  onEdit,
}: {
  item: CapabilityView;
  links: DomainLinks;
  canEdit: boolean;
  onEdit: (tab: PanelTab) => void;
}) {
  const { levels } = useMethods();
  const pillars = useScopeOptions();
  const current = item.currentLevel;
  const target = item.targetLevel;
  const initiatives = links.initiatives(item.id);
  const objectives = links.objectives(item.id);
  const deficiencies = links.deficiencies(item.id);
  const exposure = item.riskExposure ?? "Not Assessed";
  const pending = !links.loaded ? (
    <p className="text-dense text-muted-foreground">Loading…</p>
  ) : links.error ? (
    <p className="text-dense text-muted-foreground">
      Links unavailable. Reopen to retry.
    </p>
  ) : null;

  return (
    <div className="grid grid-cols-[240px_minmax(0,1.2fr)_minmax(0,1fr)] gap-6 px-4 pt-3 pb-5 pl-6">
      <Section title="Maturity path">
        <ol className="flex flex-col-reverse gap-0.5">
          {levels.map((level) => {
            const isCurrent = level.level === current;
            const isTarget = level.level === target;
            const done = current != null && level.level < current;
            const path =
              current != null &&
              target != null &&
              level.level > current &&
              level.level < target;
            return (
              <li
                key={level.level}
                className={cn(
                  "grid grid-cols-[22px_1fr] items-start gap-2 rounded-md px-2 py-1 text-meta",
                  isCurrent && "bg-selected",
                )}
              >
                <span
                  className={cn(
                    "grid size-[22px] place-items-center rounded-[5px] font-semibold tabular",
                    isCurrent
                      ? "bg-primary text-primary-foreground"
                      : isTarget
                        ? "bg-card text-foreground ring-2 ring-target ring-inset"
                        : done
                          ? "bg-primary/30 text-foreground"
                          : path
                            ? "bg-caution-subtle text-caution"
                            : "bg-muted text-subtle-foreground",
                  )}
                >
                  {level.level}
                </span>
                <span>
                  <span
                    className={cn(
                      "font-medium",
                      isCurrent || isTarget
                        ? "text-foreground"
                        : "text-muted-foreground",
                    )}
                  >
                    {level.name}
                  </span>
                  {isCurrent || isTarget ? (
                    <span className="ml-1.5 text-[10.5px] font-bold tracking-wide text-link uppercase">
                      {isCurrent && isTarget
                        ? "Current · target"
                        : isCurrent
                          ? "Current"
                          : "Target"}
                    </span>
                  ) : null}
                  {isCurrent || isTarget ? (
                    <span className="mt-0.5 block text-muted-foreground">
                      {level.definition}
                    </span>
                  ) : null}
                </span>
              </li>
            );
          })}
        </ol>
      </Section>

      <Section title="What the target looks like">
        <p className="mb-3 text-dense leading-relaxed">
          {item.targetState || (
            <span className="text-muted-foreground">Not described yet.</span>
          )}
        </p>
        <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 text-dense">
          <dt className="text-subtle-foreground">Target date</dt>
          <dd>{date(item.targetDate) ?? <Missing>Not set</Missing>}</dd>
          <dt className="text-subtle-foreground">Exposure</dt>
          <dd>{exposure === "Not Assessed" ? "Not rated" : exposure}</dd>
          <dt className="text-subtle-foreground">Priority</dt>
          <dd>{item.planningPriority || "—"}</dd>
          <dt className="text-subtle-foreground">Pillars</dt>
          <dd>
            {item.pillarKeys
              .map((key) => pillars.find((p) => p.id === key)?.name ?? key)
              .join(", ") || "—"}
          </dd>
          <dt className="text-subtle-foreground">Last reviewed</dt>
          <dd>{date(item.lastReviewed) ?? <Missing>Never</Missing>}</dd>
        </dl>
        <button
          type="button"
          onClick={() => onEdit("assessment")}
          className="mt-3 rounded-md border bg-card px-2.5 py-1 text-meta font-medium hover:bg-muted"
        >
          {canEdit ? "Edit details" : "Open details"}
        </button>
      </Section>

      <div className="space-y-4">
        <Section title={`Initiatives · ${initiatives.length}`}>
          {pending ??
            (initiatives.length ? (
              initiatives.map((r) => (
                <LinkCard
                  key={r.id}
                  href={`/roadmap?search=${encodeURIComponent(String(r.values.title))}`}
                  badge="IN"
                  title={String(r.values.title)}
                  status={STATUS[String(r.values.status)]}
                  meta={
                    date(r.values.endDate)
                      ? `Due ${date(r.values.endDate)}`
                      : "No end date"
                  }
                />
              ))
            ) : (
              <p className="text-dense text-muted-foreground">
                No initiatives linked.
              </p>
            ))}
        </Section>
        <Section title={`Objectives · ${objectives.length}`}>
          {pending ??
            (objectives.length ? (
              objectives.map((o) => (
                <LinkCard
                  key={o.id}
                  href={`/objectives?view=objectives&search=${encodeURIComponent(o.title)}`}
                  badge="OB"
                  title={o.title}
                  meta="Strategic objective"
                />
              ))
            ) : (
              <p className="text-dense text-muted-foreground">
                Not linked to an objective.
              </p>
            ))}
        </Section>
        <Section title={`Deficiencies · ${deficiencies.length}`}>
          {pending ??
            (deficiencies.length ? (
              deficiencies.map((r) => {
                const v = r.values;
                const owner = links.positionName(v.ownerId);
                const tag = "rounded px-1.5 py-px text-[11px]";
                const miss = cn(
                  tag,
                  "bg-caution-subtle font-medium text-caution",
                );
                return (
                  <div
                    key={r.id}
                    className="mb-1.5 rounded-lg border bg-card px-3 py-2.5"
                  >
                    <p className="mb-1.5 text-dense font-medium">
                      {String(v.title)}
                    </p>
                    <div className="mb-2 flex flex-wrap gap-1">
                      {v.risk && v.risk !== "Not Assessed" ? (
                        <span className={cn(tag, "bg-muted")}>
                          {String(v.risk)} risk
                        </span>
                      ) : (
                        <span className={miss}>Risk not rated</span>
                      )}
                      {owner ? (
                        <span className={cn(tag, "bg-muted")}>{owner}</span>
                      ) : (
                        <span className={miss}>No owner</span>
                      )}
                      {date(v.dueDate) ? (
                        <span className={cn(tag, "bg-muted")}>
                          Due {date(v.dueDate)}
                        </span>
                      ) : (
                        <span className={miss}>No due date</span>
                      )}
                      {Array.isArray(v.initiativeIds) &&
                      v.initiativeIds.length ? (
                        <span className={cn(tag, "bg-muted")}>
                          {v.initiativeIds.length === 1
                            ? String(
                                initiatives.find(
                                  (i) =>
                                    i.id === (v.initiativeIds as string[])[0],
                                )?.values.title ?? "1 initiative",
                              )
                            : `${v.initiativeIds.length} initiatives`}
                        </span>
                      ) : initiatives.length ? (
                        <span
                          className={cn(
                            tag,
                            "bg-primary/10 font-medium text-primary",
                          )}
                          title="Choose which of this domain's initiatives closes the gap"
                        >
                          Not linked yet · {initiatives.length} domain
                          initiative{initiatives.length === 1 ? "" : "s"} to
                          choose from
                        </span>
                      ) : (
                        <span className={miss}>No initiative</span>
                      )}
                    </div>
                    {canEdit ? (
                      <div className="flex gap-1.5">
                        <button
                          type="button"
                          onClick={() => onEdit("deficiencies")}
                          className="rounded-md border bg-card px-2 py-0.5 text-meta font-medium hover:bg-muted"
                        >
                          Edit
                        </button>
                        <button
                          type="button"
                          onClick={() => onEdit("deficiencies")}
                          className="rounded-md bg-primary px-2 py-0.5 text-meta font-medium text-primary-foreground hover:bg-primary/90"
                        >
                          Create initiative
                        </button>
                      </div>
                    ) : null}
                  </div>
                );
              })
            ) : (
              <p className="text-dense text-muted-foreground">
                No open deficiencies.
              </p>
            ))}
        </Section>
      </div>
    </div>
  );
}
