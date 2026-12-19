"use client";
import { InitiativeLink } from "@/components/planning/initiative-link";

import Link from "next/link";
import { ArrowUpRight, ChevronUp } from "lucide-react";
import { groupName } from "@/lib/domain/catalogue";
import { cn } from "@/lib/utils";
import type { CapabilityView } from "@/lib/domain/capabilities";
import { useMethods } from "@/components/planning/method-provider";
import type { DomainLinks } from "./domain-links";
import { TechnologyTrack } from "./technology-track";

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
  initiativeId,
  badge,
  title,
  meta,
  status,
}: {
  href: string;
  initiativeId?: string;
  badge: string;
  title: string;
  meta: React.ReactNode;
  status?: string;
}) {
  const className =
    "group/link mb-1.5 flex items-start gap-2.5 rounded-lg border bg-card px-3 py-2 transition-colors hover:border-primary hover:bg-hover";
  const content = (
    <>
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
    </>
  );
  return initiativeId ? (
    <InitiativeLink id={initiativeId} className={className}>
      {content}
    </InitiativeLink>
  ) : (
    <Link href={href} className={className}>
      {content}
    </Link>
  );
}

/** Inline row expansion: maturity path, target, links and deficiencies. */
export function DomainDetail({
  item,
  links,
  canEdit,
  onEdit,
  onClose,
}: {
  item: CapabilityView;
  links: DomainLinks;
  canEdit: boolean;
  onEdit: (tab: PanelTab) => void;
  onClose?: () => void;
}) {
  const { levels } = useMethods();
  const current = item.currentLevel;
  const target = item.targetLevel;
  const initiatives = links.initiatives(item.id);
  const objectives = links.objectives(item.id);
  const deficiencies = links.deficiencies(item.id);
  const technologies = links.technologies(item.id);
  const exposure = item.riskExposure ?? "Not Assessed";
  const pending = !links.loaded ? (
    <p className="text-dense text-muted-foreground">Loading…</p>
  ) : links.error ? (
    <p className="text-dense text-muted-foreground">
      Links unavailable. Reopen to retry.
    </p>
  ) : null;

  return (
    <div className="rounded-lg border border-primary/35 bg-card shadow-[0_6px_18px_rgb(0_0_0/0.14)] dark:shadow-[0_6px_18px_rgb(0_0_0/0.4)]">
      <div className="flex items-center justify-between border-b border-hairline px-5 py-1.5">
        <span className="text-meta text-muted-foreground">
          {groupName(item.groupCode)} · {item.code}
        </span>
        {onClose && (
          <button
            type="button"
            onClick={onClose}
            aria-label={`Collapse ${item.name}`}
            className="inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-meta font-medium text-link hover:bg-muted"
          >
            Collapse <ChevronUp className="size-3.5" />
          </button>
        )}
      </div>
      <div className="grid grid-cols-[240px_minmax(0,1.2fr)_minmax(0,1fr)] gap-6 px-5 pt-3 pb-5">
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

        <div className="space-y-4">
          <Section title={`Deficiencies · ${deficiencies.length}`}>
            {pending ??
              (deficiencies.length ? (
                deficiencies.map((r) => {
                  const v = r.values;
                  return (
                    <div
                      key={r.id}
                      className="mb-1.5 rounded-lg border bg-card px-3 py-2.5"
                    >
                      <p className="text-dense font-medium">
                        {String(v.title)}
                      </p>
                    </div>
                  );
                })
              ) : (
                <p className="text-dense text-muted-foreground">
                  No open deficiencies.
                </p>
              ))}
          </Section>
          <Section title="What the target looks like">
            <p className="mb-3 text-dense leading-relaxed">
              {item.targetState || (
                <span className="text-muted-foreground">
                  Not described yet.
                </span>
              )}
            </p>
            <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 text-dense">
              <dt className="text-subtle-foreground">Exposure</dt>
              <dd>{exposure === "Not Assessed" ? "Not rated" : exposure}</dd>
              <dt className="text-subtle-foreground">Priority</dt>
              <dd>{item.planningPriority || "—"}</dd>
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
        </div>

        <div className="space-y-4">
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
          <Section title={`Initiatives · ${initiatives.length}`}>
            {pending ??
              (initiatives.length ? (
                initiatives.map((r) => (
                  <LinkCard
                    key={r.id}
                    href="/roadmap"
                    initiativeId={r.id}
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
        </div>
      </div>
      <TechnologyTrack
        capabilityId={item.id}
        technologies={technologies}
        pending={pending}
      />
    </div>
  );
}
