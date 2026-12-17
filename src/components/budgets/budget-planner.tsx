"use client";
import { useEffect, useRef, useState } from "react";
import { useSearchParams } from "next/navigation";
import { useMethods } from "@/components/planning/method-provider";
import { fiscalCalendarYear, fiscalYearOf } from "@/lib/domain/improvements";
import {
  currentPlan,
  planYear,
  sortedPlans,
  type Section,
} from "@/lib/domain/budget-planner";
import {
  entryWorksheets,
  type BudgetPlan,
  type BudgetsData,
} from "@/lib/domain/budgets";
import {
  dollars,
  Overview,
  SectionSheet,
  sumCents,
  tone,
} from "./budget-sheet";
import { StaffingList } from "./budget-staffing";
import { BudgetSpending } from "./budget-spending";
import type { SpendingData } from "@/lib/domain/budget-spending";
import { useBudgetStore } from "./budget-store";

const tabs = ["Overview", ...entryWorksheets] as const;
type Tab = (typeof tabs)[number];
const short = (cents: number, currency: string) =>
  new Intl.NumberFormat("en-US", {
    style: "currency",
    currency,
    notation: "compact",
    minimumFractionDigits: 0,
    maximumFractionDigits: cents >= 1e8 ? 2 : 0,
  }).format(cents / 100);
const plural = (n: number, one: string, many = `${one}s`) =>
  `${n} ${n === 1 ? one : many}`;

export function BudgetPlanner({
  initial,
  canEdit,
  source,
  suggestions,
  spending,
}: {
  initial: BudgetsData;
  canEdit: boolean;
  /** Query for the export of a saved snapshot, when one is being viewed. */
  source: string;
  suggestions: { departments: string[]; grades: string[] };
  /** Live spending; absent when a saved snapshot is shown, since spending is not frozen with it. */
  spending: SpendingData | null;
}) {
  const params = useSearchParams();
  const { store, data, pending, touched, error } = useBudgetStore(initial);
  const plans = sortedPlans(data);
  const fiscalStartMonth = useMethods().values.fiscalStartMonth;
  // Local calendar date, so the fiscal year turns over at the user's midnight.
  const today = new Date().toLocaleDateString("en-CA");
  const [planId, setPlanId] = useState(
    plans.find((p) => p.id === params.get("fy"))?.id ??
      currentPlan(plans, today)?.id,
  );
  const views = spending
    ? (["budget", "spending", "positions"] as const)
    : (["budget", "positions"] as const);
  const [view, setView] = useState<"budget" | "spending" | "positions">(
    views.find((v) => v === params.get("view")) ?? "budget",
  );
  const [tab, setTab] = useState<Tab>(
    tabs.find((t) => t === params.get("worksheet")) ?? "Overview",
  );
  const [spent, setSpent] = useState(spending);
  const [planning, setPlanning] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [notice, setNotice] = useState<{
    message: string;
    undo?: () => void;
  } | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  function toast(message: string, undo?: () => void) {
    clearTimeout(timer.current);
    setNotice({ message, undo });
    timer.current = setTimeout(() => setNotice(null), 7000);
  }
  useEffect(() => {
    const warn = (e: BeforeUnloadEvent) => {
      if (store.unsaved()) e.preventDefault();
    };
    addEventListener("beforeunload", warn);
    return () => removeEventListener("beforeunload", warn);
  }, [store]);
  // Keep the address shareable without reloading the page.
  function go(next: { plan?: string; view?: typeof view; tab?: Tab }) {
    const query = new URLSearchParams(window.location.search);
    if (next.plan) {
      setPlanId(next.plan);
      query.set("fy", next.plan);
    }
    if (next.view) {
      setView(next.view);
      query.set("view", next.view);
    }
    if (next.tab) {
      setTab(next.tab);
      query.set("worksheet", next.tab);
    }
    window.history.replaceState(null, "", `?${query}`);
  }
  const plan = plans.find((p) => p.id === planId) ?? currentPlan(plans, today);
  const prior = plan && plans.find((p) => planYear(p) === planYear(plan) - 1);
  const linesOf = (p?: BudgetPlan) =>
    data.lines.filter((l) => l.planId === p?.id);
  const staffing = (p: BudgetPlan) =>
    [...(data.positions ?? []), ...(data.reclasses ?? [])].filter(
      (r) => r.planId === p.id,
    ).length;
  const last = plans.at(-1);
  const thisYear = fiscalYearOf(today, fiscalStartMonth);
  const nextLabel = last
    ? last.label.replace(/\d+/, (y) => String(Number(y) + 1))
    : `FY${thisYear}`;

  const top = (
    <div className="top">
      <h1>Annual Budget</h1>
      <div className="seg" role="group" aria-label="View">
        {views.map((v) => (
          <button
            key={v}
            type="button"
            aria-pressed={view === v}
            onClick={() => go({ view: v })}
          >
            {v[0].toUpperCase() + v.slice(1)}
          </button>
        ))}
      </div>
      <span className="saved" role="status">
        {error ? "" : pending ? "Saving…" : touched ? "Saved" : ""}
      </span>
      <span className="sp" />
      {plan && (
        <a
          className="btn"
          href={`/api/budgets/export?plan=${encodeURIComponent(plan.id)}${source}`}
        >
          Export to Excel
        </a>
      )}
      {plan && canEdit && (
        <button
          type="button"
          className="btn danger"
          onClick={() => setDeleting(true)}
        >
          Delete {plan.label}
        </button>
      )}
    </div>
  );
  const removal = deleting && plan && (
    <DeleteDialog
      label={plan.label}
      parts={(
        [
          [linesOf(plan).length, "budget item"],
          [store.rows("position", plan.id).length, "new position"],
          [store.rows("reclass", plan.id).length, "reclass", "reclasses"],
          [
            (spent?.spends ?? []).filter((s) => s.planId === plan.id).length,
            "logged expenditure",
          ],
          [
            (spent?.transfers ?? []).filter((t) => t.planId === plan.id).length,
            "fund move",
          ],
          [
            (data.releases ?? []).filter((r) => r.planId === plan.id).length,
            "submitted copy",
            "submitted copies",
          ],
        ] as [number, string, string?][]
      )
        .filter(([n]) => n > 0)
        .map(([n, one, many]) => plural(n, one, many))}
      onClose={() => setDeleting(false)}
      onDelete={() => {
        setDeleting(false);
        const label = plan.label;
        const next = plans.filter((p) => p.id !== plan.id);
        store.deletePlan(plan.id, () => {
          const to = currentPlan(next, today);
          if (to) go({ plan: to.id });
          toast(`${label} deleted`);
        });
      }}
    />
  );
  const dialog = planning && (
    <PlanDialog
      last={last}
      count={linesOf(last).length}
      label={nextLabel}
      onClose={() => setPlanning(false)}
      onCreate={(percent) => {
        setPlanning(false);
        store.createPlan(
          last
            ? planYear(last) + 1
            : fiscalCalendarYear(thisYear, fiscalStartMonth),
          last && percent !== null ? { copyFrom: last.id, percent } : null,
          (id) => go({ plan: id }),
        );
      }}
    />
  );
  const failure = error && (
    <div className="fail" role="alert">
      <span>A change wasn’t saved: {error}</span>
      <button type="button" className="btn" onClick={store.retry}>
        Try again
      </button>
      <button
        type="button"
        className="btn"
        onClick={() => window.location.reload()}
      >
        Reload
      </button>
    </div>
  );
  if (!plan)
    return (
      <div className="ab">
        {top}
        <p className="text-meta text-muted-foreground">
          Annual Budget totals include operational requests and approvals.
          Strategic Investment in Planning &amp; Funding and Reports covers new
          purchased expenditure only, with annual and three-year totals;
          employee costs, internal effort, baseline operations and existing
          renewals are excluded. Position requests remain separate workforce
          requirements.
        </p>
        {failure}
        <section className="card empty">
          <h2>No budgets yet</h2>
          <p>Start a year, then type or paste in what you plan to buy.</p>
          {canEdit && (
            <button
              type="button"
              className="btn p"
              onClick={() => setPlanning(true)}
            >
              Start your first budget
            </button>
          )}
        </section>
        {dialog}
      </div>
    );

  if (view === "spending" && spending)
    return (
      <div className="ab">
        {top}
        <p className="text-meta text-muted-foreground">
          Annual Budget totals include operational requests and approvals.
          Strategic Investment in Planning &amp; Funding and Reports covers new
          purchased expenditure only, with annual and three-year totals;
          employee costs, internal effort, baseline operations and existing
          renewals are excluded. Position requests remain separate workforce
          requirements.
        </p>
        {failure}
        <BudgetSpending
          plan={plan}
          plans={plans}
          onPlan={(id) => go({ plan: id })}
          lines={data.lines}
          accounts={data.accounts}
          data={spent ?? spending}
          setData={setSpent}
          canEdit={canEdit}
          today={today}
          toast={toast}
        />
        {dialog}
        {removal}
        {notice && (
          <div className="toast" role="status">
            <span>{notice.message}</span>
            {notice.undo && (
              <button
                type="button"
                onClick={() => {
                  notice.undo!();
                  setNotice(null);
                }}
              >
                Undo
              </button>
            )}
          </div>
        )}
      </div>
    );
  const lines = linesOf(plan),
    previous = linesOf(prior);
  const now = sumCents(lines),
    was = sumCents(previous),
    change = now - was;
  const budget = view === "budget";
  const shown = plans.slice(-5);
  if (!shown.includes(plan)) shown.unshift(plan);
  const value = (p: BudgetPlan) =>
    budget ? sumCents(linesOf(p)) : staffing(p);
  const most = Math.max(1, ...shown.map(value));
  const positions = store.rows("position", plan.id),
    reclasses = store.rows("reclass", plan.id);
  return (
    <div className="ab">
      {top}
      <p className="text-meta text-muted-foreground">
        Annual Budget totals include operational requests and approvals.
        Strategic Investment in Planning &amp; Funding and Reports covers new
        purchased expenditure only, with annual and three-year totals; employee
        costs, internal effort, baseline operations and existing renewals are
        excluded. Position requests remain separate workforce requirements.
      </p>
      {failure}
      <section className="card hero" aria-label="Budget years">
        <div className="hl">
          <p>
            {plan.label} {budget ? "budget" : "staffing requests"}
          </p>
          <div className="big">
            {budget
              ? dollars(now, plan.currency)
              : positions.length + reclasses.length}
          </div>
          <p>
            {!budget ? (
              `${plural(positions.length, "new position")} and ${plural(reclasses.length, "reclass", "reclasses")}`
            ) : !prior ? (
              "No earlier year to compare"
            ) : !change ? (
              `Same as ${prior.label}`
            ) : (
              <>
                <b className={tone(change)}>
                  {dollars(Math.abs(change), plan.currency)}{" "}
                  {change > 0 ? "more" : "less"}
                </b>{" "}
                than {prior.label}
                {was
                  ? ` (${change > 0 ? "+" : "−"}${Math.abs((change / was) * 100).toFixed(1)}%)`
                  : ""}
              </>
            )}
          </p>
        </div>
        <div className="years" role="group" aria-label="Budget year">
          {shown.map((p) => (
            <button
              key={p.id}
              type="button"
              className="yr"
              aria-pressed={p.id === plan.id}
              onClick={() => go({ plan: p.id })}
            >
              <small>{budget ? short(value(p), p.currency) : value(p)}</small>
              <i style={{ height: Math.max(4, (value(p) / most) * 92) }} />
              <b>{p.label}</b>
            </button>
          ))}
          {canEdit && (
            <button
              type="button"
              className="yr add"
              onClick={() => setPlanning(true)}
            >
              <i />
              <b>Plan {nextLabel}</b>
            </button>
          )}
        </div>
      </section>
      {budget ? (
        <>
          <section className="card sheet">
            <div className="tabs" role="tablist" aria-label="Budget sections">
              {tabs.map((t, i) => (
                <button
                  key={t}
                  type="button"
                  role="tab"
                  id={`budget-tab-${i}`}
                  aria-selected={t === tab}
                  aria-controls="budget-panel"
                  tabIndex={t === tab ? 0 : -1}
                  onClick={() => go({ tab: t })}
                  onKeyDown={(e) => {
                    const step =
                      e.key === "ArrowRight"
                        ? 1
                        : e.key === "ArrowLeft"
                          ? -1
                          : 0;
                    if (!step) return;
                    const to = (i + step + tabs.length) % tabs.length;
                    go({ tab: tabs[to] });
                    document.getElementById(`budget-tab-${to}`)?.focus();
                  }}
                >
                  {t}
                </button>
              ))}
            </div>
            <div
              id="budget-panel"
              role="tabpanel"
              aria-labelledby={`budget-tab-${tabs.indexOf(tab)}`}
            >
              {tab === "Overview" ? (
                <Overview
                  plan={plan}
                  prior={prior}
                  accounts={data.accounts}
                  lines={lines}
                  previous={previous}
                  onOpen={(section: Section) => go({ tab: section })}
                />
              ) : (
                <SectionSheet
                  key={`${plan.id}:${tab}`}
                  section={tab}
                  plan={plan}
                  accounts={data.accounts}
                  lines={lines}
                  previous={previous}
                  canEdit={canEdit}
                  store={store}
                  toast={toast}
                />
              )}
            </div>
          </section>
          <p className="tip">
            {tab === "Overview"
              ? "Select an account to see its items."
              : canEdit
                ? "Drag a column edge to resize it; double-click to reset. Amounts accept math, such as 12*450 or 1.2k. Paste rows from Excel into the last line."
                : "Drag a column edge to resize it; double-click to reset."}
          </p>
        </>
      ) : (
        <>
          <datalist id="budget-departments">
            {[
              ...new Set([
                ...suggestions.departments,
                ...(data.positions ?? []).map((p) => p.department),
              ]),
            ]
              .filter(Boolean)
              .map((d) => (
                <option key={d} value={d} />
              ))}
          </datalist>
          <datalist id="budget-grades">
            {suggestions.grades.map((g) => (
              <option key={g} value={g} />
            ))}
          </datalist>
          {(["position", "reclass"] as const).map((kind) => (
            <StaffingList
              key={`${kind}:${plan.id}`}
              kind={kind}
              plan={plan}
              plans={plans}
              rows={kind === "position" ? positions : reclasses}
              canEdit={canEdit}
              store={store}
              toast={toast}
            />
          ))}
          {canEdit && (
            <p className="tip">
              Drag a priority number to reorder. Paste rows from Excel into the
              last line.
            </p>
          )}
        </>
      )}
      {dialog}
      {removal}
      {notice && (
        <div className="toast" role="status">
          <span>{notice.message}</span>
          {notice.undo && (
            <button
              type="button"
              onClick={() => {
                notice.undo!();
                setNotice(null);
              }}
            >
              Undo
            </button>
          )}
        </div>
      )}
    </div>
  );
}

function DeleteDialog({
  label,
  parts,
  onClose,
  onDelete,
}: {
  label: string;
  parts: string[];
  onClose: () => void;
  onDelete: () => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => dialog.current?.showModal(), []);
  return (
    <dialog ref={dialog} onClose={onClose} aria-labelledby="delete-title">
      <form
        onSubmit={(e) => {
          e.preventDefault();
          onDelete();
        }}
      >
        <h2 id="delete-title">Delete {label}?</h2>
        <p>
          {parts.length
            ? `This removes the whole year: ${parts.join(", ")}.`
            : "This year has nothing in it yet."}{" "}
          It can’t be undone here.
        </p>
        <div className="row">
          <button type="button" className="btn" autoFocus onClick={onClose}>
            Cancel
          </button>
          <button type="submit" className="btn danger p">
            Delete {label}
          </button>
        </div>
      </form>
    </dialog>
  );
}

function PlanDialog({
  last,
  count,
  label,
  onClose,
  onCreate,
}: {
  last?: BudgetPlan;
  count: number;
  label: string;
  onClose: () => void;
  /** Percent to raise copied costs, or null to start blank. */
  onCreate: (percent: number | null) => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [copy, setCopy] = useState(count > 0);
  const [percent, setPercent] = useState("0");
  useEffect(() => dialog.current?.showModal(), []);
  return (
    <dialog ref={dialog} onClose={onClose} aria-labelledby="plan-title">
      <form
        onSubmit={(e) => {
          e.preventDefault();
          onCreate(copy ? Number(percent) || 0 : null);
        }}
      >
        <h2 id="plan-title">Plan {label}</h2>
        <p>Positions and reclasses start empty.</p>
        {last && count > 0 && (
          <label className="opt">
            <input
              type="radio"
              name="start"
              checked={copy}
              onChange={() => setCopy(true)}
            />
            <span>
              Start from {last.label}
              <small>
                Copies {plural(count, "budget item")}, so you only edit what
                changes.
              </small>
            </span>
          </label>
        )}
        <label className="opt">
          <input
            type="radio"
            name="start"
            checked={!copy}
            onChange={() => setCopy(false)}
          />
          <span>
            Start blank<small>Add each item yourself.</small>
          </span>
        </label>
        {copy && (
          <label className="pct">
            Raise copied costs by{" "}
            <input
              type="number"
              min={-90}
              max={500}
              step="any"
              value={percent}
              onChange={(e) => setPercent(e.target.value)}
            />{" "}
            %
          </label>
        )}
        <div className="row">
          <button type="button" className="btn" onClick={onClose}>
            Cancel
          </button>
          <button type="submit" className="btn p">
            Create {label}
          </button>
        </div>
      </form>
    </dialog>
  );
}
