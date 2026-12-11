"use client";
import { useEffect, useState } from "react";
import type { PlanObjective } from "@/lib/domain/scenario-outcome";
import { PageGuidance } from "./page-guidance";
import type { Outcomes } from "./scenario-outcomes";
import { ScenarioMenu, StatusMix, type ScenarioAction } from "./scenario-parts";
import {
  chosenObjectives,
  monthYear,
  statusOf,
  tally,
  whole,
  workHours,
  yearsText,
  type ScenarioView,
} from "./scenario-view";

export function ScenarioList({
  views,
  objectives,
  outcomes,
  editable,
  busy,
  error,
  picked,
  showArchived,
  onPick,
  onShowArchived,
  onNew,
  onOpen,
  onCompare,
  onAction,
}: {
  views: ScenarioView[];
  objectives: PlanObjective[];
  outcomes: Outcomes;
  editable: boolean;
  busy: boolean;
  error: string;
  picked: ReadonlySet<string>;
  showArchived: boolean;
  onPick: (id: string, on: boolean) => void;
  onShowArchived: (on: boolean) => void;
  onNew: () => void;
  onOpen: (id: string) => void;
  onCompare: () => void;
  onAction: (action: ScenarioAction, view: ScenarioView) => void;
}) {
  const archived = views.filter((v) => v.archived).length;
  const shown = views.filter((v) => showArchived || !v.archived);
  return (
    <>
      <div className="hd">
        <div>
          <div className="flex items-center gap-2">
            <h1>Planning &amp; Funding</h1>
            <PageGuidance />
          </div>
          <p>
            Each scenario is a set of objectives. Compare them to decide what to
            take on.
          </p>
        </div>
        <span className="grow" />
        {error && (
          <span role="alert" className="saved bad">
            {error}
          </span>
        )}
        <button
          type="button"
          className="btn"
          disabled={picked.size < 2}
          onClick={onCompare}
        >
          {picked.size < 2
            ? "Compare (pick 2 or more)"
            : `Compare ${picked.size}`}
        </button>
        {editable && (
          <button
            type="button"
            className="btn p"
            disabled={busy}
            onClick={onNew}
          >
            New scenario
          </button>
        )}
      </div>
      <section className="pane" aria-label="Scenarios">
        <div className="scroll">
          <table className="li">
            <thead>
              <tr>
                <th style={{ width: 44 }} aria-label="Compare" />
                <th scope="col">Scenario</th>
                <th scope="col">Objectives on time</th>
                <th scope="col">Plan years</th>
                <th scope="col">Work</th>
                <th scope="col">Last objective done</th>
                <th scope="col">Edited</th>
                <th style={{ width: 56 }} aria-label="Actions" />
              </tr>
            </thead>
            <tbody>
              {shown.map((v) => (
                <ScenarioRow
                  key={v.id}
                  view={v}
                  objectives={objectives}
                  result={outcomes.get(v.id)}
                  editable={editable}
                  picked={picked.has(v.id)}
                  onPick={(on) => onPick(v.id, on)}
                  onOpen={() => onOpen(v.id)}
                  onAction={(action) => onAction(action, v)}
                />
              ))}
              {!shown.length && (
                <tr>
                  <td colSpan={8}>
                    <div className="empty">
                      <b>No scenarios yet</b>Start one by picking the objectives
                      you want to take on.
                    </div>
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </section>
      {archived > 0 && (
        <label className="mini check">
          <input
            type="checkbox"
            checked={showArchived}
            onChange={(e) => onShowArchived(e.target.checked)}
          />
          Show {archived} archived
        </label>
      )}
    </>
  );
}

function ScenarioRow({
  view,
  objectives,
  result,
  editable,
  picked,
  onPick,
  onOpen,
  onAction,
}: {
  view: ScenarioView;
  objectives: PlanObjective[];
  result: ReturnType<Outcomes["get"]>;
  editable: boolean;
  picked: boolean;
  onPick: (on: boolean) => void;
  onOpen: () => void;
  onAction: (action: ScenarioAction) => void;
}) {
  const chosen = chosenObjectives(view, objectives);
  const count = tally(view, objectives, result.outcome);
  const undated = count.waiting + count["no-fit"];
  const last = chosen
    .map((o) => statusOf(view, o, result.outcome)?.end ?? "")
    .sort()
    .at(-1);
  return (
    <tr className={view.archived ? "arch" : undefined}>
      <td>
        <input
          type="checkbox"
          checked={picked}
          aria-label={`Compare ${view.title}`}
          onChange={(e) => onPick(e.target.checked)}
        />
      </td>
      <td>
        <button type="button" className="nm" onClick={onOpen}>
          {view.title}
        </button>
        {view.isDefault && <span className="badge">Default</span>}
        {view.archived && <span className="badge">Archived</span>}
      </td>
      <td>
        {!chosen.length ? (
          <span className="mini">No objectives yet</span>
        ) : result.outcome ? (
          <>
            <b>{count["on-time"]}</b> of {chosen.length}
            <StatusMix
              view={view}
              objectives={objectives}
              outcome={result.outcome}
            />
          </>
        ) : (
          <span className="mini">{result.error || "Working out…"}</span>
        )}
      </td>
      <td>{yearsText(view.years)}</td>
      <td>
        {chosen.length ? `${whole(workHours(view, objectives))} hours` : "—"}
      </td>
      <td>
        {!result.outcome || !chosen.length ? (
          "—"
        ) : undated ? (
          <span className="late-text">{undated} without a date</span>
        ) : last ? (
          monthYear(last)
        ) : (
          "—"
        )}
      </td>
      <td className="mini">
        <Edited iso={view.row.revision} />
      </td>
      <td>
        <ScenarioMenu view={view} editable={editable} onAction={onAction} />
      </td>
    </tr>
  );
}

/** Written in the reader's own time zone, so only once the page is open. */
function Edited({ iso }: { iso: string }) {
  const [text, setText] = useState("");
  useEffect(() => {
    const then = new Date(iso);
    const days = Math.round(
      (new Date().setHours(0, 0, 0, 0) - new Date(iso).setHours(0, 0, 0, 0)) /
        86_400_000,
    );
    // eslint-disable-next-line react-hooks/set-state-in-effect -- depends on the reader's clock
    setText(
      Date.now() - then.getTime() < 5 * 60_000
        ? "just now"
        : days === 0
          ? "Today"
          : days === 1
            ? "Yesterday"
            : then.toLocaleDateString("en-US", {
                month: "short",
                day: "numeric",
                year:
                  then.getFullYear() === new Date().getFullYear()
                    ? undefined
                    : "numeric",
              }),
    );
  }, [iso]);
  return text;
}
