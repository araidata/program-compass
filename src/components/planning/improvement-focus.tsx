"use client";
import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { ArrowUpRight, Check, Loader2 } from "lucide-react";
import {
  levelFill,
  levelInk,
  levelName,
  MAX_LEVEL,
  maturityTicks,
} from "@/lib/domain/maturity";
import type { PlanningData, PlanningRow } from "@/lib/domain/planning";
import { cn } from "@/lib/utils";

type Uplift = NonNullable<PlanningRow["uplifts"]>[number];
type Capability = PlanningData["options"]["capabilities"][number];
type SaveState = "idle" | "saving" | "saved" | "error";

const UPLIFT_CHOICES = maturityTicks;
const LEVELS = maturityTicks.filter((l) => l > 0);

/**
 * Expanded improvement: what it delivers, why, and how far it moves each
 * linked capability. Uplift and rationale save in place.
 */
export function ImprovementFocus({
  row,
  data,
  canEdit,
  link,
  onEdit,
  onSaved,
}: {
  row: PlanningRow;
  data: PlanningData;
  canEdit: boolean;
  link: (href: string) => string;
  onEdit?: () => void;
  onSaved: () => void;
}) {
  const outcome = String(row.values.outcomes ?? "").trim();
  const uplifts = row.uplifts ?? [];
  // One revision per improvement, advanced by every save so quick
  // successive edits never collide with the server's concurrency check.
  const revision = useRef(row.revision);
  const queue = useRef<Promise<unknown>>(Promise.resolve());
  useEffect(() => {
    revision.current = row.revision;
  }, [row.revision]);

  function save(capabilityId: string, uplift: number, rationale: string) {
    const run = queue.current.then(async () => {
      const response = await fetch(`/api/planning/${row.id}/uplift`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          capabilityId,
          uplift,
          rationale,
          revision: revision.current,
        }),
      });
      const payload = await response.json().catch(() => null);
      if (!response.ok) {
        if (response.status === 409) onSaved();
        throw new Error(payload?.error?.message ?? "Save failed");
      }
      if (payload?.data?.revision) revision.current = payload.data.revision;
      onSaved();
    });
    queue.current = run.catch(() => undefined);
    return run;
  }

  const total = uplifts.reduce((sum, u) => sum + u.uplift, 0);
  const levels = uplifts.map((u) =>
    levelsFor(
      data.options.capabilities.find((c) => c.id === u.capabilityId),
      u.uplift,
    ),
  );
  const withTarget = levels.filter(
    (l) => l.current != null && l.target != null,
  );
  const reaching = withTarget.filter((l) => l.projected! >= l.target!).length;
  const openAfter = withTarget.reduce(
    (sum, l) => sum + Math.max(0, l.target! - l.projected!),
    0,
  );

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
          <div className="rounded-lg border border-dashed p-4 text-dense text-muted-foreground">
            No expected outcome yet.
            {canEdit && onEdit && (
              <button
                type="button"
                onClick={onEdit}
                className="ml-1 font-medium text-primary hover:underline"
              >
                Add one
              </button>
            )}
          </div>
        )}
        <dl className="mt-auto grid grid-cols-2 gap-2.5 pt-2">
          <Stat label="Capabilities moved">
            {uplifts.filter((u) => u.uplift > 0).length}
            <span className="text-muted-foreground"> / {uplifts.length}</span>
          </Stat>
          <Stat label="Levels of uplift">
            <span className={cn(total > 0 && "text-positive")}>+{total}</span>
          </Stat>
          <Stat label="Reach target">
            {withTarget.length ? (
              <>
                <span className={cn(reaching > 0 && "text-positive")}>
                  {reaching}
                </span>
                <span className="text-muted-foreground">
                  {" "}
                  / {withTarget.length}
                </span>
              </>
            ) : (
              <span className="text-muted-foreground">—</span>
            )}
          </Stat>
          <Stat label="Gap left after">
            {withTarget.length ? (
              <span className={cn(openAfter > 0 && "text-caution")}>
                {openAfter} level{openAfter === 1 ? "" : "s"}
              </span>
            ) : (
              <span className="text-muted-foreground">—</span>
            )}
          </Stat>
        </dl>
      </section>

      <section
        aria-label="Maturity impact"
        className="flex flex-col p-6 lg:col-span-8"
      >
        <Eyebrow>Maturity impact</Eyebrow>
        {uplifts.length ? (
          <ul className="mt-4 divide-y divide-hairline">
            {uplifts.map((u) => (
              <CapabilityImpact
                key={u.capabilityId}
                uplift={u}
                capability={data.options.capabilities.find(
                  (c) => c.id === u.capabilityId,
                )}
                canEdit={canEdit}
                href={link(`/capabilities?topic=${u.capabilityId}`)}
                onSave={(uplift, rationale) =>
                  save(u.capabilityId, uplift, rationale)
                }
              />
            ))}
          </ul>
        ) : (
          <div className="mt-4 rounded-lg border border-dashed p-6 text-center text-dense text-muted-foreground">
            Link a capability to show how far this improvement moves it.
            {canEdit && onEdit && (
              <button
                type="button"
                onClick={onEdit}
                className="ml-1 font-medium text-primary hover:underline"
              >
                Link capability
              </button>
            )}
          </div>
        )}
      </section>
    </div>
  );
}

function CapabilityImpact({
  uplift: link,
  capability,
  canEdit,
  href,
  onSave,
}: {
  uplift: Uplift;
  capability: Capability | undefined;
  canEdit: boolean;
  href: string;
  onSave: (uplift: number, rationale: string) => Promise<unknown>;
}) {
  const [uplift, setUplift] = useState(link.uplift);
  const [rationale, setRationale] = useState(link.rationale);
  const [state, setState] = useState<SaveState>("idle");
  const [error, setError] = useState("");
  const [editing, setEditing] = useState(false);
  // Follow saved values from a reload without overwriting text being typed.
  const [seen, setSeen] = useState(link);
  if (seen !== link) {
    setSeen(link);
    setUplift(link.uplift);
    if (!editing) setRationale(link.rationale);
  }

  const { current, target, projected } = levelsFor(capability, uplift);

  async function commit(nextUplift: number, nextRationale: string) {
    setState("saving");
    setError("");
    try {
      await onSave(nextUplift, nextRationale.trim());
      setState("saved");
    } catch (err) {
      setState("error");
      setError(err instanceof Error ? err.message : "Save failed");
    }
  }

  return (
    <li className="grid gap-5 py-5 first:pt-0 last:pb-0">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Link
          href={href}
          className="group inline-flex items-center gap-1 text-[15px] font-semibold text-foreground hover:text-primary"
        >
          {capability?.label ?? "Unknown capability"}
          <ArrowUpRight className="size-3.5 text-subtle-foreground group-hover:text-primary" />
        </Link>
        <Verdict
          current={current}
          target={target}
          projected={projected}
          uplift={uplift}
        />
      </div>

      <MaturityTrack current={current} target={target} projected={projected} />

      <div className="grid gap-x-6 gap-y-4 md:grid-cols-[auto_minmax(0,1fr)]">
        <div className="flex flex-col">
          <FieldLabel id={`uplift-${link.capabilityId}`}>
            Expected uplift (levels)
          </FieldLabel>
          <div
            role="radiogroup"
            aria-labelledby={`uplift-${link.capabilityId}`}
            className="mt-2 flex gap-1.5"
          >
            {UPLIFT_CHOICES.map((n) => {
              const active = n === uplift;
              return (
                <button
                  key={n}
                  type="button"
                  role="radio"
                  aria-checked={active}
                  disabled={!canEdit}
                  onClick={() => {
                    if (n === uplift) return;
                    setUplift(n);
                    void commit(n, rationale);
                  }}
                  className={cn(
                    "h-10 min-w-11 rounded-lg border px-3 text-dense font-semibold tabular transition-all",
                    active
                      ? "border-primary bg-primary text-primary-foreground shadow-[0_1px_3px_color-mix(in_oklch,var(--primary)_40%,transparent)]"
                      : "border-border bg-card text-muted-foreground hover:border-primary/50 hover:text-foreground",
                    !canEdit && "cursor-default opacity-70 hover:border-border",
                  )}
                >
                  {n === 0 ? "0" : `+${n}`}
                </button>
              );
            })}
          </div>
          <p
            className={cn(
              "mt-2 text-meta",
              uplift === 0 ? "text-caution" : "text-muted-foreground",
            )}
          >
            {uplift === 0
              ? "Not counted in projected maturity until set"
              : current != null
                ? `Level ${current} ${levelName(current)} → ${projected} ${levelName(projected)}`
                : "Projects once the capability is assessed"}
          </p>
        </div>
        <div className="min-w-0">
          <div className="flex items-center justify-between gap-2">
            <FieldLabel htmlFor={`rationale-${link.capabilityId}`}>
              Improvement rationale
            </FieldLabel>
            <SaveStatus state={state} error={error} />
          </div>
          <textarea
            id={`rationale-${link.capabilityId}`}
            value={rationale}
            disabled={!canEdit}
            maxLength={4000}
            rows={2}
            placeholder={
              canEdit
                ? "Why will this work raise maturity by this much?"
                : "No rationale recorded"
            }
            onFocus={() => setEditing(true)}
            onChange={(e) => setRationale(e.target.value)}
            onBlur={() => {
              setEditing(false);
              if (rationale.trim() !== link.rationale.trim())
                void commit(uplift, rationale);
            }}
            className="mt-2 block min-h-10 w-full resize-none rounded-lg border bg-card px-3 py-2 text-dense leading-relaxed text-foreground [field-sizing:content] placeholder:text-subtle-foreground focus:border-primary focus:ring-2 focus:ring-primary/20 focus:outline-none disabled:bg-muted/40"
          />
        </div>
      </div>
    </li>
  );
}

function levelsFor(capability: Capability | undefined, uplift: number) {
  const applicable = capability?.applicable !== false;
  const current = applicable ? (capability?.current ?? null) : null;
  const target = applicable ? (capability?.target ?? null) : null;
  const projected =
    current == null ? null : Math.min(MAX_LEVEL, current + uplift);
  return { current, target, projected };
}

/** Levels 1–6 as segments: achieved, added by this work, and the target. */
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
        "Projected",
      target === level && "Target",
    ]
      .filter(Boolean)
      .join(" · ");
  return (
    <div aria-label={trackLabel(current, target, projected)} role="img">
      <div className="grid grid-cols-6 gap-1.5 pb-1.5 text-[10px] font-semibold tracking-wide uppercase">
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
      ? `projected level ${projected} ${levelName(projected)}`
      : null,
    target != null
      ? `target level ${target} ${levelName(target)}`
      : "no target",
  ]
    .filter(Boolean)
    .join(", ");
}

function Verdict({
  current,
  target,
  projected,
  uplift,
}: {
  current: number | null;
  target: number | null;
  projected: number | null;
  uplift: number;
}) {
  let tone: "positive" | "caution" | "neutral" = "neutral";
  let text: string;
  let detail: string | undefined;
  if (current == null) {
    tone = "caution";
    text = "Not assessed";
    detail = "Assess the capability to project this uplift.";
  } else if (uplift === 0) {
    tone = "caution";
    text = "No uplift set";
    detail = "This improvement won't count toward projected maturity.";
  } else if (target == null) {
    text = `Moves to level ${projected} · no target set`;
  } else if (current >= target) {
    text = "Already at target";
  } else if (projected! >= target) {
    tone = "positive";
    text =
      projected === target
        ? "Closes the gap to target"
        : `Exceeds target by ${projected! - target}`;
  } else {
    tone = "caution";
    const short = target - projected!;
    text = `${short} level${short === 1 ? "" : "s"} short of target`;
  }
  return (
    <span
      title={detail}
      className={cn(
        "inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-meta font-medium",
        tone === "positive" && "bg-positive-subtle text-positive",
        tone === "caution" && "bg-caution-subtle text-caution",
        tone === "neutral" && "bg-muted text-muted-foreground",
      )}
    >
      <span
        aria-hidden="true"
        className={cn(
          "size-1.5 rounded-full",
          tone === "positive" && "bg-positive",
          tone === "caution" && "bg-caution",
          tone === "neutral" && "bg-subtle-foreground",
        )}
      />
      {text}
    </span>
  );
}

function SaveStatus({ state, error }: { state: SaveState; error: string }) {
  if (state === "saving")
    return (
      <span className="inline-flex items-center gap-1 text-meta text-muted-foreground">
        <Loader2 className="size-3 animate-spin" /> Saving
      </span>
    );
  if (state === "saved")
    return (
      <span className="inline-flex items-center gap-1 text-meta text-positive">
        <Check className="size-3" /> Saved
      </span>
    );
  if (state === "error")
    return (
      <span role="alert" className="text-meta text-critical">
        {error}
      </span>
    );
  return null;
}

function Eyebrow({ children }: { children: React.ReactNode }) {
  return (
    <h3 className="text-[11px] font-semibold tracking-[0.08em] text-muted-foreground uppercase">
      {children}
    </h3>
  );
}

function FieldLabel({
  children,
  id,
  htmlFor,
}: {
  children: React.ReactNode;
  id?: string;
  htmlFor?: string;
}) {
  return htmlFor ? (
    <label htmlFor={htmlFor} className="text-meta font-medium text-foreground">
      {children}
    </label>
  ) : (
    <span id={id} className="text-meta font-medium text-foreground">
      {children}
    </span>
  );
}

function Stat({
  label,
  children,
}: {
  label: string;
  children: React.ReactNode;
}) {
  return (
    <div className="rounded-lg bg-muted/50 px-3 py-2.5">
      <dt className="text-[11px] text-muted-foreground">{label}</dt>
      <dd className="mt-0.5 text-lg font-semibold text-foreground tabular">
        {children}
      </dd>
    </div>
  );
}
