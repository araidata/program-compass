"use client";

import { useEffect, useRef, useState } from "react";
import { entryWorksheets } from "@/lib/domain/budgets";
import { readMoney, stopsRenewals } from "@/lib/domain/renewal-tracker";
import {
  renewalSavings,
  type SavingsInput,
} from "@/lib/domain/renewal-savings";
import type { RenewalsData } from "@/lib/domain/renewals";
import { usd } from "./renewal-parts";

type Savings = ReturnType<typeof renewalSavings>;
const cents = (n: number, currency: string) => usd(n / 100, currency);
const shortDay = (iso: string) =>
  new Date(`${iso}T00:00:00Z`).toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    timeZone: "UTC",
  });

/** This year's savings, from the renewals and their saved assignments. */
export function yearSavings(data: RenewalsData, year: number, asOf: string) {
  return renewalSavings(
    data.cycles,
    (data.savings ?? []).filter((a) => a.fiscalYear === year),
    year,
    asOf,
  );
}

/**
 * Budget meter and "Available to spend": budgeted against invoiced, what renewals
 * freed, and what is still projected. Shown once the year has a budget or savings.
 */
export function BudgetHealth({
  savings,
  year,
  currency,
  pulse,
  onOpen,
}: {
  savings: Savings;
  year: number;
  currency: string;
  pulse: number;
  onOpen: (assign: boolean) => void;
}) {
  const card = useRef<HTMLDivElement>(null);
  const seen = useRef(pulse);
  // Celebrate newly freed money (a renewal just came in under budget), not page loads.
  useEffect(() => {
    const grew = pulse > seen.current;
    seen.current = pulse;
    if (!grew || !card.current) return;
    card.current.classList.remove("pulse");
    void card.current.offsetWidth;
    card.current.classList.add("pulse");
  }, [pulse]);
  const { budgeted, freed, over, projected, assigned, available } = savings;
  if (!budgeted && !assigned) return null;
  // Invoiced on renewed renewals plus expected on open ones (budgeted rows only).
  const spend = Math.max(0, budgeted - freed - over - projected);
  const scale = Math.max(budgeted, 1);
  const w = (n: number) => `${Math.max(0, (n / scale) * 100)}%`;
  return (
    <section className="health" aria-label={`FY${year} renewal budget`}>
      <div className="meter">
        <h3>
          FY{year} renewal budget
          <span>{Math.round((spend / scale) * 100)}% invoiced or expected</span>
        </h3>
        <div className="figs">
          <Fig label="Budgeted" value={cents(budgeted, currency)} />
          <Fig
            dot="inv"
            label="Invoiced or expected"
            value={cents(spend, currency)}
          />
          <Fig
            dot="free"
            label="Freed by renewals"
            value={cents(freed, currency)}
            tone="ok"
          />
          <Fig
            dot="pend"
            label="Projected, still open"
            value={cents(projected, currency)}
          />
        </div>
        <div
          className="track"
          role="img"
          aria-label={`${cents(spend, currency)} invoiced or expected, ${cents(freed, currency)} freed, ${cents(projected, currency)} projected of ${cents(budgeted, currency)} budgeted`}
        >
          <i className="inv" style={{ width: w(spend) }} />
          <i className="free" style={{ width: w(freed) }} />
          <i className="pend" style={{ width: w(projected) }} />
        </div>
        <div className="scale">
          <span>$0</span>
          <span>{cents(budgeted, currency)}</span>
        </div>
      </div>
      <div className="avail" ref={card}>
        <h3>Available to spend</h3>
        <p className={`big ${available < 0 ? "neg" : ""}`}>
          {available < 0 ? "−" : ""}
          {cents(Math.abs(available), currency)}
        </p>
        <p className="note">
          {savings.sources.length
            ? `From ${savings.sources.length} renewal${savings.sources.length === 1 ? "" : "s"} under budget`
            : "Renewals under budget or not renewed add here"}
          {over < 0 && ` · ${cents(-over, currency)} over budget`}
          {assigned > 0 && ` · ${cents(assigned, currency)} assigned`}
        </p>
        <div className="row">
          <button
            type="button"
            className="btn pri"
            disabled={available <= 0}
            onClick={() => onOpen(true)}
          >
            Use funds
          </button>
          <button type="button" className="btn" onClick={() => onOpen(false)}>
            Where it came from
          </button>
        </div>
      </div>
    </section>
  );
}
function Fig({
  label,
  value,
  dot,
  tone,
}: {
  label: string;
  value: string;
  dot?: string;
  tone?: string;
}) {
  return (
    <div className="fig">
      <small>
        {dot && <i className={`dot ${dot}`} />}
        {label}
      </small>
      <b className={tone}>{value}</b>
    </div>
  );
}

/** Assign savings to Annual Budget spending, list assignments and their sources. */
export function FundsPanel({
  data,
  savings,
  year,
  currency,
  canEdit,
  focusAssign,
  onAssign,
  onReturn,
  onOpenRenewal,
  onClose,
}: {
  data: RenewalsData;
  savings: Savings;
  year: number;
  currency: string;
  canEdit: boolean;
  focusAssign: boolean;
  onAssign: (values: SavingsInput) => Promise<boolean>;
  onReturn: (id: string) => void;
  onOpenRenewal: (cycleId: string) => void;
  onClose: () => void;
}) {
  const [reason, setReason] = useState("");
  const [sheet, setSheet] = useState<string>(entryWorksheets[0]);
  const [amount, setAmount] = useState("");
  const [busy, setBusy] = useState(false);
  const amountRef = useRef<HTMLInputElement>(null);
  const hasPlan = (data.budgetYears ?? []).includes(year);
  const uses = (data.savings ?? []).filter((a) => a.fiscalYear === year);
  useEffect(() => {
    if (focusAssign) amountRef.current?.focus();
  }, [focusAssign]);
  useEffect(() => {
    const key = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, [onClose]);
  const parsed = readMoney(amount);
  const tooMuch =
    parsed !== undefined &&
    parsed !== null &&
    Math.round(Number(parsed) * 100) > savings.available;
  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!parsed || tooMuch) return;
    setBusy(true);
    const ok = await onAssign({
      fiscalYear: year,
      toWorksheet: sheet as SavingsInput["toWorksheet"],
      amount: parsed,
      reason: reason.trim(),
    });
    setBusy(false);
    if (ok) {
      setAmount("");
      setReason("");
    }
  }
  return (
    <>
      <div className="scrim" onClick={onClose} />
      <aside className="funds" aria-label={`FY${year} renewal savings`}>
        <header>
          <div className="fh">
            <h2>Renewal savings · FY{year}</h2>
            <button type="button" aria-label="Close" onClick={onClose}>
              ✕
            </button>
          </div>
          <p className="muted">
            Budget that renewals didn&apos;t need. Assign it to Annual Budget
            spending; every dollar keeps its source.
          </p>
          <div className="kpis">
            <div className="ok">
              <small>Freed</small>
              <b>{cents(savings.freed + savings.over, currency)}</b>
            </div>
            <div>
              <small>Assigned</small>
              <b>{cents(savings.assigned, currency)}</b>
            </div>
            <div className="ok">
              <small>Available</small>
              <b>{cents(Math.max(0, savings.available), currency)}</b>
            </div>
          </div>
        </header>
        <div className="fb">
          {canEdit && (
            <>
              <h4>Assign to spending</h4>
              {hasPlan ? (
                <form className="assign" onSubmit={submit}>
                  <label>
                    What it&apos;s for
                    <input
                      value={reason}
                      required
                      maxLength={400}
                      placeholder="e.g. Splunk ingest expansion"
                      onChange={(e) => setReason(e.target.value)}
                    />
                  </label>
                  <div className="two">
                    <label>
                      Spending category
                      <select
                        value={sheet}
                        onChange={(e) => setSheet(e.target.value)}
                      >
                        {entryWorksheets.map((w) => (
                          <option key={w}>{w}</option>
                        ))}
                      </select>
                    </label>
                    <label>
                      Amount
                      <input
                        ref={amountRef}
                        inputMode="decimal"
                        value={amount}
                        aria-invalid={tooMuch || parsed === undefined}
                        placeholder={`${cents(Math.max(0, savings.available), currency)} available`}
                        onChange={(e) => setAmount(e.target.value)}
                      />
                    </label>
                  </div>
                  <p className={`hint ${tooMuch ? "bad" : ""}`}>
                    {tooMuch
                      ? `Only ${cents(savings.available, currency)} is available.`
                      : "Drawn from the oldest savings first. It shows in Annual Budget → Spending as added funds for that category."}
                  </p>
                  <button
                    type="submit"
                    className="btn pri"
                    disabled={busy || !parsed || tooMuch || !reason.trim()}
                  >
                    {busy ? "Assigning…" : "Assign to spending"}
                  </button>
                </form>
              ) : (
                <p className="empty">
                  FY{year} has no Annual Budget yet. Create it in Annual Budget,
                  then assign savings to its spending.
                </p>
              )}
            </>
          )}

          <h4>
            Assigned to spending <span>{uses.length}</span>
          </h4>
          {uses.length ? (
            uses.map((u) => (
              <div className="use" key={u.id}>
                <div className="ut">
                  <b>{u.reason}</b>
                  <b>{cents(Math.round(Number(u.amount) * 100), currency)}</b>
                </div>
                <p className="muted">
                  {u.toWorksheet} · {shortDay(u.movedOn)}
                  {canEdit && (
                    <button
                      type="button"
                      className="link"
                      onClick={() => onReturn(u.id)}
                    >
                      Return
                    </button>
                  )}
                </p>
                <div className="from">
                  {u.sources.map((s) => (
                    <button
                      key={s.cycleId}
                      type="button"
                      className="chip"
                      title={`${s.vendor} · ${s.product}`}
                      onClick={() => onOpenRenewal(s.cycleId)}
                    >
                      ♻ {s.vendor}{" "}
                      {cents(Math.round(Number(s.amount) * 100), currency)}
                    </button>
                  ))}
                </div>
              </div>
            ))
          ) : (
            <p className="empty">Nothing assigned yet.</p>
          )}

          <h4>
            Where it came from <span>{savings.sources.length}</span>
          </h4>
          {savings.sources.length ? (
            savings.sources.map((s) => (
              <button
                key={s.cycle.id}
                type="button"
                className="src"
                onClick={() => onOpenRenewal(s.cycle.id)}
              >
                <b>
                  {s.cycle.vendor || s.cycle.productOrService}
                  <small>{s.cycle.productOrService}</small>
                </b>
                <span className="amt">+{cents(s.saved, currency)}</span>
                <span className="calc">
                  {stopsRenewals(s.cycle.renewalStatus)
                    ? `Not renewed · whole ${usd(Number(s.cycle.budgetedCost), currency)} budget`
                    : `${usd(Number(s.cycle.budgetedCost), currency)} budgeted − ${usd(Number(s.cycle.confirmedCost), currency)} invoiced`}
                </span>
                <span className="when">
                  {s.remaining < s.saved
                    ? `${cents(Math.max(0, s.remaining), currency)} left`
                    : stopsRenewals(s.cycle.renewalStatus)
                      ? "Not renewed"
                      : s.cycle.confirmedOn
                        ? `Renewed ${shortDay(s.cycle.confirmedOn)}`
                        : "Renewed"}
                </span>
              </button>
            ))
          ) : (
            <p className="empty">
              No savings yet. Add a budget in the Budgeted column; when a
              renewal comes in under budget or is not renewed, the money it
              frees appears here.
            </p>
          )}
        </div>
      </aside>
    </>
  );
}
