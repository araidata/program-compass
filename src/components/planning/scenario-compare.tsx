"use client";
import { formatMoney } from "@/lib/domain/report-presentation";
import type { ReactNode } from "react";
import type { PlanObjective } from "@/lib/domain/scenario-outcome";
import type { WorkforceData } from "@/lib/domain/workforce";
import type { Outcomes } from "./scenario-outcomes";
import { StatusMix } from "./scenario-parts";
import {
  chosenIn,
  chosenObjectives,
  periodText,
  statusOf,
  statusShort,
  tally,
  teamNames,
  whole,
  workHours,
  type ScenarioView,
} from "./scenario-view";

export function ScenarioCompare({
  views,
  objectives,
  outcomes,
  workforce,
  onOpen,
  onBack,
}: {
  views: ScenarioView[];
  objectives: PlanObjective[];
  outcomes: Outcomes;
  workforce: WorkforceData;
  onOpen: (id: string) => void;
  onBack: () => void;
}) {
  const shown = objectives.filter((o) =>
    views.some((v) => chosenIn(v, o).length),
  );
  const short = (v: ScenarioView, o: PlanObjective) => {
    const s = statusOf(v, o, outcomes.get(v.id).outcome);
    return s ? statusShort(s, o) : chosenIn(v, o).length ? "…" : "";
  };
  const differs = (o: PlanObjective) =>
    new Set(views.map((v) => short(v, o))).size > 1;
  const line = (heading: string, cell: (v: ScenarioView) => ReactNode) => (
    <tr className="tot">
      <th scope="row">{heading}</th>
      {views.map((v) => (
        <td key={v.id}>{cell(v)}</td>
      ))}
    </tr>
  );
  const group = (heading: string, list: PlanObjective[]) =>
    list.length > 0 && (
      <>
        <tr className="sub">
          <th colSpan={views.length + 1} scope="colgroup">
            {heading}
          </th>
        </tr>
        {list.map((o) => (
          <tr key={o.id}>
            <th scope="row">
              {o.title}
              <div className="mini">{o.period ? periodText(o.period) : ""}</div>
            </th>
            {views.map((v) => {
              const s = statusOf(v, o, outcomes.get(v.id).outcome);
              return (
                <td key={v.id} className={`st ${s?.kind ?? "plain"}`}>
                  {short(v, o) || "Not included"}
                </td>
              );
            })}
          </tr>
        ))}
      </>
    );
  const count = (v: ScenarioView) =>
    tally(v, objectives, outcomes.get(v.id).outcome);
  return (
    <>
      <div className="hd">
        <button type="button" className="crumb" onClick={onBack}>
          ‹ All scenarios
        </button>
        <h1>Compare scenarios</h1>
      </div>
      <section className="pane fill" aria-label="Comparison">
        <div className="scroll">
          <table>
            <thead>
              <tr>
                <th style={{ width: 300 }} aria-label="Measure" />
                {views.map((v) => (
                  <th key={v.id} scope="col">
                    <button
                      type="button"
                      className="nm"
                      onClick={() => onOpen(v.id)}
                    >
                      {v.title}
                    </button>
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {line("Strategic Investment - total three years", (v) =>
                formatMoney(
                  outcomes.get(v.id).outcome?.investment?.threeYearTotal ??
                    null,
                  v.currency,
                ),
              )}
              {[...new Set(views.flatMap((v) => v.years))].map((year) => (
                <tr className="tot" key={year}>
                  <th scope="row">FY{year} Strategic Investment</th>
                  {views.map((v) => (
                    <td key={v.id}>
                      {formatMoney(
                        outcomes
                          .get(v.id)
                          .outcome?.investment?.annual.find(
                            (a) => a.year === year,
                          )?.total ?? null,
                        v.currency,
                      )}
                    </td>
                  ))}
                </tr>
              ))}
              {line("One-time investment - three years", (v) =>
                formatMoney(
                  outcomes.get(v.id).outcome?.investment?.oneTimeTotal ?? null,
                  v.currency,
                ),
              )}
              {line("Recurring investment - three years", (v) =>
                formatMoney(
                  outcomes.get(v.id).outcome?.investment?.recurringTotal ??
                    null,
                  v.currency,
                ),
              )}
              {line(
                "Annual recurring commitment at plan completion (year three)",
                (v) =>
                  formatMoney(
                    outcomes.get(v.id).outcome?.investment
                      ?.annualRecurringCommitment ?? null,
                    v.currency,
                  ),
              )}
              {line("Objectives on time", (v) =>
                outcomes.get(v.id).outcome ? (
                  <>
                    <b className="big">{count(v)["on-time"]}</b> of{" "}
                    {chosenObjectives(v, objectives).length}
                    <StatusMix
                      view={v}
                      objectives={objectives}
                      outcome={outcomes.get(v.id).outcome}
                    />
                  </>
                ) : (
                  <span className="mini">
                    {outcomes.get(v.id).error || "Working out…"}
                  </span>
                ),
              )}
              {line("Late", (v) => count(v).late)}
              {line(
                "No finish date or doesn't fit",
                (v) => count(v).waiting + count(v)["no-fit"],
              )}
              {line("Work", (v) => `${whole(workHours(v, objectives))} hours`)}
              {line("Proposed positions - workforce requirements", (v) => {
                const hires = outcomes.get(v.id).outcome?.proposedPositions;
                return hires
                  ? hires.length
                    ? hires.map((p) => (
                        <div key={p.id}>
                          {teamNames(workforce).name(p.teamId ?? "")} -{" "}
                          {p.title} - from {p.startDate ?? "date unconfirmed"}
                        </div>
                      ))
                    : "None"
                  : "Not available";
              })}
              {line("Staff counted", (v) =>
                v.boundary.kind === "enterprise"
                  ? "All departments"
                  : "Security only",
              )}
              {group("Where they differ", shown.filter(differs))}
              {group(
                "The same in each",
                shown.filter((o) => !differs(o)),
              )}
            </tbody>
          </table>
        </div>
      </section>
    </>
  );
}
