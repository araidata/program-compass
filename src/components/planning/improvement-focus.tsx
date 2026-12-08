"use client";
import Link from "next/link";
import { ArrowUpRight } from "lucide-react";
import {
  levelFill,
  levelInk,
  levelName,
  maturityTicks,
} from "@/lib/domain/maturity";
import type { MaturityProjection } from "@/lib/domain/maturity-projection";
import { expectedCapabilityOutcome } from "@/lib/domain/maturity-projection";
import type { PlanningData, PlanningRow } from "@/lib/domain/planning";
import { cn } from "@/lib/utils";

const LEVELS = maturityTicks.filter((level) => level > 0);

/** Existing expanded Roadmap detail, with absolute maturity judgment. */
export function ImprovementFocus({
  row,
  projection,
  data,
  canEdit,
  link,
  onEdit,
}: {
  row: PlanningRow;
  projection: MaturityProjection;
  data: PlanningData;
  canEdit: boolean;
  link: (href: string) => string;
  onEdit?: () => void;
  onSaved: () => void;
}) {
  const outcome = String(row.values.outcomes ?? "").trim();
  const expected =
    typeof row.values.expectedMaturity === "number"
      ? row.values.expectedMaturity
      : null;
  const capabilityIds = Array.isArray(row.values.capabilityIds)
    ? row.values.capabilityIds
    : [];
  const rationale = String(row.values.maturityRationale ?? "").trim();
  const prerequisiteIds = Array.isArray(row.values.maturityPrerequisiteIds)
    ? row.values.maturityPrerequisiteIds
    : [];
  return (
    <div className="grid overflow-hidden rounded-xl border bg-card shadow-[0_1px_2px_rgb(0_0_0/0.04)] lg:grid-cols-12">
      <section
        aria-label="Expected outcome"
        className="flex flex-col gap-4 border-b border-hairline p-6 lg:col-span-4 lg:border-r lg:border-b-0"
      >
        <Eyebrow>Expected outcome</Eyebrow>
        {outcome ? (
          <blockquote className="border-l-[3px] border-[var(--lane)] pl-4 text-[15px] leading-relaxed whitespace-pre-wrap text-foreground">
            {outcome}
          </blockquote>
        ) : (
          <p className="text-dense text-muted-foreground">
            No expected outcome yet.
          </p>
        )}
        <div className="rounded-lg bg-muted/50 px-3 py-2.5 text-dense">
          <p className="text-meta text-muted-foreground">Maturity ambition</p>
          <p className="mt-1 font-semibold">
            {expected == null
              ? "Not set"
              : `${expected} · ${levelName(expected)}`}
          </p>
          <p className="mt-2 text-meta text-muted-foreground">
            Capability-specific evidence determines each projected outcome. This
            ambition does not change assessed maturity.
          </p>
        </div>
        {rationale && (
          <p className="text-dense whitespace-pre-wrap">{rationale}</p>
        )}
        {prerequisiteIds.length > 0 && (
          <div className="text-meta text-muted-foreground">
            Maturity advancement prerequisites:
            <ul className="mt-1 list-disc pl-4">
              {prerequisiteIds.map((id) => (
                <li key={String(id)}>
                  {String(
                    data.rows.find((r) => r.id === id)?.values.title ??
                      "Unavailable improvement",
                  )}
                </li>
              ))}
            </ul>
          </div>
        )}
        {canEdit && onEdit && (
          <button
            type="button"
            onClick={onEdit}
            className="self-start text-dense font-medium text-primary hover:underline"
          >
            Configure maturity outcome
          </button>
        )}
      </section>
      <section
        aria-label="Maturity impact"
        className="flex flex-col p-6 lg:col-span-8"
      >
        <Eyebrow>Intended portfolio maturity</Eyebrow>
        <p className="mt-2 text-meta text-muted-foreground">
          Conditional expected outcome, subject to completion and maturity
          prerequisites. Select a calculated scenario for feasible recognition
          dates. Outcomes above assessed maturity remain unverified.
        </p>
        {capabilityIds.length ? (
          <ul className="mt-4 divide-y divide-hairline">
            {capabilityIds.map((id) => {
              const capability = data.options.capabilities.find(
                (c) => c.id === id,
              );
              const current =
                capability?.applicable !== false
                  ? (capability?.current ?? null)
                  : null;
              const target =
                capability?.applicable !== false
                  ? (capability?.target ?? null)
                  : null;
              const projected =
                projection.capabilities.find((c) => c.id === id)?.years.at(-1)
                  ?.projected ?? null;
              return (
                <li
                  key={String(id)}
                  className="grid gap-4 py-5 first:pt-0 last:pb-0"
                >
                  <Link
                    href={link(`/capabilities?topic=${id}`)}
                    className="group inline-flex items-center gap-1 text-[15px] font-semibold text-foreground hover:text-primary"
                  >
                    {capability?.label ?? "Unknown capability"}
                    <ArrowUpRight className="size-3.5 text-subtle-foreground group-hover:text-primary" />
                  </Link>
                  <MaturityTrack
                    current={current}
                    target={target}
                    projected={projected}
                  />
                  {(expectedCapabilityOutcome(row, String(id))
                    ?.expectedMaturity == null ||
                    current == null) && (
                    <p className="text-meta text-caution">
                      {expectedCapabilityOutcome(row, String(id))
                        ?.expectedMaturity == null
                        ? "No explicit expected maturity mapping."
                        : "Current assessment is unknown; projected maturity is unavailable."}
                    </p>
                  )}
                </li>
              );
            })}
          </ul>
        ) : (
          <p className="mt-4 rounded-lg border border-dashed p-6 text-center text-dense text-muted-foreground">
            Link a capability to show its expected maturity outcome.
          </p>
        )}
      </section>
    </div>
  );
}

/** Levels 1–6 as segments: assessed, conditional expected outcome, and the target. */
function MaturityTrack({
  current,
  target,
  projected,
}: {
  current: number | null;
  target: number | null;
  projected: number | null;
}) {
  const marker = (level: number) =>
    [
      current === level && "Current",
      projected != null &&
        projected !== current &&
        projected === level &&
        "Expected",
      target === level && "Target",
    ]
      .filter(Boolean)
      .join(" · ");
  return (
    <div aria-label={trackLabel(current, target, projected)} role="img">
      <div className="grid grid-cols-6 gap-1.5 pb-1.5 text-meta font-semibold">
        {LEVELS.map((level) => (
          <span
            key={level}
            className={cn(
              "h-3.5 truncate",
              target === level ? "text-primary" : "text-muted-foreground",
            )}
          >
            {marker(level)}
          </span>
        ))}
      </div>
      <div className="grid grid-cols-6 gap-1.5">
        {LEVELS.map((level) => {
          const achieved = current != null && level <= current;
          const added =
            current != null &&
            projected != null &&
            level > current &&
            level <= projected;
          const isTarget = target === level;
          const toTarget =
            target != null && level <= target && !achieved && !added;
          return (
            <div
              key={level}
              className={cn(
                "relative flex h-11 items-center justify-center rounded-md text-dense font-semibold tabular transition-colors",
                achieved && [levelFill[level], levelInk[level]],
                added && "maturity-added text-primary",
                toTarget &&
                  "border border-dashed border-primary/45 text-primary/70",
                !achieved &&
                  !added &&
                  !toTarget &&
                  "bg-track text-subtle-foreground",
                isTarget &&
                  "ring-2 ring-primary ring-offset-2 ring-offset-card",
              )}
            >
              {level}
            </div>
          );
        })}
      </div>
      <div className="grid grid-cols-6 gap-1.5 pt-1.5">
        {LEVELS.map((level) => (
          <span
            key={level}
            className="truncate text-[11px] text-muted-foreground"
          >
            {levelName(level)}
          </span>
        ))}
      </div>
    </div>
  );
}

function trackLabel(
  current: number | null,
  target: number | null,
  projected: number | null,
) {
  if (current == null) return "Maturity not assessed";
  return [
    `Current level ${current} ${levelName(current)}`,
    projected != null && projected !== current
      ? `conditional expected level ${projected} ${levelName(projected)}`
      : null,
    target != null
      ? `target level ${target} ${levelName(target)}`
      : "no target",
  ]
    .filter(Boolean)
    .join(", ");
}

function Eyebrow({ children }: { children: React.ReactNode }) {
  return (
    <h3 className="text-meta font-semibold text-muted-foreground">
      {children}
    </h3>
  );
}
