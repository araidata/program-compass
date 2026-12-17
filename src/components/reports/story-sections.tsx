"use client";
import { InvestmentSummary } from "@/components/planning/investment-summary";
import { InitiativeLink } from "@/components/planning/initiative-link";

import type { CSSProperties, ReactNode } from "react";
import {
  storyNeeds,
  type StoryInitiative,
  type StoryNeed,
} from "@/lib/domain/report-story";
import {
  along,
  CostBars,
  Donut,
  Ed,
  plural,
  quarterLabel,
  Spark,
  StepsChart,
  ValueChart,
  type StoryView,
} from "./story-kit";
import { ScopedLink } from "@/components/scoped-link";

export type StoryCtx = {
  views: StoryView[];
  f: StoryView;
  money: (n: number | null) => string;
  fsm: number;
  audience: string;
  prepared: string;
  basis: string;
  showConf: boolean;
  needsView: "one" | "all";
  setNeedsView: (v: "one" | "all") => void;
  setFocus: (id: string) => void;
};

const css = (v: Record<string, string>) => v as CSSProperties;
const team = (key: string) => `var(--work-${key})`;
const sum = (xs: number[]) => xs.reduce((a, b) => a + b, 0);
const names = (xs: { title: string }[], n = 3) =>
  xs
    .slice(0, n)
    .map((x) => x.title)
    .join(", ") + (xs.length > n ? ` and ${xs.length - n} more` : "");

/** True when no initiative in the scenario is linked to a domain. */
const unlinked = (v: StoryView) =>
  !v.s.initiatives.some((i) => i.domainIds.length);
function LinkNotice({ what }: { what: string }) {
  return (
    <p className="story-notice" role="note">
      <b>No initiative is linked to {what} yet.</b> Link initiatives to the
      domains and deficiencies they improve in{" "}
      <ScopedLink href="/roadmap">Plan</ScopedLink> and this section fills in.
    </p>
  );
}

function Section({
  id,
  kicker,
  title,
  lede,
  children,
  className = "",
  head,
}: {
  id: string;
  kicker: string;
  title: ReactNode;
  lede?: ReactNode;
  children: ReactNode;
  className?: string;
  head?: ReactNode;
}) {
  return (
    <section
      className={`story-pg ${className}`}
      id={`story-${id}`}
      aria-labelledby={`story-${id}-t`}
    >
      {head ? (
        <div className="story-nhead">
          <Ed k={`${id}:kicker`} className="story-kicker">
            {kicker}
          </Ed>
          {head}
        </div>
      ) : (
        <Ed k={`${id}:kicker`} className="story-kicker">
          {kicker}
        </Ed>
      )}
      <h2 className="t" id={`story-${id}-t`}>
        <Ed k={`${id}:title`} as="span">
          {title}
        </Ed>
      </h2>
      {lede && (
        <Ed k={`${id}:lede`} className="story-lede">
          {lede}
        </Ed>
      )}
      {children}
    </section>
  );
}

/* ---------------- cover ---------------- */
export function Cover({
  views,
  f,
  money,
  audience,
  prepared,
  basis,
}: StoryCtx) {
  const s = f.s,
    t = f.t;
  const first = s.years[0]?.label ?? "",
    last = s.years.at(-1)?.label ?? "";
  const cheaper = views
    .filter((v) => v !== f && (v.s.cost ?? 0) < (s.cost ?? 0))
    .sort((a, b) => (b.s.cost ?? 0) - (a.s.cost ?? 0))[0];
  const def = s.deficiencies;
  return (
    <section
      className="story-pg cover"
      id="story-cover"
      aria-labelledby="story-cover-t"
    >
      <Ed k="cover:kicker" className="story-kicker">
        {first}–{last} strategic plan
      </Ed>
      <h2 id="story-cover-t">
        <Ed k="cover:title" as="span">
          {s.title}: finish{" "}
          <em>
            {t.done} of {t.planned} initiatives
          </em>
          {def.closed ? ` and close ${def.closed} known deficiencies` : ""} by{" "}
          {last}.
        </Ed>
      </h2>
      <Ed k="cover:thesis" className="thesis">
        We recommend <b>{s.title}</b>.{" "}
        {unlinked(f) ? (
          "No initiative is linked to a domain yet, so the plan cannot yet show which gaps it closes. Supporting work for "
        ) : (
          <>
            Planned work finishes for{" "}
            <b>
              {t.gapsFull} of {t.gaps} domain gaps
            </b>
            , and supporting work for{" "}
          </>
        )}
        <b>
          {t.onTime} of {s.objectives.length} strategic objectives
        </b>{" "}
        lands on time, for <b>{money(s.cost)}</b> over{" "}
        {plural(s.years.length, "year")}
        {cheaper
          ? ` — ${money((s.cost ?? 0) - (cheaper.s.cost ?? 0))} more than ${cheaper.s.title}, which finishes ${cheaper.t.done} initiatives`
          : ""}
        .
      </Ed>
      <div className="story-meta">
        <span>
          Prepared <b>{prepared}</b>
        </span>
        <span>
          Basis <b>{basis}</b>
        </span>
        <span>
          Comparing <b>{views.map((v) => v.s.title).join(" · ")}</b>
        </span>
        <span>
          Audience <b>{audience}</b>
        </span>
      </div>
      <div className="story-kpis">
        <div className="story-kpi">
          <div className="l">Initiatives finished</div>
          <div className="v">
            {t.done}
            <small> of {t.planned}</small>
          </div>
          <div className="d">
            {t.after} still under way · {t.excluded + t.blocked} not delivered
          </div>
          <Spark values={[0, ...s.completedByYear]} color="#5fe0ee" />
        </div>
        {def.linked ? (
          <div className="story-kpi">
            <div className="l">Deficiencies closed</div>
            <div className="v">
              {def.closed}
              <small> of {def.total}</small>
            </div>
            <div className="d">
              {Math.round((def.closed / def.total) * 100)}% of open deficiencies
            </div>
            <Spark values={[0, ...def.closedByYear]} color="#a9a6ff" />
          </div>
        ) : (
          <div className="story-kpi">
            <div className="l">Initiatives linked to deficiencies</div>
            <div className="v">
              0<small> of {t.planned}</small>
            </div>
            <div className="d neg">
              {def.total} open deficiencies have no addressing initiative
            </div>
          </div>
        )}
        <div className="story-kpi">
          <div className="l">Objectives supported on time</div>
          <div className="v">
            {t.onTime}
            <small> of {s.objectives.length}</small>
          </div>
          <div className={`d ${t.late + t.beyond ? "neg" : ""}`}>
            {t.late} late · {t.beyond} beyond the plan or unscheduled
          </div>
        </div>
        <div className="story-kpi">
          <div className="l">Strategic Investment - 3 years</div>
          <div className="v">{money(s.cost)}</div>
          <div className="d">First three fiscal years</div>
          <div className="d">
            Employee costs and existing operations excluded
          </div>
          <Spark values={s.years.map((y) => y.total ?? 0)} color="#f4b183" />
        </div>
      </div>
      {s.investment && (
        <div
          className="story-panel"
          style={{ color: "var(--fg)", marginTop: 20 }}
        >
          <InvestmentSummary investment={s.investment} currency={s.currency} />
        </div>
      )}
    </section>
  );
}

/* ---------------- comparison ---------------- */
export function Compare({ views, f, money, setFocus }: StoryCtx) {
  type Row = [
    string,
    (v: StoryView) => number | null,
    (n: number) => string,
    boolean | null,
  ];
  const peak = (v: StoryView) =>
    v.t.overloaded[0]?.peak ??
    Math.max(0, ...v.s.teams.flatMap((x) => x.load.map((l) => l ?? 0)));
  const rows: Row[] = [
    ["Strategic Investment - 3 years", (v) => v.s.cost, (n) => money(n), false],
    ...f.s.years.map((y): Row => [
      `${y.label} Strategic Investment`,
      (v) => v.s.years.find((a) => a.label === y.label)?.total ?? null,
      (n) => money(n),
      false,
    ]),
    [
      "One-time investment - 3 years",
      (v) => Number(v.s.investment?.oneTimeTotal ?? 0),
      (n) => money(n),
      false,
    ],
    [
      "Recurring investment - 3 years",
      (v) => Number(v.s.investment?.recurringTotal ?? 0),
      (n) => money(n),
      false,
    ],
    [
      "Annual recurring commitment at year three",
      (v) =>
        v.s.investment?.annualRecurringCommitment == null
          ? null
          : Number(v.s.investment.annualRecurringCommitment),
      (n) => money(n),
      false,
    ],
    ["Initiatives finished", (v) => v.t.done, (n) => `${n}`, true],
    [
      "Deficiencies closed",
      (v) => v.s.deficiencies.closed,
      (n) => `${n}`,
      true,
    ],
    ["Domain gaps fully worked", (v) => v.t.gapsFull, (n) => `${n}`, true],
    ["Objectives on time", (v) => v.t.onTime, (n) => `${n}`, true],
    [
      "Cost per finished initiative",
      (v) => (v.s.cost !== null && v.t.done ? v.s.cost / v.t.done : null),
      (n) => money(n),
      false,
    ],
    ["Not included in scenario", (v) => v.t.excluded, (n) => `${n}`, false],
    ["Cannot be scheduled", (v) => v.t.blocked, (n) => `${n}`, false],
    [
      "Funding above budget",
      (v) => v.s.additionalFunding,
      (n) => money(n),
      false,
    ],
    [
      "Proposed positions",
      (v) => v.s.staffing?.proposed ?? null,
      (n) => `${n}`,
      null,
    ],
    ["Peak team load", peak, (n) => `${n}%`, false],
  ];
  const best = (fn: Row[1], hi: boolean) => {
    const vals = views.map(fn).filter((v): v is number => v !== null);
    if (views.length < 2 || !vals.length) return null;
    return hi ? Math.max(...vals) : Math.min(...vals);
  };
  return (
    <Section
      id="compare"
      kicker="Scenario comparison"
      title={
        views.length > 1
          ? `${views.length} ways to fund the plan`
          : "The funding scenario"
      }
      lede={
        <>
          Each scenario works from the same initiatives, deficiencies and
          objectives; funding, staffing and timing change.{" "}
          <b>Green marks the strongest result</b> in each row. Choose a scenario
          to rebuild the report around it.
        </>
      }
    >
      <div
        className="story-cards"
        style={{ gridTemplateColumns: `repeat(${views.length},1fr)` }}
      >
        {views.map((v) => (
          <button
            key={v.s.id}
            type="button"
            className={`story-card ${v === f ? "rec" : ""}`}
            style={css({ "--c": v.color })}
            aria-pressed={v === f}
            onClick={() => setFocus(v.s.id)}
          >
            <span className="story-badge">
              {v === f ? "★ Recommended" : `Scenario ${v.letter}`}
            </span>
            <h4>{v.s.title}</h4>
            <p className="why">
              {v.s.rationale || "No scenario rationale recorded."}
            </p>
            <div className="big">
              {v.t.done}{" "}
              <small>
                of {v.t.planned} initiatives · {money(v.s.cost)}
              </small>
            </div>
            <div className="story-mrow">
              <span>Deficiencies closed</span>
              <b>
                {v.s.deficiencies.closed} / {v.s.deficiencies.total}
              </b>
            </div>
            <div className="story-mrow">
              <span>Objectives on time</span>
              <b>
                {v.t.onTime} / {v.s.objectives.length}
              </b>
            </div>
            <div className="story-mrow">
              <span>Not delivered</span>
              <b>{v.t.excluded + v.t.blocked}</b>
            </div>
          </button>
        ))}
      </div>
      <div
        className="story-grid"
        style={{ marginTop: 16, gridTemplateColumns: "1fr 1.15fr" }}
      >
        <div className="story-panel">
          <h3>Value for money</h3>
          <p className="story-hint">
            Cost against initiatives finished. Bubble size is objectives
            supported on time.
          </p>
          <ValueChart views={views} money={money} />
        </div>
        <div className="story-panel">
          <h3>Head to head</h3>
          <p className="story-hint">
            Every measure comes from the same saved plan.
          </p>
          <table className="story-table">
            <thead>
              <tr>
                <th>Measure</th>
                {views.map((v) => (
                  <th key={v.s.id} style={{ color: v.color }}>
                    {v.s.title}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {rows.map(([label, fn, fmt, hi]) => {
                const b = hi === null ? null : best(fn, hi);
                return (
                  <tr key={label}>
                    <td>{label}</td>
                    {views.map((v) => {
                      const n = fn(v);
                      return (
                        <td
                          key={v.s.id}
                          className={n !== null && n === b ? "win" : ""}
                        >
                          {n === null ? "Unknown" : fmt(n)}
                        </td>
                      );
                    })}
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
    </Section>
  );
}

/* ---------------- what gets done ---------------- */
function Item({
  i,
  tail,
  ctx,
}: {
  i: StoryInitiative;
  tail: string;
  ctx: StoryCtx;
}) {
  return (
    <li>
      <i style={{ background: team(i.team) }} />
      <span>
        <InitiativeLink id={i.id} scenarioId={ctx.f.s.id}>
          {i.title}
        </InitiativeLink>
        <small>
          {i.state === "blocked" || i.state === "excluded"
            ? i.reason
            : quarterLabel(i.start, ctx.fsm) + " start"}
        </small>
      </span>
      <b>{tail}</b>
    </li>
  );
}
export function Delivery(ctx: StoryCtx) {
  const { views, f } = ctx;
  const list = (states: StoryInitiative["state"][]) =>
    f.s.initiatives
      .filter((i) => states.includes(i.state))
      .sort((a, b) => (a.end ?? "9").localeCompare(b.end ?? "9"));
  const done = list(["done"]),
    after = list(["after"]),
    not = list(["blocked", "excluded"]);
  return (
    <Section
      id="delivery"
      kicker="What gets done"
      title={`${f.t.done} initiatives finish under ${f.s.title}`}
      lede={
        <>
          {f.s.deficiencies.linked ? (
            <>
              They close{" "}
              <b>
                {plural(
                  f.s.deficiencies.closed,
                  "known deficiency",
                  "known deficiencies",
                )}
              </b>{" "}
              of {f.s.deficiencies.total} open.{" "}
            </>
          ) : (
            "No initiative is linked to a deficiency yet, so none can be shown as closed. "
          )}
          {after.length} more are under way when the plan ends and {not.length}{" "}
          are not delivered.
        </>
      }
    >
      <div className="story-grid" style={{ gridTemplateColumns: "1.1fr 1fr" }}>
        <div className="story-panel">
          <h3>Initiatives finished over time</h3>
          <p className="story-hint">
            Running total of finished initiatives in each scenario.
          </p>
          <StepsChart views={views} focus={f.s.id} />
        </div>
        <div className="story-panel">
          <h3>What changes with the scenario</h3>
          <p className="story-hint">
            Initiatives that finish in one scenario but not the other.
          </p>
          {views.length < 2 && (
            <p className="story-empty">Select another scenario to compare.</p>
          )}
          {views
            .filter((v) => v !== f)
            .map((v) => {
              const other = new Map(
                v.s.initiatives.map((i) => [i.id, i.state]),
              );
              const gain = done.filter((i) => other.get(i.id) !== "done");
              const loss = f.s.initiatives.filter(
                (i) => i.state !== "done" && other.get(i.id) === "done",
              );
              return (
                <div
                  key={v.s.id}
                  className="story-diff"
                  style={css({ "--c": v.color })}
                >
                  <h4>Compared with {v.s.title}</h4>
                  {gain.length > 0 && (
                    <p>
                      <b className="up">+{gain.length}</b> finish here, not
                      there: {names(gain, 5)}
                    </p>
                  )}
                  {loss.length > 0 && (
                    <p>
                      <b className="down">−{loss.length}</b> finish there, not
                      here: {names(loss, 5)}
                    </p>
                  )}
                  {!gain.length && !loss.length && (
                    <p>The same initiatives finish in both.</p>
                  )}
                </div>
              );
            })}
        </div>
      </div>
      <div
        className="story-grid"
        style={{ marginTop: 16, gridTemplateColumns: "repeat(3,1fr)" }}
      >
        <div className="story-panel">
          <h3>
            <span className="story-pill p-good">Finished</span> {done.length}
          </h3>
          <ul className="story-ilist">
            {done.map((i) => (
              <Item
                key={i.id}
                i={i}
                ctx={ctx}
                tail={quarterLabel(i.end, ctx.fsm)}
              />
            ))}
          </ul>
        </div>
        <div className="story-panel">
          <h3>
            <span className="story-pill p-warn">Still under way</span>{" "}
            {after.length}
          </h3>
          <ul className="story-ilist">
            {after.map((i) => (
              <Item
                key={i.id}
                i={i}
                ctx={ctx}
                tail={`Ends ${quarterLabel(i.end, ctx.fsm)}`}
              />
            ))}
            {!after.length && (
              <li className="story-empty">Nothing carries past the plan.</li>
            )}
          </ul>
        </div>
        <div className="story-panel">
          <h3>
            <span className="story-pill p-bad">Not delivered</span> {not.length}
          </h3>
          <ul className="story-ilist">
            {not.map((i) => (
              <Item
                key={i.id}
                i={i}
                ctx={ctx}
                tail={i.state === "excluded" ? "Not included" : "Unscheduled"}
              />
            ))}
            {!not.length && (
              <li className="story-empty">Every initiative is delivered.</li>
            )}
          </ul>
        </div>
      </div>
    </Section>
  );
}

/* ---------------- improvements by domain ---------------- */
export function Domains({ views, f }: StoryCtx) {
  const rows = f.s.domains
    .filter((d) =>
      views.some((v) => v.s.domains.find((x) => x.id === d.id)?.initiatives),
    )
    .sort(
      (a, b) => (b.gap ?? 0) - (a.gap ?? 0) || a.name.localeCompare(b.name),
    );
  return (
    <Section
      id="domains"
      kicker="Improvements by domain"
      title="Where the work lands"
      lede={
        <>
          Each bar is one domain&apos;s initiatives. <b>Solid</b> finishes in
          the plan, <b>pale</b> is still under way at the end, <b>hatched</b> is
          not delivered.
        </>
      }
    >
      <div className="story-panel">
        {!rows.length && <LinkNotice what="a domain" />}
        {rows.length > 0 && (
          <div
            className="story-dgrid"
            style={{ gridTemplateColumns: `240px repeat(${views.length},1fr)` }}
          >
            <div className="dh">Domain</div>
            {views.map((v) => (
              <div key={v.s.id} className="dh" style={{ color: v.color }}>
                {v.s.title}
              </div>
            ))}
            {rows.map((d) => (
              <DomainRow key={d.id} id={d.id} views={views} f={f} />
            ))}
          </div>
        )}
      </div>
    </Section>
  );
}
function DomainRow({
  id,
  views,
  f,
}: {
  id: string;
  views: StoryView[];
  f: StoryView;
}) {
  const d = f.s.domains.find((x) => x.id === id)!;
  return (
    <>
      <div className="story-dn">
        <i style={{ background: team(d.team) }} />
        <span>
          {d.code} · {d.name}
          <small>
            {plural(d.deficiencies, "deficiency", "deficiencies")} ·{" "}
            {plural(d.initiatives, "initiative")}
            {d.gap ? ` · gap ${d.gap}` : ""}
          </small>
        </span>
      </div>
      {views.map((v) => {
        const g = v.s.domains.find((x) => x.id === id)!;
        const work = v.s.initiatives.filter((i) => i.domainIds.includes(id));
        return (
          <div key={v.s.id} className={`story-dc ${v === f ? "fx" : ""}`}>
            <div className="story-dbar" style={css({ "--c": v.color })}>
              {work.map((i) => (
                <InitiativeLink
                  key={i.id}
                  id={i.id}
                  scenarioId={v.s.id}
                  className="flex min-w-0 flex-1"
                  aria-label={i.title}
                  title={`${i.title}: ${i.state === "done" ? "finishes" : i.state === "after" ? "under way at plan end" : i.reason}`}
                >
                  <i className={i.state} />
                </InitiativeLink>
              ))}
            </div>
            <span>
              {g.done}/{g.initiatives} finish · closes <b>{g.closed}</b> of{" "}
              {g.deficiencies}
            </span>
          </div>
        );
      })}
    </>
  );
}

/* ---------------- timing by scenario ---------------- */
export function Timing({ views, f, fsm }: StoryCtx) {
  const s = f.s;
  const extra = 0.15;
  const pct = (iso: string) =>
    `${(Math.min(1 + extra, Math.max(0, along(iso, s.start, s.end))) / (1 + extra)) * 100}%`;
  const rows = f.s.initiatives
    .filter((i) =>
      views.some((v) => v.s.initiatives.find((x) => x.id === i.id)?.end),
    )
    .map((i) => {
      const ends = views
        .map((v) => v.s.initiatives.find((x) => x.id === i.id)?.end ?? null)
        .filter((e): e is string => !!e);
      const spread = ends.length
        ? Date.parse(ends.sort().at(-1)!) - Date.parse(ends[0])
        : 0;
      return { i, spread, missing: views.length - ends.length };
    });
  const moved = rows
    .filter((r) => r.spread > 0 || r.missing > 0)
    .sort((a, b) => b.spread - a.spread || b.missing - a.missing);
  const shown = (
    views.length > 1
      ? moved
      : rows.sort((a, b) => (a.i.end ?? "9").localeCompare(b.i.end ?? "9"))
  ).slice(0, 20);
  const same = rows.length - moved.length;
  return (
    <Section
      id="timing"
      kicker="Timing by scenario"
      title="When each initiative finishes"
      lede={
        views.length > 1 ? (
          <>
            Initiatives whose finish date depends on the scenario, most affected
            first. Each dot is a finish date; the longer the line, the more the
            funding choice moves it.
            {same > 0
              ? ` ${plural(same, "other initiative")} finish at the same time in every scenario.`
              : ""}
          </>
        ) : (
          "Finish dates in this scenario. Select more scenarios to see how funding moves them."
        )
      }
    >
      <div className="story-panel">
        <div className="story-trow th">
          <span />
          <div className="tl">
            {s.years.map((y) => (
              <span key={y.label} style={{ left: pct(y.start) }}>
                {y.label}
              </span>
            ))}
            <span style={{ left: pct(s.end) }}>After plan</span>
          </div>
          <span>{s.title}</span>
        </div>
        {shown.map(({ i }) => {
          const ends = views.map((v) => ({
            v,
            item: v.s.initiatives.find((x) => x.id === i.id),
          }));
          const dated = ends
            .filter((e) => e.item?.end)
            .map((e) => e.item!.end!);
          const lo = dated.sort()[0],
            hi = dated.at(-1);
          return (
            <div className="story-trow" key={i.id}>
              <span>
                <i style={{ background: team(i.team) }} />
                <InitiativeLink id={i.id} scenarioId={f.s.id}>
                  {i.title}
                </InitiativeLink>
              </span>
              <div className="tl">
                <div className="after" style={{ left: pct(s.end) }} />
                {lo && hi && lo !== hi && (
                  <div
                    className="rng"
                    style={{
                      left: pct(lo),
                      width: `calc(${pct(hi)} - ${pct(lo)})`,
                    }}
                  />
                )}
                {ends.map(({ v, item }) =>
                  item?.end ? (
                    <InitiativeLink
                      id={i.id}
                      scenarioId={v.s.id}
                      key={v.s.id}
                      aria-label={`${i.title} in ${v.s.title}`}
                      className={`dot ${v === f ? "f" : ""}`}
                      style={css({ left: pct(item.end), "--c": v.color })}
                      title={`${v.s.title}: ${quarterLabel(item.end, fsm)}`}
                    />
                  ) : null,
                )}
              </div>
              <span className="tv">
                {i.state === "excluded" ? (
                  <span className="story-pill p-bad">Not included</span>
                ) : !i.end ? (
                  <span className="story-pill p-bad">Unscheduled</span>
                ) : i.state === "after" ? (
                  <span className="story-pill p-warn">
                    {quarterLabel(i.end, fsm)}
                  </span>
                ) : (
                  quarterLabel(i.end, fsm)
                )}
              </span>
            </div>
          );
        })}
        {!shown.length && (
          <p className="story-empty">
            Every initiative finishes at the same time in each scenario.
          </p>
        )}
        <div className="story-legend" style={{ marginTop: 12 }}>
          {views.map((v) => (
            <span key={v.s.id}>
              <i style={{ background: v.color, borderRadius: "50%" }} />
              {v.s.title}
            </span>
          ))}
        </div>
      </div>
    </Section>
  );
}

/* ---------------- capability gaps (assessed only) ---------------- */
const coverLabel = {
  full: "All planned work finishes",
  part: "Some planned work finishes",
  none: "No planned work finishes",
  "no-work": "No initiatives linked",
};
export function Gaps({ views, f }: StoryCtx) {
  const MAX = 6;
  const x = (v: number) => `${(v / MAX) * 100}%`;
  const rows = f.s.domains
    .filter((d) => d.gap)
    .sort(
      (a, b) => (b.gap ?? 0) - (a.gap ?? 0) || a.name.localeCompare(b.name),
    );
  const assessed = f.s.domains.filter((d) => d.current !== null);
  const targeted = f.s.domains.filter((d) => d.target !== null);
  const avg = (xs: number[]) =>
    xs.length ? (sum(xs) / xs.length).toFixed(1) : "—";
  const cols = `minmax(160px,220px) 1fr ${views.length * 24 + 10}px`;
  const noWork = (v: StoryView) =>
    v.s.domains.filter((d) => d.gap && d.cover === "no-work").length;
  return (
    <Section
      id="maturity"
      kicker="Capability gaps"
      title="The gaps this plan works on"
      lede={
        <>
          Maturity is assessed by hand on the 0–6 scale and no scenario changes
          it. What a scenario changes is whether the work planned for each gap{" "}
          <b>finishes inside the plan</b>. Under {f.s.title},{" "}
          <b>
            {f.t.gapsFull} of {f.t.gaps}
          </b>{" "}
          domain gaps have all their planned work finished.
        </>
      }
    >
      {unlinked(f) && <LinkNotice what="a domain" />}
      <div className="story-grid" style={{ gridTemplateColumns: "1.45fr 1fr" }}>
        <div className="story-panel">
          <h3>Assessed today against target</h3>
          <p className="story-hint">
            Dot is the assessed level, the line marks the target. One mark per
            scenario shows whether its planned work finishes.
          </p>
          <div className="story-ticks" style={{ gridTemplateColumns: cols }}>
            <div />
            <div className="sc">
              {Array.from({ length: MAX + 1 }, (_, n) => (
                <span key={n}>{n}</span>
              ))}
            </div>
            <div style={{ textAlign: "right" }}>Work</div>
          </div>
          {rows.map((d) => (
            <div
              className="story-db"
              key={d.id}
              style={{ gridTemplateColumns: cols }}
            >
              <div className="nm">
                <i style={{ background: team(d.team) }} />
                <span>{d.name}</span>
              </div>
              <div
                className="story-track"
                role="img"
                aria-label={`${d.name}: assessed ${d.current}, target ${d.target}`}
              >
                <div className="ax" />
                <div
                  className="gapbar"
                  style={{
                    left: x(d.current ?? 0),
                    width: `calc(${x(d.target ?? 0)} - ${x(d.current ?? 0)})`,
                  }}
                />
                <div className="tg" style={{ left: x(d.target ?? 0) }} />
                <div className="pt" style={{ left: x(d.current ?? 0) }} />
              </div>
              <div className="story-cov">
                {views.map((v) => {
                  const g = v.s.domains.find((y) => y.id === d.id)!;
                  return (
                    <span
                      key={v.s.id}
                      className={`story-cv ${g.cover}`}
                      style={css({ "--c": v.color })}
                      title={`${v.s.title}: ${coverLabel[g.cover]} (${g.done}/${g.initiatives})`}
                    />
                  );
                })}
              </div>
            </div>
          ))}
          {!rows.length && (
            <p className="story-empty">
              No assessed domain is below its target in this scope.
            </p>
          )}
        </div>
        <div className="story-panel">
          <h3>Gap work by scenario</h3>
          <p className="story-hint">
            Domains below target whose planned work fully, partly or does not
            finish.
          </p>
          {views.map((v) => (
            <div className="story-gbar" key={v.s.id}>
              <div className="gl">
                <b style={{ color: v.color }}>{v.s.title}</b>
                <span>
                  {v.t.gapsFull} fully · {v.t.gapsPart} partly · {noWork(v)} no
                  work linked
                </span>
              </div>
              <div className="story-gb3">
                <i style={{ flex: v.t.gapsFull, background: "var(--good)" }} />
                <i style={{ flex: v.t.gapsPart, background: "var(--warn)" }} />
                <i
                  style={{
                    flex: v.t.gaps - v.t.gapsFull - v.t.gapsPart - noWork(v),
                    background: "var(--bad)",
                  }}
                />
                <i style={{ flex: noWork(v), background: "var(--hl)" }} />
              </div>
            </div>
          ))}
          <div className="story-mrow" style={{ marginTop: 14 }}>
            <span>Domains assessed</span>
            <b>
              {assessed.length} of {f.s.domains.length}
            </b>
          </div>
          <div className="story-mrow">
            <span>Average assessed / target</span>
            <b>
              {avg(assessed.map((d) => d.current!))} /{" "}
              {avg(targeted.map((d) => d.target!))}
            </b>
          </div>
          <div className="story-mrow">
            <span>Domains below target</span>
            <b>{f.t.gaps}</b>
          </div>
        </div>
      </div>
    </Section>
  );
}

/* ---------------- objectives ---------------- */
const objLabel = {
  on: ["On time", "p-good"],
  achieved: ["Achieved", "p-good"],
  late: ["Late", "p-warn"],
  after: ["Beyond plan", "p-bad"],
  open: ["Not scheduled", "p-bad"],
} as const;
export function Objectives({ views, f, fsm }: StoryCtx) {
  const list = [...f.s.objectives].sort((a, b) =>
    (a.date ?? "9").localeCompare(b.date ?? "9"),
  );
  const n = list.length || 1;
  return (
    <Section
      id="objectives"
      kicker="Strategic objectives"
      title="What leadership gets, and when"
      lede={
        <>
          Supporting work for <b>{plural(f.t.onTime, "objective")}</b> finishes
          by its target date under {f.s.title}; {f.t.late} finish late and{" "}
          {f.t.beyond} fall beyond the plan or are not scheduled. Finished
          supporting work is not the same as a confirmed outcome.
        </>
      }
    >
      <div className="story-grid" style={{ gridTemplateColumns: "260px 1fr" }}>
        <div className="story-panel" style={{ textAlign: "center" }}>
          <div style={{ position: "relative", display: "inline-block" }}>
            <Donut
              size={180}
              label="Objectives by delivery outlook"
              parts={[
                [f.t.onTime, "var(--good)"],
                [f.t.late, "var(--warn)"],
                [f.t.beyond, "var(--bad)"],
              ]}
            />
            <div
              style={{
                position: "absolute",
                inset: 0,
                display: "grid",
                placeItems: "center",
              }}
            >
              <div>
                <div
                  style={{
                    fontSize: 36,
                    fontWeight: 750,
                    letterSpacing: "-.03em",
                  }}
                >
                  {Math.round((f.t.onTime / n) * 100)}%
                </div>
                <div className="story-hint" style={{ margin: 0 }}>
                  on time
                </div>
              </div>
            </div>
          </div>
          {views
            .filter((v) => v !== f)
            .map((v) => (
              <div className="story-mrow" key={v.s.id}>
                <span>{v.s.title}</span>
                <b>
                  {Math.round(
                    (v.t.onTime / (v.s.objectives.length || 1)) * 100,
                  )}
                  % on time
                </b>
              </div>
            ))}
        </div>
        <div className="story-panel">
          <div className="story-obj head">
            <span>Objective</span>
            <span>Target</span>
            <span>Supporting work done</span>
            <span>Status</span>
          </div>
          {list.map((o) => (
            <div className="story-obj" key={o.id} title={o.note}>
              <span>{o.title}</span>
              <span>
                {o.target
                  ? quarterLabel(o.target, fsm).split(" ")[0]
                  : "No target"}
              </span>
              <span>
                {o.date ? quarterLabel(o.date, fsm) : "Not scheduled"}
              </span>
              <span>
                <span className={`story-pill ${objLabel[o.state][1]}`}>
                  {objLabel[o.state][0]}
                </span>
              </span>
            </div>
          ))}
          {!list.length && (
            <p className="story-empty">No active objectives in this scope.</p>
          )}
        </div>
      </div>
    </Section>
  );
}

/* ---------------- roadmap ---------------- */
export function Roadmap({ f }: StoryCtx) {
  const s = f.s;
  const pct = (iso: string) =>
    `${Math.min(1, Math.max(0, along(iso, s.start, s.end))) * 100}%`;
  const dated = s.initiatives.filter(
    (i) => i.end && (i.state === "done" || i.state === "after"),
  );
  const lanes = [...new Set(dated.map((i) => i.team))].map((key) => {
    const rows: string[][] = [];
    const items = dated
      .filter((i) => i.team === key)
      .sort((a, b) => (a.start ?? a.end!).localeCompare(b.start ?? b.end!));
    const placed = items.map((i) => {
      const from = i.start ?? i.end!;
      let r = rows.findIndex((row) => row.at(-1)! < from);
      if (r < 0) r = rows.push([]) - 1;
      rows[r].push(i.end!);
      return { i, r };
    });
    return { key, placed, height: rows.length };
  });
  const teamName = (key: string) =>
    f.s.teams.find((t) => t.key === key)?.name ?? key;
  return (
    <Section
      id="roadmap"
      kicker="Delivery roadmap"
      title="How the work is sequenced"
      lede={
        <>
          Scheduled initiatives under {s.title}, grouped and coloured by the
          team that leads them. An arrow means the work continues after{" "}
          {s.years.at(-1)?.label}.
        </>
      }
    >
      <div className="story-panel">
        <div className="story-gantt-head">
          <div />
          <div className="yrs">
            {s.years.map((y) => (
              <span key={y.label} style={{ left: pct(y.start) }}>
                {y.label}
              </span>
            ))}
          </div>
        </div>
        {lanes.map((l) => (
          <div className="story-grow" key={l.key}>
            <div className="lbl">
              <i style={{ background: team(l.key) }} />
              <span>
                <b>{teamName(l.key)}</b>
                <small>{plural(l.placed.length, "initiative")}</small>
              </span>
            </div>
            <div className="story-lane" style={{ height: l.height * 24 + 10 }}>
              {l.placed.map(({ i, r }) => {
                const from = i.start ?? i.end!;
                return (
                  <InitiativeLink
                    id={i.id}
                    scenarioId={f.s.id}
                    key={i.id}
                    className={`story-gb ${i.state === "after" ? "after" : ""}`}
                    style={css({
                      top: `${6 + r * 24}px`,
                      left: pct(from),
                      width: `max(6px, calc(${pct(i.end!)} - ${pct(from)}))`,
                      "--c": team(i.team),
                    })}
                    title={`${i.title}: ${from} to ${i.end}`}
                  >
                    {i.title}
                  </InitiativeLink>
                );
              })}
            </div>
          </div>
        ))}
        {!lanes.length && (
          <p className="story-empty">
            No scheduled initiatives in this scenario.
          </p>
        )}
      </div>
    </Section>
  );
}

/* ---------------- workforce ---------------- */
export function Workforce({ views, f }: StoryCtx) {
  const st = f.s.staffing;
  const proposed = st?.proposed ?? 0;
  const total = st ? st.filled + st.vacant + proposed : 0;
  const cells = Array.from({ length: 100 }, (_, i) => {
    const n = (i / 100) * total;
    return n < (st?.filled ?? 0)
      ? "var(--pri)"
      : n < (st?.filled ?? 0) + (st?.vacant ?? 0)
        ? "var(--warn)"
        : "var(--work-arch)";
  });
  const heat = (v: number | null) =>
    v === null
      ? "var(--hl)"
      : v > 110
        ? "var(--bad)"
        : v > 100
          ? "var(--warn)"
          : v > 85
            ? "var(--pri)"
            : "color-mix(in srgb, var(--pri) 30%, transparent)";
  const over = f.t.overloaded;
  return (
    <Section
      id="workforce"
      kicker="Workforce and capacity"
      title="The people who deliver it"
      lede={
        <>
          {st
            ? `${st.filled} positions are filled and ${st.vacant} vacant inside the planning boundary. `
            : ""}
          {f.s.title}{" "}
          {proposed ? (
            <b>adds {plural(proposed, "proposed position")}</b>
          ) : (
            "adds no positions"
          )}
          .{" "}
          {over.length ? (
            <>
              <b>{over.map((o) => o.name).join(" and ")}</b> run above capacity
              in at least one year.
            </>
          ) : (
            "No team runs above capacity."
          )}
        </>
      }
    >
      <div className="story-panel">
        <h3>Workforce Requirements - proposed positions by team</h3>
        <table className="story-table">
          <thead>
            <tr>
              <th>Team</th>
              <th>Position</th>
              <th>Proposed hiring date</th>
            </tr>
          </thead>
          <tbody>
            {f.s.proposedPositions?.map((p) => (
              <tr key={p.id}>
                <td>{p.team}</td>
                <td>{p.title}</td>
                <td>{p.startDate ?? "Date unconfirmed"}</td>
              </tr>
            ))}
          </tbody>
        </table>
        {!f.s.proposedPositions?.length && (
          <p className="story-hint">
            No proposed positions in the calculated workforce.
          </p>
        )}
        <h3>Workforce capacity and effort</h3>
        <table className="story-table">
          <thead>
            <tr>
              <th>Fiscal year</th>
              <th>Available FTE</th>
              <th>Productive hours</th>
              <th>Operating hours</th>
              <th>Scheduled implementation hours</th>
            </tr>
          </thead>
          <tbody>
            {f.s.workforceYears?.map((y) => (
              <tr key={y.year}>
                <th>FY{y.year}</th>
                <td>{y.fte.toLocaleString()}</td>
                <td>{y.productive.toLocaleString()}</td>
                <td>{y.operational.toLocaleString()}</td>
                <td>{y.allocated.toLocaleString()}</td>
              </tr>
            ))}
          </tbody>
        </table>
        <p className="story-hint">
          Workforce requirements are separate from Strategic Investment.
          Internal effort has no monetary value in the investment totals.
          Utilization below reflects scheduled work; unscheduled demand remains
          a capacity constraint.
        </p>
      </div>
      <div className="story-grid" style={{ gridTemplateColumns: "1fr 1.35fr" }}>
        <div className="story-panel">
          <h3>Positions</h3>
          <p className="story-hint">
            <span className="story-legend">
              <span>
                <i style={{ background: "var(--pri)" }} />
                Filled {st?.filled ?? 0}
              </span>
              <span>
                <i style={{ background: "var(--warn)" }} />
                Vacant {st?.vacant ?? 0}
              </span>
              <span>
                <i style={{ background: "var(--work-arch)" }} />
                Proposed {proposed}
              </span>
            </span>
          </p>
          {total > 0 && (
            <div
              className="story-waffle"
              role="img"
              aria-label={`${st?.filled} filled, ${st?.vacant} vacant, ${proposed} proposed`}
            >
              {cells.map((c, i) => (
                <i key={i} style={{ background: c }} />
              ))}
            </div>
          )}
          <div style={{ marginTop: 14 }}>
            {views.map((v) => (
              <div className="story-mrow" key={v.s.id}>
                <span style={{ color: v.color, fontWeight: 600 }}>
                  {v.s.title}
                </span>
                <b>
                  {v.s.staffing
                    ? `${v.s.staffing.filled + v.s.staffing.vacant + v.s.staffing.proposed} positions (+${v.s.staffing.proposed} proposed)`
                    : "Unknown"}
                </b>
              </div>
            ))}
          </div>
        </div>
        <div className="story-panel">
          <h3>Team load under {f.s.title}</h3>
          <p className="story-hint">
            Recurring work plus scheduled initiative hours, as a share of each
            team&apos;s productive hours. Above 100% means work slips.
          </p>
          <div
            className="story-heat"
            style={{
              gridTemplateColumns: `180px repeat(${f.s.years.length},1fr)`,
            }}
          >
            <div />
            {f.s.years.map((y) => (
              <div className="h" key={y.label}>
                {y.label}
              </div>
            ))}
            {f.s.teams.map((t) => (
              <TeamRow
                key={t.key}
                name={t.name}
                k={t.key}
                load={t.load}
                heat={heat}
              />
            ))}
          </div>
        </div>
      </div>
    </Section>
  );
}
function TeamRow({
  name,
  k,
  load,
  heat,
}: {
  name: string;
  k: string;
  load: (number | null)[];
  heat: (v: number | null) => string;
}) {
  return (
    <>
      <div className="r">
        <i style={{ background: team(k) }} />
        {name}
      </div>
      {load.map((v, i) => (
        <div
          key={i}
          className="c"
          style={{
            background: heat(v),
            color: v !== null && v > 85 ? "#fff" : "var(--fg)",
          }}
        >
          {v === null ? "—" : `${v}%`}
        </div>
      ))}
    </>
  );
}

/* ---------------- investment ---------------- */
export function Invest({ views, f, money }: StoryCtx) {
  const s = f.s;
  const people = Number(
      s.investment?.oneTimeTotal ?? sum(s.years.map((y) => y.oneTime)),
    ),
    other = Number(
      s.investment?.recurringTotal ?? sum(s.years.map((y) => y.recurring)),
    );
  const known = people + other || 1;
  const peak = s.years.reduce(
    (a, y) => ((y.total ?? 0) > (a.total ?? 0) ? y : a),
    s.years[0],
  );
  const missing = sum(s.years.map((y) => y.missing));
  return (
    <Section
      id="invest"
      kicker="Investment profile"
      title="What it costs, and when"
      lede={
        <>
          {s.title} needs <b>{money(s.cost)}</b> across three years. Annual
          investment peaks in <b>{peak?.label}</b>.
          {s.additionalFunding > 0 ? (
            <>
              {" "}
              <b>{money(s.additionalFunding)}</b> is above approved or requested
              budget.
            </>
          ) : (
            ""
          )}
        </>
      }
    >
      <div className="story-grid" style={{ gridTemplateColumns: "1.5fr 1fr" }}>
        <div className="story-panel">
          <h3>Annual Strategic Investment by scenario</h3>
          <p className="story-hint">
            Solid is one-time investment; lighter is recurring investment.
          </p>
          <CostBars views={views} />
        </div>
        <div className="story-panel">
          <h3>Where {s.title}&apos;s money goes</h3>
          <p className="story-hint">
            Known Strategic Investment over the first three fiscal years.
          </p>
          <div style={{ display: "flex", alignItems: "center", gap: 18 }}>
            <Donut
              label="One-time and recurring Strategic Investment"
              parts={[
                [people, "var(--pri)"],
                [other, "var(--work-arch)"],
              ]}
            />
            <div style={{ flex: 1 }}>
              {(
                [
                  ["One-time investment", people, "var(--pri)"],
                  ["Recurring investment", other, "var(--work-arch)"],
                ] as const
              ).map(([n, v, c]) => (
                <div className="story-mrow" key={n}>
                  <span>
                    <i
                      style={{
                        display: "inline-block",
                        width: 9,
                        height: 9,
                        borderRadius: 2,
                        background: c,
                        marginRight: 7,
                      }}
                    />
                    {n}
                  </span>
                  <b>
                    {money(v)}{" "}
                    <span style={{ color: "var(--mfg)", fontWeight: 500 }}>
                      {Math.round((v / known) * 100)}%
                    </span>
                  </b>
                </div>
              ))}
            </div>
          </div>
          <div style={{ marginTop: 14 }}>
            {views
              .filter((v) => v !== f)
              .map((v) => {
                const d = (s.cost ?? 0) - (v.s.cost ?? 0);
                return (
                  <div className="story-mrow" key={v.s.id}>
                    <span>vs {v.s.title}</span>
                    <b style={{ color: d > 0 ? "var(--bad)" : "var(--good)" }}>
                      {d > 0 ? "+" : "−"}
                      {money(Math.abs(d))}
                    </b>
                  </div>
                );
              })}
            {missing > 0 && (
              <div className="story-mrow">
                <span>Cost entries still unknown</span>
                <b>{missing}</b>
              </div>
            )}
          </div>
        </div>
      </div>
    </Section>
  );
}

/* ---------------- what we need ---------------- */
const tone: Record<StoryNeed["kind"], string> = {
  funding: "var(--pri)",
  additional: "var(--bad)",
  people: "var(--work-sw)",
  capacity: "var(--bad)",
  excluded: "var(--warn)",
  blocked: "var(--warn)",
  carry: "var(--work-ops)",
  dates: "var(--warn)",
};
const kindLabel: Record<StoryNeed["kind"], string> = {
  funding: "Funding",
  additional: "Funding",
  people: "People",
  capacity: "Capacity",
  excluded: "Trade-off",
  blocked: "Scheduling",
  carry: "Commitment",
  dates: "Dates",
};
export function Needs(ctx: StoryCtx) {
  const { views, f, money, needsView, setNeedsView, showConf } = ctx;
  const toggle = (
    <div className="story-seg story-nview" role="group" aria-label="Needs view">
      <button
        type="button"
        aria-pressed={needsView === "one"}
        onClick={() => setNeedsView("one")}
      >
        {f.s.title} only
      </button>
      <button
        type="button"
        aria-pressed={needsView === "all"}
        disabled={views.length < 2}
        onClick={() => setNeedsView("all")}
      >
        Side by side
      </button>
    </div>
  );
  if (needsView === "all" && views.length > 1)
    return <NeedsTable {...ctx} toggle={toggle} />;
  const needs = storyNeeds(f.s, money);
  const t = f.t;
  const unassessed = f.s.domains.filter((d) => d.current === null).length;
  const missing = sum(f.s.years.map((y) => y.missing));
  const risks: [string, string][] = [
    ...t.overloaded
      .slice(0, 2)
      .map((o): [string, string] => [
        "var(--bad)",
        `${o.name} runs at ${o.peak}% in ${f.s.years[o.year]?.label}; work slips unless capacity is added.`,
      ]),
    ...(t.blocked
      ? [
          [
            "var(--warn)",
            `${plural(t.blocked, "initiative")} cannot be scheduled: ${f.s.initiatives.find((i) => i.state === "blocked")?.reason ?? ""}`,
          ] as [string, string],
        ]
      : []),
    ...(f.s.additionalFunding > 0
      ? [
          [
            "var(--bad)",
            `${money(f.s.additionalFunding)} of planned spending is above approved or requested budget.`,
          ] as [string, string],
        ]
      : []),
    ...(t.excluded
      ? [
          [
            "var(--warn)",
            `${plural(t.excluded, "initiative")} left out${f.s.deficiencies.linked ? "; their deficiencies stay open" : ""}.`,
          ] as [string, string],
        ]
      : []),
  ];
  return (
    <Section
      id="decisions"
      kicker="What we need"
      head={toggle}
      title={`What ${f.s.title} needs to succeed`}
      lede={
        <>
          {plural(needs.length, "thing")} must be agreed for this scenario to
          finish <b>{plural(t.done, "initiative")}</b>
          {f.s.deficiencies.closed ? (
            <>
              {" "}
              and close{" "}
              <b>
                {plural(f.s.deficiencies.closed, "deficiency", "deficiencies")}
              </b>
            </>
          ) : null}
          . They change with the scenario you choose.
        </>
      }
    >
      <div className="story-needsum">
        {(
          [
            [
              "Funding",
              money(f.s.cost),
              `over ${plural(f.s.years.length, "year")}`,
            ],
            ["People", `+${f.s.staffing?.proposed ?? 0}`, "proposed positions"],
            [
              "Teams over capacity",
              String(t.overloaded.length),
              t.overloaded.map((o) => o.name).join(", ") || "none",
            ],
            [
              "Trade-offs",
              String(t.excluded + t.blocked + t.late + t.beyond),
              "not delivered or later",
            ],
          ] as const
        ).map(([l, v, sm]) => (
          <div key={l}>
            <span>{l}</span>
            <b>{v}</b>
            <small>{sm}</small>
          </div>
        ))}
      </div>
      <div className="story-grid" style={{ gridTemplateColumns: "1.4fr 1fr" }}>
        <div>
          {needs.map((n, i) => (
            <div
              className="story-dec"
              key={`${n.kind}-${i}`}
              style={css({ "--t": tone[n.kind] })}
            >
              <div className="n">{i + 1}</div>
              <div>
                <div className="tag">
                  <span>{kindLabel[n.kind]}</span>
                  <em>{n.when}</em>
                </div>
                <Ed k={`decisions:${n.kind}:${i}:t`} as="h4">
                  {n.title}
                </Ed>
                <Ed k={`decisions:${n.kind}:${i}:d`}>{n.detail}</Ed>
              </div>
              <div className="amt">
                {n.amount}
                <small>{n.unit}</small>
              </div>
            </div>
          ))}
        </div>
        <div className="story-panel">
          <h3>Top risks</h3>
          <p className="story-hint">For {f.s.title}, from the saved plan.</p>
          {risks.map(([c, text], i) => (
            <div className="story-risk" key={i}>
              <span className="sev" style={{ background: c }} />
              <span>{text}</span>
            </div>
          ))}
          {!risks.length && (
            <p className="story-empty">
              No capacity, scheduling or funding risks recorded.
            </p>
          )}
          {showConf && (
            <div style={{ marginTop: 16 }}>
              <h3>Data gaps</h3>
              <p className="story-hint">
                Missing information that could move these numbers.
              </p>
              <div className="story-mrow">
                <span>Cost entries unknown</span>
                <b>{missing}</b>
              </div>
              <div className="story-mrow">
                <span>Initiatives that cannot be scheduled</span>
                <b>{t.blocked}</b>
              </div>
              <div className="story-mrow">
                <span>Domains not assessed</span>
                <b>{unassessed}</b>
              </div>
            </div>
          )}
        </div>
      </div>
    </Section>
  );
}
function NeedsTable({
  views,
  f,
  money,
  toggle,
}: StoryCtx & { toggle: ReactNode }) {
  type Cell = [string, string, number];
  const rows: [string, (v: StoryView) => Cell, boolean][] = [
    [
      "You get",
      (v) => [
        `${v.t.done}`,
        `initiatives · ${v.s.deficiencies.closed} deficiencies closed`,
        0,
      ],
      false,
    ],
    [
      `Funding in ${f.s.years[0]?.label ?? "year one"}`,
      (v) => [
        money(v.s.years[0]?.total ?? null),
        `${money(v.s.cost)} over the plan`,
        0,
      ],
      false,
    ],
    [
      "Funding above budget",
      (v) => [
        money(v.s.additionalFunding),
        v.s.additionalFunding ? "needs approval" : "within budget",
        v.s.additionalFunding,
      ],
      true,
    ],
    [
      "People",
      (v) => [
        `+${v.s.staffing?.proposed ?? 0}`,
        `proposed positions · ${v.s.staffing?.vacant ?? 0} vacancies`,
        0,
      ],
      false,
    ],
    [
      "Teams to relieve",
      (v) => [
        `${v.t.overloaded.length}`,
        v.t.overloaded.map((o) => `${o.name} ${o.peak}%`).join(", ") ||
          "none over capacity",
        v.t.overloaded.length,
      ],
      true,
    ],
    [
      "Initiatives left out",
      (v) => [
        `${v.t.excluded}`,
        names(v.s.initiatives.filter((i) => i.state === "excluded")) ||
          "everything is included",
        v.t.excluded,
      ],
      true,
    ],
    [
      "Cannot be scheduled",
      (v) => [
        `${v.t.blocked}`,
        names(v.s.initiatives.filter((i) => i.state === "blocked")) ||
          "everything is scheduled",
        v.t.blocked,
      ],
      true,
    ],
    [
      `Work past ${f.s.years.at(-1)?.label ?? "the plan"}`,
      (v) => [
        `${v.t.after}`,
        names(v.s.initiatives.filter((i) => i.state === "after")) ||
          "all work finishes in the plan",
        v.t.after,
      ],
      true,
    ],
    [
      "Objectives needing new dates",
      (v) => [
        `${v.t.late + v.t.beyond}`,
        v.t.late + v.t.beyond
          ? `${v.t.beyond} beyond the plan or unscheduled`
          : "all on time",
        v.t.late + v.t.beyond,
      ],
      true,
    ],
  ];
  return (
    <Section
      id="decisions"
      kicker="What we need"
      head={toggle}
      title="What each scenario needs"
      lede={
        <>
          The same needs, side by side for every scenario you selected.{" "}
          <b>Red counts</b> are things leadership has to accept; <b>green</b>{" "}
          means nothing is needed.
        </>
      }
    >
      <div className="story-panel">
        <table className="story-ntable">
          <thead>
            <tr>
              <th />
              {views.map((v) => (
                <th
                  key={v.s.id}
                  className={v === f ? "fx" : ""}
                  style={css({ "--c": v.color })}
                >
                  <i />
                  {v.s.title}
                  {v === f && <span style={{ color: "#e8a317" }}> ★</span>}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map(([label, fn, counted], ri) => (
              <tr key={label}>
                <th scope="row">{label}</th>
                {views.map((v) => {
                  const [big, small, n] = fn(v);
                  return (
                    <td key={v.s.id} className={v === f ? "fx" : ""}>
                      <b
                        className={
                          ri === 0 ? "get" : counted ? (n ? "bad" : "good") : ""
                        }
                      >
                        {big}
                      </b>
                      <small>{small}</small>
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </Section>
  );
}

/* ---------------- basis ---------------- */
export function Basis({ views }: StoryCtx) {
  return (
    <Section
      id="basis"
      kicker="Basis and assumptions"
      title="How these numbers were built"
    >
      <div
        className="story-grid story-foot"
        style={{ gridTemplateColumns: "repeat(3,1fr)" }}
      >
        <Ed k="basis:maturity" as="div">
          <b>Maturity.</b> Assessed levels are entered by hand on the 0–6 scale;
          no scenario or initiative changes them. Targets are leadership
          judgments. A gap counts as fully worked when every initiative linked
          to the domain finishes inside the plan.
        </Ed>
        <Ed k="basis:cost" as="div">
          <b>Strategic Investment and timing.</b> New purchased technology,
          services and other expenditure exclude all employee costs, internal
          effort, existing renewals and baseline operations. Investment comes
          from each scenario&apos;s reconciled ledger: approved, then submitted,
          then source estimates; unknown entries are counted, not guessed.
          Finish dates come from the scenario&apos;s capacity- and
          funding-constrained schedule.
        </Ed>
        <Ed k="basis:scenarios" as="div">
          <b>Scenarios.</b> {views.map((v) => v.s.title).join(", ")}. All share
          the same objectives, deficiencies and initiative list; they differ in
          what is included, staffing and timing. Scenario assumptions are not
          organizational approval.
        </Ed>
      </div>
    </Section>
  );
}
