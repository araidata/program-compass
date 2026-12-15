import { z } from "zod";
import { entryWorksheets } from "./budgets";
import { fromCents, toCents, type Category } from "./budget-spending";
import { renewalAmount, type RenewalCycle } from "./renewals";
import { stopsRenewals } from "./renewal-tracker";

/**
 * Renewal savings: what a renewed renewal came in under its budget. Each renewal's
 * balance is budgeted − invoiced; it is locked once the renewal is renewed and
 * invoiced, and projected from the expected amount before then. The locked balances
 * of a fiscal year (over-budget ones reduce it) can be assigned to that year's Annual
 * Budget spending categories, drawing on the oldest savings first so every dollar keeps
 * its source. All arithmetic is in whole cents.
 */
export type SavingsSource = {
  cycleId: string;
  vendor: string;
  product: string;
  amount: string;
};
export type SavingsAllocation = {
  id: string;
  planId: string;
  toWorksheet: Category;
  amount: string;
  movedOn: string;
  reason: string;
  sources: SavingsSource[];
  revision: string;
};

export const savingsInput = z
  .object({
    fiscalYear: z.number().int().min(2000).max(2199),
    toWorksheet: z.enum(entryWorksheets),
    amount: z
      .string()
      .regex(/^\d{1,14}(\.\d{1,2})?$/, "Enter an amount such as 1250.00")
      .refine((v) => toCents(v) > 0, "Enter an amount above zero"),
    reason: z.string().trim().min(1, "Say what the money is for").max(400),
  })
  .strict();
export type SavingsInput = z.infer<typeof savingsInput>;

const renewedStatuses = new Set(["RENEWED", "COMPLETE"]);

/** A renewal's balance in cents, or null without a budget or an expected amount. */
export function renewalBalance(c: RenewalCycle, asOf: string) {
  if (c.budgetedCost === null || c.budgetedCost === undefined) return null;
  // Not renewing frees the whole budget.
  if (stopsRenewals(c.renewalStatus))
    return { cents: toCents(c.budgetedCost), locked: true, dropped: true };
  const locked =
    renewedStatuses.has(c.renewalStatus) && c.confirmedCost !== null;
  const spend = locked ? c.confirmedCost : renewalAmount(c, asOf).amount;
  if (spend === null) return null;
  return {
    cents: toCents(c.budgetedCost) - toCents(spend),
    locked,
    dropped: false,
  };
}

export const fiscalYearOf = (c: Pick<RenewalCycle, "periodEnd">) =>
  Number(c.periodEnd.slice(0, 4));

/** One fiscal year's savings: freed, over budget, assigned, available, and per-source remainders. */
export function renewalSavings(
  cycles: RenewalCycle[],
  allocations: SavingsAllocation[],
  year: number,
  asOf: string,
) {
  let freed = 0,
    over = 0,
    projected = 0,
    budgeted = 0;
  const drawn = new Map<string, number>();
  for (const a of allocations)
    for (const s of a.sources)
      drawn.set(s.cycleId, (drawn.get(s.cycleId) ?? 0) + toCents(s.amount));
  const sources: {
    cycle: RenewalCycle;
    saved: number;
    remaining: number;
  }[] = [];
  for (const c of cycles) {
    if (fiscalYearOf(c) !== year) continue;
    budgeted += toCents(c.budgetedCost ?? null);
    const b = renewalBalance(c, asOf);
    if (!b) continue;
    if (!b.locked) projected += b.cents;
    else if (b.cents > 0) {
      freed += b.cents;
      sources.push({
        cycle: c,
        saved: b.cents,
        remaining: b.cents - (drawn.get(c.id) ?? 0),
      });
    } else over += b.cents;
  }
  sources.sort(
    (a, b) =>
      (a.cycle.confirmedOn ?? a.cycle.renewalDate).localeCompare(
        b.cycle.confirmedOn ?? b.cycle.renewalDate,
      ) || a.cycle.id.localeCompare(b.cycle.id),
  );
  const assigned = allocations.reduce((t, a) => t + toCents(a.amount), 0);
  return {
    budgeted,
    freed,
    over,
    projected,
    assigned,
    available: freed + over - assigned,
    sources,
  };
}

/** The sources an assignment draws on, oldest savings first. Throws if not enough is available. */
export function drawSavings(
  savings: ReturnType<typeof renewalSavings>,
  cents: number,
): SavingsSource[] {
  if (cents > savings.available)
    throw new Error(
      `Only ${(Math.max(0, savings.available) / 100).toLocaleString("en-US", { style: "currency", currency: "USD" })} of renewal savings is available`,
    );
  const out: SavingsSource[] = [];
  let need = cents;
  for (const s of savings.sources) {
    if (need <= 0) break;
    const take = Math.min(s.remaining, need);
    if (take <= 0) continue;
    out.push({
      cycleId: s.cycle.id,
      vendor: s.cycle.vendor,
      product: s.cycle.productOrService,
      amount: fromCents(take),
    });
    need -= take;
  }
  if (need > 0)
    throw new Error("Renewal savings changed; reload and try again");
  return out;
}
