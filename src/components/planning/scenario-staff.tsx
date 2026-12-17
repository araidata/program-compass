"use client";
import { InvestmentSummary } from "./investment-summary";
import { useMemo, useState } from "react";
import type { PlanObjective } from "@/lib/domain/scenario-outcome";
import type { ScenarioAssumptions } from "@/lib/domain/scenario-assumptions";
import type { WorkforceData } from "@/lib/domain/workforce";
import { fiscalYearStartIso } from "@/lib/domain/improvements";
import type { Outcome } from "./scenario-outcomes";
import { Dialog } from "./scenario-parts";
import {
  chosenObjectives,
  listOf,
  monthYear,
  plural,
  staffTitles,
  statusOf,
  tally,
  teamNames,
  titleText,
  type ScenarioView,
} from "./scenario-view";

type AddedPerson = NonNullable<ScenarioAssumptions["addedPeople"]>[number];
const FULL = 0.95;

/** Share of each team's time the scenario uses, and the people it adds. */
export function TeamTime({
  view,
  objectives,
  workforce,
  result,
  without,
  editable,
  onPeople,
}: {
  view: ScenarioView;
  objectives: PlanObjective[];
  workforce: WorkforceData;
  result: Outcome;
  without: Outcome;
  editable: boolean;
  onPeople: (people: AddedPerson[]) => void;
}) {
  const [adding, setAdding] = useState<string | null>(null);
  const names = useMemo(() => teamNames(workforce), [workforce]);
  const people = view.assumptions.addedPeople ?? [];
  const lines = useMemo(() => {
    const groups = new Map<
      string,
      { home: boolean; years: { have: number; used: number }[] }
    >();
    for (const [teamId, years] of Object.entries(result.outcome?.load ?? {})) {
      if (!years.some((y) => y.have)) continue;
      const heading = names.heading(teamId);
      const group = groups.get(heading) ?? {
        home: names.isHome(teamId),
        years: years.map(() => ({ have: 0, used: 0 })),
      };
      years.forEach((y, n) => {
        group.years[n].have += y.have;
        group.years[n].used += y.used;
      });
      groups.set(heading, group);
    }
    const peak = (years: { have: number; used: number }[]) =>
      Math.max(...years.map((y) => (y.have ? y.used / y.have : 0)));
    return [...groups]
      .filter(([, g]) => g.years.some((y) => y.used))
      .map(([name, g]) => ({ name, ...g, peak: peak(g.years) }))
      .sort((a, b) => Number(b.home) - Number(a.home) || b.peak - a.peak);
  }, [result.outcome, names]);
  const full = lines.filter((l) => l.peak > FULL).map((l) => l.name);
  if (!lines.length && !people.length)
    return <div className="empty">No team time used yet.</div>;
  return (
    <div className="sec">
      <div className="sec-h">
        <h3 className="grow">Team time used</h3>
        {editable && (
          <button type="button" className="btn" onClick={() => setAdding("")}>
            Add a person
          </button>
        )}
      </div>
      <p className="mini">
        {full.length
          ? `${listOf(full)} ${full.length > 1 ? "are" : "is"} fully booked in at least one year.`
          : "Every team has time to spare."}
      </p>
      {people.length > 0 && (
        <AddedPeople
          view={view}
          objectives={objectives}
          workforce={workforce}
          result={result}
          without={without}
          editable={editable}
          onPeople={onPeople}
        />
      )}
      <div className="tm">
        <span />
        <div className="cells h">
          {view.years.map((y) => (
            <span key={y}>FY {y}</span>
          ))}
        </div>
      </div>
      {lines.map((line) => (
        <div className="tm" key={line.name}>
          <span>
            {line.name}
            {editable && line.peak > FULL && (
              <>
                {" "}
                <button
                  type="button"
                  className="btn"
                  aria-label={`Add a person to ${line.name}`}
                  onClick={() => setAdding(line.name)}
                >
                  + Add
                </button>
              </>
            )}
          </span>
          <div className="cells">
            {line.years.slice(0, view.years.length).map((y, n) => {
              const share = y.have ? y.used / y.have : 0;
              const percent = Math.round(share * 100);
              return (
                <span
                  key={n}
                  className={share > FULL ? "full" : "ok"}
                  style={
                    {
                      "--w": `${Math.min(100, percent)}%`,
                    } as React.CSSProperties
                  }
                >
                  {percent}%
                </span>
              );
            })}
          </div>
        </div>
      ))}
      {adding !== null && (
        <AddPerson
          view={view}
          workforce={workforce}
          team={adding}
          onClose={() => setAdding(null)}
          onAdd={(person) => {
            onPeople([...people, person]);
            setAdding(null);
          }}
        />
      )}
    </div>
  );
}

function AddedPeople({
  view,
  objectives,
  workforce,
  result,
  without,
  editable,
  onPeople,
}: Parameters<typeof TeamTime>[0]) {
  const people = view.assumptions.addedPeople ?? [];
  const count = people.reduce((n, p) => n + p.count, 0);
  const chosen = chosenObjectives(view, objectives);
  const ready =
    result.outcome && without.outcome && !result.updating && !without.updating;
  const sooner = chosen.filter((o) => {
    const now = statusOf(view, o, result.outcome);
    const was = statusOf(view, o, without.outcome);
    return (
      now?.end &&
      was?.end &&
      (now.end < was.end || (now.kind !== "no-fit" && was.kind === "no-fit"))
    );
  }).length;
  return (
    <div className="added">
      {people.map((p) => {
        const title = workforce.positions.find((x) => x.id === p.positionId);
        return (
          <div key={p.id}>
            <b>
              +{p.count}{" "}
              {title ? titleText(title.title) : "Title no longer in Workforce"}
            </b>
            <span className="mini">from {monthYear(p.startDate)}</span>
            <span className="grow" />
            {editable && (
              <button
                type="button"
                className="ic"
                aria-label={`Remove added ${title ? titleText(title.title) : "person"}`}
                onClick={() => onPeople(people.filter((x) => x.id !== p.id))}
              >
                ×
              </button>
            )}
          </div>
        );
      })}
      <p aria-live="polite">
        {ready ? (
          <>
            With {count === 1 ? "this person" : `these ${count} people`},{" "}
            <b>
              {tally(view, objectives, result.outcome)["on-time"]} of{" "}
              {chosen.length}
            </b>{" "}
            objectives are on time. Without, it would be{" "}
            {tally(view, objectives, without.outcome)["on-time"]}.
            <br />
            {sooner
              ? `${plural(sooner, "objective")} ${sooner === 1 ? "finishes" : "finish"} sooner.`
              : "No objective finishes sooner."}
          </>
        ) : (
          "Working out the difference…"
        )}
      </p>
    </div>
  );
}

const isLead = (title: string) =>
  /manager|director|lead\b|chief|officer/i.test(title);

function AddPerson({
  view,
  workforce,
  team,
  onClose,
  onAdd,
}: {
  view: ScenarioView;
  workforce: WorkforceData;
  /** The team or department to start from; blank for any. */
  team: string;
  onClose: () => void;
  onAdd: (person: AddedPerson) => void;
}) {
  const names = useMemo(() => teamNames(workforce), [workforce]);
  const titles = useMemo(
    () => staffTitles(workforce, view.boundary),
    [workforce, view.boundary],
  );
  const home = workforce.pillars.find((p) => p.id === names.home)?.name;
  const pillars = [...new Set(titles.map((t) => names.pillar(t.teamId)))].sort(
    (a, b) => Number(b === home) - Number(a === home) || a.localeCompare(b),
  );
  // From a fully booked team, offer its most common working title.
  const suggested = team
    ? titles
        .filter((t) => names.heading(t.teamId) === team)
        .sort(
          (a, b) =>
            Number(isLead(a.name)) - Number(isLead(b.name)) || b.have - a.have,
        )[0]
    : undefined;
  const months = useMemo(() => {
    const now = new Date();
    const next = new Date(
      Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + 1, 1),
    )
      .toISOString()
      .slice(0, 10);
    const from = new Date(
      `${fiscalYearStartIso(view.year, view.fiscalStartMonth)}T00:00:00Z`,
    );
    const all = Array.from({ length: view.years.length * 12 }, (_, n) =>
      new Date(Date.UTC(from.getUTCFullYear(), from.getUTCMonth() + n, 1))
        .toISOString()
        .slice(0, 10),
    );
    const ahead = all.filter((m) => m >= next);
    return ahead.length ? ahead : all;
  }, [view.year, view.years.length, view.fiscalStartMonth]);
  const [pillar, setPillar] = useState(
    suggested ? names.pillar(suggested.teamId) : "",
  );
  const [positionId, setPositionId] = useState(suggested?.positionId ?? "");
  const [count, setCount] = useState("1");
  const [startDate, setStartDate] = useState(months[0]);
  const teams = [
    ...new Set(
      titles
        .filter((t) => names.pillar(t.teamId) === pillar)
        .map((t) => t.teamId),
    ),
  ].sort((a, b) => names.name(a).localeCompare(names.name(b)));
  return (
    <Dialog
      wide
      title={`Add a person${team ? ` to ${team}` : ""}`}
      onClose={onClose}
    >
      <form
        onSubmit={(e) => {
          e.preventDefault();
          if (!positionId) return;
          onAdd({
            id: crypto.randomUUID(),
            positionId,
            count: Math.max(1, Math.min(20, Math.round(Number(count)) || 1)),
            startDate,
          });
        }}
      >
        <p>
          They work the same hours as others with this title. This changes the
          scenario only, not Workforce.
        </p>
        <label className="mini">
          Pillar
          <select
            className="f"
            value={pillar}
            onChange={(e) => {
              setPillar(e.target.value);
              setPositionId("");
            }}
          >
            {!pillar && <option value="">Choose a pillar</option>}
            {pillars.map((p) => (
              <option key={p}>{p}</option>
            ))}
          </select>
        </label>
        <label className="mini">
          Title
          <select
            className="f"
            value={positionId}
            disabled={!pillar}
            onChange={(e) => setPositionId(e.target.value)}
          >
            {!positionId && (
              <option value="">
                {pillar ? "Choose a title" : "Choose a pillar first"}
              </option>
            )}
            {teams.map((id) => (
              <optgroup key={id} label={names.name(id)}>
                {titles
                  .filter((t) => t.teamId === id)
                  .sort((a, b) => a.name.localeCompare(b.name))
                  .map((t) => (
                    <option key={t.positionId} value={t.positionId}>
                      {t.name} ({t.have} now)
                    </option>
                  ))}
              </optgroup>
            ))}
          </select>
        </label>
        <div className="pair">
          <label className="mini">
            How many
            <input
              className="f"
              type="number"
              min={1}
              max={20}
              value={count}
              onChange={(e) => setCount(e.target.value)}
            />
          </label>
          <label className="mini">
            Starts
            <select
              className="f"
              value={startDate}
              onChange={(e) => setStartDate(e.target.value)}
            >
              {months.map((m) => (
                <option key={m} value={m}>
                  {monthYear(m)}
                </option>
              ))}
            </select>
          </label>
        </div>
        <div className="end">
          <button type="button" className="btn" onClick={onClose}>
            Cancel
          </button>
          <button type="submit" className="btn p" disabled={!positionId}>
            Add
          </button>
        </div>
      </form>
    </Dialog>
  );
}

/** Staff and funding tab. */
export function StaffAndFunding({
  onFunding,
  onCosts,
  ...props
}: Parameters<typeof TeamTime>[0] & {
  onFunding: (year: number, amount: string | null) => void;
  onCosts: () => void;
}) {
  const { view, objectives, result, editable } = props;
  const chosen = objectives
    .flatMap((o) => o.initiatives)
    .filter((i) => view.ids.has(i.id));
  const without = chosen.filter((i) => !i.hasCost).length;
  const all = without === chosen.length;
  const dollars = (n: number) =>
    n.toLocaleString("en-US", {
      style: "currency",
      currency: view.currency,
      maximumFractionDigits: 0,
    });
  return (
    <div className="two">
      <section className="pane" aria-label="Team time">
        <div className={`scroll ${result.updating ? "busy" : ""}`}>
          {result.outcome ? (
            <TeamTime {...props} />
          ) : (
            <div className="empty">
              {result.error || "Working out team time…"}
            </div>
          )}
        </div>
      </section>
      <section className="pane" aria-label="Funding">
        <div className="scroll">
          <div className="sec">
            {result.outcome?.investment && (
              <InvestmentSummary
                investment={result.outcome.investment}
                currency={view.currency}
              />
            )}
            <h3>Investment funding limits</h3>
            <p className="mini">
              {!without
                ? "Every initiative has a cost."
                : all
                  ? "No initiative here has a cost entered, so new spending is unknown."
                  : `${plural(without, "initiative")} of ${chosen.length} ${without === 1 ? "has" : "have"} no cost entered, so new spending is only partly known.`}
            </p>
          </div>
          <table className="num">
            <thead>
              <tr>
                <th scope="col">Year</th>
                <th scope="col">Annual Strategic Investment</th>
                <th scope="col">Funding available</th>
                <th scope="col">Left over</th>
              </tr>
            </thead>
            <tbody>
              {view.years.map((year, n) => {
                const spend = result.outcome?.spending[n];
                const amount = view.funding.get(year) ?? null;
                const known = spend && !without && spend.complete;
                return (
                  <tr key={year}>
                    <td>FY {year}</td>
                    <td>
                      {!spend || (all && !spend.amount)
                        ? "Unknown"
                        : `${dollars(spend.amount)}${known ? "" : " known"}`}
                    </td>
                    <td>
                      <FundingInput
                        key={amount ?? ""}
                        year={year}
                        amount={amount}
                        disabled={!editable}
                        onChange={(value) => onFunding(year, value)}
                      />
                    </td>
                    <td>
                      {amount !== null && known
                        ? dollars(Number(amount) - spend.amount)
                        : "—"}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
          <div className="sec last">
            <p className="mini">
              All Fully Burdened Employee Costs, existing renewals and baseline
              operations are excluded from Strategic Investment. Saved
              funding-limit rules still govern the existing schedule.{" "}
              <button type="button" className="link" onClick={onCosts}>
                See investment and the operating ledger
              </button>
            </p>
          </div>
        </div>
      </section>
    </div>
  );
}

function FundingInput({
  year,
  amount,
  disabled,
  onChange,
}: {
  year: number;
  amount: string | null;
  disabled: boolean;
  onChange: (value: string | null) => void;
}) {
  const [text, setText] = useState(
    amount === null ? "" : Number(amount).toLocaleString("en-US"),
  );
  const clean = text.replace(/[$,\s]/g, "");
  const valid = clean === "" || /^\d{1,12}(\.\d{1,2})?$/.test(clean);
  return (
    <>
      <input
        className="f"
        inputMode="decimal"
        aria-label={`Funding available FY ${year}`}
        aria-invalid={!valid}
        placeholder="$"
        disabled={disabled}
        value={text}
        onChange={(e) => setText(e.target.value)}
        onBlur={() => {
          const next = clean || null;
          if (valid && next !== amount) onChange(next);
        }}
        onKeyDown={(e) => {
          if (e.key === "Enter") e.currentTarget.blur();
        }}
      />
      {!valid && <span className="st no-fit">Use a number, such as 50000</span>}
    </>
  );
}
