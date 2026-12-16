"use client";
import { InitiativeLink } from "@/components/planning/initiative-link";

import { Fragment, useMemo, useState } from "react";
import type { FinanceData } from "@/lib/domain/finance";
import type { PlanningData } from "@/lib/domain/planning";
import {
  defaultPlanningBoundary,
  type PlanningBoundary,
} from "@/lib/domain/planning-boundary";
import type { PlanObjective } from "@/lib/domain/scenario-outcome";
import type { WorkforceData } from "@/lib/domain/workforce";
import { useHistorical } from "./historical-provider";
import { ScenarioCosts } from "./scenario-costs";
import type { Outcome, Outcomes } from "./scenario-outcomes";
import {
  ScenarioMenu,
  TriCheckbox,
  type ScenarioAction,
} from "./scenario-parts";
import { StaffAndFunding, TeamTime } from "./scenario-staff";
import type { ScenarioEdit } from "./scenario-store";
import {
  axis,
  chosenIn,
  chosenObjectives,
  includeEdit,
  initiativeEdit,
  listOf,
  monthYear,
  periodText,
  plural,
  priorityNames,
  statusOf,
  statusText,
  tally,
  teamNames,
  whole,
  workHours,
  type ScenarioView,
} from "./scenario-view";

const tabs = [
  ["objectives", "Objectives"],
  ["dates", "Initiatives and dates"],
  ["staff", "Staff and funding"],
] as const;
export type EditorTab = (typeof tabs)[number][0] | "costs";
/** Links saved before this page was rebuilt still open the nearest tab. */
export function editorTab(view: string | null): EditorTab {
  switch (view) {
    case "dates":
    case "timeline":
      return "dates";
    case "staff":
    case "summary":
    case "outcomes":
      return "staff";
    case "costs":
      return "costs";
    default:
      return "objectives";
  }
}

export type EditorProps = {
  view: ScenarioView;
  objectives: PlanObjective[];
  data: FinanceData;
  planning: PlanningData;
  workforce: WorkforceData;
  outcomes: Outcomes;
  editable: boolean;
  edit: (edit: ScenarioEdit) => void;
};

export function ScenarioEditor({
  tab,
  planStartYear,
  saveState,
  canCompare,
  onTab,
  onBack,
  onCompare,
  onAction,
  onRetry,
  ...props
}: EditorProps & {
  tab: EditorTab;
  planStartYear: number;
  saveState: { saving: boolean; error: string; conflict: boolean };
  canCompare: boolean;
  onTab: (tab: EditorTab) => void;
  onBack: () => void;
  onCompare: () => void;
  onAction: (action: ScenarioAction) => void;
  onRetry: () => void;
}) {
  const { view, workforce, editable, edit } = props;
  const historical = useHistorical();
  const result = props.outcomes.get(view.id);
  const [name, setName] = useState(view.title);
  const [refused, setRefused] = useState("");
  const usual: PlanningBoundary = defaultPlanningBoundary(workforce);
  const staff =
    view.boundary.kind === "enterprise"
      ? "all"
      : view.boundary.kind === usual.kind && view.boundary.id === usual.id
        ? "usual"
        : "other";
  const startYears = [
    ...new Set([
      view.year,
      planStartYear,
      planStartYear + 1,
      planStartYear + 2,
    ]),
  ].sort();
  function setYears(year: number, length: number) {
    const outside = [...view.funding]
      .filter(([y, v]) => v !== null && (y < year || y >= year + length))
      .map(([y]) => `FY ${y}`)
      .sort();
    if (outside.length) {
      setRefused(
        `Clear the funding for ${listOf(outside)} first, on Staff and funding.`,
      );
      return;
    }
    setRefused("");
    edit({
      ...(year !== view.year ? { values: { startYear: year } } : {}),
      ...(length !== view.years.length
        ? { assumptions: { horizonYears: length } }
        : {}),
    });
  }
  const shared = {
    ...props,
    result,
    without: props.outcomes.without(view.id),
    onPeople: (
      people: NonNullable<ScenarioView["assumptions"]["addedPeople"]>,
    ) => edit({ assumptions: { addedPeople: people } }),
  };
  return (
    <>
      <h1 className="sr-only">Planning &amp; Funding</h1>
      <div className="hd">
        <button type="button" className="crumb" onClick={onBack}>
          ‹ All scenarios
        </button>
        <input
          className="nm-in"
          aria-label="Scenario name"
          maxLength={150}
          value={name}
          disabled={!editable}
          onChange={(e) => {
            setName(e.target.value);
            if (e.target.value.trim())
              edit({ values: { title: e.target.value.trim() } });
          }}
          onBlur={() => {
            if (!name.trim()) setName(view.title);
          }}
        />
        {view.isDefault && <span className="badge">Default</span>}
        {view.archived && <span className="badge">Archived</span>}
        {historical ? (
          <span className="saved wait">
            {historical.dataset?.scenarioResults?.[view.id]
              ? "Saved historical results · read only"
              : "Older snapshot without saved results · read only"}
          </span>
        ) : (
          <span
            role="status"
            className={`saved ${saveState.error ? "bad" : saveState.saving ? "wait" : ""}`}
          >
            {saveState.error ? (
              <>
                {saveState.error}{" "}
                <button
                  type="button"
                  className="link"
                  onClick={
                    saveState.conflict
                      ? () => window.location.reload()
                      : onRetry
                  }
                >
                  {saveState.conflict ? "Reload" : "Try again"}
                </button>
              </>
            ) : saveState.saving ? (
              "Saving…"
            ) : editable ? (
              "All changes saved"
            ) : null}
          </span>
        )}
        <button
          type="button"
          className="btn"
          disabled={!canCompare}
          onClick={onCompare}
        >
          Compare
        </button>
        <ScenarioMenu
          view={view}
          inside
          editable={editable}
          onAction={onAction}
        />
      </div>
      <div className="set">
        <label>
          Start{" "}
          <select
            className="f"
            value={view.year}
            disabled={!editable}
            onChange={(e) =>
              setYears(Number(e.target.value), view.years.length)
            }
          >
            {startYears.map((y) => (
              <option key={y} value={y}>
                FY {y}
              </option>
            ))}
          </select>
        </label>
        <label>
          Length{" "}
          <select
            className="f"
            value={view.years.length}
            disabled={!editable}
            onChange={(e) => setYears(view.year, Number(e.target.value))}
          >
            {[1, 2, 3, 4, 5].map((n) => (
              <option key={n} value={n}>
                {plural(n, "year")}
              </option>
            ))}
          </select>
        </label>
        <label>
          Staff counted{" "}
          <select
            className="f"
            value={staff}
            disabled={!editable}
            onChange={(e) =>
              edit({
                assumptions: {
                  planningBoundary:
                    e.target.value === "all" ? { kind: "enterprise" } : usual,
                },
              })
            }
          >
            <option value="all">All departments</option>
            {usual.kind !== "enterprise" && (
              <option value="usual">Security only</option>
            )}
            {staff === "other" && (
              <option value="other">Saved selection</option>
            )}
          </select>
        </label>
        {refused && (
          <span role="alert" className="st late">
            {refused}
          </span>
        )}
      </div>
      <nav className="vt" aria-label="Scenario">
        {tabs.map(([key, label]) => (
          <button
            key={key}
            type="button"
            aria-pressed={tab === key || (tab === "costs" && key === "staff")}
            onClick={() => onTab(key)}
          >
            {label}
          </button>
        ))}
      </nav>
      {tab === "costs" ? (
        <ScenarioCosts
          data={props.data}
          planning={props.planning}
          workforce={workforce}
          row={view.row}
          onBack={() => onTab("staff")}
        />
      ) : tab === "objectives" ? (
        <div className="cols">
          <ChooseObjectives {...props} />
          <ScenarioResult {...shared} />
        </div>
      ) : !view.ids.size ? (
        <section className="pane fill" aria-label="Scenario">
          <div className="empty">
            <b>No objectives yet</b>
            <button
              type="button"
              className="btn"
              onClick={() => onTab("objectives")}
            >
              Choose objectives
            </button>
          </div>
        </section>
      ) : tab === "dates" ? (
        <InitiativeDates {...props} result={result} />
      ) : (
        <StaffAndFunding
          {...shared}
          onFunding={(year, amount) => edit({ funding: { [year]: amount } })}
          onCosts={() => onTab("costs")}
        />
      )}
    </>
  );
}

function ChooseObjectives({ view, objectives, editable, edit }: EditorProps) {
  const [query, setQuery] = useState("");
  const [groupBy, setGroupBy] = useState<"priority" | "due">("priority");
  const [open, setOpen] = useState<ReadonlySet<string>>(new Set());
  const withWork = objectives.filter((o) => o.initiatives.length);
  const groups = useMemo(() => {
    const q = query.trim().toLowerCase();
    const heading = (o: PlanObjective) => {
      if (groupBy === "priority")
        return priorityNames[o.priority] ?? "No priority";
      const year = o.period?.match(/20\d\d/)?.[0];
      return year ? `Due in FY ${year}` : "No due date";
    };
    const due = (a: PlanObjective, b: PlanObjective) =>
      (a.due ?? "9").localeCompare(b.due ?? "9");
    const map = new Map<string, PlanObjective[]>();
    const matches = objectives
      .filter((o) =>
        [o.title, ...o.initiatives.map((i) => i.title)].some((t) =>
          t.toLowerCase().includes(q),
        ),
      )
      .sort((a, b) =>
        groupBy === "priority"
          ? b.priority - a.priority || due(a, b)
          : due(a, b) || b.priority - a.priority,
      );
    for (const o of matches)
      map.set(heading(o), [...(map.get(heading(o)) ?? []), o]);
    return [...map];
  }, [objectives, query, groupBy]);
  const picked = (o: PlanObjective) => chosenIn(view, o).length;
  const set = (list: PlanObjective[], on: boolean) =>
    edit(includeEdit(view, list, on));
  const quick = [
    ["Highest priority", withWork.filter((o) => o.priority === 5)],
    [
      `Due in FY ${view.year}`,
      withWork.filter((o) => o.period?.includes(String(view.year))),
    ],
    [`All ${withWork.length}`, withWork],
  ] as const;
  return (
    <section className="pane" aria-label="Objectives">
      <div className="ph">
        <h2>Choose objectives</h2>
        <div className="bar">
          <input
            className="f"
            type="search"
            aria-label="Search objectives"
            placeholder="Search objectives or initiatives"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
          <select
            className="f"
            aria-label="Group objectives by"
            value={groupBy}
            onChange={(e) => setGroupBy(e.target.value as typeof groupBy)}
          >
            <option value="priority">Group by priority</option>
            <option value="due">Group by due year</option>
          </select>
        </div>
        {editable && (
          <div className="qa">
            Add
            {quick.map(([label, list]) => (
              <button
                key={label}
                type="button"
                className="btn"
                disabled={!list.length}
                onClick={() => set([...list], true)}
              >
                {label}
              </button>
            ))}
            {view.ids.size > 0 && (
              <button
                type="button"
                className="btn end"
                onClick={() =>
                  edit({
                    items: Object.fromEntries(
                      [...view.ids].map((id) => [id, { included: false }]),
                    ),
                    assumptions: { firstObjectives: [] },
                  })
                }
              >
                Clear
              </button>
            )}
          </div>
        )}
      </div>
      <div className="scroll">
        {groups.map(([heading, list]) => {
          const work = list.filter((o) => o.initiatives.length);
          const added = work.filter(picked).length;
          const all = work.every((o) => picked(o) === o.initiatives.length);
          return (
            <Fragment key={heading}>
              <label className="g">
                <TriCheckbox
                  state={!added ? "none" : all ? "all" : "some"}
                  disabled={!editable || !work.length}
                  aria-label={`Add all: ${heading}`}
                  onChange={(e) => set(work, e.target.checked)}
                />
                {heading}
                <span>
                  {added
                    ? `${added} of ${list.length} added`
                    : plural(list.length, "objective")}
                </span>
              </label>
              {list.map((o) => {
                const n = picked(o);
                const of = o.initiatives.length;
                const expanded = open.has(o.id);
                return (
                  <Fragment key={o.id}>
                    <label className={`o ${n ? "on" : ""}`}>
                      <TriCheckbox
                        state={!n ? "none" : n === of ? "all" : "some"}
                        disabled={!editable || !of}
                        aria-label={`Add ${o.title}`}
                        onChange={(e) => set([o], e.target.checked)}
                      />
                      <span>
                        <b>{o.title}</b>
                        <small>
                          {of === 0
                            ? "No initiatives yet"
                            : `${n && n < of ? `${n} of ` : ""}${plural(of, "initiative")}, ${whole(o.initiatives.reduce((s, i) => s + i.hours, 0))} hours`}
                        </small>
                      </span>
                      <span className="due">{periodText(o.period)}</span>
                      <button
                        type="button"
                        className="ex"
                        aria-expanded={expanded}
                        aria-label={`Show initiatives for ${o.title}`}
                        onClick={() => {
                          const next = new Set(open);
                          if (!next.delete(o.id)) next.add(o.id);
                          setOpen(next);
                        }}
                      >
                        <span aria-hidden="true">›</span>
                      </button>
                    </label>
                    {expanded &&
                      o.initiatives.map((i) => (
                        <label className="k" key={i.id}>
                          <input
                            type="checkbox"
                            checked={view.ids.has(i.id)}
                            disabled={!editable}
                            onChange={(e) =>
                              edit(
                                initiativeEdit(
                                  view,
                                  [i.id],
                                  e.target.checked,
                                  new Map([[i.id, i.title]]),
                                ),
                              )
                            }
                          />
                          <InitiativeLink
                            id={i.id}
                            scenarioId={view.id}
                            className="text-left hover:underline"
                          >
                            {i.title}
                          </InitiativeLink>
                          <span>{whole(i.hours)} hours</span>
                        </label>
                      ))}
                  </Fragment>
                );
              })}
            </Fragment>
          );
        })}
        {!groups.length && (
          <div className="empty">
            <b>No objectives match</b>Try a shorter search.
          </div>
        )}
      </div>
    </section>
  );
}

function Years({ view }: { view: ScenarioView }) {
  return (
    <span className="yrs">
      {view.years.map((y) => (
        <span key={y}>FY {y}</span>
      ))}
    </span>
  );
}
const yearGrid = (view: ScenarioView) =>
  ({ "--y": view.years.length }) as React.CSSProperties;

function ScenarioResult({
  edit,
  ...props
}: Parameters<typeof TeamTime>[0] & Pick<EditorProps, "edit">) {
  const { view, objectives, workforce, editable, result } = props;
  const names = useMemo(() => teamNames(workforce), [workforce]);
  const chosen = chosenObjectives(view, objectives);
  if (!chosen.length)
    return (
      <section className="pane" aria-label="Scenario result">
        <div className="empty">
          <b>Nothing added yet</b>Tick an objective to add it. Its initiatives
          come with it, and you&apos;ll see here when the work would finish and
          which teams it fills up.
        </div>
      </section>
    );
  const count = tally(view, objectives, result.outcome);
  const problems = [
    count.late && `${count.late} late`,
    count.waiting && `${count.waiting} with no date`,
    count["no-fit"] &&
      `${count["no-fit"]} ${count["no-fit"] === 1 ? "doesn't" : "don't"} fit`,
  ].filter(Boolean);
  const headline = result.error
    ? "Dates can't be worked out"
    : !result.outcome
      ? "Working out dates…"
      : count["on-time"] === chosen.length
        ? chosen.length === 1
          ? "This objective finishes on time"
          : `All ${chosen.length} objectives finish on time`
        : [
            `${count["on-time"]} of ${plural(chosen.length, "objective")} on time`,
            ...problems,
          ].join(", ");
  const at = axis(view);
  return (
    <section className="pane" aria-label="Scenario result">
      <div className="ph">
        <div className="sum" aria-live="polite">
          {headline}
        </div>
        <p>
          {plural(
            chosen.flatMap((o) => chosenIn(view, o)).length,
            "initiative",
          )}
          , {whole(workHours(view, objectives))} hours of work
        </p>
      </div>
      <div className={`scroll ${result.updating ? "busy" : ""}`}>
        {result.error && <p className="sec st no-fit">{result.error}</p>}
        <div className="r h">
          <span>Objective</span>
          <Years view={view} />
          <span />
        </div>
        {chosen.map((o) => {
          const s = statusOf(view, o, result.outcome);
          const first = view.first.has(o.id);
          const left = s?.start ? at.start(s.start) : 0;
          const right = s?.end ? at.end(s.end) : 100;
          return (
            <div className="r" key={o.id}>
              <div>
                <b title={o.title}>{o.title}</b>
                <span className={`st ${s?.kind ?? ""}`}>
                  {s ? statusText(s, o, view, names.name) : "…"}
                </span>
              </div>
              <div className="ch" style={yearGrid(view)}>
                {s?.start && (
                  <i
                    className={s.kind}
                    style={{
                      left: `${left}%`,
                      width: `${Math.max(1, right - left)}%`,
                    }}
                  />
                )}
                {o.due && at.inside(o.due) && (
                  <em
                    title={`Due ${monthYear(o.due)}`}
                    style={{ left: `calc(${at.end(o.due)}% - 1px)` }}
                  />
                )}
              </div>
              <div className="act">
                {editable && o.id && (
                  <button
                    type="button"
                    aria-pressed={first}
                    title={
                      first
                        ? "Doing this first. Click to undo."
                        : "Do this first"
                    }
                    aria-label={`Do ${o.title} first`}
                    onClick={() =>
                      edit({
                        assumptions: {
                          firstObjectives: first
                            ? [...view.first].filter((id) => id !== o.id)
                            : [...view.first, o.id],
                        },
                      })
                    }
                  >
                    {first ? "▲" : "△"}
                  </button>
                )}
                {editable && (
                  <button
                    type="button"
                    title="Remove"
                    aria-label={`Remove ${o.title}`}
                    onClick={() => edit(includeEdit(view, [o], false))}
                  >
                    ×
                  </button>
                )}
              </div>
            </div>
          );
        })}
        <div className="key">
          <span>
            <i />
            On time
          </span>
          <span>
            <i className="late" />
            Late
          </span>
          <span>
            <i className="none" />
            No finish date
          </span>
          <span>
            <i className="tick" />
            Due date
          </span>
          {editable && <span>△ Do first</span>}
        </div>
        {result.outcome && <TeamTime {...props} />}
        <GoodToKnow
          view={view}
          objectives={objectives}
          editable={editable}
          edit={edit}
          result={result}
          waiting={count.waiting}
        />
      </div>
    </section>
  );
}

function GoodToKnow({
  view,
  objectives,
  result,
  waiting,
  editable,
  edit,
}: Pick<EditorProps, "view" | "objectives" | "editable" | "edit"> & {
  result: Outcome;
  waiting: number;
}) {
  const chosen = objectives.flatMap((o) => chosenIn(view, o));
  const unpriced = chosen.filter((i) => !i.hasCost).length;
  const pulledIn = result.outcome?.pulledIn ?? [];
  const elsewhere = waiting > 0 && view.boundary.kind !== "enterprise";
  if (!unpriced && !pulledIn.length && !elsewhere) return null;
  return (
    <div className="sec last">
      <h3>Good to know</h3>
      <ul className="note">
        {pulledIn.map((p) => (
          <li key={p.id}>
            <b>
              <InitiativeLink id={p.id} scenarioId={view.id}>
                {p.title}
              </InitiativeLink>
            </b>{" "}
            is added too. {listOf(p.neededBy)} can&apos;t start without it.
          </li>
        ))}
        {unpriced > 0 && (
          <li>
            <b>New spending is unknown.</b>{" "}
            {unpriced === chosen.length
              ? "None of these initiatives has a cost entered."
              : `${plural(unpriced, "initiative")} of ${chosen.length} ${unpriced === 1 ? "doesn't" : "don't"} have a cost entered.`}
          </li>
        )}
        {elsewhere && (
          <li>
            <b>Other departments aren&apos;t counted.</b> Work that needs them
            has no finish date.{" "}
            {editable && (
              <button
                type="button"
                className="link"
                onClick={() =>
                  edit({
                    assumptions: { planningBoundary: { kind: "enterprise" } },
                  })
                }
              >
                Count their staff
              </button>
            )}
          </li>
        )}
      </ul>
    </div>
  );
}

function InitiativeDates({
  view,
  objectives,
  workforce,
  result,
  editable,
  edit,
}: EditorProps & { result: Outcome }) {
  const [open, setOpen] = useState<string | null>(null);
  const names = useMemo(() => teamNames(workforce), [workforce]);
  const at = axis(view);
  const byId = new Map(result.outcome?.improvements.map((i) => [i.id, i]));
  const { scheduling } = view.assumptions;
  function setPriority(id: string, priority: number | null) {
    const improvements = { ...scheduling.improvements };
    const deferred = improvements[id]?.deferred ?? false;
    if (priority === null && !deferred) delete improvements[id];
    else
      improvements[id] = {
        earliestStart: null,
        fixed: false,
        effortMultiplier: 1,
        deferred,
        priority,
      };
    edit({ assumptions: { scheduling: { ...scheduling, improvements } } });
  }
  return (
    <section className="pane fill" aria-label="Initiatives and dates">
      <div className={`scroll ${result.updating ? "busy" : ""}`}>
        <div className="tl top">
          <span />
          <span>
            Initiative. Open one to change its dates or priority here.
          </span>
          <Years view={view} />
        </div>
        {result.error && <p className="sec st no-fit">{result.error}</p>}
        {chosenObjectives(view, objectives).map((o) => {
          const status = statusOf(view, o, result.outcome);
          const startOf = (id: string) => byId.get(id)?.start ?? "9";
          return (
            <Fragment key={o.id}>
              <div className="tl ob">
                <span />
                <b>{o.title}</b>
                <span className={`st ${status?.kind ?? ""}`}>
                  {status ? statusText(status, o, view, names.name) : ""}
                </span>
              </div>
              {chosenIn(view, o)
                .sort((a, b) => startOf(a.id).localeCompare(startOf(b.id)))
                .map((i) => {
                  const r = byId.get(i.id);
                  const item = view.items.get(i.id);
                  const priority =
                    scheduling.improvements[i.id]?.priority ?? null;
                  const { kind, text } = initiativeText(r, o.due, names.name);
                  const end = r?.end ?? r?.internalEnd;
                  const left = r?.start ? at.start(r.start) : 0;
                  const expanded = open === i.id;
                  return (
                    <Fragment key={i.id}>
                      <div className="tl">
                        <button
                          type="button"
                          className="ex"
                          aria-expanded={expanded}
                          aria-label={`Settings for ${i.title}`}
                          onClick={() => setOpen(expanded ? null : i.id)}
                        >
                          <span aria-hidden="true">›</span>
                        </button>
                        <div>
                          <InitiativeLink
                            id={i.id}
                            scenarioId={view.id}
                            className="text-left hover:underline"
                          >
                            {i.title}
                          </InitiativeLink>
                          {(item?.startDate ||
                            item?.endDate ||
                            priority !== null) && (
                            <span className="badge">Changed here</span>
                          )}
                          <span
                            className={`st ${kind === "on-time" ? "plain" : kind}`}
                          >
                            {text}
                          </span>
                        </div>
                        <div className="ch" style={yearGrid(view)}>
                          {r?.start && (
                            <i
                              className={kind}
                              style={{
                                left: `${left}%`,
                                width: `${Math.max(1, (end ? at.end(end) : 100) - left)}%`,
                              }}
                            />
                          )}
                        </div>
                      </div>
                      {expanded && (
                        <InitiativeSettings
                          title={i.title}
                          item={item}
                          priority={priority}
                          editable={editable}
                          onItem={(change) =>
                            edit({ items: { [i.id]: change } })
                          }
                          onPriority={(value) => setPriority(i.id, value)}
                        />
                      )}
                    </Fragment>
                  );
                })}
            </Fragment>
          );
        })}
      </div>
    </section>
  );
}

function initiativeText(
  r: NonNullable<Outcome["outcome"]>["improvements"][number] | undefined,
  due: string | null,
  teamName: (id: string) => string,
): { kind: string; text: string } {
  if (!r) return { kind: "", text: "" };
  if (r.completed) return { kind: "on-time", text: "Already done" };
  if (r.end)
    return {
      kind: due && r.end > due ? "late" : "on-time",
      text:
        r.start && monthYear(r.start) !== monthYear(r.end)
          ? `${monthYear(r.start)} to ${monthYear(r.end)}`
          : monthYear(r.end),
    };
  if (r.waitsFor.length)
    return {
      kind: "waiting",
      text: `Needs ${listOf(r.waitsFor.map(teamName))}`,
    };
  return {
    kind: "no-fit",
    text:
      r.reason === "estimate"
        ? "No hours estimated yet"
        : r.reason === "blocked"
          ? "Waits for earlier work"
          : "Not enough team time",
  };
}

function InitiativeSettings({
  title,
  item,
  priority,
  editable,
  onItem,
  onPriority,
}: {
  title: string;
  item: Record<string, string | number | boolean | null> | undefined;
  priority: number | null;
  editable: boolean;
  onItem: (change: Record<string, string | null>) => void;
  onPriority: (value: number | null) => void;
}) {
  const [start, setStart] = useState(String(item?.startDate ?? ""));
  const [end, setEnd] = useState(String(item?.endDate ?? ""));
  const [why, setWhy] = useState(String(item?.deferral ?? ""));
  const backwards = !!start && !!end && end < start;
  function setDates(nextStart: string, nextEnd: string) {
    setStart(nextStart);
    setEnd(nextEnd);
    if (nextStart && nextEnd && nextEnd < nextStart) return;
    onItem({ startDate: nextStart || null, endDate: nextEnd || null });
  }
  return (
    <div className="det" role="group" aria-label={`Settings for ${title}`}>
      <label>
        Start no earlier than
        <input
          type="date"
          className="f"
          value={start}
          disabled={!editable}
          onChange={(e) => setDates(e.target.value, end)}
        />
      </label>
      <label>
        Finish by
        <input
          type="date"
          className="f"
          value={end}
          disabled={!editable}
          aria-invalid={backwards}
          onChange={(e) => setDates(start, e.target.value)}
        />
        {backwards && (
          <span role="alert" className="st no-fit">
            This is before the start
          </span>
        )}
      </label>
      <label>
        Priority in this scenario
        <select
          className="f"
          value={priority ?? ""}
          disabled={!editable}
          onChange={(e) =>
            onPriority(e.target.value ? Number(e.target.value) : null)
          }
        >
          <option value="">Same as objective</option>
          {[5, 4, 3, 2, 1].map((p) => (
            <option key={p} value={p}>
              {priorityNames[p].replace(" priority", "")}
            </option>
          ))}
        </select>
      </label>
      <label>
        If we leave this out
        <input
          className="f"
          maxLength={4000}
          placeholder="What happens if it isn't done?"
          value={why}
          disabled={!editable}
          onChange={(e) => setWhy(e.target.value)}
          onBlur={() => {
            if (why.trim() !== String(item?.deferral ?? ""))
              onItem({ deferral: why.trim() });
          }}
        />
      </label>
    </div>
  );
}
