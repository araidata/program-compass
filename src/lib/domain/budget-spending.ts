import { z } from "zod";
import { entryWorksheets, type BudgetLine, type BudgetPlan } from "./budgets";
import type { SavingsAllocation } from "./renewal-savings";

/**
 * Spending against an Annual Budget year. A category (worksheet) holds the
 * funding: its planned items guide spending but are never limits. Fund moves
 * shift funding between categories and never change the year's total.
 * All arithmetic is in whole cents.
 */
export type Category = (typeof entryWorksheets)[number];
export const spendStatuses = ["Spent", "Committed"] as const;
export type SpendStatus = (typeof spendStatuses)[number];

export type BudgetSpend = {
  id: string;
  planId: string;
  worksheet: Category;
  lineId: string | null;
  spentOn: string;
  description: string;
  vendor: string;
  reference: string;
  amount: string;
  status: SpendStatus;
  revision: string;
};
export type BudgetTransfer = {
  id: string;
  planId: string;
  fromWorksheet: Category;
  toWorksheet: Category;
  amount: string;
  movedOn: string;
  reason: string;
  revision: string;
};
export type SpendingData = {
  spends: BudgetSpend[];
  transfers: BudgetTransfer[];
  /** Renewal savings assigned to categories; absent in older captures. */
  savings?: SavingsAllocation[];
};

const positiveMoney = z
  .string()
  .regex(/^\d{1,14}(\.\d{1,2})?$/, "Enter an amount such as 1250.00")
  .refine((v) => toCents(v) > 0, "Enter an amount above zero");
const category = z.enum(entryWorksheets);
const id = z.string().min(1).max(150);
const day = z.iso.date();

export const spendInput = z
  .object({
    planId: id,
    worksheet: category,
    lineId: id.nullable(),
    spentOn: day,
    description: z.string().trim().min(1, "Describe the purchase").max(300),
    vendor: z.string().trim().max(150),
    reference: z.string().trim().max(150),
    amount: positiveMoney,
    status: z.enum(spendStatuses),
  })
  .strict();
export type SpendInput = z.infer<typeof spendInput>;

export const transferInput = z
  .object({
    planId: id,
    fromWorksheet: category,
    toWorksheet: category,
    amount: positiveMoney,
    movedOn: day,
    reason: z.string().trim().min(1, "Give a reason for the move").max(300),
  })
  .strict()
  .refine((v) => v.fromWorksheet !== v.toWorksheet, {
    message: "Choose two different categories",
    path: ["toWorksheet"],
  });
export type TransferInput = z.infer<typeof transferInput>;

/** Exact decimal string to cents, without floating-point rounding. */
export function toCents(value: string | null | undefined): number {
  if (!value) return 0;
  const negative = value.startsWith("-");
  const [whole, fraction = ""] = value.replace(/^-/, "").split(".");
  const cents = Number(whole) * 100 + Number((fraction + "00").slice(0, 2));
  return negative ? -cents : cents;
}
export const fromCents = (cents: number) =>
  `${cents < 0 ? "-" : ""}${Math.floor(Math.abs(cents) / 100)}.${String(Math.abs(cents) % 100).padStart(2, "0")}`;

/** A planned item's funding: the latest approved figure, else the request. */
export const lineFunding = (
  line: Pick<BudgetLine, "requested" | "approved" | "revisedApproved">,
) => toCents(line.revisedApproved ?? line.approved ?? line.requested);

export type CategoryTotals = {
  budget: number;
  moved: number;
  /** Renewal savings added to this category. */
  savings: number;
  funding: number;
  spent: number;
  committed: number;
  available: number;
};
const zero = (): CategoryTotals => ({
  budget: 0,
  moved: 0,
  savings: 0,
  funding: 0,
  spent: 0,
  committed: 0,
  available: 0,
});

export function spendingTotals(
  planId: string,
  lines: BudgetLine[],
  data: SpendingData,
) {
  const categories = Object.fromEntries(
    entryWorksheets.map((w) => [w, zero()]),
  ) as Record<Category, CategoryTotals>;
  for (const line of lines)
    if (line.planId === planId && categories[line.worksheet])
      categories[line.worksheet].budget += lineFunding(line);
  for (const t of data.transfers) {
    if (t.planId !== planId) continue;
    categories[t.fromWorksheet].moved -= toCents(t.amount);
    categories[t.toWorksheet].moved += toCents(t.amount);
  }
  for (const a of data.savings ?? [])
    if (a.planId === planId && categories[a.toWorksheet])
      categories[a.toWorksheet].savings += toCents(a.amount);
  for (const s of data.spends)
    if (s.planId === planId)
      categories[s.worksheet][s.status === "Spent" ? "spent" : "committed"] +=
        toCents(s.amount);
  const total = zero();
  for (const c of Object.values(categories)) {
    c.funding = c.budget + c.moved + c.savings;
    c.available = c.funding - c.spent - c.committed;
    for (const k of Object.keys(total) as (keyof CategoryTotals)[])
      total[k] += c[k];
  }
  return { categories, total };
}

/** What has been spent and committed against one planned item. */
export function lineUse(lineId: string, spends: BudgetSpend[]) {
  let spent = 0,
    committed = 0,
    count = 0;
  for (const s of spends)
    if (s.lineId === lineId) {
      count++;
      if (s.status === "Spent") spent += toCents(s.amount);
      else committed += toCents(s.amount);
    }
  return { spent, committed, count };
}

/**
 * Funding still free to move out of a category. A move cannot take money that
 * is already spent or committed, so it can never push its source below zero.
 */
export function movable(
  planId: string,
  lines: BudgetLine[],
  data: SpendingData,
  from: Category,
  ignoreTransferId?: string,
) {
  const { categories } = spendingTotals(planId, lines, {
    ...data,
    transfers: data.transfers.filter((t) => t.id !== ignoreTransferId),
  });
  return Math.max(0, categories[from].available);
}

/** Share of the fiscal year elapsed on a date, 0 before it starts and 1 after it ends. */
export function yearElapsed(plan: BudgetPlan, today: string) {
  const day = (s: string) => Date.parse(`${s}T00:00:00Z`) / 864e5;
  const start = day(plan.periodStart),
    end = day(plan.periodEnd) + 1;
  return Math.min(1, Math.max(0, (day(today) + 1 - start) / (end - start)));
}

export const inPlanYear = (
  plan: Pick<BudgetPlan, "periodStart" | "periodEnd">,
  date: string,
) => date >= plan.periodStart && date <= plan.periodEnd;
