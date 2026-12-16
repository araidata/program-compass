"use client";
import { InitiativeLink } from "@/components/planning/initiative-link";

import { useMemo, useState } from "react";
import Link from "next/link";
import {
  Sheet,
  SheetClose,
  SheetContent,
  SheetTitle,
} from "@/components/ui/sheet";
import { useMethods } from "@/components/planning/method-provider";
import { useScope } from "@/components/use-scope";
import { useHistorical } from "@/components/planning/historical-provider";
import { AssistantLink } from "@/components/assistant/assistant-link";
import {
  hoursText,
  hue,
  ranked,
  TeamChip,
  WorkBar,
  type Hours,
} from "@/components/strategy/work-bar";
import { withCycle, withScope } from "@/lib/pillars";
import {
  deficiencyCoverage,
  initiativeLaborInScope,
  objectiveDelivery,
  objectiveStatuses,
  type Objective,
} from "@/lib/domain/context";
import type { CapabilityView } from "@/lib/domain/capabilities";
import type { PlanningData, PlanningRow } from "@/lib/domain/planning";
import {
  byTarget,
  periodLabel,
  priorityLabel,
  targetYear,
  workColumns,
} from "@/lib/domain/strategy-work";

type Timing = { id: string; start: string | null; end: string | null }[];
const inactive = (r: PlanningRow) =>
  ["cancelled", "deferred"].includes(String(r.values.status));

/** Delivery, team hours and reading order for each objective, computed once. */
function useObjectiveWork(
  objectives: Objective[],
  planning: PlanningData | null,
  asOf: string,
  timing?: Timing,
) {
  const fiscal = useMethods().values.fiscalStartMonth;
  const scope = useScope()?.id ?? null;
  return useMemo(() => {
    const teams = workColumns(
      planning?.options,
      planning?.rows,
      objectives.map((o) => o.responsibleTeamId),
    );
    const effort = (rows: PlanningRow[]) => {
      const hours: Hours = {};
      let total = 0;
      let monthly = 0;
      for (const r of rows) {
        const labor = initiativeLaborInScope(r, planning, scope);
        for (const l of labor.lines) {
          const key = teams.keyOfResource(l.teamId);
          hours[key] = (hours[key] ?? 0) + l.hours;
          total += l.hours;
        }
        monthly += labor.monthlyHours ?? 0;
      }
      return { hours, total, monthly };
    };
    const items = objectives.map((o) => {
      const d = objectiveDelivery(o, planning, asOf, fiscal, timing, scope);
      const work = d.direct.filter((r) => !inactive(r));
      return { o, d, work, ...effort(work) };
    });
    return { teams, items, effort };
  }, [objectives, planning, asOf, timing, fiscal, scope]);
}
type Work = ReturnType<typeof useObjectiveWork>;
type Item = Work["items"][number];

export function ObjectivesList({
  objectives,
  capabilities,
  planning,
  timing,
  canEdit,
  onEdit,
  asOf,
  year,
  groupBy,
}: {
  /** Objectives matching the search, scope and archive filters. */
  objectives: Objective[];
  capabilities: CapabilityView[];
  planning: PlanningData | null;
  timing?: Timing;
  canEdit: boolean;
  onEdit: (o: Objective) => void;
  asOf: string;
  year: string;
  groupBy: "due" | "priority";
}) {
  const [selected, setSelected] = useState<string | null>(null);
  const historical = useHistorical();
  const scope = useScope();
  const href = (path: string) =>
    withCycle(withScope(path, scope), historical?.cycleId ?? null);
  const work = useObjectiveWork(objectives, planning, asOf, timing);
  const { groups, ordered } = useMemo(() => {
    const list = work.items
      .filter((x) => !year || targetYear(x.o.targetPeriod) === year)
      .sort(
        (a, b) =>
          (groupBy === "priority"
            ? (b.o.priority ?? 0) - (a.o.priority ?? 0)
            : 0) || byTarget(a.o, b.o),
      );
    const map = new Map<string, Item[]>();
    for (const x of list) {
      const key =
        groupBy === "due"
          ? targetYear(x.o.targetPeriod)
          : priorityLabel(x.o.priority);
      map.set(key, [...(map.get(key) ?? []), x]);
    }
    return { groups: [...map], ordered: list };
  }, [work, year, groupBy]);
  const index = ordered.findIndex((x) => x.o.id === selected);
  const item = ordered[index];
  const step = (n: number) =>
    setSelected(ordered[(index + n + ordered.length) % ordered.length].o.id);
  const heading = (key: string) =>
    groupBy === "due"
      ? key === "No date"
        ? "No due date"
        : `Due in ${key}`
      : key === "Not set"
        ? "No priority set"
        : `${key} priority`;
  return (
    <>
      <div className="og ohead" aria-hidden="true">
        <span>Objective and what finished looks like</span>
        <span>Teams</span>
        <span>Due, priority</span>
        <span>Work by team</span>
        <span>Initiatives</span>
      </div>
      {groups.map(([key, items]) => (
        <section key={key} aria-label={heading(key)}>
          <div className="yband">
            {heading(key)}
            <span>
              {items.length} objective{items.length === 1 ? "" : "s"}
            </span>
            <span>
              {hoursText(items.reduce((s, x) => s + x.total, 0))} hours of work
            </span>
          </div>
          <ul>
            {items.map((x) => (
              <ObjectiveRow
                key={x.o.id}
                item={x}
                teams={work.teams}
                planning={!!planning}
                onOpen={() => setSelected(x.o.id)}
              />
            ))}
          </ul>
        </section>
      ))}
      {!ordered.length && (
        <p className="sub" style={{ marginTop: 16 }}>
          {objectives.length || year
            ? "No objectives match. Clear the search or year."
            : "No objectives to show. Add an objective, or clear the search."}
        </p>
      )}
      <Sheet
        open={!!item}
        onOpenChange={(open) => {
          if (!open) setSelected(null);
        }}
      >
        <SheetContent
          data-objective-panel=""
          side="right"
          showCloseButton={false}
          className="strategy-ui panel"
          style={
            item ? hue(work.teams.keyOfResource(item.o.responsibleTeamId)) : {}
          }
        >
          {item && (
            <>
              <header>
                <div className="bar" style={{ margin: 0 }}>
                  <span className="lbl">
                    Objective {index + 1} of {ordered.length}
                  </span>
                  <span className="grow" />
                  <button
                    type="button"
                    className="btn"
                    onClick={() => step(-1)}
                  >
                    Previous
                  </button>
                  <button type="button" className="btn" onClick={() => step(1)}>
                    Next
                  </button>
                  <SheetClose className="btn">Close</SheetClose>
                </div>
                <SheetTitle>{item.o.title}</SheetTitle>
                <PanelFacts item={item} teams={work.teams} />
              </header>
              <div className="body" key={item.o.id}>
                <ObjectiveDetails
                  item={item}
                  work={work}
                  capabilities={capabilities}
                  planning={planning}
                  href={href}
                />
              </div>
              <footer>
                {canEdit && (
                  <button
                    type="button"
                    className="btn p"
                    onClick={() => {
                      setSelected(null);
                      onEdit(item.o);
                    }}
                  >
                    Edit objective
                  </button>
                )}
                <Link
                  className="btn"
                  href={href(
                    `/objectives/effort?objective=${encodeURIComponent(item.o.id)}`,
                  )}
                >
                  Open effort estimates
                </Link>
                {!historical && (
                  <AssistantLink
                    kind="objective"
                    recordId={item.o.id}
                    title={item.o.title}
                  />
                )}
              </footer>
            </>
          )}
        </SheetContent>
      </Sheet>
      {item && (
        <section
          className="print-only mt-4"
          aria-label="Selected objective details"
        >
          <h2 className="mb-3 font-semibold">{item.o.title}</h2>
          <ObjectiveDetails
            item={item}
            work={work}
            capabilities={capabilities}
            planning={planning}
            href={href}
            print
          />
        </section>
      )}
    </>
  );
}

function ObjectiveRow({
  item: { o, d, total, hours },
  teams,
  planning,
  onOpen,
}: {
  item: Item;
  teams: Work["teams"];
  planning: boolean;
  onOpen: () => void;
}) {
  const lead = o.responsibleTeamId
    ? teams.keyOfResource(o.responsibleTeamId)
    : null;
  const leadColumn = teams.columns.find((c) => c.key === lead);
  const others = ranked(hours, teams.columns).filter((c) => c.key !== lead);
  const summary = o.completionStatement || o.desiredOutcome;
  return (
    <li id={`objective-${o.id}`}>
      <button
        type="button"
        className="orow og"
        style={hue(lead ?? "lead")}
        aria-labelledby={`title-${o.id}`}
        aria-describedby={`about-${o.id}`}
        aria-haspopup="dialog"
        onClick={onOpen}
      >
        <span>
          <span className="t" id={`title-${o.id}`}>
            {o.title}
          </span>
          {summary && <span className="d">{summary}</span>}
        </span>
        <span className="chips">
          {leadColumn && <TeamChip column={leadColumn} lead />}
          {others.slice(0, 3).map((c) => (
            <TeamChip key={c.key} column={c} />
          ))}
          {others.length > 3 && (
            <span
              className="lbl"
              style={{ padding: "1px 2px" }}
              title={others
                .slice(3)
                .map((c) => c.name)
                .join(", ")}
            >
              and {others.length - 3} more
            </span>
          )}
        </span>
        <span>
          <span className="due">{periodLabel(o.targetPeriod)}</span>
          <span className="pd" aria-hidden="true">
            {[1, 2, 3, 4, 5].map((n) => (
              <i key={n} className={n <= (o.priority ?? 0) ? "on" : ""} />
            ))}
          </span>
          <span className="lbl">
            <span className="sr-only">Priority: </span>
            {priorityLabel(o.priority)}
          </span>
        </span>
        <span>
          <span className="hrs">{hoursText(total)} h</span>
          <WorkBar hours={hours} columns={teams.columns} />
        </span>
        <span id={`about-${o.id}`}>
          {planning && d.total > 0 && (
            <span className="segs" aria-hidden="true">
              {Array.from({ length: Math.min(d.total, 12) }, (_, n) => (
                <i
                  key={n}
                  className={
                    n <
                    Math.round((d.completed / d.total) * Math.min(d.total, 12))
                      ? "on"
                      : ""
                  }
                />
              ))}
            </span>
          )}
          <span className="lbl">
            {!planning
              ? "Delivery unavailable"
              : d.total
                ? `${d.completed} of ${d.total} done`
                : "No initiatives yet"}
          </span>
          {d.health !== "Not assessed" && (
            <span
              className={
                d.health === "Outcome confirmed" || d.health === "Deferred"
                  ? "lbl"
                  : "lbl warn"
              }
            >
              {d.health}
            </span>
          )}
          {!o.active && <span className="lbl">Archived</span>}
        </span>
      </button>
    </li>
  );
}

function PanelFacts({ item, teams }: { item: Item; teams: Work["teams"] }) {
  const { o, total, monthly } = item;
  const lead = teams.columns.find(
    (c) =>
      o.responsibleTeamId && c.key === teams.keyOfResource(o.responsibleTeamId),
  );
  return (
    <div className="facts">
      {lead && <TeamChip column={lead} lead />}
      <span>
        Due <b>{periodLabel(o.targetPeriod)}</b>
      </span>
      <span>
        Priority <b>{priorityLabel(o.priority)}</b>
      </span>
      <span>
        <b>{hoursText(total)}</b> hours to implement
      </span>
      <span>
        <b>{hoursText(monthly)}</b> hours per month after
      </span>
    </div>
  );
}

/** Long outcome sentences read as separate points. */
const points = (text: string) =>
  text
    .split(/;\s+|,\s+with\s+|\n+/)
    .map((s) => s.trim())
    .filter(Boolean)
    .map((s) => s[0].toUpperCase() + s.slice(1).replace(/[^.!?]$/, "$&."));

function ObjectiveDetails({
  item,
  work,
  capabilities,
  planning,
  href,
  print = false,
}: {
  item: Item;
  work: Work;
  capabilities: CapabilityView[];
  planning: PlanningData | null;
  href: (path: string) => string;
  print?: boolean;
}) {
  const { o, d, hours } = item;
  const { columns } = work.teams;
  const most = Math.max(1, ...Object.values(hours));
  return (
    <>
      <div className="two">
        <div className="box">
          <h3>What we will achieve</h3>
          {o.desiredOutcome ? (
            <ul>
              {points(o.desiredOutcome).map((p) => (
                <li key={p}>{p}</li>
              ))}
            </ul>
          ) : (
            <p>Not recorded</p>
          )}
        </div>
        <div className="box">
          <h3>Finished when</h3>
          <p>{o.completionStatement || "Not recorded"}</p>
        </div>
      </div>
      <h3>Initiatives that deliver it</h3>
      <div>
        {d.direct.map((r) => {
          const e = work.effort([r]);
          return (
            <div className="ini" key={r.id}>
              <InitiativeLink id={r.id} className="text-left hover:underline">
                <b>{String(r.values.title)}</b>
                {inactive(r) && (
                  <span className="lbl"> {String(r.values.status)}</span>
                )}
              </InitiativeLink>
              <WorkBar hours={e.hours} columns={columns} />
              <span className="r">{hoursText(e.total)} h</span>
            </div>
          );
        })}
        {!d.direct.length && <p>No initiatives linked yet.</p>}
      </div>
      <h3>Who does the work</h3>
      {ranked(hours, columns).map((c) => (
        <div className="tm" key={c.key}>
          <span>{c.name}</span>
          <span
            className="stack"
            style={{ ...hue(c.key), width: `${(hours[c.key]! / most) * 100}%` }}
          >
            <i style={{ flex: 1 }} />
          </span>
          <span className="r">{hoursText(hours[c.key]!)} h</span>
        </div>
      ))}
      {!Object.keys(hours).length && <p>No hours estimated yet.</p>}
      {print ? (
        <MoreDetail {...{ item, capabilities, planning, href }} />
      ) : (
        <details className="more">
          <summary>More detail</summary>
          <MoreDetail {...{ item, capabilities, planning, href }} />
        </details>
      )}
    </>
  );
}

function MoreDetail({
  item: { o, d },
  capabilities,
  planning,
  href,
}: {
  item: Item;
  capabilities: CapabilityView[];
  planning: PlanningData | null;
  href: (path: string) => string;
}) {
  const label = (
    list: { id: string; label: string }[] | undefined,
    id: string,
  ) => list?.find((x) => x.id === id)?.label;
  const resources = [
    ...d.resources.pillarIds.map(
      (id) => label(planning?.options.pillars, id) ?? id,
    ),
    ...d.resources.teamIds.map(
      (id) =>
        label(planning?.options.teams, id) ??
        label(planning?.options.functions, id) ??
        id,
    ),
    ...d.resources.positionIds.map(
      (id) => label(planning?.options.positions, id) ?? id,
    ),
    ...d.resources.roles,
  ];
  const caps = capabilities.filter((c) => d.capabilityIds.includes(c.id));
  return (
    <>
      <dl className="grid grid-cols-2 gap-x-6 gap-y-3 pt-3">
        {[
          ["Status", objectiveStatuses[o.lifecycleStatus ?? "not-started"]],
          [
            "Responsible team",
            label(planning?.options.teams, o.responsibleTeamId ?? "") ??
              "Not recorded",
          ],
          ["Business rationale", o.rationale || "Not recorded"],
          ["Outcome confirmation", o.outcomeConfirmation || "Not confirmed"],
          [
            "Committed delivery effort",
            planning
              ? `${d.knownHours.toLocaleString("en-US")} known hours · ${d.committedCount} approved direct initiatives${d.missingHours ? ` · ${d.missingHours} not estimated` : ""}`
              : "Unavailable",
          ],
          [
            "Total initiative effort",
            `${d.resourceHours.toLocaleString("en-US")} known hours${d.missingResourceHours ? ` · ${d.missingResourceHours} initiatives not estimated` : ""}`,
          ],
          [
            "Initiative timing",
            `${d.startDate ?? "Start not set"} to ${d.endDate ?? "completion not fully scheduled"}${d.unscheduledCount ? ` · ${d.unscheduledCount} with incomplete timing` : ""}`,
          ],
        ].map(([term, value]) => (
          <div key={term}>
            <dt className="lbl">{term}</dt>
            <dd>{value}</dd>
          </div>
        ))}
      </dl>
      <h3>Teams and positions</h3>
      {resources.length ? (
        <ul>
          {resources.map((r) => (
            <li key={r}>{r}</li>
          ))}
        </ul>
      ) : (
        <p>No initiative resources specified.</p>
      )}
      <h3>Supporting domains</h3>
      <ul>
        {caps.map((c) => (
          <li key={c.id}>
            <Link
              className="text-link hover:underline"
              href={href(`/capabilities?topic=${c.id}`)}
            >
              {c.name}
            </Link>
            :{" "}
            {c.applicable
              ? `maturity ${c.currentLevel ?? "not assessed"}, target ${c.targetLevel ?? "not set"}`
              : "not applicable"}
          </li>
        ))}
      </ul>
      {!caps.length && <p>No supporting domains linked.</p>}
      <h3>Related initiatives</h3>
      <p className="lbl">
        Linked through domains or deficiencies. Not counted in this
        objective&apos;s progress or effort.
      </p>
      <ul>
        {d.indirect.map((r) => (
          <li key={r.id}>
            <InitiativeLink id={r.id}>{String(r.values.title)}</InitiativeLink>
          </li>
        ))}
      </ul>
      {!d.indirect.length && <p>None recorded.</p>}
      <h3>Supporting deficiencies</h3>
      <ul>
        {d.deficiencies.map((r) => (
          <li key={r.id}>
            {String(r.values.title)}:{" "}
            {deficiencyCoverage(r, planning?.rows ?? [])}
          </li>
        ))}
      </ul>
      {!d.deficiencies.length && <p>None recorded.</p>}
    </>
  );
}
