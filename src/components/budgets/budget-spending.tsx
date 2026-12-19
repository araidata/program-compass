"use client";
import type { SavingsAllocation } from "@/lib/domain/renewal-savings";
import "@/app/styles/budget-spending.css";
import Link from "next/link";
import { useEffect, useMemo, useRef, useState } from "react";
import { readCell } from "@/lib/domain/budget-planner";
import {
  entryWorksheets,
  type BudgetAccount,
  type BudgetLine,
  type BudgetPlan,
} from "@/lib/domain/budgets";
import {
  fromCents,
  inPlanYear,
  lineFunding,
  lineUse,
  movable,
  spendingTotals,
  toCents,
  yearElapsed,
  type BudgetSpend,
  type BudgetTransfer,
  type Category,
  type CategoryTotals,
  type SpendInput,
  type SpendingData,
  type SpendStatus,
  type TransferInput,
} from "@/lib/domain/budget-spending";

type Toast = (message: string, undo?: () => void) => void;
type Saved = SpendingData & { id?: string };
type Sheet =
  | { kind: "spend"; edit?: BudgetSpend; category?: Category }
  | {
      kind: "move";
      edit?: BudgetTransfer;
      preset?: Partial<
        Pick<TransferInput, "fromWorksheet" | "toWorksheet" | "reason">
      > & {
        cents?: number;
      };
    };

async function post(body: unknown): Promise<Saved> {
  const response = await fetch("/api/budgets/spending", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  const result = await response.json().catch(() => null);
  if (!response.ok)
    throw new Error(result?.error?.message ?? "The change could not be saved");
  return result.data as Saved;
}

const money = (cents: number, currency: string, decimals = 0) =>
  new Intl.NumberFormat("en-US", {
    style: "currency",
    currency,
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  })
    .format(cents / 100)
    .replace("-", "−");
const compact = (cents: number, currency: string) =>
  new Intl.NumberFormat("en-US", {
    style: "currency",
    currency,
    notation: "compact",
    maximumFractionDigits: 1,
  }).format(cents / 100);
const signed = (cents: number, currency: string) =>
  `${cents > 0 ? "+" : ""}${money(cents, currency)}`;
const pct = (part: number, whole: number) =>
  whole > 0 ? Math.round((part / whole) * 100) : 0;
const longDate = (d: string) =>
  new Date(`${d}T12:00:00`).toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
  });
/** "1,250.5" → "1250.50"; null when it is not a usable amount. */
function parseAmount(text: string) {
  const clean = text.replace(/[$,\s]/g, "");
  if (!/^\d{1,14}(\.\d{0,2})?$/.test(clean)) return null;
  const cents = toCents(clean.endsWith(".") ? clean.slice(0, -1) : clean);
  return cents > 0 ? cents : null;
}
const typing = () =>
  /^(INPUT|SELECT|TEXTAREA)$/.test(document.activeElement?.tagName ?? "") ||
  !!document.querySelector("dialog[open]");

function standing(v: CategoryTotals, currency: string) {
  if (v.available < 0)
    return ["bad", `Over by ${money(-v.available, currency)}`] as const;
  if (v.funding <= 0) return ["n", "No funding"] as const;
  if (v.available === 0) return ["n", "Fully used"] as const;
  if (v.available < v.funding * 0.1)
    return ["warn", `${pct(v.available, v.funding)}% left`] as const;
  return ["ok", "Available"] as const;
}

/** Spent, committed and any overage on one track, with the year-elapsed tick. */
function Bar({
  v,
  elapsed,
  added = 0,
  label,
}: {
  v: Pick<CategoryTotals, "funding" | "spent" | "committed">;
  elapsed?: number;
  added?: number;
  label?: string;
}) {
  const used = v.spent + v.committed;
  const width = Math.max(v.funding, used + added, 1);
  const w = (n: number) => `${(Math.max(0, n) / width) * 100}%`;
  const spent = Math.min(v.spent, Math.max(0, v.funding));
  const committed = Math.min(v.committed, Math.max(0, v.funding - spent));
  const over = Math.max(0, used - Math.max(0, v.funding));
  return (
    <div className="bar" role={label ? "img" : undefined} aria-label={label}>
      <i className="s" style={{ width: w(spent) }} />
      <i className="c" style={{ width: w(committed) }} />
      {over > 0 && <i className="o" style={{ width: w(over) }} />}
      {added > 0 && <i className="n" style={{ width: w(added) }} />}
      {elapsed !== undefined && v.funding > 0 && (
        <span
          className="pace"
          style={{ left: w(elapsed * v.funding) }}
          title={`${Math.round(elapsed * 100)}% of the fiscal year has passed`}
        />
      )}
    </div>
  );
}

export function BudgetSpending({
  plan,
  plans,
  onPlan,
  lines,
  accounts,
  data,
  setData,
  canEdit,
  today,
  toast,
}: {
  plan: BudgetPlan;
  plans: BudgetPlan[];
  onPlan: (id: string) => void;
  lines: BudgetLine[];
  accounts: BudgetAccount[];
  data: SpendingData;
  setData: (data: SpendingData) => void;
  canEdit: boolean;
  today: string;
  toast: Toast;
}) {
  const [sheet, setSheet] = useState<Sheet | null>(null);
  const [open, setOpen] = useState<Category | null>(null);
  const [mode, setMode] = useState<"spend" | "move">("spend");
  const [flash, setFlash] = useState<string>();
  const [search, setSearch] = useState("");
  const [category, setCategory] = useState<Category | "">("");
  const [status, setStatus] = useState<SpendStatus | "">("");
  const currency = plan.currency;
  const planLines = lines.filter((l) => l.planId === plan.id);
  const { categories, total } = spendingTotals(plan.id, planLines, data);
  const elapsed = yearElapsed(plan, today);
  const spends = data.spends.filter((s) => s.planId === plan.id);
  const transfers = data.transfers.filter((t) => t.planId === plan.id);
  const savings = (data.savings ?? []).filter((a) => a.planId === plan.id);
  const code = (w: Category) =>
    accounts.find((a) => a.worksheet === w && a.active)?.code ?? "";
  const lineName = (id: string | null) => {
    const line = id && planLines.find((l) => l.id === id);
    return line ? String(readCell(line, "name")) : null;
  };

  async function send(body: unknown, done: (saved: Saved) => void) {
    const saved = await post(body);
    setData({
      spends: saved.spends,
      transfers: saved.transfers,
      savings: saved.savings ?? data.savings,
    });
    done(saved);
  }
  /** Undo runs the opposite request; a failure is reported, never silent. */
  function undoWith(run: () => Promise<unknown>) {
    return () =>
      void run().catch((e: Error) => toast(`Undo failed: ${e.message}`));
  }
  const spendValues = (s: BudgetSpend): SpendInput => ({
    planId: s.planId,
    worksheet: s.worksheet,
    lineId: s.lineId,
    spentOn: s.spentOn,
    description: s.description,
    vendor: s.vendor,
    reference: s.reference,
    amount: s.amount,
    status: s.status,
  });
  const moveValues = (t: BudgetTransfer): TransferInput => ({
    planId: t.planId,
    fromWorksheet: t.fromWorksheet,
    toWorksheet: t.toWorksheet,
    amount: t.amount,
    movedOn: t.movedOn,
    reason: t.reason,
  });
  const latest = (list: { id: string; revision: string }[], id: string) =>
    list.find((x) => x.id === id)?.revision;

  async function saveSpend(values: SpendInput, edit?: BudgetSpend) {
    await send(
      {
        operation: "spend",
        values,
        id: edit?.id,
        revision: edit?.revision,
      },
      (saved) => {
        const id = saved.id!;
        const left = spendingTotals(plan.id, planLines, saved).categories[
          values.worksheet
        ].available;
        setSheet(null);
        setMode("spend");
        setFlash(id);
        toast(
          `${edit ? "Updated" : "Logged"} ${money(toCents(values.amount), currency, 2)} · ${values.worksheet} ${left < 0 ? `is ${money(-left, currency)} over` : `has ${money(left, currency)} left`}`,
          undoWith(() =>
            edit
              ? send(
                  {
                    operation: "spend",
                    values: spendValues(edit),
                    id,
                    revision: latest(saved.spends, id),
                  },
                  () => {},
                )
              : send(
                  {
                    operation: "spend-delete",
                    id,
                    revision: latest(saved.spends, id),
                  },
                  () => {},
                ),
          ),
        );
      },
    );
  }
  async function removeSpend(s: BudgetSpend) {
    await send(
      { operation: "spend-delete", id: s.id, revision: s.revision },
      () => {
        setSheet(null);
        toast(
          `Deleted ${money(toCents(s.amount), currency, 2)} from ${s.worksheet}`,
          undoWith(() =>
            send({ operation: "spend", values: spendValues(s) }, () => {}),
          ),
        );
      },
    );
  }
  async function saveMove(values: TransferInput, edit?: BudgetTransfer) {
    await send(
      {
        operation: "transfer",
        values,
        id: edit?.id,
        revision: edit?.revision,
      },
      (saved) => {
        const id = saved.id!;
        setSheet(null);
        setMode("move");
        setFlash(id);
        toast(
          `Moved ${money(toCents(values.amount), currency, 2)} from ${values.fromWorksheet} to ${values.toWorksheet}`,
          undoWith(() =>
            edit
              ? send(
                  {
                    operation: "transfer",
                    values: moveValues(edit),
                    id,
                    revision: latest(saved.transfers, id),
                  },
                  () => {},
                )
              : send(
                  {
                    operation: "transfer-delete",
                    id,
                    revision: latest(saved.transfers, id),
                  },
                  () => {},
                ),
          ),
        );
      },
    );
  }
  async function removeMove(t: BudgetTransfer) {
    await send(
      { operation: "transfer-delete", id: t.id, revision: t.revision },
      () => {
        setSheet(null);
        toast(
          `Removed the ${money(toCents(t.amount), currency, 2)} move`,
          undoWith(() =>
            send({ operation: "transfer", values: moveValues(t) }, () => {}),
          ),
        );
      },
    );
  }

  const openSpend = (c?: Category) => {
    setOpen(null);
    setSheet({ kind: "spend", category: c });
  };
  const openMove = (preset?: Extract<Sheet, { kind: "move" }>["preset"]) => {
    setOpen(null);
    setSheet({ kind: "move", preset });
  };
  useEffect(() => {
    if (!canEdit) return;
    const key = (e: KeyboardEvent) => {
      if (e.ctrlKey || e.metaKey || e.altKey || typing()) return;
      if (e.key === "n" || e.key === "N") {
        e.preventDefault();
        openSpend();
      }
      if (e.key === "m" || e.key === "M") {
        e.preventDefault();
        openMove();
      }
    };
    addEventListener("keydown", key);
    return () => removeEventListener("keydown", key);
  }, [canEdit]);

  const used = total.spent + total.committed;
  const gap = Math.round((elapsed - used / Math.max(1, total.funding)) * 100);
  const overs = entryWorksheets.filter((w) => categories[w].available < 0);

  return (
    <div className="spd">
      <div className="spd-bar">
        <label>
          <span>Fiscal year</span>
          <select value={plan.id} onChange={(e) => onPlan(e.target.value)}>
            {[...plans].reverse().map((p) => (
              <option key={p.id} value={p.id}>
                {p.label}
              </option>
            ))}
          </select>
        </label>
        <span className="mut">
          {longDate(plan.periodStart)} – {longDate(plan.periodEnd)}
        </span>
        <span className="sp" />
        {canEdit && (
          <>
            <button type="button" className="btn" onClick={() => openMove()}>
              Move funds <kbd>M</kbd>
            </button>
            <button type="button" className="btn p" onClick={() => openSpend()}>
              + Log expenditure <kbd>N</kbd>
            </button>
          </>
        )}
      </div>

      <section className="card spd-hero" aria-label={`${plan.label} funding`}>
        <div className="left">
          <p className="eyebrow">{plan.label} budget available</p>
          <div className="big">
            <span className={total.available < 0 ? "neg" : ""}>
              {money(total.available, currency)}
            </span>
            <small>of {money(total.funding, currency)}</small>
          </div>
          <Bar
            v={total}
            elapsed={elapsed}
            label={`${money(total.spent, currency)} spent, ${money(total.committed, currency)} committed, ${money(total.available, currency)} available`}
          />
          <dl className="legend">
            <div>
              <dt>
                <i className="sw s" />
                Spent
              </dt>
              <dd>{money(total.spent, currency)}</dd>
            </div>
            <div>
              <dt>
                <i className="sw c" />
                Committed
              </dt>
              <dd>{money(total.committed, currency)}</dd>
            </div>
            <div>
              <dt>
                <i className="sw a" />
                Available
              </dt>
              <dd>{money(total.available, currency)}</dd>
            </div>
            <div>
              <dt>
                <i className="sw p" />
                Year elapsed
              </dt>
              <dd>{Math.round(elapsed * 100)}%</dd>
            </div>
          </dl>
          <p className="insight">
            {total.funding <= 0 ? (
              "Add amounts to this year's budget items to fund spending."
            ) : (
              <>
                <b>{pct(used, total.funding)}% used</b>
                {elapsed <= 0
                  ? " before the year begins."
                  : elapsed >= 1
                    ? " at the close of the year."
                    : ` with ${Math.round(elapsed * 100)}% of the year gone${Math.abs(gap) < 3 ? ", close to an even pace." : gap > 0 ? `, ${gap} points under an even pace.` : `, ${-gap} points ahead of an even pace. Annual renewals paid early make this normal.`}`}
                {overs.length > 0 && (
                  <>
                    {" "}
                    <b className="neg">
                      {overs.join(", ")} {overs.length > 1 ? "are" : "is"} over
                    </b>
                    {total.available >= 0
                      ? "; the overall budget still covers it."
                      : "."}
                  </>
                )}
              </>
            )}
          </p>
        </div>
        <Curve
          plan={plan}
          spends={spends}
          funding={total.funding}
          elapsed={elapsed}
        />
      </section>

      {savings.length > 0 && (
        <RenewalSavings savings={savings} currency={currency} />
      )}

      <section className="card" aria-labelledby="spd-cats">
        <div className="ph">
          <h2 id="spd-cats">Funding by category</h2>
          <span className="mut">
            Planned items guide spending; the category total is what&apos;s
            available.
          </span>
        </div>
        <table className="cats">
          <thead>
            <tr>
              <th>Category</th>
              <th className="l">Used</th>
              <th>Budget</th>
              <th>Moved</th>
              <th>Spent</th>
              <th>Committed</th>
              <th>Available</th>
              <th>
                <span className="vh">Standing</span>
              </th>
            </tr>
          </thead>
          <tbody>
            {entryWorksheets.map((w) => {
              const v = categories[w];
              const [tone, label] = standing(v, currency);
              const items = planLines.filter((l) => l.worksheet === w).length;
              return (
                <tr
                  key={w}
                  tabIndex={0}
                  aria-selected={open === w}
                  onClick={() => setOpen(w)}
                  onKeyDown={(e) => e.key === "Enter" && setOpen(w)}
                >
                  <td className="name">
                    <b>{w}</b>
                    <span>
                      {[
                        code(w),
                        `${items} planned ${items === 1 ? "item" : "items"}`,
                      ]
                        .filter(Boolean)
                        .join(" · ")}
                    </span>
                  </td>
                  <td className="used">
                    <Bar v={v} elapsed={elapsed} />
                    <span className="cap">
                      {pct(v.spent + v.committed, v.funding)}% of{" "}
                      {money(v.funding, currency)}
                    </span>
                  </td>
                  <td className="mut">{money(v.budget, currency)}</td>
                  <td>
                    {(v.moved !== 0 || !v.savings) && (
                      <Moved cents={v.moved} currency={currency} />
                    )}
                    {v.savings > 0 && (
                      <span
                        className="sav"
                        title="Renewal savings added to this category"
                      >
                        ♻ {signed(v.savings, currency)}
                      </span>
                    )}
                  </td>
                  <td>{money(v.spent, currency)}</td>
                  <td className="mut">
                    {v.committed ? money(v.committed, currency) : "—"}
                  </td>
                  <td>
                    <b className={`avail${v.available < 0 ? " neg" : ""}`}>
                      {money(v.available, currency)}
                    </b>
                  </td>
                  <td>
                    <span className={`chip ${tone}`}>{label}</span>
                  </td>
                </tr>
              );
            })}
          </tbody>
          <tfoot>
            <tr>
              <td>Overall budget</td>
              <td className="used">
                <Bar v={total} elapsed={elapsed} />
              </td>
              <td>{money(total.budget, currency)}</td>
              <td className={total.savings ? "" : "mut"}>
                {total.savings ? (
                  <span className="sav">
                    ♻ {signed(total.savings, currency)}
                  </span>
                ) : (
                  "—"
                )}
              </td>
              <td>{money(total.spent, currency)}</td>
              <td>{money(total.committed, currency)}</td>
              <td>
                <b className={`avail${total.available < 0 ? " neg" : ""}`}>
                  {money(total.available, currency)}
                </b>
              </td>
              <td />
            </tr>
          </tfoot>
        </table>
      </section>

      <Activity
        mode={mode}
        setMode={setMode}
        spends={spends}
        transfers={transfers}
        search={search}
        setSearch={setSearch}
        category={category}
        setCategory={setCategory}
        status={status}
        setStatus={setStatus}
        currency={currency}
        flash={flash}
        lineName={lineName}
        onSpend={(s) => setSheet({ kind: "spend", edit: s })}
        onMove={(t) => setSheet({ kind: "move", edit: t })}
        canEdit={canEdit}
      />

      {open && (
        <CategoryPanel
          key={open}
          category={open}
          v={categories[open]}
          elapsed={elapsed}
          lines={planLines.filter((l) => l.worksheet === open)}
          spends={spends.filter((s) => s.worksheet === open)}
          transfers={transfers.filter(
            (t) => t.fromWorksheet === open || t.toWorksheet === open,
          )}
          savings={savings.filter((a) => a.toWorksheet === open)}
          currency={currency}
          canEdit={canEdit}
          lineName={lineName}
          onClose={() => setOpen(null)}
          onLog={() => openSpend(open)}
          onMove={() =>
            openMove(
              categories[open].available > 0
                ? { fromWorksheet: open }
                : { toWorksheet: open },
            )
          }
          onCover={() =>
            openMove({
              toWorksheet: open,
              cents: -categories[open].available,
              reason: `Cover ${open} overage`,
            })
          }
        />
      )}
      {sheet?.kind === "spend" && (
        <SpendSheet
          key={sheet.edit?.id ?? "new"}
          plan={plan}
          lines={planLines}
          data={data}
          edit={sheet.edit}
          initialCategory={sheet.category ?? open ?? entryWorksheets[0]}
          today={today}
          onClose={() => setSheet(null)}
          onSave={saveSpend}
          onDelete={removeSpend}
        />
      )}
      {sheet?.kind === "move" && (
        <MoveSheet
          key={sheet.edit?.id ?? "new"}
          plan={plan}
          lines={planLines}
          data={data}
          edit={sheet.edit}
          preset={sheet.preset}
          today={today}
          onClose={() => setSheet(null)}
          onSave={saveMove}
          onDelete={removeMove}
        />
      )}
    </div>
  );
}

function Moved({ cents, currency }: { cents: number; currency: string }) {
  return cents ? (
    <span className={`moved ${cents > 0 ? "up" : "dn"}`}>
      {signed(cents, currency)}
    </span>
  ) : (
    <span className="mut">—</span>
  );
}

/** Renewal savings added to this year: what each assignment is for and which renewals paid for it. */
function RenewalSavings({
  savings,
  currency,
}: {
  savings: SavingsAllocation[];
  currency: string;
}) {
  const total = savings.reduce((t, a) => t + toCents(a.amount), 0);
  const vendors = [
    ...new Set(savings.flatMap((a) => a.sources.map((s) => s.vendor))),
  ];
  return (
    <section className="card savings" aria-labelledby="spd-sav">
      <div className="ph">
        <h2 id="spd-sav">
          <span aria-hidden>♻</span> Renewal savings
          <b>+{money(total, currency)}</b>
        </h2>
        <span className="mut">
          Budget that renewals didn&apos;t need, from {vendors.join(", ")}.{" "}
          <Link href="/renewals">Manage in Maintenance &amp; Renewals</Link>
        </span>
      </div>
      <ul>
        {savings.map((a) => (
          <li key={a.id}>
            <div>
              <b>{a.reason}</b>
              <span className="mut">
                {a.toWorksheet} · {longDate(a.movedOn)}
              </span>
            </div>
            <div className="from">
              {a.sources.map((s) => (
                <span
                  key={s.cycleId}
                  className="src"
                  title={`${s.vendor} · ${s.product}`}
                >
                  {s.vendor || s.product} {money(toCents(s.amount), currency)}
                </span>
              ))}
            </div>
            <b className="sav">{signed(toCents(a.amount), currency)}</b>
          </li>
        ))}
      </ul>
    </section>
  );
}

/** Cumulative spending by month against the year's funding and an even pace. */
function Curve({
  plan,
  spends,
  funding,
  elapsed,
}: {
  plan: BudgetPlan;
  spends: BudgetSpend[];
  funding: number;
  elapsed: number;
}) {
  const [tip, setTip] = useState<{ i: number; x: number; y: number } | null>(
    null,
  );
  const start = new Date(`${plan.periodStart}T12:00:00Z`);
  const months = Array.from({ length: 12 }, (_, i) => {
    const d = new Date(
      Date.UTC(start.getUTCFullYear(), start.getUTCMonth() + i, 1),
    );
    return {
      label: d.toLocaleDateString("en-US", { month: "short", timeZone: "UTC" }),
      long: d.toLocaleDateString("en-US", {
        month: "long",
        year: "numeric",
        timeZone: "UTC",
      }),
      spent: 0,
      committed: 0,
    };
  });
  const index = (date: string) =>
    (Number(date.slice(0, 4)) - start.getUTCFullYear()) * 12 +
    Number(date.slice(5, 7)) -
    1 -
    start.getUTCMonth();
  for (const s of spends) {
    const m = months[index(s.spentOn)];
    if (m) m[s.status === "Spent" ? "spent" : "committed"] += toCents(s.amount);
  }
  const shown = elapsed >= 1 ? 12 : Math.ceil(elapsed * 12);
  let spent = 0,
    committed = 0;
  const points = months.slice(0, shown).map((m) => {
    spent += m.spent;
    committed += m.committed;
    return { spent, committed };
  });
  const W = 640,
    H = 240,
    L = 58,
    R = 14,
    T = 16,
    B = 26,
    iw = W - L - R,
    ih = H - T - B;
  const top = Math.max(funding, spent + committed, 1) * 1.06;
  const x = (i: number) => L + (iw * i) / 12;
  const y = (v: number) => T + ih - (v / top) * ih;
  const line = (key: "spent" | "total") =>
    [
      `${L},${y(0)}`,
      ...points.map(
        (p, i) =>
          `${x(i + 1)},${y(key === "spent" ? p.spent : p.spent + p.committed)}`,
      ),
    ].join(" ");
  const nowX = L + iw * elapsed;
  const hover = tip && points[tip.i];
  return (
    <div className="right">
      <div className="ch">
        <h2>Spending through the year</h2>
        <span className="mut">Cumulative, against the budget</span>
      </div>
      <svg
        viewBox={`0 0 ${W} ${H}`}
        width="100%"
        role="img"
        aria-label={`Cumulative spending: ${months
          .slice(0, shown)
          .map((m, i) => `${m.label} ${Math.round(points[i].spent / 100)}`)
          .join(", ")}`}
        onMouseLeave={() => setTip(null)}
      >
        {[0, 0.25, 0.5, 0.75, 1].map((f) => (
          <g key={f}>
            <line
              x1={L}
              x2={W - R}
              y1={y(funding * f)}
              y2={y(funding * f)}
              className="grid"
            />
            <text x={L - 8} y={y(funding * f) + 4} textAnchor="end">
              {compact(funding * f, plan.currency)}
            </text>
          </g>
        ))}
        {months.map((m, i) => (
          <text
            key={m.long}
            x={L + (iw * (i + 0.5)) / 12}
            y={H - 7}
            textAnchor="middle"
            className={i === shown - 1 && elapsed < 1 ? "now" : undefined}
          >
            {m.label}
          </text>
        ))}
        <line
          x1={L}
          x2={W - R}
          y1={y(funding)}
          y2={y(funding)}
          className="cap"
        />
        <text x={W - R} y={y(funding) - 6} textAnchor="end" className="now">
          Budget {compact(funding, plan.currency)}
        </text>
        <line x1={L} y1={y(0)} x2={W - R} y2={y(funding)} className="even" />
        {points.length > 0 && (
          <>
            <polygon
              points={`${line("spent")} ${x(points.length)},${y(0)}`}
              className="area"
            />
            <polyline points={line("total")} className="committed" />
            <polyline points={line("spent")} className="spent" />
            <circle
              cx={x(points.length)}
              cy={y(points.at(-1)!.spent)}
              r={4.5}
              className="dot"
            />
          </>
        )}
        {elapsed > 0 && elapsed < 1 && (
          <>
            <line x1={nowX} x2={nowX} y1={T} y2={y(0)} className="today" />
            <text x={nowX + 6} y={y(funding) + 16} className="now">
              Today
            </text>
          </>
        )}
        {points.map((_, i) => (
          <rect
            key={i}
            x={x(i)}
            y={T}
            width={iw / 12}
            height={ih}
            fill="transparent"
            onMouseMove={(e) => setTip({ i, x: e.clientX, y: e.clientY })}
          />
        ))}
      </svg>
      {hover && tip && (
        <div className="tip" style={{ left: tip.x + 14, top: tip.y + 14 }}>
          <b>{months[tip.i].long}</b>
          <span>
            Spent this month{" "}
            <em>{money(months[tip.i].spent, plan.currency)}</em>
          </span>
          <span>
            Spent to date <em>{money(hover.spent, plan.currency)}</em>
          </span>
          <span>
            Committed to date <em>{money(hover.committed, plan.currency)}</em>
          </span>
        </div>
      )}
    </div>
  );
}

function Activity(props: {
  mode: "spend" | "move";
  setMode: (m: "spend" | "move") => void;
  spends: BudgetSpend[];
  transfers: BudgetTransfer[];
  search: string;
  setSearch: (s: string) => void;
  category: Category | "";
  setCategory: (c: Category | "") => void;
  status: SpendStatus | "";
  setStatus: (s: SpendStatus | "") => void;
  currency: string;
  flash?: string;
  lineName: (id: string | null) => string | null;
  onSpend: (s: BudgetSpend) => void;
  onMove: (t: BudgetTransfer) => void;
  canEdit: boolean;
}) {
  const { mode, currency, category, canEdit } = props;
  const q = props.search.trim().toLowerCase();
  const spends = props.spends
    .filter(
      (s) =>
        (!category || s.worksheet === category) &&
        (!props.status || s.status === props.status) &&
        (!q ||
          [s.description, s.vendor, s.reference, props.lineName(s.lineId)]
            .join(" ")
            .toLowerCase()
            .includes(q)),
    )
    .sort((a, b) => b.spentOn.localeCompare(a.spentOn));
  const moves = props.transfers
    .filter(
      (t) =>
        (!category ||
          t.fromWorksheet === category ||
          t.toWorksheet === category) &&
        (!q || t.reason.toLowerCase().includes(q)),
    )
    .sort((a, b) => b.movedOn.localeCompare(a.movedOn));
  const sum = (list: { amount: string }[]) =>
    list.reduce((n, x) => n + toCents(x.amount), 0);
  const open = (e: React.KeyboardEvent, run: () => void) => {
    if (e.key === "Enter") run();
  };
  return (
    <section className="card" aria-label="Activity">
      <div className="ph">
        <div className="seg" role="group" aria-label="Activity">
          <button
            type="button"
            aria-pressed={mode === "spend"}
            onClick={() => props.setMode("spend")}
          >
            Expenditures
          </button>
          <button
            type="button"
            aria-pressed={mode === "move"}
            onClick={() => props.setMode("move")}
          >
            Fund moves
          </button>
        </div>
        <span className="mut" aria-live="polite">
          {mode === "spend"
            ? `${spends.length} of ${props.spends.length} · ${money(sum(spends), currency)}`
            : `${moves.length} ${moves.length === 1 ? "move" : "moves"} · ${money(sum(moves), currency)} moved · overall budget unchanged`}
        </span>
        <span className="sp" />
        <input
          type="search"
          className="in"
          aria-label={
            mode === "spend" ? "Search expenditures" : "Search fund moves"
          }
          placeholder={
            mode === "spend"
              ? "Search description, vendor, reference"
              : "Search reasons"
          }
          value={props.search}
          onChange={(e) => props.setSearch(e.target.value)}
        />
        <select
          className="in"
          aria-label="Category filter"
          value={category}
          onChange={(e) => props.setCategory(e.target.value as Category | "")}
        >
          <option value="">All categories</option>
          {entryWorksheets.map((w) => (
            <option key={w}>{w}</option>
          ))}
        </select>
        {mode === "spend" && (
          <select
            className="in"
            aria-label="Status filter"
            value={props.status}
            onChange={(e) =>
              props.setStatus(e.target.value as SpendStatus | "")
            }
          >
            <option value="">Spent and committed</option>
            <option>Spent</option>
            <option>Committed</option>
          </select>
        )}
      </div>
      {mode === "spend" ? (
        <table className="ledger">
          <thead>
            <tr>
              <th style={{ width: 120 }}>Date</th>
              <th>Description</th>
              <th>Category</th>
              <th>Planned item</th>
              <th>Reference</th>
              <th>Status</th>
              <th className="r">Amount</th>
            </tr>
          </thead>
          <tbody>
            {spends.length ? (
              spends.map((s) => {
                const planned = props.lineName(s.lineId);
                return (
                  <tr
                    key={s.id}
                    className={s.id === props.flash ? "flash" : undefined}
                    tabIndex={canEdit ? 0 : undefined}
                    onClick={canEdit ? () => props.onSpend(s) : undefined}
                    onKeyDown={(e) =>
                      canEdit && open(e, () => props.onSpend(s))
                    }
                  >
                    <td className="mut">{longDate(s.spentOn)}</td>
                    <td className="desc">
                      <b>{s.description}</b>
                      {s.vendor && <span>{s.vendor}</span>}
                    </td>
                    <td>{s.worksheet}</td>
                    <td className={planned ? "mut" : "un"}>
                      {planned ?? "Unplanned"}
                    </td>
                    <td className="mut">{s.reference || "—"}</td>
                    <td>
                      <span
                        className={`chip ${s.status === "Spent" ? "n" : "warn"}`}
                      >
                        {s.status}
                      </span>
                    </td>
                    <td className="r">
                      <b>{money(toCents(s.amount), currency, 2)}</b>
                    </td>
                  </tr>
                );
              })
            ) : (
              <tr>
                <td colSpan={7} className="none">
                  {props.spends.length
                    ? "No expenditures match."
                    : canEdit
                      ? "Nothing logged yet. Log an expenditure to start tracking what's left."
                      : "Nothing logged yet."}
                </td>
              </tr>
            )}
          </tbody>
        </table>
      ) : (
        <table className="ledger">
          <thead>
            <tr>
              <th style={{ width: 120 }}>Date</th>
              <th>From</th>
              <th style={{ width: 28 }}>
                <span className="vh">to</span>
              </th>
              <th>To</th>
              <th>Reason</th>
              <th className="r">Amount</th>
            </tr>
          </thead>
          <tbody>
            {moves.length ? (
              moves.map((t) => (
                <tr
                  key={t.id}
                  className={t.id === props.flash ? "flash" : undefined}
                  tabIndex={canEdit ? 0 : undefined}
                  onClick={canEdit ? () => props.onMove(t) : undefined}
                  onKeyDown={(e) => canEdit && open(e, () => props.onMove(t))}
                >
                  <td className="mut">{longDate(t.movedOn)}</td>
                  <td>{t.fromWorksheet}</td>
                  <td className="mut" aria-hidden="true">
                    →
                  </td>
                  <td>{t.toWorksheet}</td>
                  <td className="mut">{t.reason}</td>
                  <td className="r">
                    <b>{money(toCents(t.amount), currency, 2)}</b>
                  </td>
                </tr>
              ))
            ) : (
              <tr>
                <td colSpan={6} className="none">
                  No fund moves{props.transfers.length ? " match" : " yet"}.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      )}
    </section>
  );
}

/** Opens as a modal side panel: focus stays inside and Escape closes it. */
function Side({
  label,
  className,
  onClose,
  children,
}: {
  label: string;
  className: string;
  onClose: () => void;
  children: React.ReactNode;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const dialog = ref.current!;
    dialog.showModal();
    return () => dialog.close();
  }, []);
  return (
    <dialog
      ref={ref}
      className={`side ${className}`}
      aria-label={label}
      onClose={onClose}
      onClick={(e) => e.target === ref.current && onClose()}
    >
      {children}
    </dialog>
  );
}

function CategoryPanel({
  category,
  v,
  elapsed,
  lines,
  spends,
  transfers,
  savings,
  currency,
  canEdit,
  lineName,
  onClose,
  onLog,
  onMove,
  onCover,
}: {
  category: Category;
  v: CategoryTotals;
  elapsed: number;
  lines: BudgetLine[];
  spends: BudgetSpend[];
  transfers: BudgetTransfer[];
  savings: SavingsAllocation[];
  currency: string;
  canEdit: boolean;
  lineName: (id: string | null) => string | null;
  onClose: () => void;
  onLog: () => void;
  onMove: () => void;
  onCover: () => void;
}) {
  const [tone, label] = standing(v, currency);
  const unplanned = spends.filter((s) => !s.lineId);
  return (
    <Side label={`${category} spending`} className="panel" onClose={onClose}>
      <div className="s-head">
        <div className="row">
          <h3>{category}</h3>
          <span className={`chip ${tone}`}>{label}</span>
          <button
            type="button"
            className="s-close"
            aria-label="Close"
            onClick={onClose}
          >
            ×
          </button>
        </div>
        <dl className="kpis">
          <div>
            <dt>Funding</dt>
            <dd>{money(v.funding, currency)}</dd>
            {v.moved !== 0 && (
              <dd className={`moved ${v.moved > 0 ? "up" : "dn"}`}>
                {signed(v.moved, currency)} moved
              </dd>
            )}
          </div>
          <div>
            <dt>Spent</dt>
            <dd>{money(v.spent, currency)}</dd>
          </div>
          <div>
            <dt>Committed</dt>
            <dd>{money(v.committed, currency)}</dd>
          </div>
          <div>
            <dt>Available</dt>
            <dd className={v.available < 0 ? "neg" : "pri"}>
              {money(v.available, currency)}
            </dd>
          </div>
        </dl>
        <Bar v={v} elapsed={elapsed} />
      </div>
      <div className="sb">
        {canEdit && (
          <>
            <div className="two">
              <button type="button" className="btn p" onClick={onLog}>
                + Log expenditure
              </button>
              <button type="button" className="btn" onClick={onMove}>
                Move funds
              </button>
            </div>
            {v.available < 0 && (
              <button type="button" className="btn cover" onClick={onCover}>
                Cover the {money(-v.available, currency)} overage from another
                category
              </button>
            )}
          </>
        )}
        <h4>
          <span>Planned items</span>
          <span>Spent and committed / planned</span>
        </h4>
        {lines.length ? (
          <ul className="items">
            {lines.map((l) => {
              const use = lineUse(l.id, spends);
              const planned = lineFunding(l);
              const total = use.spent + use.committed;
              const diff = total - planned;
              const width = Math.max(planned, total, 1);
              return (
                <li key={l.id}>
                  <b>{lineName(l.id)}</b>
                  <span className="amt">
                    {total ? money(total, currency) : "—"}{" "}
                    <span className="mut">/ {money(planned, currency)}</span>
                  </span>
                  <span className="mut">
                    {use.count
                      ? `${use.count} ${use.count === 1 ? "expenditure" : "expenditures"}`
                      : "Not purchased yet"}
                  </span>
                  <span
                    className={`var ${total && diff > 0 ? "over" : total && diff < 0 ? "under" : "mut"}`}
                  >
                    {!total
                      ? ""
                      : diff === 0
                        ? "As planned"
                        : diff > 0
                          ? `${money(diff, currency)} above plan`
                          : `${money(-diff, currency)} below plan`}
                  </span>
                  <span className="mini" aria-hidden="true">
                    <i style={{ width: `${(use.spent / width) * 100}%` }} />
                    <i
                      className="c"
                      style={{ width: `${(use.committed / width) * 100}%` }}
                    />
                  </span>
                </li>
              );
            })}
          </ul>
        ) : (
          <p className="mut">No planned items in this category.</p>
        )}
        {unplanned.length > 0 && (
          <>
            <h4>
              <span>Unplanned purchases</span>
              <span>
                {money(
                  unplanned.reduce((n, s) => n + toCents(s.amount), 0),
                  currency,
                )}
              </span>
            </h4>
            <ul className="items">
              {unplanned.map((s) => (
                <li key={s.id}>
                  <b>{s.description}</b>
                  <span className="amt">
                    {money(toCents(s.amount), currency)}
                  </span>
                  <span className="mut">
                    {[s.vendor, longDate(s.spentOn)]
                      .filter(Boolean)
                      .join(" · ")}
                  </span>
                  <span className="var mut">{s.status}</span>
                </li>
              ))}
            </ul>
          </>
        )}
        {transfers.length > 0 && (
          <>
            <h4>
              <span>Fund moves</span>
              <Moved cents={v.moved} currency={currency} />
            </h4>
            <ul className="items">
              {transfers.map((t) => {
                const incoming = t.toWorksheet === category;
                return (
                  <li key={t.id}>
                    <b>
                      {incoming
                        ? `From ${t.fromWorksheet}`
                        : `To ${t.toWorksheet}`}
                    </b>
                    <span className={`amt moved ${incoming ? "up" : "dn"}`}>
                      {signed(
                        incoming ? toCents(t.amount) : -toCents(t.amount),
                        currency,
                      )}
                    </span>
                    <span className="mut">{t.reason}</span>
                    <span className="var mut">{longDate(t.movedOn)}</span>
                  </li>
                );
              })}
            </ul>
          </>
        )}
        {savings.length > 0 && (
          <>
            <h4>
              <span>Renewal savings</span>
              <span className="sav">♻ {signed(v.savings, currency)}</span>
            </h4>
            <ul className="items">
              {savings.map((a) => (
                <li key={a.id}>
                  <b>{a.reason}</b>
                  <span className="amt sav">
                    {signed(toCents(a.amount), currency)}
                  </span>
                  <span className="mut">
                    From{" "}
                    {a.sources
                      .map(
                        (s) =>
                          `${s.vendor || s.product} ${money(toCents(s.amount), currency)}`,
                      )
                      .join(", ")}
                  </span>
                  <span className="var mut">{longDate(a.movedOn)}</span>
                </li>
              ))}
            </ul>
          </>
        )}
        <p className="mut foot">
          Planned items are the plan, not limits. Spending more than an item
          planned is fine while the category has funding.
        </p>
      </div>
    </Side>
  );
}

function AmountField({
  id,
  text,
  setText,
}: {
  id: string;
  text: string;
  setText: (t: string) => void;
}) {
  return (
    <div className="amount">
      <span aria-hidden="true">$</span>
      <input
        id={id}
        inputMode="decimal"
        autoComplete="off"
        placeholder="0.00"
        value={text}
        autoFocus
        onChange={(e) => setText(e.target.value.replace(/[^0-9.,]/g, ""))}
      />
    </div>
  );
}

function Picker({
  label,
  value,
  onPick,
  totals,
  currency,
  disabled,
}: {
  label: string;
  value: Category;
  onPick: (c: Category) => void;
  totals: Record<Category, CategoryTotals>;
  currency: string;
  disabled?: Category;
}) {
  return (
    <div className="picker" role="radiogroup" aria-label={label}>
      {entryWorksheets.map((w) => (
        <button
          key={w}
          type="button"
          role="radio"
          aria-checked={value === w}
          disabled={w === disabled}
          onClick={() => onPick(w)}
        >
          <b>{w}</b>
          <small className={totals[w].available < 0 ? "neg" : undefined}>
            {money(totals[w].available, currency)} left
          </small>
        </button>
      ))}
    </div>
  );
}

function Impact({
  rows,
  children,
  currency,
  title,
}: {
  /** change: how much the row's available amount drops; "fund" rows change funding, "use" rows add spending. */
  rows: {
    label: string;
    v: CategoryTotals;
    change: number;
    kind: "use" | "fund";
  }[];
  children?: React.ReactNode;
  currency: string;
  title: string;
}) {
  return (
    <div className="impact" aria-live="polite">
      <h4>{title}</h4>
      {rows.map(({ label, v, change, kind }) => (
        <div className="irow" key={label}>
          <span>{label}</span>
          <Bar
            v={kind === "fund" ? { ...v, funding: v.funding - change } : v}
            added={kind === "use" ? change : 0}
          />
          <span className="to">
            <s>{money(v.available, currency)}</s>
            {money(v.available - change, currency)}
          </span>
        </div>
      ))}
      {children}
    </div>
  );
}

function SpendSheet({
  plan,
  lines,
  data,
  edit,
  initialCategory,
  today,
  onClose,
  onSave,
  onDelete,
}: {
  plan: BudgetPlan;
  lines: BudgetLine[];
  data: SpendingData;
  edit?: BudgetSpend;
  initialCategory: Category;
  today: string;
  onClose: () => void;
  onSave: (values: SpendInput, edit?: BudgetSpend) => Promise<void>;
  onDelete: (s: BudgetSpend) => Promise<void>;
}) {
  const currency = plan.currency;
  const [text, setText] = useState(edit ? edit.amount : "");
  const [worksheet, setWorksheet] = useState<Category>(
    edit?.worksheet ?? initialCategory,
  );
  const [lineId, setLineId] = useState(edit?.lineId ?? "");
  const [description, setDescription] = useState(edit?.description ?? "");
  const [vendor, setVendor] = useState(edit?.vendor ?? "");
  const [reference, setReference] = useState(edit?.reference ?? "");
  const [spentOn, setSpentOn] = useState(
    edit?.spentOn ??
      (inPlanYear(plan, today)
        ? today
        : today < plan.periodStart
          ? plan.periodStart
          : plan.periodEnd),
  );
  const [status, setStatus] = useState<SpendStatus>(edit?.status ?? "Spent");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const others = useMemo(
    () => ({ ...data, spends: data.spends.filter((s) => s.id !== edit?.id) }),
    [data, edit],
  );
  const { categories, total } = spendingTotals(plan.id, lines, others);
  const cents = parseAmount(text) ?? 0;
  const choices = lines.filter((l) => l.worksheet === worksheet);
  const line = choices.find((l) => l.id === lineId);
  const after = categories[worksheet].available - cents;
  let message: React.ReactNode = null;
  if (cents && total.available - cents < 0)
    message = (
      <p className="bad">
        This takes the overall budget {money(cents - total.available, currency)}{" "}
        past its funding.
      </p>
    );
  else if (cents && after < 0)
    message = (
      <p className="warn">
        This puts {worksheet} {money(-after, currency)} over. The overall budget
        still has {money(total.available - cents, currency)} available. You can
        log it, and then move funds to cover it.
      </p>
    );
  else if (cents && line) {
    const use = lineUse(line.id, others.spends);
    const sofar = use.spent + use.committed + cents,
      planned = lineFunding(line);
    message = (
      <p>
        {String(readCell(line, "name"))}: {money(sofar, currency)} of{" "}
        {money(planned, currency)} planned
        {sofar > planned
          ? `, ${money(sofar - planned, currency)} above plan and covered by the category.`
          : "."}
      </p>
    );
  } else if (cents)
    message = <p>Unplanned purchase, funded from the {worksheet} balance.</p>;

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!cents) return setError("Enter an amount above zero.");
    if (!description.trim()) return setError("Describe the purchase.");
    if (!inPlanYear(plan, spentOn))
      return setError(`The date must fall in ${plan.label}.`);
    setBusy(true);
    try {
      await onSave(
        {
          planId: plan.id,
          worksheet,
          lineId: line ? line.id : null,
          spentOn,
          description: description.trim(),
          vendor: vendor.trim(),
          reference: reference.trim(),
          amount: fromCents(cents),
          status,
        },
        edit,
      );
    } catch (err) {
      setError((err as Error).message);
      setBusy(false);
    }
  }
  return (
    <Side
      label={edit ? "Edit expenditure" : "Log expenditure"}
      className="sheet"
      onClose={onClose}
    >
      <form onSubmit={submit} noValidate>
        <div className="s-head">
          <div className="row">
            <h3>{edit ? "Edit expenditure" : "Log expenditure"}</h3>
            <button
              type="button"
              className="s-close"
              aria-label="Close"
              onClick={onClose}
            >
              ×
            </button>
          </div>
        </div>
        <div className="sb">
          <label className="lbl" htmlFor="spend-amount">
            Amount
          </label>
          <AmountField id="spend-amount" text={text} setText={setText} />
          <div className="lbl">Category</div>
          <Picker
            label="Category"
            value={worksheet}
            totals={categories}
            currency={currency}
            onPick={(w) => {
              if (w !== worksheet) setLineId("");
              setWorksheet(w);
            }}
          />
          <label className="lbl" htmlFor="spend-line">
            Planned item{" "}
            <em>optional, shows what was bought against the plan</em>
          </label>
          <select
            id="spend-line"
            className="in"
            value={line ? line.id : ""}
            onChange={(e) => {
              setLineId(e.target.value);
              const picked = choices.find((l) => l.id === e.target.value);
              if (picked && !description.trim())
                setDescription(String(readCell(picked, "name")));
              if (picked && !vendor.trim() && picked.vendor)
                setVendor(picked.vendor);
            }}
          >
            <option value="">Not on the plan (unplanned)</option>
            {choices.map((l) => (
              <option key={l.id} value={l.id}>
                {String(readCell(l, "name"))} ·{" "}
                {money(lineFunding(l), currency)} planned
              </option>
            ))}
          </select>
          <label className="lbl" htmlFor="spend-description">
            Description
          </label>
          <input
            id="spend-description"
            className="in"
            maxLength={300}
            placeholder="What was purchased"
            value={description}
            onChange={(e) => setDescription(e.target.value)}
          />
          <div className="two">
            <div>
              <label className="lbl" htmlFor="spend-vendor">
                Vendor
              </label>
              <input
                id="spend-vendor"
                className="in"
                maxLength={150}
                value={vendor}
                onChange={(e) => setVendor(e.target.value)}
              />
            </div>
            <div>
              <label className="lbl" htmlFor="spend-reference">
                Reference <em>PO, invoice or receipt</em>
              </label>
              <input
                id="spend-reference"
                className="in"
                maxLength={150}
                value={reference}
                onChange={(e) => setReference(e.target.value)}
              />
            </div>
          </div>
          <div className="two">
            <div>
              <label className="lbl" htmlFor="spend-date">
                Date
              </label>
              <input
                id="spend-date"
                className="in"
                type="date"
                min={plan.periodStart}
                max={plan.periodEnd}
                value={spentOn}
                onChange={(e) => setSpentOn(e.target.value)}
              />
            </div>
            <div>
              <div className="lbl">Status</div>
              <div className="radio" role="radiogroup" aria-label="Status">
                {(
                  [
                    ["Spent", "paid"],
                    ["Committed", "ordered"],
                  ] as const
                ).map(([s, hint]) => (
                  <button
                    key={s}
                    type="button"
                    role="radio"
                    aria-checked={status === s}
                    onClick={() => setStatus(s)}
                  >
                    {s} <small>{hint}</small>
                  </button>
                ))}
              </div>
            </div>
          </div>
          <Impact
            currency={currency}
            title={
              cents
                ? `After this ${status === "Spent" ? "expenditure" : "commitment"}`
                : "Available now"
            }
            rows={[
              {
                label: worksheet,
                v: categories[worksheet],
                change: cents,
                kind: "use",
              },
              { label: "Overall budget", v: total, change: cents, kind: "use" },
            ]}
          >
            {message}
          </Impact>
        </div>
        <div className="sf">
          {edit && (
            <button
              type="button"
              className="btn danger"
              disabled={busy}
              onClick={() => {
                setBusy(true);
                onDelete(edit).catch((err: Error) => {
                  setError(err.message);
                  setBusy(false);
                });
              }}
            >
              Delete
            </button>
          )}
          <span className="err" role="alert">
            {error}
          </span>
          <span className="sp" />
          <button type="button" className="btn" onClick={onClose}>
            Cancel
          </button>
          <button type="submit" className="btn p" disabled={busy}>
            {busy ? "Saving…" : edit ? "Save changes" : "Log expenditure"}
          </button>
        </div>
      </form>
    </Side>
  );
}

function MoveSheet({
  plan,
  lines,
  data,
  edit,
  preset,
  today,
  onClose,
  onSave,
  onDelete,
}: {
  plan: BudgetPlan;
  lines: BudgetLine[];
  data: SpendingData;
  edit?: BudgetTransfer;
  preset?: Extract<Sheet, { kind: "move" }>["preset"];
  today: string;
  onClose: () => void;
  onSave: (values: TransferInput, edit?: BudgetTransfer) => Promise<void>;
  onDelete: (t: BudgetTransfer) => Promise<void>;
}) {
  const currency = plan.currency;
  const others = useMemo(
    () => ({
      ...data,
      transfers: data.transfers.filter((t) => t.id !== edit?.id),
    }),
    [data, edit],
  );
  const { categories, total } = spendingTotals(plan.id, lines, others);
  const [initial] = useState(() => {
    if (edit) return { from: edit.fromWorksheet, to: edit.toWorksheet };
    const by = (dir: 1 | -1, not?: Category) =>
      entryWorksheets
        .filter((w) => w !== not)
        .sort(
          (a, b) => dir * (categories[b].available - categories[a].available),
        )[0];
    const from = preset?.fromWorksheet ?? by(1, preset?.toWorksheet);
    return { from, to: preset?.toWorksheet ?? by(-1, from) };
  });
  const [from, setFrom] = useState<Category>(initial.from);
  const [to, setTo] = useState<Category>(initial.to);
  const [text, setText] = useState(
    edit ? edit.amount : preset?.cents ? fromCents(preset.cents) : "",
  );
  const [movedOn, setMovedOn] = useState(
    edit?.movedOn ??
      (inPlanYear(plan, today)
        ? today
        : today < plan.periodStart
          ? plan.periodStart
          : plan.periodEnd),
  );
  const [reason, setReason] = useState(edit?.reason ?? preset?.reason ?? "");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const cents = parseAmount(text) ?? 0;
  const free = movable(plan.id, lines, data, from, edit?.id);
  const target = categories[to];
  let message: React.ReactNode = (
    <p>
      The overall budget stays at {money(total.funding, currency)}, with{" "}
      {money(total.available, currency)} available.
    </p>
  );
  if (cents > free)
    message = (
      <p className="bad">
        {from} has only {money(free, currency)} available to move.
      </p>
    );
  else if (cents && target.available < 0)
    message =
      target.available + cents >= 0 ? (
        <p>
          Covers the {to} overage
          {target.available + cents > 0
            ? ` and leaves ${money(target.available + cents, currency)} available`
            : ""}
          . The overall budget is unchanged.
        </p>
      ) : (
        <p className="warn">
          {to} stays {money(-(target.available + cents), currency)} over after
          this move.
        </p>
      );
  // Choosing the other side's category swaps the two.
  const pick = (side: "from" | "to", w: Category) => {
    if (side === "from") {
      if (w === to) setTo(from);
      setFrom(w);
    } else {
      if (w === from) setFrom(to);
      setTo(w);
    }
  };
  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!cents) return setError("Enter an amount above zero.");
    if (cents > free)
      return setError(`Only ${money(free, currency)} is available in ${from}.`);
    if (!reason.trim()) return setError("Give a reason for the record.");
    if (!inPlanYear(plan, movedOn))
      return setError(`The date must fall in ${plan.label}.`);
    setBusy(true);
    try {
      await onSave(
        {
          planId: plan.id,
          fromWorksheet: from,
          toWorksheet: to,
          amount: fromCents(cents),
          movedOn,
          reason: reason.trim(),
        },
        edit,
      );
    } catch (err) {
      setError((err as Error).message);
      setBusy(false);
    }
  }
  return (
    <Side
      label={edit ? "Edit fund move" : "Move funds"}
      className="sheet"
      onClose={onClose}
    >
      <form onSubmit={submit} noValidate>
        <div className="s-head">
          <div className="row">
            <h3>{edit ? "Edit fund move" : "Move funds"}</h3>
            <button
              type="button"
              className="s-close"
              aria-label="Close"
              onClick={onClose}
            >
              ×
            </button>
          </div>
          <p className="mut">
            Shifts available funding between categories. The overall budget
            doesn&apos;t change.
          </p>
        </div>
        <div className="sb">
          <label className="lbl" htmlFor="move-amount">
            Amount
          </label>
          <AmountField id="move-amount" text={text} setText={setText} />
          <div className="flow">
            <div>
              <div className="lbl">From</div>
              <Picker
                label="From category"
                value={from}
                totals={categories}
                currency={currency}
                onPick={(w) => pick("from", w)}
              />
            </div>
            <div className="arrow" aria-hidden="true">
              →
            </div>
            <div>
              <div className="lbl">To</div>
              <Picker
                label="To category"
                value={to}
                totals={categories}
                currency={currency}
                onPick={(w) => pick("to", w)}
              />
            </div>
          </div>
          <div className="two">
            <div>
              <label className="lbl" htmlFor="move-date">
                Date
              </label>
              <input
                id="move-date"
                className="in"
                type="date"
                min={plan.periodStart}
                max={plan.periodEnd}
                value={movedOn}
                onChange={(e) => setMovedOn(e.target.value)}
              />
            </div>
            <div>
              <label className="lbl" htmlFor="move-reason">
                Reason
              </label>
              <input
                id="move-reason"
                className="in"
                maxLength={300}
                placeholder="Why the funds are moving"
                value={reason}
                onChange={(e) => setReason(e.target.value)}
              />
            </div>
          </div>
          <Impact
            currency={currency}
            title={cents ? "After this move" : "Available now"}
            rows={[
              { label: from, v: categories[from], change: cents, kind: "fund" },
              { label: to, v: categories[to], change: -cents, kind: "fund" },
            ]}
          >
            {message}
          </Impact>
        </div>
        <div className="sf">
          {edit && (
            <button
              type="button"
              className="btn danger"
              disabled={busy}
              onClick={() => {
                setBusy(true);
                onDelete(edit).catch((err: Error) => {
                  setError(err.message);
                  setBusy(false);
                });
              }}
            >
              Delete
            </button>
          )}
          <span className="err" role="alert">
            {error}
          </span>
          <span className="sp" />
          <button type="button" className="btn" onClick={onClose}>
            Cancel
          </button>
          <button type="submit" className="btn p" disabled={busy}>
            {busy ? "Saving…" : edit ? "Save changes" : "Move funds"}
          </button>
        </div>
      </form>
    </Side>
  );
}
