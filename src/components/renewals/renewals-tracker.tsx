"use client";

import { Fragment, useCallback, useEffect, useRef, useState } from "react";
import { useSearchParams } from "next/navigation";
import { useMethods } from "@/components/planning/method-provider";
import { fiscalYearOf } from "@/lib/domain/improvements";
import {
  renewalAmount,
  type Obligation,
  type RenewalCycle,
  type RenewalsData,
} from "@/lib/domain/renewals";
import {
  amountPatch,
  isRenewalComplete,
  stopsRenewals,
  assignedRenewalYear,
  datePatch,
  daysUntil,
  doneStage,
  enteredAmount,
  isAdjustment,
  newRenewal,
  nextRenewal,
  readMoney,
  renewalProgress,
  renewalPeriodPatch,
  renewalStage,
  renewalStages,
  renewalValues,
  statusLabel,
  type RenewalEntry,
  type RenewalStatus,
  type RenewalValues,
} from "@/lib/domain/renewal-tracker";
import { RenewalAddForm } from "./renewal-add-form";
import {
  EditableCell,
  NoticeBar,
  StatusOptions,
  usd,
  usdExact,
  type Notice,
} from "./renewal-parts";

const months = "Jan Feb Mar Apr May Jun Jul Aug Sep Oct Nov Dec".split(" ");
const groupings = ["Timing", "Month", "Status"] as const;
const views = ["Track", "Spreadsheet"] as const;
const stageColor = (stage: number) => `var(--s${stage})`;
const compact = (n: number) =>
  n >= 1e6
    ? `$${(n / 1e6).toFixed(2)}M`
    : n >= 1e3
      ? `$${Math.round(n / 1e3)}K`
      : usd(n);
const longDate = (d: string) =>
  `${months[+d.slice(5, 7) - 1]} ${+d.slice(8)}, ${d.slice(0, 4)}`;
/** Renewals group by fiscal year, named by the year it ends (Oct 2026 is FY2027). */
const fiscalLabel = (date: string, fiscalStartMonth: number) =>
  `FY${fiscalYearOf(date, fiscalStartMonth)}`;
const followingLabel = (c: RenewalCycle, fiscalStartMonth: number) =>
  `FY${fiscalYearOf(c.renewalDate, fiscalStartMonth) + 1}`;
const monthOf = (c: RenewalCycle) => +c.renewalDate.slice(5, 7) - 1;

async function call(method: string, body: unknown) {
  const response = await fetch("/api/renewals", {
    method,
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
    // Leaving the page must not drop the last edit.
    keepalive: true,
  });
  const result = await response.json().catch(() => null);
  if (!response.ok)
    throw new Error(result?.error?.message ?? "The change could not be saved");
  return result.data as { id: string; revision: string };
}

function Choice<T extends string>({
  label,
  value,
  options,
  onChange,
}: {
  label: string;
  value: T;
  options: readonly T[];
  onChange: (value: T) => void;
}) {
  return (
    <div className="seg" role="group" aria-label={label}>
      {options.map((o) => (
        <button
          key={o}
          type="button"
          aria-pressed={o === value}
          onClick={() => onChange(o)}
        >
          {o}
        </button>
      ))}
    </div>
  );
}

export function RenewalsTracker({
  initial,
  canEdit,
}: {
  initial: RenewalsData;
  canEdit: boolean;
}) {
  const fiscalStartMonth = useMethods().values.fiscalStartMonth;
  const fy = (date: string) => fiscalLabel(date, fiscalStartMonth);
  const yearOf = assignedRenewalYear;
  const linked = useSearchParams().get("renewal");
  const [data, setData] = useState(initial);
  const { asOf } = data;
  const contracts = data.cycles.filter((c) => !isAdjustment(c));
  const hasNext = new Set(data.cycles.map((c) => c.priorCycleId));
  const [year, setYear] = useState(() => {
    const target = initial.cycles.find((c) => c.id === linked);
    // A linked renewal opens its own year; otherwise the current fiscal year.
    return target ? yearOf(target) : fy(initial.asOf);
  });
  const [stage, setStage] = useState<number | null>(null);
  const [month, setMonth] = useState<number | null>(null);
  const [query, setQuery] = useState("");
  const [grouping, setGrouping] =
    useState<(typeof groupings)[number]>("Timing");
  const [view, setView] = useState<(typeof views)[number]>("Spreadsheet");
  const [adding, setAdding] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [adjusting, setAdjusting] = useState(false);
  const [fresh, setFresh] = useState<string | null>(linked);
  const [notice, setNotice] = useState<Notice | null>(null);
  const clearNotice = useCallback(() => setNotice(null), []);

  // Saves run one at a time against the newest row, so quick edits never collide.
  const latest = useRef(data);
  const queue = useRef<Promise<unknown>>(Promise.resolve());
  const enqueue = <T,>(job: () => Promise<T>) => {
    const run = queue.current.then(job, job);
    queue.current = run.catch(() => undefined);
    return run;
  };
  const apply = (change: (d: RenewalsData) => RenewalsData) => {
    latest.current = change(latest.current);
    setData(latest.current);
  };
  const replaceCycle = (id: string, patch: Partial<RenewalCycle>) =>
    apply((d) => ({
      ...d,
      cycles: d.cycles.map((c) => (c.id === id ? { ...c, ...patch } : c)),
    }));
  const obligationOf = (c: Pick<RenewalCycle, "obligationId">) =>
    latest.current.obligations.find((o) => o.id === c.obligationId)!;
  const identity = ({ technologyId, coverage, currency }: Obligation) => ({
    technologyId,
    coverage,
    currency,
  });
  async function reload() {
    try {
      const response = await fetch("/api/renewals");
      if (!response.ok) return;
      const { data: next } = (await response.json()) as { data: RenewalsData };
      apply(() => next);
    } catch {
      // The failed save is already reported; what was typed stays on screen.
    }
  }
  async function failed(error: unknown) {
    setNotice({ text: `Not saved: ${(error as Error).message}`, error: true });
    await reload();
  }

  function save(id: string, patch: Partial<RenewalValues>) {
    replaceCycle(id, patch);
    void enqueue(async () => {
      // A reload after an earlier save may have dropped this edit; put it back.
      replaceCycle(id, patch);
      const c = latest.current.cycles.find((x) => x.id === id);
      if (!c) return;
      try {
        const saved = await call("POST", {
          id,
          revision: c.revision,
          obligationId: c.obligationId,
          priorCycleId: c.priorCycleId,
          obligation: identity(obligationOf(c)),
          values: renewalValues(c),
        });
        replaceCycle(id, { revision: saved.revision });
        if (
          patch.renewalStatus &&
          (isRenewalComplete(patch.renewalStatus) ||
            stopsRenewals(patch.renewalStatus))
        ) {
          await reload();
          setNotice({
            text: isRenewalComplete(patch.renewalStatus)
              ? `${c.vendor || c.productOrService} completed. History retained; the next payment is ready in ${followingLabel(c, fiscalStartMonth)}.`
              : patch.renewalStatus === "RETIRED"
                ? `${c.vendor || c.productOrService} retired. History retained; no further renewals will be generated.`
                : `${c.vendor || c.productOrService} marked not renewing. You can still change the decision.`,
          });
        }
      } catch (error) {
        await failed(error);
      }
    });
  }
  /** Adds a renewal, or puts one back; resolves to the problem when it cannot. */
  function create(
    values: RenewalValues,
    from?: { obligation: Obligation; priorCycleId: string | null },
  ) {
    return enqueue(async () => {
      const obligation = from?.obligation;
      try {
        const saved = await call("POST", {
          id: null,
          obligationId: obligation?.id ?? null,
          priorCycleId: from?.priorCycleId ?? null,
          obligation: obligation
            ? identity(obligation)
            : { technologyId: null, coverage: "additional", currency: "USD" },
          values,
        });
        await reload();
        setFresh(saved.id);
        return null;
      } catch (error) {
        return (error as Error).message;
      }
    });
  }
  async function addEntry(entry: RenewalEntry) {
    const assigned = year === "All" ? fy(entry.date) : year;
    const problem = await create(
      newRenewal(entry, fiscalStartMonth, Number(assigned.slice(2))),
    );
    if (problem) return problem;
    setNotice({ text: `${entry.vendor} added to ${assigned}.` });
    return null;
  }
  async function startNext(id: string) {
    await queue.current;
    const c = latest.current.cycles.find((x) => x.id === id);
    if (!c) return;
    const values = nextRenewal(c, asOf),
      next = fy(values.renewalDate);
    const problem = await create(values, {
      obligation: obligationOf(c),
      priorCycleId: c.id,
    });
    setNotice(
      problem
        ? { text: `${next} renewal not started: ${problem}`, error: true }
        : {
            text: `${c.vendor} added to ${next} with its details carried over.`,
            action: { label: `See ${next}`, run: () => showYear(next) },
          },
    );
  }
  function remove(id: string) {
    void enqueue(async () => {
      const c = latest.current.cycles.find((x) => x.id === id);
      if (!c) return;
      try {
        await call("DELETE", { id, revision: c.revision });
        apply((d) => ({ ...d, cycles: d.cycles.filter((x) => x.id !== id) }));
        setNotice({
          text: `${c.vendor} removed.`,
          action: {
            label: "Undo",
            run: () =>
              void create(renewalValues(c), {
                obligation: obligationOf(c),
                priorCycleId: c.priorCycleId,
              }).then((problem) => {
                if (problem)
                  setNotice({ text: `Not restored: ${problem}`, error: true });
              }),
          },
        });
      } catch (error) {
        await failed(error);
      }
    });
  }
  function deleteYear(label: string) {
    setDeleting(false);
    void enqueue(async () => {
      try {
        const response = await fetch("/api/renewals", {
          method: "DELETE",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ fiscalYear: Number(label.slice(2)) }),
        });
        const result = await response.json().catch(() => null);
        if (!response.ok)
          throw new Error(
            result?.error?.message ?? "The year could not be deleted",
          );
        await reload();
        showYear(fy(asOf));
        setNotice({ text: `${label} renewals deleted.` });
      } catch (error) {
        setNotice({
          text: `Not deleted: ${(error as Error).message}`,
          error: true,
        });
        await reload();
      }
    });
  }
  function showYear(next: string) {
    setYear(next);
    setStage(null);
    setMonth(null);
    setQuery("");
    setAdjusting(false);
  }
  function changeStatus(c: RenewalCycle, status: RenewalStatus) {
    save(c.id, { renewalStatus: status });
    setFresh(c.id);
  }
  function changeDate(c: RenewalCycle, date: string) {
    save(c.id, datePatch(c, date));
    setFresh(c.id);
  }
  function sendToYear(c: RenewalCycle) {
    save(c.id, renewalPeriodPatch(c.renewalDate, fiscalStartMonth));
  }
  function changeCoOp(c: RenewalCycle, agreement: string) {
    const same = agreement
      ? data.cycles.find(
          (x) =>
            x.id !== c.id &&
            x.coOpAgreement === agreement &&
            (x.coOpContractNumber || x.coOpAgreementExpirationDate),
        )
      : undefined;
    save(c.id, {
      coOpAgreement: agreement,
      coOpContractNumber:
        c.coOpContractNumber || (same?.coOpContractNumber ?? ""),
      coOpAgreementExpirationDate:
        c.coOpAgreementExpirationDate ??
        same?.coOpAgreementExpirationDate ??
        null,
    });
  }

  const currencies = [
    ...new Set(contracts.map((c) => obligationCurrency(data, c))),
  ];
  const currency = currencies.includes("USD")
    ? "USD"
    : (currencies[0] ?? "USD");
  const amountOf = (c: RenewalCycle) =>
    obligationCurrency(data, c) === currency
      ? Number(renewalAmount(c, asOf).amount ?? 0)
      : 0;
  const sum = (list: RenewalCycle[]) =>
    list.reduce((t, c) => t + amountOf(c), 0);

  const years = [...new Set(contracts.map(yearOf))].sort();
  if (year !== "All" && !years.includes(year)) years.push(year);
  years.sort();
  const inYear = contracts.filter((c) => year === "All" || yearOf(c) === year);
  const adjustments = data.cycles.filter(
    (c) => isAdjustment(c) && (year === "All" || yearOf(c) === year),
  );
  const needle = query.trim().toLowerCase();
  const preservesHistory = [...inYear, ...adjustments].some(
    (c) =>
      isRenewalComplete(c.renewalStatus) ||
      c.renewalStatus === "RETIRED" ||
      hasNext.has(c.id),
  );
  const shown = (adjusting ? adjustments : inYear)
    .filter(
      (c) =>
        (stage === null || renewalStage(c.renewalStatus) === stage) &&
        (month === null || monthOf(c) === month) &&
        (!needle ||
          [
            c.vendor,
            c.productOrService,
            c.reseller,
            c.coOpAgreement,
            c.coOpContractNumber,
            c.notes,
            statusLabel(c.renewalStatus),
            ...data.comments
              .filter((x) => x.cycleId === c.id)
              .map((x) => x.body),
          ]
            .join(" ")
            .toLowerCase()
            .includes(needle)),
    )
    .sort(
      (a, b) =>
        a.renewalDate.localeCompare(b.renewalDate) || a.id.localeCompare(b.id),
    );

  useEffect(() => {
    if (!fresh) return;
    document
      .querySelector(`[data-renewal="${CSS.escape(fresh)}"]`)
      ?.scrollIntoView({ block: "nearest" });
    const timer = setTimeout(() => setFresh(null), 2300);
    return () => clearTimeout(timer);
  }, [fresh]);

  const distinct = (pick: (c: RenewalCycle) => string) =>
    [...new Set(contracts.map(pick).filter(Boolean))].sort();
  const editors: Editors = {
    save,
    changeStatus,
    changeDate,
    sendToYear,
    changeCoOp,
    remove,
    startNext: (id) => void startNext(id),
  };
  const rowState = (c: RenewalCycle) => ({
    c,
    asOf,
    currency: obligationCurrency(data, c),
    locked:
      !canEdit ||
      hasNext.has(c.id) ||
      isRenewalComplete(c.renewalStatus) ||
      !!data.obligations.find((o) => o.id === c.obligationId)?.retiredOn,
    hasNext: hasNext.has(c.id),
    canEdit,
    fresh: fresh === c.id,
    destination: fy(c.renewalDate) !== yearOf(c) ? fy(c.renewalDate) : null,
    earlier: data.comments.filter((x) => x.cycleId === c.id),
    edit: editors,
  });

  return (
    <div className="rn">
      <div className="top">
        <h1>Maintenance & Renewals</h1>
        <Choice
          label="Year"
          value={year}
          options={[...years, "All"]}
          onChange={showYear}
        />
        <span className="sp" />
        {canEdit &&
          year !== "All" &&
          inYear.length + adjustments.length > 0 && (
            <button
              type="button"
              className="btn danger"
              disabled={preservesHistory}
              title={
                preservesHistory
                  ? "Completed and retired renewal history is retained"
                  : undefined
              }
              onClick={() => setDeleting(true)}
            >
              Delete {year}
            </button>
          )}
        {canEdit && (
          <button
            type="button"
            className="btn p"
            onClick={() => setAdding(true)}
          >
            Add renewal
          </button>
        )}
      </div>
      {deleting && (
        <DeleteYearDialog
          year={year}
          count={inYear.length + adjustments.length}
          comments={
            data.comments.filter((x) =>
              [...inYear, ...adjustments].some((c) => c.id === x.cycleId),
            ).length
          }
          onClose={() => setDeleting(false)}
          onDelete={() => deleteYear(year)}
        />
      )}
      <Overview
        year={year}
        years={years}
        list={inYear}
        all={contracts}
        adjustments={adjustments}
        asOf={asOf}
        currency={currency}
        mixed={currencies.length > 1}
        stage={stage}
        month={month}
        amountOf={amountOf}
        onStage={(s) => {
          setAdjusting(false);
          setStage(s === stage ? null : s);
        }}
        onMonth={(m) => {
          setAdjusting(false);
          setMonth(m === month ? null : m);
        }}
        onYear={showYear}
        onAdjustments={() => {
          showYear(year);
          setAdjusting(true);
        }}
      />
      <section className="card" aria-label="Renewals">
        <div className="tools">
          <input
            type="search"
            aria-label="Search renewals"
            placeholder="Search vendor, product, reseller, comments"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
          <span>
            {stage !== null && (
              <button
                type="button"
                className="chip"
                onClick={() => setStage(null)}
              >
                {renewalStages[stage]} ×
              </button>
            )}{" "}
            {month !== null && (
              <button
                type="button"
                className="chip"
                onClick={() => setMonth(null)}
              >
                {months[month]} ×
              </button>
            )}{" "}
            {adjusting && (
              <button
                type="button"
                className="chip"
                onClick={() => setAdjusting(false)}
              >
                Amount adjustment ×
              </button>
            )}
          </span>
          <span className="sp" />
          {view === "Track" && (
            <>
              <label>Group by</label>
              <Choice
                label="Group by"
                value={grouping}
                options={groupings}
                onChange={setGrouping}
              />
            </>
          )}
          <Choice
            label="View"
            value={view}
            options={views}
            onChange={setView}
          />
        </div>
        <p className="terms-note">
          Agreement terms: contract years · contract renewal date. Payments
          remain annual.
        </p>
        {view === "Spreadsheet" ? (
          <Spreadsheet
            rows={shown.map(rowState)}
            currency={currency}
            total={sum(shown)}
            current={shown.reduce(
              (t, c) =>
                t +
                (obligationCurrency(data, c) === currency
                  ? Number(c.currentAnnualCost ?? 0)
                  : 0),
              0,
            )}
          />
        ) : (
          <>
            <div className="ch">
              <span>Vendor and product</span>
              <span>Renewal date</span>
              <span>Status</span>
              <span className="r">Renewal amount</span>
              <span>Reseller and co-op</span>
              <span>Comments</span>
              <span />
            </div>
            {/* One flat, keyed list: a row keeps its focus when it changes group. */}
            {groupRenewals(shown, grouping, asOf).flatMap((g) => [
              <div className="ghd" key={`group ${g.name}`}>
                {g.stage !== undefined && (
                  <i
                    className="k"
                    style={{ background: stageColor(g.stage) }}
                  />
                )}
                {g.name}
                <span>
                  {g.list.length} renewal{g.list.length > 1 ? "s" : ""}
                </span>
                <span className="am">{usd(sum(g.list), currency)}</span>
              </div>,
              ...g.list.map((c) => <Row key={c.id} {...rowState(c)} />),
            ])}
            {!shown.length && (
              <div className="none">
                {inYear.length || needle ? (
                  <>
                    No renewals match.{" "}
                    <button
                      type="button"
                      className="btn"
                      onClick={() => showYear(year)}
                    >
                      Clear filters
                    </button>
                  </>
                ) : (
                  "No renewals yet. Add your first one to start tracking it."
                )}
              </div>
            )}
          </>
        )}
        {canEdit && (
          <button
            type="button"
            className="addrow"
            onClick={() => setAdding(true)}
          >
            + Add renewal
          </button>
        )}
      </section>
      {adding && (
        <RenewalAddForm
          known={data.cycles.map((c) => ({
            vendor: c.vendor,
            reseller: c.reseller,
            coOp: c.coOpAgreement,
            contract: c.coOpContractNumber,
            expires: c.coOpAgreementExpirationDate,
          }))}
          onAdd={addEntry}
          onClose={() => setAdding(false)}
        />
      )}
      <NoticeBar notice={notice} onClose={clearNotice} />
      {(
        [
          ["rn-vendor", distinct((c) => c.vendor)],
          ["rn-reseller", distinct((c) => c.reseller)],
          ["rn-coop", distinct((c) => c.coOpAgreement)],
        ] as const
      ).map(([id, values]) => (
        <datalist id={id} key={id}>
          {values.map((v) => (
            <option key={v} value={v} />
          ))}
        </datalist>
      ))}
    </div>
  );
}

const obligationCurrency = (data: RenewalsData, c: RenewalCycle) =>
  data.obligations.find((o) => o.id === c.obligationId)?.currency ?? "USD";

function groupRenewals(
  list: RenewalCycle[],
  by: (typeof groupings)[number],
  asOf: string,
): { name: string; list: RenewalCycle[]; stage?: number }[] {
  const at = (c: RenewalCycle) => renewalStage(c.renewalStatus);
  let groups: { name: string; list: RenewalCycle[]; stage?: number }[];
  if (by === "Status")
    groups = renewalStages.map((name, stage) => ({
      name,
      stage,
      list: list.filter((c) => at(c) === stage),
    }));
  else if (by === "Month")
    groups = [...new Set(list.map((c) => c.renewalDate.slice(0, 7)))].map(
      (key) => ({
        name: `${months[+key.slice(5) - 1]} ${key.slice(0, 4)}`,
        list: list.filter((c) => c.renewalDate.startsWith(key)),
      }),
    );
  else {
    const open = list.filter((c) => at(c) < doneStage);
    const due = (low: number, high: number) =>
      open.filter((c) => {
        const d = daysUntil(c.renewalDate, asOf);
        return d > low && d <= high;
      });
    groups = [
      { name: "Due within 30 days", list: due(-Infinity, 30) },
      { name: "Due in 31 to 90 days", list: due(30, 90) },
      { name: "Later", list: due(90, Infinity) },
      { name: "Finished", list: list.filter((c) => at(c) >= doneStage) },
    ];
  }
  return groups.filter((g) => g.list.length);
}

function DeleteYearDialog({
  year,
  count,
  comments,
  onClose,
  onDelete,
}: {
  year: string;
  count: number;
  comments: number;
  onClose: () => void;
  onDelete: () => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => dialog.current?.showModal(), []);
  return (
    <dialog ref={dialog} onClose={onClose} aria-labelledby="delete-year">
      <form
        onSubmit={(e) => {
          e.preventDefault();
          onDelete();
        }}
      >
        <h2 id="delete-year">Delete {year} renewals?</h2>
        <p>
          This removes all {count} renewal{count === 1 ? "" : "s"} assigned to{" "}
          {year}
          {comments
            ? `, with their ${comments} comment${comments === 1 ? "" : "s"}`
            : ""}
          . Renewals in other years stay. It can’t be undone here.
        </p>
        <div className="row-end">
          <button type="button" className="btn" autoFocus onClick={onClose}>
            Cancel
          </button>
          <button type="submit" className="btn danger p">
            Delete {year}
          </button>
        </div>
      </form>
    </dialog>
  );
}

function Overview({
  year,
  years,
  list,
  all,
  adjustments,
  asOf,
  currency,
  mixed,
  stage,
  month,
  amountOf,
  onStage,
  onMonth,
  onYear,
  onAdjustments,
}: {
  year: string;
  years: string[];
  list: RenewalCycle[];
  all: RenewalCycle[];
  adjustments: RenewalCycle[];
  asOf: string;
  currency: string;
  mixed: boolean;
  stage: number | null;
  month: number | null;
  amountOf: (c: RenewalCycle) => number;
  onStage: (stage: number) => void;
  onMonth: (month: number) => void;
  onYear: (year: string) => void;
  onAdjustments: () => void;
}) {
  const fiscalStartMonth = useMethods().values.fiscalStartMonth;
  const yearOf = assignedRenewalYear;
  const sum = (l: RenewalCycle[]) => l.reduce((t, c) => t + amountOf(c), 0);
  const total = sum(list);
  // Compare only contracts with both figures, so a missing cost is not a saving.
  const priced = list.filter(
    (c) => amountOf(c) > 0 && c.currentAnnualCost !== null,
  );
  const current = priced.reduce((t, c) => t + Number(c.currentAnnualCost), 0);
  const change = sum(priced) - current;
  const unpriced = list.filter(
    (c) => renewalAmount(c, asOf).amount === null,
  ).length;
  const byStage = renewalStages.map((_, i) =>
    list.filter((c) => renewalStage(c.renewalStatus) === i),
  );
  const columns =
    year === "All"
      ? years.map((y) => ({
          name: y,
          list: all.filter((c) => yearOf(c) === y),
          select: () => onYear(y),
          pressed: undefined as boolean | undefined,
          now: false,
        }))
      : months.map((_, n) => {
          const i = (fiscalStartMonth - 1 + n) % 12;
          return {
            name: months[i],
            list: list.filter((c) => monthOf(c) === i),
            select: () => onMonth(i),
            pressed: month === i,
            now:
              fiscalLabel(asOf, fiscalStartMonth) === year &&
              +asOf.slice(5, 7) - 1 === i,
          };
        });
  const tallest = Math.max(1, ...columns.map((c) => sum(c.list)));
  const extra = sum(adjustments);
  return (
    <section className="card hero" aria-label="Renewal summary">
      <div className="hl">
        <div className="lab">
          {year} renewals, {list.length} contract{list.length === 1 ? "" : "s"}
        </div>
        <div className="big">{usd(total, currency)}</div>
        <div className="lab">
          {Math.abs(change) < 1 ? (
            "Same as current annual cost"
          ) : (
            <>
              <b style={{ color: change > 0 ? "var(--cau)" : "var(--pos)" }}>
                {usd(Math.abs(change), currency)}
                {current > 0 &&
                  ` (${((Math.abs(change) / current) * 100).toFixed(1)}%)`}{" "}
                {change > 0 ? "more" : "less"}
              </b>{" "}
              than you pay now
            </>
          )}
        </div>
        <div
          className="bar"
          role="img"
          aria-label={`${Math.round((sum(byStage[doneStage]) / (total || 1)) * 100)}% of renewal dollars done`}
        >
          {[3, 2, 1, 0]
            .filter((i) => sum(byStage[i]))
            .map((i) => (
              <i
                key={i}
                style={{ flex: sum(byStage[i]), background: stageColor(i) }}
              />
            ))}
        </div>
        {renewalStages.map((name, i) =>
          byStage[i].length || i < 4 ? (
            <button
              key={name}
              type="button"
              className="st"
              aria-pressed={stage === i}
              onClick={() => onStage(i)}
            >
              <i style={{ background: stageColor(i) }} />
              <span>{name}</span>
              <span>{byStage[i].length}</span>
              <span>
                {byStage[i].length ? usd(sum(byStage[i]), currency) : "—"}
              </span>
            </button>
          ) : null,
        )}
        {(adjustments.length > 0 || unpriced > 0 || mixed) && (
          <div className="adj">
            {adjustments.length > 0 && (
              <>
                Not counted: the {usd(extra, currency)}{" "}
                <button
                  type="button"
                  className="linkish"
                  onClick={onAdjustments}
                >
                  Amount Adjustment
                </button>{" "}
                line.
                <br />
                With it, the total is {usd(total + extra, currency)}.
              </>
            )}
            {unpriced > 0 && (
              <div>
                {unpriced} renewal{unpriced > 1 ? "s have" : " has"} no amount
                yet.
              </div>
            )}
            {mixed && <div>Totals count {currency} contracts only.</div>}
          </div>
        )}
      </div>
      <div className="run">
        <div className="lab">
          {year === "All"
            ? "Renewal amount by year"
            : "When renewals come due. Select a month to see its contracts."}
        </div>
        <div className="months">
          {columns.map((col) => (
            <button
              key={col.name}
              type="button"
              className={col.now ? "mo now" : "mo"}
              disabled={!col.list.length}
              aria-pressed={col.pressed}
              aria-label={`${col.name}: ${col.list.length} renewals, ${usd(sum(col.list), currency)}`}
              onClick={col.select}
            >
              <span className="a">
                {col.list.length ? compact(sum(col.list)) : ""}
              </span>
              <span className="col">
                {[...col.list]
                  .sort((a, b) => amountOf(a) - amountOf(b))
                  .map((c) => (
                    <i
                      key={c.id}
                      title={`${c.vendor}, ${usd(amountOf(c), currency)}, ${statusLabel(c.renewalStatus)}`}
                      style={{
                        height: Math.max(4, (amountOf(c) / tallest) * 132),
                        background: stageColor(renewalStage(c.renewalStatus)),
                      }}
                    />
                  ))}
              </span>
              <span className="m">{col.name}</span>
            </button>
          ))}
        </div>
      </div>
    </section>
  );
}

type Editors = {
  save: (id: string, patch: Partial<RenewalValues>) => void;
  changeStatus: (c: RenewalCycle, status: RenewalStatus) => void;
  changeDate: (c: RenewalCycle, date: string) => void;
  sendToYear: (c: RenewalCycle) => void;
  changeCoOp: (c: RenewalCycle, agreement: string) => void;
  remove: (id: string) => void;
  startNext: (id: string) => void;
};
type RowProps = {
  c: RenewalCycle;
  asOf: string;
  currency: string;
  locked: boolean;
  hasNext: boolean;
  canEdit: boolean;
  fresh: boolean;
  destination: string | null;
  earlier: RenewalsData["comments"];
  edit: Editors;
};

function dueText(c: RenewalCycle, asOf: string): [tone: string, text: string] {
  const stage = renewalStage(c.renewalStatus),
    days = daysUntil(c.renewalDate, asOf);
  if (stage === doneStage) return ["n", "Done"];
  if (stage > doneStage) return ["n", "Not renewing"];
  const plural = Math.abs(days) === 1 ? "day" : "days";
  if (days < 0) return ["c", `${-days} ${plural} overdue`];
  return [days <= 30 ? "c" : days <= 90 ? "w" : "n", `${days} ${plural} left`];
}
function coOpWarning(c: RenewalCycle, asOf: string) {
  const expires = c.coOpAgreementExpirationDate;
  if (!expires || renewalStage(c.renewalStatus) >= doneStage) return "";
  return expires < asOf
    ? "Co-op agreement expired"
    : expires < c.renewalDate
      ? "Co-op expires before renewal"
      : "";
}
const whole = (n: string | null, currency: string) =>
  n === null ? "" : usd(Number(n), currency);
const label = (c: RenewalCycle) => c.vendor || c.productOrService;

function StatusSelect({ c, locked, edit }: RowProps) {
  return (
    <select
      className={`sel s${renewalStage(c.renewalStatus)}`}
      data-field="status"
      aria-label={`Renewal status for ${label(c)}`}
      disabled={locked}
      value={c.renewalStatus}
      onChange={(e) => edit.changeStatus(c, e.target.value as RenewalStatus)}
    >
      <StatusOptions />
    </select>
  );
}
function RemoveButton({ c, locked, edit }: RowProps) {
  return locked ? (
    <span />
  ) : (
    <button
      type="button"
      className="x"
      title="Remove"
      aria-label={`Remove ${label(c)}`}
      onClick={() => edit.remove(c.id)}
    >
      ×
    </button>
  );
}

/** The editable fields, shared by both views so they can never disagree. */
function fields({ c, asOf, currency, locked, edit }: RowProps) {
  const text = (key: "vendor" | "reseller" | "notes") => (value: string) =>
    edit.save(c.id, { [key]: value });
  const common = { disabled: locked };
  return {
    vendor: {
      ...common,
      name: "vendor",
      label: "Vendor",
      value: c.vendor,
      list: "rn-vendor",
      onSave: text("vendor"),
    },
    product: {
      ...common,
      name: "product",
      label: `Product for ${label(c)}`,
      value: c.productOrService,
      required: true,
      maxLength: 150,
      onSave: (v: string) => edit.save(c.id, { productOrService: v }),
    },
    date: {
      ...common,
      name: "date",
      label: `Renewal date for ${label(c)}`,
      value: c.renewalDate,
      kind: "date" as const,
      required: true,
      onSave: (v: string) => edit.changeDate(c, v),
    },
    current: {
      ...common,
      name: "current",
      label: `Current annual cost for ${label(c)}`,
      value: usdExact(c.currentAnnualCost, currency),
      resting: whole(c.currentAnnualCost, currency),
      kind: "money" as const,
      onSave: (v: string) =>
        edit.save(c.id, { currentAnnualCost: readMoney(v) ?? null }),
    },
    amount: {
      ...common,
      name: "amount",
      label: `Renewal amount for ${label(c)}`,
      value: usdExact(enteredAmount(c, asOf), currency),
      resting: whole(enteredAmount(c, asOf), currency),
      placeholder: whole(c.currentAnnualCost, currency) || "Amount",
      kind: "money" as const,
      onSave: (v: string) =>
        edit.save(c.id, amountPatch(c, readMoney(v) ?? null, asOf)),
    },
    reseller: {
      ...common,
      name: "reseller",
      label: "Reseller",
      value: c.reseller,
      list: "rn-reseller",
      onSave: text("reseller"),
    },
    coOp: {
      ...common,
      name: "coop",
      label: "Co-op agreement",
      value: c.coOpAgreement,
      list: "rn-coop",
      onSave: (v: string) => edit.changeCoOp(c, v),
    },
    expires: {
      ...common,
      name: "expires",
      label: "Co-op agreement exp. date",
      value: c.coOpAgreementExpirationDate ?? "",
      kind: "date" as const,
      onSave: (v: string) =>
        edit.save(c.id, { coOpAgreementExpirationDate: v || null }),
    },
    comments: {
      ...common,
      name: "comments",
      label: `Comments for ${label(c)}`,
      value: c.notes,
      maxLength: 4000,
      onSave: text("notes"),
    },
  };
}

function FiscalYearAction({ c, destination, locked, edit }: RowProps) {
  if (!destination) return null;
  return (
    <div className="year-move">
      <span>Renewal date is in {destination}</span>
      {!locked && (
        <button
          type="button"
          className="next"
          onClick={() => edit.sendToYear(c)}
        >
          Send to {destination}
        </button>
      )}
    </div>
  );
}

function Row(props: RowProps) {
  const { c, asOf, currency, locked, hasNext, canEdit, earlier, edit } = props;
  const fiscalStartMonth = useMethods().values.fiscalStartMonth;
  const f = fields(props);
  const stage = renewalStage(c.renewalStatus);
  const [tone, due] = dueText(c, asOf);
  const entered = enteredAmount(c, asOf),
    now = Number(c.currentAnnualCost ?? 0);
  const percent =
    entered !== null && now && Number(renewalAmount(c, asOf).amount)
      ? ((Number(entered) - now) / now) * 100
      : 0;
  return (
    <div
      data-renewal={c.id}
      className={`row${stage >= doneStage ? " off" : ""}${props.fresh ? " fresh" : ""}${props.destination ? " year-mismatch" : ""}`}
    >
      <div>
        <EditableCell {...f.vendor} className="e v" />
        <EditableCell {...f.product} className="e s" multiline />
      </div>
      <div>
        <EditableCell {...f.date} className="e" />
        <span className={`dl ${tone}`}>{due}</span>
        <FiscalYearAction {...props} />
      </div>
      <div>
        <StatusSelect {...props} />
        {c.completedOn && (
          <span className="s">Completed {longDate(c.completedOn)}</span>
        )}
        {stage <= doneStage && (
          <div className="pb">
            <i
              style={{
                width: `${renewalProgress(c.renewalStatus)}%`,
                background: stageColor(stage),
              }}
            />
          </div>
        )}
        {stage === doneStage && !hasNext && canEdit && (
          <button
            type="button"
            className="next"
            onClick={() => edit.startNext(c.id)}
          >
            Start {followingLabel(c, fiscalStartMonth)} renewal
          </button>
        )}
      </div>
      <div>
        <EditableCell {...f.amount} className="e amt" />
        <div className="was">
          <span>Current</span>
          <EditableCell {...f.current} className="e" />
        </div>
        {Math.abs(percent) >= 0.05 && (
          <div
            className="was"
            style={{ color: percent > 0 ? "var(--cau)" : "var(--pos)" }}
            title={`${usd(Number(entered) - now, currency)} change`}
          >
            {percent > 0 ? "Up" : "Down"} {Math.abs(percent).toFixed(1)}%
          </div>
        )}
      </div>
      <div>
        <Purchasing {...props} />
        <AgreementTerms {...props} />
      </div>
      <div>
        <EditableCell
          {...f.comments}
          className="e s"
          multiline
          placeholder={locked ? "" : "Add comment"}
        />
        {earlier.map((x) => (
          <div key={x.id} className="s past">
            {x.body}
          </div>
        ))}
      </div>
      <RemoveButton {...props} />
    </div>
  );
}

/** Reseller and co-op: read at a glance, edit in a small panel. */
function Purchasing(props: RowProps) {
  const { c, asOf, locked } = props;
  const f = fields(props);
  const [open, setOpen] = useState(false);
  const panel = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (!open) return;
    panel.current?.querySelector("input")?.focus();
    // Click, not pointerdown: the field being edited saves on blur first.
    const outside = (e: MouseEvent) => {
      const target = e.target as Node;
      if (
        !panel.current?.contains(target) &&
        !trigger.current?.contains(target)
      )
        setOpen(false);
    };
    document.addEventListener("click", outside);
    return () => document.removeEventListener("click", outside);
  }, [open]);
  const warning = coOpWarning(c, asOf);
  const coOp = c.coOpAgreement
    ? [
        c.coOpAgreement,
        c.coOpAgreementExpirationDate &&
          `exp. ${longDate(c.coOpAgreementExpirationDate)}`,
      ]
        .filter(Boolean)
        .join(", ")
    : locked
      ? ""
      : "Add co-op";
  return (
    <div className="cell">
      <button
        ref={trigger}
        type="button"
        className="buy"
        disabled={locked}
        aria-expanded={open}
        aria-label={`Reseller and co-op for ${label(c)}: ${c.reseller || "no reseller"}, ${c.coOpAgreement || "no co-op"}`}
        onClick={() => setOpen(!open)}
      >
        {c.reseller || (locked ? "" : "Add reseller")}
        <span className="s">{coOp}</span>
        {warning && <span className="warn">{warning}</span>}
      </button>
      {open && (
        <div
          ref={panel}
          className="pop"
          role="dialog"
          aria-label="Reseller and co-op"
          onKeyDown={(e) => {
            if (e.key !== "Escape") return;
            setOpen(false);
            trigger.current?.focus();
          }}
        >
          {[f.reseller, f.coOp, f.expires].map((field) => (
            <label key={field.name} className="f">
              {field.label}
              <EditableCell {...field} />
            </label>
          ))}
        </div>
      )}
    </div>
  );
}

const sheetColumns = [
  ["Vendor", 130],
  ["Product", 340],
  ["Renewal date", 132],
  ["Days remaining", 100],
  ["Renewal status", 228],
  ["Current annual cost", 130],
  ["Renewal amount", 130],
  ["Reseller", 130],
  ["Co-op agreement", 150],
  ["Co-op exp. date", 132],
  ["Comments", 260],
  ["Agreement terms", 230],
  ["Completed on", 132],
] as const;

function Spreadsheet({
  rows,
  total,
  current,
  currency,
}: {
  rows: RowProps[];
  total: number;
  current: number;
  currency: string;
}) {
  return (
    <div className="sheet">
      <table>
        <thead>
          <tr>
            {sheetColumns.map(([name, width]) => (
              <th key={name} scope="col" style={{ minWidth: width }}>
                {name}
              </th>
            ))}
            <th>
              <span className="sr-only">Remove</span>
            </th>
          </tr>
        </thead>
        <tbody>
          {rows.map((props) => {
            const f = fields(props);
            const [tone, due] = dueText(props.c, props.asOf);
            const open = renewalStage(props.c.renewalStatus) < doneStage;
            return (
              <tr
                key={props.c.id}
                data-renewal={props.c.id}
                className={props.destination ? "year-mismatch" : undefined}
              >
                {[f.vendor, f.product, f.date].map((field) => (
                  <td key={field.name}>
                    <EditableCell {...field} />
                    {field.name === "date" && <FiscalYearAction {...props} />}
                  </td>
                ))}
                <td className="ro">
                  <span className={`dl ${tone}`}>
                    {open ? daysUntil(props.c.renewalDate, props.asOf) : due}
                  </span>
                </td>
                <td>
                  <StatusSelect {...props} />
                </td>
                {[f.current, f.amount].map((field) => (
                  <td key={field.name}>
                    <EditableCell {...field} className="r" />
                  </td>
                ))}
                {[f.reseller, f.coOp, f.expires, f.comments].map((field) => (
                  <Fragment key={field.name}>
                    <td>
                      <EditableCell {...field} />
                    </td>
                  </Fragment>
                ))}
                <td>
                  <AgreementTerms {...props} compact />
                </td>
                <td className="ro">{props.c.completedOn ?? "—"}</td>
                <td>
                  <RemoveButton {...props} />
                </td>
              </tr>
            );
          })}
        </tbody>
        <tfoot>
          <tr>
            <td>Total</td>
            <td colSpan={4} />
            <td className="r">{usd(current, currency)}</td>
            <td className="r">{usd(total, currency)}</td>
            <td colSpan={7} />
          </tr>
        </tfoot>
      </table>
    </div>
  );
}

/** Optional contract details remain in the row; annual billing stays the default. */
function AgreementTerms({
  c,
  locked,
  edit,
  compact = false,
}: RowProps & { compact?: boolean }) {
  const save = (patch: Partial<RenewalValues>) => edit.save(c.id, patch);
  return (
    <div
      className={`agreement-terms${compact ? " agreement-terms-inline" : ""}`}
    >
      <label title="Contract years">
        {!compact && "Contract years"}
        <input
          aria-label={`Contract years for ${label(c)}`}
          type="number"
          min={1}
          max={20}
          disabled={locked}
          defaultValue={c.contractTermYears ?? 1}
          key={`${c.id}:${c.contractTermYears}`}
          onBlur={(e) => {
            const n = Number(e.target.value);
            if (
              Number.isInteger(n) &&
              n >= 1 &&
              n <= 20 &&
              n !== (c.contractTermYears ?? 1)
            )
              save({ contractTermYears: n });
            else e.target.value = String(c.contractTermYears ?? 1);
          }}
          onKeyDown={(e) => {
            if (e.key === "Escape")
              e.currentTarget.value = String(c.contractTermYears ?? 1);
            if (["Enter", "Escape"].includes(e.key)) e.currentTarget.blur();
          }}
        />
      </label>
      {compact && <span aria-hidden="true">yr</span>}
      <label title="Contract renewal date">
        {!compact && "Contract renewal"}
        <EditableCell
          name="contract-renewal"
          label={`Contract renewal for ${label(c)}`}
          kind="date"
          disabled={locked}
          value={c.contractRenewalDate ?? c.renewalDate}
          required
          onSave={(value) => edit.save(c.id, { contractRenewalDate: value })}
        />
      </label>
    </div>
  );
}
