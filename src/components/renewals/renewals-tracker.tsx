"use client";

import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";
import { useSearchParams } from "next/navigation";
import { useMethods } from "@/components/planning/method-provider";
import type {
  Obligation,
  RenewalCycle,
  RenewalsData,
} from "@/lib/domain/renewals";
import {
  daysUntil,
  newRenewal,
  nextRenewal,
  fiscalYearPatch,
  parsePastedRenewals,
  progressFlags,
  readDate,
  readMoney,
  renewalPeriodPatch,
  renewalValues,
  shiftYears,
  type RenewalValues,
} from "@/lib/domain/renewal-tracker";
import { NoticeBar, usd, type Notice } from "./renewal-parts";
import { RenewalSheet, VendorMark, type SheetSort } from "./renewal-sheet";
import { CommentItem, RenewalDrawer, type DrawerTab } from "./renewal-drawer";
import { BudgetHealth, FundsPanel, yearSavings } from "./renewal-funds";
import type { SavingsInput } from "@/lib/domain/renewal-savings";
import {
  alertLabel,
  buildRows,
  describeEvent,
  yearNumber,
  type Row,
} from "./renewal-view";

type Filter = "all" | "alerts" | "due" | "quote" | "req" | "open" | "renewed";
type Draft = {
  vendor: string;
  product: string;
  serviceStart: string;
  renewalDate: string;
  invoiced: string;
};
const emptyDraft: Draft = {
  vendor: "",
  product: "",
  serviceStart: "",
  renewalDate: "",
  invoiced: "",
};
const monthNames = "Jan Feb Mar Apr May Jun Jul Aug Sep Oct Nov Dec".split(" ");
const compact = (n: number) =>
  n >= 1e6
    ? `$${(n / 1e6).toFixed(2)}M`
    : n >= 1e4
      ? `$${Math.round(n / 1e3)}K`
      : usd(n);
const BellIcon = ({ size = 15 }: { size?: number }) => (
  <svg
    width={size}
    height={size}
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="2.2"
    strokeLinecap="round"
    aria-hidden
  >
    <path d="M6 8a6 6 0 1 1 12 0c0 7 3 9 3 9H3s3-2 3-9" />
    <path d="M10.3 21a1.94 1.94 0 0 0 3.4 0" />
  </svg>
);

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
  return result.data as {
    id: string;
    revision: string;
    restoreEventId?: string;
  };
}
const identity = ({ technologyId, coverage, currency }: Obligation) => ({
  technologyId,
  coverage,
  currency,
});

export function RenewalsTracker({
  initial,
  canEdit,
}: {
  initial: RenewalsData;
  canEdit: boolean;
}) {
  const fiscalStartMonth = useMethods().values.fiscalStartMonth;
  const fyOfDate = (date: string) =>
    Number(renewalPeriodPatch(date, fiscalStartMonth).periodLabel.slice(2));
  const linked = useSearchParams().get("renewal");
  const [data, setData] = useState(initial);
  const { asOf } = data;
  const [year, setYear] = useState(() => {
    const target = initial.cycles.find((c) => c.id === linked);
    return target ? yearNumber(target) : fyOfDate(initial.asOf);
  });
  const [filter, setFilter] = useState<Filter>("all");
  const [query, setQuery] = useState("");
  const [sort, setSort] = useState<SheetSort>({ by: "date", dir: 1 });
  const [funds, setFunds] = useState<{ assign: boolean } | null>(null);
  const [summaryOpen, setSummaryOpen] = usePreference("renewals.summary");
  const [exporting, setExporting] = useState(false);
  const [drawer, setDrawer] = useState<{ id: string; tab: DrawerTab } | null>(
    linked ? { id: linked, tab: "overview" } : null,
  );
  const [renewing, setRenewing] = useState<Row | null>(null);
  const [pop, setPop] = useState<{ id: string; x: number; y: number } | null>(
    null,
  );
  const [menu, setMenu] = useState(false);
  const [draft, setDraft] = useState<Draft | null>(null);
  const [pasting, setPasting] = useState<string | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [fresh, setFresh] = useState<string | null>(linked);
  const [notice, setNotice] = useState<Notice | null>(null);
  const clearNotice = useCallback(() => setNotice(null), []);

  /* ---------- saving: one request at a time against the newest data ---------- */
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
  function save(
    id: string,
    patch: Partial<RenewalValues>,
    options: { createNext?: boolean; message?: Notice; text?: string } = {},
  ) {
    const undo = latest.current.cycles.find((x) => x.id === id);
    replaceCycle(id, patch);
    return enqueue(async () => {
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
          ...(options.createNext ? { createNext: true } : {}),
        });
        replaceCycle(id, { revision: saved.revision });
        // Fresh projections, links and change history after every save.
        await reload();
        const before = undo
          ? (Object.fromEntries(
              Object.keys(patch).map((k) => [k, undo[k as keyof RenewalCycle]]),
            ) as Partial<RenewalValues>)
          : null;
        setNotice(
          options.message ?? {
            text: options.text ?? `${c.vendor || c.productOrService} saved.`,
            action:
              before && !options.createNext
                ? {
                    label: "Undo",
                    run: () =>
                      void save(id, before, {
                        message: { text: "Change undone." },
                      }),
                  }
                : undefined,
          },
        );
      } catch (error) {
        await failed(error);
      }
    });
  }
  function create(
    values: RenewalValues,
    from?: {
      obligation: Obligation;
      priorCycleId: string | null;
      restoreEventId?: string;
    },
  ) {
    return enqueue(async () => {
      try {
        const saved = await call("POST", {
          id: null,
          obligationId: from?.obligation.id ?? null,
          priorCycleId: from?.priorCycleId ?? null,
          ...(from?.restoreEventId
            ? { restoreEventId: from.restoreEventId }
            : {}),
          obligation: from
            ? identity(from.obligation)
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
  function remove(row: Row) {
    setDrawer(null);
    void enqueue(async () => {
      const c = latest.current.cycles.find((x) => x.id === row.c.id);
      if (!c) return;
      try {
        const deleted = await call("DELETE", {
          id: c.id,
          revision: c.revision,
        });
        await reload();
        setNotice({
          text: `${c.vendor || c.productOrService} FY${row.year} deleted.`,
          action: {
            label: "Undo",
            run: () =>
              void create(renewalValues(c), {
                obligation: obligationOf(c),
                priorCycleId: c.priorCycleId,
                restoreEventId: deleted.restoreEventId,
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
  function renew(row: Row, createNext: boolean) {
    setRenewing(null);
    const name = row.c.vendor || row.c.productOrService;
    // Renewing freezes the expected amount as invoiced, so the balance is known now.
    const spend = row.c.confirmedCost ?? row.projected;
    const balance =
      row.c.budgetedCost != null && spend != null
        ? Number(row.c.budgetedCost) - Number(spend)
        : null;
    const freed =
      balance === null || Math.abs(balance) < 0.005
        ? ""
        : balance > 0
          ? ` +${usd(balance, currency)} added to available funds.`
          : ` ${usd(-balance, currency)} over budget.`;
    void save(
      row.c.id,
      { renewalStatus: "RENEWED" },
      {
        createNext,
        message: {
          text:
            (createNext
              ? `${name} renewed. FY${row.year + 1} renewal created.`
              : `${name} marked renewed.`) + freed,
          action: createNext
            ? {
                label: `See FY${row.year + 1}`,
                run: () => showYear(row.year + 1),
              }
            : undefined,
        },
      },
    );
  }
  function reopen(row: Row) {
    const name = row.c.vendor || row.c.productOrService;
    void save(
      row.c.id,
      { renewalStatus: "NOT_STARTED" },
      {
        message: {
          text: `${name} reopened${row.next ? `; FY${row.year + 1} renewal kept` : ""}.`,
          action: {
            label: "Undo",
            run: () =>
              void save(row.c.id, { renewalStatus: row.c.renewalStatus }),
          },
        },
      },
    );
  }
  async function comment(id: string, body: string) {
    try {
      await enqueue(() => call("PATCH", { cycleId: id, body }));
      await reload();
      setNotice({ text: "Comment added." });
      return true;
    } catch (error) {
      setNotice({
        text: `Comment not added: ${(error as Error).message}`,
        error: true,
      });
      return false;
    }
  }
  async function savingsCall(method: "POST" | "DELETE", body: unknown) {
    const response = await fetch("/api/renewals/savings", {
      method,
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
    const result = await response.json().catch(() => null);
    if (!response.ok)
      throw new Error(
        result?.error?.message ?? "The change could not be saved",
      );
  }
  async function assignSavings(values: SavingsInput) {
    try {
      await enqueue(() => savingsCall("POST", values));
      await reload();
      setNotice({
        text: `${usd(Number(values.amount), currency)} assigned to ${values.toWorksheet}. It shows in Annual Budget → Spending.`,
      });
      return true;
    } catch (error) {
      setNotice({
        text: `Not assigned: ${(error as Error).message}`,
        error: true,
      });
      return false;
    }
  }
  async function returnSavings(id: string) {
    try {
      await enqueue(() => savingsCall("DELETE", { id }));
      await reload();
      setNotice({ text: "Savings returned to available funds." });
    } catch (error) {
      setNotice({
        text: `Not returned: ${(error as Error).message}`,
        error: true,
      });
    }
  }
  async function removeHistory(historyId: string) {
    try {
      await enqueue(() => call("DELETE", { historyId }));
      await reload();
      setNotice({ text: "Removed from change history." });
      return true;
    } catch (error) {
      setNotice({
        text: `Not removed: ${(error as Error).message}`,
        error: true,
      });
      return false;
    }
  }
  async function editComment(commentId: string, body: string) {
    try {
      await enqueue(() => call("PATCH", { commentId, body }));
      await reload();
      setNotice({ text: "Comment updated." });
      return true;
    } catch (error) {
      setNotice({
        text: `Comment not updated: ${(error as Error).message}`,
        error: true,
      });
      return false;
    }
  }
  function acknowledge(
    row: Row,
    action: "dismissed" | "snoozed" | "cleared",
    milestone = row.alert?.milestone,
  ) {
    if (milestone === undefined) return;
    const until = action === "snoozed" ? shiftDays(asOf, 7) : null;
    const name = row.c.vendor || row.c.productOrService;
    void enqueue(async () => {
      try {
        await call("PATCH", {
          cycleId: row.c.id,
          alert: milestone,
          action,
          until,
        });
        await reload();
        setNotice(
          action === "cleared"
            ? { text: "Alert restored." }
            : {
                text: `${name}: ${alertLabel(milestone)} alert ${action === "snoozed" ? "snoozed for a week" : "dismissed"}.`,
                action: {
                  label: "Undo",
                  run: () => acknowledge(row, "cleared", milestone),
                },
              },
        );
      } catch (error) {
        await failed(error);
      }
    });
  }
  async function carryForward(prior: Row) {
    setMenu(false);
    const values = nextRenewal(prior.c, asOf);
    const problem = await create(values, {
      obligation: obligationOf(prior.c),
      priorCycleId: prior.c.id,
    });
    setNotice(
      problem
        ? { text: `Not added: ${problem}`, error: true }
        : {
            text: `${prior.c.vendor || prior.c.productOrService} added to ${values.periodLabel}.`,
          },
    );
  }
  async function saveDraft() {
    if (!draft) return;
    const renewalDate = readDate(draft.renewalDate);
    const serviceStart = draft.serviceStart
      ? readDate(draft.serviceStart)
      : undefined;
    const invoiced = readMoney(draft.invoiced);
    if (
      !draft.product.trim() ||
      !renewalDate ||
      serviceStart === null ||
      invoiced === undefined
    ) {
      setNotice({
        text: "Enter a product, a renewal date such as 12/20/26, and dates/amounts in a readable form.",
        error: true,
      });
      return;
    }
    const values = newRenewal(
      {
        vendor: draft.vendor.trim(),
        product: draft.product.trim(),
        date: renewalDate,
        serviceStart: serviceStart ?? undefined,
        status: "NOT_STARTED",
        current: null,
        amount: null,
        reseller: "",
        coOp: "",
        contract: "",
        expires: null,
        comments: "",
      },
      fiscalStartMonth,
      year,
    );
    const problem = await create({
      ...values,
      confirmedCost: invoiced,
      confirmedOn: invoiced === null ? null : asOf,
    });
    if (problem) setNotice({ text: `Not added: ${problem}`, error: true });
    else {
      setDraft(null);
      setNotice({
        text: `${draft.vendor || draft.product} added to FY${year}.`,
      });
    }
  }
  async function addPasted(text: string) {
    const entries = parsePastedRenewals(text);
    setPasting(null);
    let added = 0;
    const problems: string[] = [];
    for (const e of entries) {
      const problem = await create(newRenewal(e, fiscalStartMonth, year));
      if (problem) problems.push(`${e.product}: ${problem}`);
      else added++;
    }
    setNotice(
      problems.length
        ? {
            text: `${added} added; ${problems.length} not added (${problems[0]})`,
            error: true,
          }
        : { text: `${added} renewals added to FY${year}.` },
    );
  }
  function deleteYear() {
    setDeleting(false);
    void enqueue(async () => {
      try {
        const response = await fetch("/api/renewals", {
          method: "DELETE",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ fiscalYear: year }),
        });
        const result = await response.json().catch(() => null);
        if (!response.ok)
          throw new Error(
            result?.error?.message ?? "The year could not be deleted",
          );
        await reload();
        setNotice({ text: `FY${year} renewals deleted.` });
      } catch (error) {
        await failed(error);
      }
    });
  }
  function showYear(next: number) {
    setYear(next);
    setFilter("all");
    setQuery("");
  }

  async function exportExcel() {
    setExporting(true);
    try {
      const { renewalWorkbook } = await import("./renewal-export");
      const buffer = await renewalWorkbook(data, shown);
      const url = URL.createObjectURL(
        new Blob([new Uint8Array(buffer)], {
          type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        }),
      );
      const link = document.createElement("a");
      link.href = url;
      link.download = `Maintenance-and-Renewals-FY${year}.xlsx`;
      document.body.appendChild(link);
      link.click();
      link.remove();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch {
      setNotice({
        text: "Excel export failed. Please try again.",
        error: true,
      });
    } finally {
      setExporting(false);
    }
  }

  /* ---------- derived view ---------- */
  const rows = useMemo(() => buildRows(data), [data]);
  const currency = "USD";
  const inYear = rows.filter((r) => r.year === year);
  const savings = useMemo(
    () => yearSavings(data, year, asOf),
    [data, year, asOf],
  );
  const needle = query.trim().toLowerCase();
  const matches = (r: Row) => {
    const d = daysUntil(r.c.renewalDate, asOf);
    const open = r.state === "open";
    switch (filter) {
      case "alerts":
        return !!r.alert && !r.alert.acknowledged;
      case "due":
        return open && d <= 30;
      case "quote":
        return open && !r.c.quoteReceived;
      case "req":
        return open && !!r.c.quoteReceived && !r.c.reqRequested;
      case "open":
        return open;
      case "renewed":
        return r.state === "renewed";
      default:
        return true;
    }
  };
  const shown = inYear
    .filter(
      (r) =>
        matches(r) &&
        (!needle ||
          [
            r.c.vendor,
            r.c.productOrService,
            r.c.reseller,
            r.c.coOpAgreement,
            r.c.notes,
            ...r.comments.map((x) => x.body),
          ]
            .join(" ")
            .toLowerCase()
            .includes(needle)),
    )
    .sort(
      (a, b) =>
        a.c.renewalDate.localeCompare(b.c.renewalDate) ||
        a.c.vendor.localeCompare(b.c.vendor),
    );
  const alerts = inYear
    .filter((r) => r.alert && !r.alert.acknowledged)
    .sort(
      (a, b) =>
        Number(!a.alert!.missing.length) - Number(!b.alert!.missing.length) ||
        a.c.renewalDate.localeCompare(b.c.renewalDate),
    );
  const attention = alerts.filter((r) => r.alert!.missing.length).length;
  const quiet = inYear.filter((r) => r.alert?.acknowledged);
  const years = [...new Set(rows.map((r) => r.year))];
  const minYear = Math.min(year, fyOfDate(asOf), ...years);
  const maxYear = Math.max(year, fyOfDate(asOf) + 1, ...years);
  const missing = rows.filter(
    (r) =>
      r.year === year - 1 &&
      r.state !== "ending" &&
      !rows.some(
        (n) => n.c.obligationId === r.c.obligationId && n.year === year,
      ),
  );

  const drawerRow = drawer ? rows.find((r) => r.c.id === drawer.id) : undefined;
  useEffect(() => {
    if (!fresh) return;
    document
      .querySelector(`[data-renewal="${CSS.escape(fresh)}"]`)
      ?.scrollIntoView({ block: "nearest" });
    const timer = setTimeout(() => setFresh(null), 2300);
    return () => clearTimeout(timer);
  }, [fresh]);
  const openRow = (id: string, tab: DrawerTab = "overview") => {
    const r = rows.find((x) => x.c.id === id);
    if (r && r.year !== year) showYear(r.year);
    setPop(null);
    setDrawer({ id, tab });
  };

  const chips: [Filter, string, number, string?][] = [
    ["all", "All", inYear.length],
    ["alerts", "Alerts", alerts.length, "var(--caution)"],
    [
      "due",
      "Due ≤ 30 days",
      inYear.filter(
        (r) => r.state === "open" && daysUntil(r.c.renewalDate, asOf) <= 30,
      ).length,
      "var(--destructive)",
    ],
    [
      "quote",
      "Awaiting quote",
      inYear.filter((r) => r.state === "open" && !r.c.quoteReceived).length,
    ],
    [
      "req",
      "Needs req",
      inYear.filter(
        (r) => r.state === "open" && r.c.quoteReceived && !r.c.reqRequested,
      ).length,
    ],
    ["open", "Open", inYear.filter((r) => r.state === "open").length],
    [
      "renewed",
      "Renewed",
      inYear.filter((r) => r.state === "renewed").length,
      "var(--positive)",
    ],
  ];
  const popRow = pop ? rows.find((r) => r.c.id === pop.id) : undefined;
  const dup =
    draft && draft.product.trim()
      ? inYear.find(
          (r) =>
            r.c.vendor.trim().toLowerCase() ===
              draft.vendor.trim().toLowerCase() &&
            r.c.productOrService.trim().toLowerCase() ===
              draft.product.trim().toLowerCase(),
        )
      : undefined;

  return (
    <div className="rn">
      <div className="top">
        <div>
          <h1>Maintenance &amp; Renewals</h1>
          <p className="sub">
            Annual maintenance and renewals, October through September
          </p>
        </div>
        <span className="sp" />
        <button
          type="button"
          className="iconbtn bell"
          aria-label={`Renewal alerts: ${attention} need attention`}
          onClick={() => {
            setSummaryOpen(true);
            setFilter("alerts");
          }}
        >
          <BellIcon />
          {attention > 0 && <span className="bd">{attention}</span>}
        </button>
        <div className="fy" role="group" aria-label="Fiscal year">
          <button
            type="button"
            aria-label="Previous fiscal year"
            disabled={year <= minYear - 1}
            onClick={() => showYear(year - 1)}
          >
            ‹
          </button>
          <div className="lbl" aria-live="polite">
            <b>FY{year}</b>
            <span>
              {monthNames[fiscalStartMonth - 1]}{" "}
              {year - (fiscalStartMonth === 1 ? 0 : 1)} –{" "}
              {monthNames[(fiscalStartMonth + 10) % 12]} {year}
            </span>
          </div>
          <button
            type="button"
            aria-label="Next fiscal year"
            disabled={year >= maxYear + 1}
            onClick={() => showYear(year + 1)}
          >
            ›
          </button>
        </div>
      </div>

      {summaryOpen && (
        <Summary
          rows={inYear}
          prior={rows.filter((r) => r.year === year - 1)}
          year={year}
          asOf={asOf}
          fiscalStartMonth={fiscalStartMonth}
          currency={currency}
        />
      )}

      {summaryOpen && (
        <BudgetHealth
          savings={savings}
          year={year}
          currency={currency}
          pulse={savings.freed}
          onOpen={(assign) => setFunds({ assign })}
        />
      )}
      {funds && (
        <FundsPanel
          data={data}
          savings={savings}
          year={year}
          currency={currency}
          canEdit={canEdit}
          focusAssign={funds.assign}
          onAssign={assignSavings}
          onReturn={(id) => void returnSavings(id)}
          onOpenRenewal={(id) => {
            setFunds(null);
            openRow(id);
          }}
          onClose={() => setFunds(null)}
        />
      )}

      {summaryOpen && (alerts.length > 0 || quiet.length > 0) && (
        <section className="alerts" aria-label="Renewal alerts">
          <div className="ah">
            <span className="ic">
              <BellIcon size={13} />
            </span>
            <b>Renewal alerts</b>
            <span className="meta">
              {attention} need attention
              {alerts.length - attention
                ? ` · ${alerts.length - attention} on track`
                : ""}
              {quiet.length ? ` · ${quiet.length} dismissed or snoozed` : ""}
            </span>
            <span className="rule">
              · 3, 2 and 1 months before each renewal date
            </span>
            <span className="sp" />
          </div>
          {alerts.length > 0 && (
            <ul className="alist">
              {alerts.map((r) => {
                const a = r.alert!;
                const isNew = daysUntil(asOf, a.since) <= 7;
                return (
                  <li key={r.c.id} className={a.missing.length ? "" : "ok"}>
                    <button
                      type="button"
                      className="al"
                      onClick={() => openRow(r.c.id)}
                    >
                      <span className="t">
                        <span className={`ms m${a.milestone}`}>
                          {alertLabel(a.milestone)}
                        </span>
                        {isNew && (
                          <span className="new" title="New this week" />
                        )}
                        <span className="vn">
                          {r.c.vendor || r.c.productOrService}
                        </span>
                      </span>
                      <span className="pd">
                        {r.c.productOrService} ·{" "}
                        {a.milestone === 0
                          ? `${-daysUntil(r.c.renewalDate, asOf)} days overdue`
                          : `due ${new Date(r.c.renewalDate + "T00:00:00").toLocaleDateString("en-US", { month: "short", day: "numeric" })}`}
                      </span>
                      <span className={`msg ${a.missing.length ? "" : "ok"}`}>
                        {a.missing.length ? (
                          <>
                            {a.missing.map((k) => (
                              <span key={k} className="st">
                                {
                                  {
                                    quoteRequested: "Quote request",
                                    quoteReceived: "Quote",
                                    reviewFinalized: "Review",
                                    reqRequested: "Req",
                                  }[k]
                                }
                              </span>
                            ))}
                            not done
                          </>
                        ) : (
                          "✓ On track"
                        )}
                      </span>
                    </button>
                    {canEdit && (
                      <span className="x">
                        <button
                          type="button"
                          onClick={() => acknowledge(r, "snoozed")}
                          aria-label={`Snooze ${r.c.vendor} alert for a week`}
                        >
                          Snooze 1w
                        </button>
                        <button
                          type="button"
                          onClick={() => acknowledge(r, "dismissed")}
                          aria-label={`Dismiss ${r.c.vendor} alert`}
                        >
                          Dismiss
                        </button>
                      </span>
                    )}
                  </li>
                );
              })}
            </ul>
          )}
        </section>
      )}

      <div className="bar">
        <label className="search">
          <svg
            width="14"
            height="14"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2.2"
            aria-hidden
          >
            <circle cx="11" cy="11" r="7" />
            <path d="m20 20-3.5-3.5" />
          </svg>
          <input
            type="search"
            aria-label="Search renewals"
            placeholder="Search vendor, product, comments"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
        </label>
        <div className="chips" role="group" aria-label="Filter renewals">
          {chips.map(([k, label, n, dot]) => (
            <button
              key={k}
              type="button"
              aria-pressed={filter === k}
              onClick={() => setFilter(k)}
            >
              {dot && <span className="dot" style={{ background: dot }} />}
              {label}
              <span className="c">{n}</span>
            </button>
          ))}
        </div>
        <label className="sortby">
          Sort
          <select
            aria-label="Sort renewals"
            value={sort.by === "date" ? "date" : sort.dir === 1 ? "az" : "za"}
            onChange={(e) =>
              setSort(
                e.target.value === "date"
                  ? { by: "date", dir: 1 }
                  : { by: "vendor", dir: e.target.value === "az" ? 1 : -1 },
              )
            }
          >
            <option value="date">Renewal date</option>
            <option value="az">Vendor A–Z</option>
            <option value="za">Vendor Z–A</option>
          </select>
        </label>
        <span className="sp" />
        <button
          type="button"
          className="ghost"
          aria-expanded={summaryOpen}
          aria-label={
            summaryOpen
              ? "Hide summary, budget and alerts"
              : "Show summary, budget and alerts"
          }
          onClick={() => setSummaryOpen(!summaryOpen)}
        >
          {summaryOpen ? "Hide overview" : "Show overview"}
        </button>
        <button
          type="button"
          className="btn"
          disabled={exporting}
          onClick={() => void exportExcel()}
        >
          {exporting ? "Exporting…" : "Export to Excel"}
        </button>
        {canEdit && (
          <div className="split">
            <button
              type="button"
              className="btn pri"
              onClick={() => setDraft(emptyDraft)}
            >
              + Add renewal
            </button>
            <button
              type="button"
              className="btn pri"
              aria-label="More ways to add"
              aria-expanded={menu}
              onClick={() => setMenu((m) => !m)}
            >
              ▾
            </button>
            {menu && (
              <div className="menu" role="menu">
                <p className="mh">
                  FY{year - 1} renewals not yet in FY{year}
                </p>
                {missing.length ? (
                  missing.map((r) => (
                    <button
                      key={r.c.id}
                      type="button"
                      role="menuitem"
                      onClick={() => void carryForward(r)}
                    >
                      <VendorMark vendor={r.c.vendor} size={20} />
                      <span className="mt">
                        {r.c.vendor} ·{" "}
                        <span className="muted">{r.c.productOrService}</span>
                      </span>
                      <kbd>Carry forward</kbd>
                    </button>
                  ))
                ) : (
                  <p className="muted pad">Everything is carried forward.</p>
                )}
                <hr />
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    setMenu(false);
                    setPasting("");
                  }}
                >
                  Paste rows from Excel…
                </button>
                {inYear.length > 0 && (
                  <button
                    type="button"
                    role="menuitem"
                    className="danger"
                    onClick={() => {
                      setMenu(false);
                      setDeleting(true);
                    }}
                  >
                    Delete all FY{year} renewals…
                  </button>
                )}
              </div>
            )}
          </div>
        )}
      </div>

      <RenewalSheet
        rows={shown}
        year={year}
        asOf={asOf}
        currency={currency}
        canEdit={canEdit}
        fresh={fresh}
        filtered={filter !== "all" || !!needle}
        sort={sort}
        setSort={setSort}
        act={{
          save: (id, patch) => void save(id, patch),
          open: openRow,
          comment: (id, el) => {
            const r = el.getBoundingClientRect();
            setPop({
              id,
              x: Math.min(r.left, window.innerWidth - 400),
              y: r.bottom + 4,
            });
          },
          renew: setRenewing,
          reopen,
          problem: (text) => setNotice({ text, error: true }),
        }}
        draft={
          draft && (
            <tr className="draft">
              {(
                [
                  ["vendor", "Vendor"],
                  ["product", "Product"],
                  ["serviceStart", "Start (optional)"],
                  ["renewalDate", "e.g. 12/20/26"],
                ] as const
              ).map(([k, ph], i) => (
                <td key={k}>
                  <input
                    className="dinp"
                    aria-label={`New renewal ${k === "serviceStart" ? "service start" : k === "renewalDate" ? "renewal date" : k}`}
                    placeholder={ph}
                    autoFocus={i === 0}
                    value={draft[k]}
                    onChange={(e) =>
                      setDraft({ ...draft, [k]: e.target.value })
                    }
                    onKeyDown={(e) => {
                      if (e.key === "Enter") void saveDraft();
                      if (e.key === "Escape") setDraft(null);
                    }}
                  />
                  {k === "vendor" && dup && (
                    <span className="dup">
                      Already tracked in FY{year} —{" "}
                      <button
                        type="button"
                        onClick={() => {
                          setDraft(null);
                          openRow(dup.c.id);
                        }}
                      >
                        open it
                      </button>
                    </span>
                  )}
                </td>
              ))}
              <td className="muted">auto</td>
              <td className="muted r">auto</td>
              <td>
                <input
                  className="dinp r"
                  aria-label="New renewal invoiced amount"
                  placeholder="$0"
                  value={draft.invoiced}
                  onChange={(e) =>
                    setDraft({ ...draft, invoiced: e.target.value })
                  }
                  onKeyDown={(e) => {
                    if (e.key === "Enter") void saveDraft();
                    if (e.key === "Escape") setDraft(null);
                  }}
                />
              </td>
              <td colSpan={5} className="muted">
                Progress and comments after saving
              </td>
              <td className="act">
                <button
                  type="button"
                  className="ghost"
                  onClick={() => setDraft(null)}
                >
                  Cancel
                </button>
                <button
                  type="button"
                  className="btn pri sm"
                  disabled={!!dup}
                  onClick={() => void saveDraft()}
                >
                  Save
                </button>
              </td>
            </tr>
          )
        }
      />

      {popRow && pop && (
        <CommentPopover
          row={popRow}
          x={pop.x}
          y={pop.y}
          onClose={() => setPop(null)}
          onPost={async (body) => {
            const ok = await comment(popRow.c.id, body);
            if (ok) setPop(null);
          }}
          onAll={() => openRow(popRow.c.id, "comments")}
          onEdit={editComment}
          canEdit={canEdit}
        />
      )}

      {drawer && drawerRow && (
        <>
          <div className="scrim" onClick={() => setDrawer(null)} />
          <RenewalDrawer
            row={drawerRow}
            lineage={rows
              .filter((r) => r.c.obligationId === drawerRow.c.obligationId)
              .sort((a, b) => a.year - b.year)}
            activity={data.history
              .filter((h) =>
                rows.some(
                  (r) =>
                    r.c.id === h.entityId &&
                    r.c.obligationId === drawerRow.c.obligationId,
                ),
              )
              .map(describeEvent)}
            tab={drawer.tab}
            setTab={(tab) => setDrawer({ ...drawer, tab })}
            position={{
              index: shown.findIndex((r) => r.c.id === drawerRow.c.id),
              count: shown.length,
            }}
            asOf={asOf}
            currency={currency}
            canEdit={canEdit}
            fiscalStartMonth={fiscalStartMonth}
            act={{
              save: (id, patch) => void save(id, patch),
              comment,
              editComment,
              removeHistory,
              move: (row, toYear) =>
                void save(row.c.id, fiscalYearPatch(toYear, fiscalStartMonth), {
                  text: `${row.c.vendor || row.c.productOrService} moved to FY${toYear}.`,
                }),
              renew: setRenewing,
              reopen,
              setStatus: (row, status) =>
                void save(
                  row.c.id,
                  { renewalStatus: status },
                  {
                    message: {
                      text:
                        status === "RETIRED"
                          ? `${row.c.vendor || row.c.productOrService} will not be renewed; future projections stop.${
                              row.c.budgetedCost != null &&
                              Number(row.c.budgetedCost) > 0
                                ? ` +${usd(Number(row.c.budgetedCost), currency)} added to available funds.`
                                : ""
                            }`
                          : "Renewal resumed.",
                    },
                  },
                ),
              remove,
              alert: (row, action) => acknowledge(row, action),
              open: openRow,
              step: (offset) => {
                const i =
                  shown.findIndex((r) => r.c.id === drawerRow.c.id) + offset;
                if (shown[i]) setDrawer({ id: shown[i].c.id, tab: drawer.tab });
              },
              close: () => setDrawer(null),
            }}
          />
        </>
      )}

      {renewing && (
        <RenewDialog
          row={renewing}
          onCancel={() => setRenewing(null)}
          onRenew={(next) => renew(renewing, next)}
          onOpenNext={() => {
            setRenewing(null);
            if (renewing.next) openRow(renewing.next.id);
          }}
        />
      )}
      {pasting !== null && (
        <div
          className="modal"
          role="dialog"
          aria-modal="true"
          aria-label="Paste renewals from Excel"
        >
          <div className="mbox">
            <div className="mh">
              <div>
                <h2>Paste rows from Excel</h2>
                <p>
                  Columns: Vendor, Product, Renewal date, Status, Current
                  amount, Renewal amount, Reseller, Co-op, Contract #, Co-op
                  expiration, Comments. Rows go into FY{year}.
                </p>
              </div>
            </div>
            <textarea
              className="paste"
              aria-label="Rows copied from Excel"
              value={pasting}
              onChange={(e) => setPasting(e.target.value)}
              autoFocus
            />
            <div className="mf">
              <span className="muted">
                {parsePastedRenewals(pasting).length} rows recognized
              </span>
              <span className="sp" />
              <button
                type="button"
                className="ghost"
                onClick={() => setPasting(null)}
              >
                Cancel
              </button>
              <button
                type="button"
                className="btn pri"
                disabled={!parsePastedRenewals(pasting).length}
                onClick={() => void addPasted(pasting)}
              >
                Add rows
              </button>
            </div>
          </div>
        </div>
      )}
      {deleting && (
        <div
          className="modal"
          role="alertdialog"
          aria-modal="true"
          aria-label={`Delete FY${year} renewals`}
        >
          <div className="mbox">
            <div className="mh">
              <div>
                <h2>Delete all FY{year} renewals?</h2>
                <p>
                  This removes {inYear.length} renewals with their comments.
                  Other years keep their records. The deleted records are kept
                  in the change log, but there is no one-click Undo.
                </p>
              </div>
            </div>
            <div className="mf">
              <span className="sp" />
              <button
                type="button"
                className="ghost"
                onClick={() => setDeleting(false)}
              >
                Cancel
              </button>
              <button type="button" className="btn danger" onClick={deleteYear}>
                Delete FY{year}
              </button>
            </div>
          </div>
        </div>
      )}
      <NoticeBar notice={notice} onClose={clearNotice} />
    </div>
  );
}

/** A per-browser show/hide choice; nothing is saved for other people. */
function usePreference(key: string): [boolean, (open: boolean) => void] {
  const subscribe = (notify: () => void) => {
    window.addEventListener("storage", notify);
    window.addEventListener("rn-preference", notify);
    return () => {
      window.removeEventListener("storage", notify);
      window.removeEventListener("rn-preference", notify);
    };
  };
  const open = useSyncExternalStore(
    subscribe,
    () => localStorage.getItem(key) !== "hidden",
    () => true,
  );
  return [
    open,
    (next) => {
      localStorage.setItem(key, next ? "shown" : "hidden");
      window.dispatchEvent(new Event("rn-preference"));
    },
  ];
}

const shiftDays = (date: string, days: number) =>
  new Date(Date.parse(date) + days * 86400000).toISOString().slice(0, 10);

function Summary({
  rows,
  prior,
  year,
  asOf,
  fiscalStartMonth,
  currency,
}: {
  rows: Row[];
  prior: Row[];
  year: number;
  asOf: string;
  fiscalStartMonth: number;
  currency: string;
}) {
  const amount = (r: Row) => Number(r.projected ?? 0);
  const total = rows.reduce((t, r) => t + amount(r), 0);
  const invoiced = rows.reduce((t, r) => t + Number(r.c.confirmedCost ?? 0), 0);
  const priorTotal = prior.reduce((t, r) => t + amount(r), 0);
  const change = priorTotal ? ((total - priorTotal) / priorTotal) * 100 : null;
  const renewed = rows.filter((r) => r.state === "renewed");
  const open = rows.filter((r) => r.state === "open");
  const renewedAmount = renewed.reduce((t, r) => t + amount(r), 0);
  const due = open.filter((r) => daysUntil(r.c.renewalDate, asOf) <= 90);
  const overdue = open.filter((r) => daysUntil(r.c.renewalDate, asOf) < 0);
  const pct = (v: number) => (total ? (v / total) * 100 : 0);
  // Twelve fiscal months, starting with the fiscal start month.
  const startYear = year - (fiscalStartMonth === 1 ? 0 : 1);
  const slot = (date: string, offset = 0) =>
    (Number(date.slice(0, 4)) + offset - startYear) * 12 +
    Number(date.slice(5, 7)) -
    fiscalStartMonth;
  const months = Array.from({ length: 12 }, (_, i) => ({
    i,
    prev: 0,
    open: 0,
    done: 0,
  }));
  for (const r of rows) {
    const i = slot(r.c.renewalDate);
    if (i >= 0 && i < 12)
      months[i][r.state === "renewed" ? "done" : "open"] += amount(r);
  }
  for (const r of prior) {
    const i = slot(r.c.renewalDate, 1);
    if (i >= 0 && i < 12) months[i].prev += amount(r);
  }
  const mx = Math.max(
    1,
    ...months.map((m) => Math.max(m.prev, m.open + m.done)),
  );
  const W = 640,
    H = 118,
    bw = W / 12,
    ch = H - 18;
  const today = slot(asOf) + Number(asOf.slice(8)) / 31;
  return (
    <section className="summary" aria-label={`FY${year} summary`}>
      <div className="kpi">
        <p className="k">FY{year} projected spend</p>
        <p className="v">{compact(total)}</p>
        <p className="s">
          {change === null ? (
            "No prior-year records"
          ) : (
            <>
              <span className={`delta ${change >= 0 ? "up" : "dn"}`}>
                {change >= 0 ? "▲" : "▼"} {Math.abs(change).toFixed(1)}%
              </span>{" "}
              vs FY{year - 1} {compact(priorTotal)}
            </>
          )}
        </p>
        <p className="s">{compact(invoiced)} invoiced so far</p>
      </div>
      <div className="kpi">
        <p className="k">Renewed</p>
        <p className="v">
          {renewed.length}
          <small> / {rows.length}</small>
        </p>
        <div className="prog" aria-hidden>
          <i
            style={{
              width: `${pct(renewedAmount)}%`,
              background: "var(--positive)",
            }}
          />
          <i
            style={{
              width: `${pct(total - renewedAmount)}%`,
              background: "var(--bar-open)",
            }}
          />
        </div>
        <p className="s">{pct(renewedAmount).toFixed(0)}% of dollars renewed</p>
      </div>
      <div className="kpi">
        <p className="k">Due in next 90 days</p>
        <p className="v">{due.length}</p>
        <p className="s">
          {compact(due.reduce((t, r) => t + amount(r), 0))}
          {overdue.length > 0 && (
            <span className="bad"> · {overdue.length} overdue</span>
          )}
        </p>
      </div>
      <div className="kpi">
        <p className="k">Open renewal progress</p>
        <div className="funnel">
          {progressFlags.map((k) => {
            const n = open.filter((r) => r.c[k]).length;
            return (
              <div key={k} className="fr">
                <span>
                  {
                    {
                      quoteRequested: "Quote requested",
                      quoteReceived: "Quote received",
                      reviewFinalized: "Finalized review",
                      reqRequested: "Req requested",
                    }[k]
                  }
                </span>
                <span className="t">
                  <i
                    style={{
                      width: `${open.length ? (n / open.length) * 100 : 0}%`,
                    }}
                  />
                </span>
                <b>
                  {n}/{open.length}
                </b>
              </div>
            );
          })}
        </div>
      </div>
      <div className="chart">
        <p className="k">
          Renewals by month
          <span className="lg">
            <i style={{ background: "var(--bar-prev)" }} />
            FY{year - 1}
          </span>
          <span className="lg">
            <i style={{ background: "var(--bar-done)" }} />
            Renewed
          </span>
          <span className="lg">
            <i style={{ background: "var(--bar-open)" }} />
            Open
          </span>
        </p>
        <svg
          viewBox={`0 0 ${W} ${H}`}
          preserveAspectRatio="none"
          role="img"
          aria-label={`FY${year} renewal dollars by month compared with FY${year - 1}`}
        >
          {months.map((m) => {
            const x = m.i * bw,
              hp = (m.prev / mx) * ch,
              hd = (m.done / mx) * ch,
              ho = (m.open / mx) * ch;
            const label = monthNames[(fiscalStartMonth - 1 + m.i) % 12];
            return (
              <g key={m.i}>
                <rect
                  x={x + bw * 0.18}
                  y={ch - hp}
                  width={bw * 0.26}
                  height={hp}
                  rx={2}
                  fill="var(--bar-prev)"
                >
                  <title>{`${label} FY${year - 1}: ${usd(m.prev, currency)}`}</title>
                </rect>
                <rect
                  x={x + bw * 0.48}
                  y={ch - hd - ho}
                  width={bw * 0.34}
                  height={ho}
                  rx={2}
                  fill="var(--bar-open)"
                >
                  <title>{`${label} open: ${usd(m.open, currency)}`}</title>
                </rect>
                <rect
                  x={x + bw * 0.48}
                  y={ch - hd}
                  width={bw * 0.34}
                  height={hd}
                  rx={2}
                  fill="var(--bar-done)"
                >
                  <title>{`${label} renewed: ${usd(m.done, currency)}`}</title>
                </rect>
                <text x={x + bw / 2} y={H - 4} textAnchor="middle">
                  {label}
                </text>
              </g>
            );
          })}
          {today > 0 && today < 12 && (
            <g>
              <line
                x1={today * bw}
                x2={today * bw}
                y1={0}
                y2={ch}
                stroke="var(--destructive)"
                strokeDasharray="3 3"
                strokeWidth={1.2}
              />
              <text x={today * bw + 4} y={10} className="today">
                Today
              </text>
            </g>
          )}
        </svg>
      </div>
    </section>
  );
}

function RenewDialog({
  row,
  onCancel,
  onRenew,
  onOpenNext,
}: {
  row: Row;
  onCancel: () => void;
  onRenew: (createNext: boolean) => void;
  onOpenNext: () => void;
}) {
  const { c } = row;
  const next = row.year + 1;
  const short = (d: string) =>
    new Date(d + "T00:00:00").toLocaleDateString("en-US", {
      month: "short",
      day: "numeric",
      year: "numeric",
    });
  useEffect(() => {
    const key = (e: KeyboardEvent) => e.key === "Escape" && onCancel();
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, [onCancel]);
  return (
    <div
      className="modal"
      role="dialog"
      aria-modal="true"
      aria-labelledby="renew-title"
      onClick={(e) => e.target === e.currentTarget && onCancel()}
    >
      <div className="mbox">
        <div className="mh">
          <span className="badge" aria-hidden>
            ✓
          </span>
          <div>
            <h2 id="renew-title">
              Mark {c.vendor || c.productOrService} renewed
            </h2>
            <p>
              {c.productOrService} stays in FY{row.year}
              {c.confirmedCost !== null
                ? ` at ${usd(Number(c.confirmedCost))}`
                : ""}
              .
            </p>
          </div>
        </div>
        {row.next ? (
          <>
            <p className="warnline">
              An FY{next} renewal for this product already exists, so another
              one won&apos;t be created.
            </p>
            <div className="mf">
              <span className="sp" />
              <button type="button" className="ghost" onClick={onCancel}>
                Cancel
              </button>
              <button type="button" className="btn" onClick={onOpenNext}>
                Open FY{next} renewal
              </button>
              <button
                type="button"
                className="btn pri"
                autoFocus
                onClick={() => onRenew(false)}
              >
                Mark renewed
              </button>
            </div>
          </>
        ) : (
          <>
            <p className="q">Create the FY{next} renewal now?</p>
            <div className="carry">
              <div>
                <h4>Carried forward</h4>
                <ul>
                  <li>
                    <span>Vendor and product</span>
                    <span>same</span>
                  </li>
                  <li>
                    <span>Service start</span>
                    <span>{short(shiftYears(c.serviceStart, 1))}</span>
                  </li>
                  <li>
                    <span>Renewal date</span>
                    <span>{short(shiftYears(c.renewalDate, 1))}</span>
                  </li>
                  <li>
                    <span>Reseller and co-op</span>
                    <span>
                      {[c.reseller, c.coOpAgreement]
                        .filter(Boolean)
                        .join(" · ") || "—"}
                    </span>
                  </li>
                  <li>
                    <span>FY{row.year} invoiced</span>
                    <span>becomes last year</span>
                  </li>
                </ul>
              </div>
              <div>
                <h4>Starts fresh</h4>
                <ul>
                  <li>
                    <span>FY{next} invoiced</span>
                    <span>blank</span>
                  </li>
                  <li>
                    <span>Quote requested and received</span>
                    <span>No</span>
                  </li>
                  <li>
                    <span>Finalized review</span>
                    <span>No</span>
                  </li>
                  <li>
                    <span>Req requested</span>
                    <span>No</span>
                  </li>
                  <li>
                    <span>Comments</span>
                    <span>new thread</span>
                  </li>
                </ul>
              </div>
              <p className="foot">
                FY{row.year} comments and history stay with FY{row.year} and
                remain visible from the new record.
              </p>
            </div>
            <div className="mf">
              <span className="sp" />
              <button type="button" className="ghost" onClick={onCancel}>
                Cancel
              </button>
              <button
                type="button"
                className="btn"
                onClick={() => onRenew(false)}
              >
                Just mark renewed
              </button>
              <button
                type="button"
                className="btn pri"
                autoFocus
                onClick={() => onRenew(true)}
              >
                Renew &amp; create FY{next}
              </button>
            </div>
          </>
        )}
      </div>
    </div>
  );
}

function CommentPopover({
  row,
  x,
  y,
  onClose,
  onPost,
  onAll,
  onEdit,
  canEdit,
}: {
  row: Row;
  x: number;
  y: number;
  onClose: () => void;
  onPost: (body: string) => Promise<void>;
  onEdit: (commentId: string, body: string) => Promise<boolean>;
  canEdit: boolean;
  onAll: () => void;
}) {
  const [text, setText] = useState("");
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const away = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) onClose();
    };
    const key = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    setTimeout(() => document.addEventListener("mousedown", away));
    window.addEventListener("keydown", key);
    return () => {
      document.removeEventListener("mousedown", away);
      window.removeEventListener("keydown", key);
    };
  }, [onClose]);
  const recent = row.comments.slice(-3);
  const top = Math.min(y, window.innerHeight - 330);
  return (
    <div
      className="cpop"
      ref={ref}
      role="dialog"
      aria-label={`Comments for ${row.c.vendor || row.c.productOrService}`}
      style={{ left: Math.max(8, x), top }}
    >
      <div className="list">
        {row.c.notes && !recent.length && <p className="body">{row.c.notes}</p>}
        {recent.length ? (
          recent.map((x) => (
            <CommentItem
              key={x.id}
              comment={x}
              canEdit={canEdit}
              onSave={(body) => onEdit(x.id, body)}
              stamp={(iso) =>
                new Date(iso).toLocaleString("en-US", {
                  month: "short",
                  day: "numeric",
                  hour: "numeric",
                  minute: "2-digit",
                })
              }
            />
          ))
        ) : (
          <p className="muted">No comments yet for FY{row.year}.</p>
        )}
      </div>
      <div className="composer">
        <textarea
          autoFocus
          aria-label="New comment"
          placeholder="Add a comment… (Enter to post)"
          value={text}
          onChange={(e) => setText(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter" && !e.shiftKey) {
              e.preventDefault();
              if (text.trim()) void onPost(text.trim());
            }
          }}
        />
      </div>
      <div className="foot">
        <span>
          {row.comments.length} comment{row.comments.length === 1 ? "" : "s"}{" "}
          this year
        </span>
        <button type="button" className="link" onClick={onAll}>
          Full history
        </button>
      </div>
    </div>
  );
}
