import type { SavingsAllocation } from "./renewal-savings";
import { type FinancialDepartment } from "./financial-department";
import { z } from "zod";
import { Prisma } from "../../generated/prisma/browser";

// Register statuses extracted from FinSec Ops 969497d; no procurement stage engine.
export const renewalRegisterStatuses = [
  "NOT_STARTED",
  "PLANNING",
  "QUOTE_REQUESTED",
  "QUOTE_RECEIVED",
  "NEGOTIATING",
  "BUDGET_CONFIRMED",
  "PURCHASE_REQUEST_SUBMITTED",
  "APPROVED",
  "ORDERED",
  "RENEWED",
  "COMPLETE",
  "REPLACE",
  "DECOMMISSION",
  "NON_RENEWAL_PLANNED",
  "RETIRED",
] as const;
const reference = z.string().min(1).max(150).nullable();
const text = z.string().trim().max(4000);
const money = z
  .string()
  .regex(/^\d{1,12}(\.\d{1,2})?$/)
  .nullable();
export const obligationInput = z
  .object({
    technologyId: reference,
    coverage: z.enum([
      "resource-license",
      "resource-operating",
      "resource-recurring",
      "additional",
    ]),
    currency: z.string().regex(/^[A-Z]{3}$/),
  })
  .strict()
  .refine(
    (v) => v.technologyId !== null || v.coverage === "additional",
    "Standalone obligations use distinct additional coverage",
  );
export const cycleInput = z
  .object({
    vendor: text,
    productOrService: text.min(1).max(150),
    reseller: text,
    ownerId: reference,
    financialDepartmentId: reference.optional(),
    departmentId: reference,
    periodStart: z.iso.date(),
    periodEnd: z.iso.date(),
    periodLabel: text.min(1).max(80),
    serviceStart: z.iso.date(),
    serviceEnd: z.iso.date(),
    renewalDate: z.iso.date(),
    noticeDate: z.iso.date().nullable(),
    currentAnnualCost: money,
    estimatedCost: money,
    quotedCost: money,
    confirmedCost: money,
    // This year's budget for the renewal; optional so older captures stay readable.
    budgetedCost: money.optional(),
    quoteReference: text,
    quoteValidUntil: z.iso.date().nullable(),
    confirmedOn: z.iso.date().nullable(),
    renewalStatus: z.enum(renewalRegisterStatuses),
    completedOn: z.iso.date().nullable().optional(),
    contractTermYears: z.number().int().min(1).max(20).optional(),
    contractRenewalDate: z.iso.date().nullable().optional(),
    coOpAgreement: text,
    coOpContractNumber: text,
    coOpAgreementExpirationDate: z.iso.date().nullable(),
    notes: text,
    quoteRequested: z.boolean().optional(),
    quoteReceived: z.boolean().optional(),
    reviewFinalized: z.boolean().optional(),
    reqRequested: z.boolean().optional(),
  })
  .strict()
  .refine(
    (v) => v.periodEnd >= v.periodStart && v.serviceEnd >= v.serviceStart,
    "End precedes start",
  )
  .refine(
    (v) => v.confirmedCost === null || v.confirmedOn !== null,
    "An explicit confirmation date is required",
  )
  .refine(
    (v) =>
      v.periodStart.endsWith("-01") &&
      v.periodEnd ===
        new Date(
          Date.UTC(
            Number(v.periodStart.slice(0, 4)) + 1,
            Number(v.periodStart.slice(5, 7)) - 1,
            0,
          ),
        )
          .toISOString()
          .slice(0, 10),
    "Fiscal periods must be exact twelve-month boundaries",
  );
export const renewalWrite = z
  .object({
    id: reference,
    revision: z.string().max(100).optional(),
    obligationId: reference,
    priorCycleId: reference,
    restoreEventId: reference.optional(),
    // Marking a renewal renewed may also start next fiscal year's annual record.
    createNext: z.boolean().optional(),
    obligation: obligationInput,
    values: cycleInput,
  })
  .strict();
export type Obligation = z.infer<typeof obligationInput> & {
  id: string;
  retiredOn?: string | null;
};
export type RenewalCycle = z.infer<typeof cycleInput> & {
  id: string;
  obligationId: string;
  priorCycleId: string | null;
  revision: string;
  createdAt: string;
};
export type RenewalComment = {
  id: string;
  cycleId: string;
  body: string;
  createdAt: string;
  editedAt?: string | null;
  author: string;
};
export type RenewalHistory = {
  id: string;
  entityId: string;
  createdAt: string;
  action: string;
  details: unknown;
  author: string;
};
export type RenewalAlertAck = {
  cycleId: string;
  milestone: number;
  action: "dismissed" | "snoozed";
  until: string | null;
  author: string;
  createdAt: string;
};
export type RenewalsData = {
  alerts?: RenewalAlertAck[];
  financialDepartment?: FinancialDepartment;
  products?: RenewalProduct[];
  obligations: Obligation[];
  cycles: RenewalCycle[];
  comments: RenewalComment[];
  history: RenewalHistory[];
  resolved?: Record<string, { amount: string | null; basis: string }>;
  /** Renewal savings assigned to Annual Budget spending, with each plan's fiscal year. */
  savings?: (SavingsAllocation & { fiscalYear: number })[];
  /** Fiscal years that have an Annual Budget to assign savings to. */
  budgetYears?: number[];
  policy: "renewals-v1-monthly";
  asOf: string;
};
export const titleCaseEnum = (value: string) =>
  value
    .toLowerCase()
    .split("_")
    .map((s) => s.charAt(0).toUpperCase() + s.slice(1))
    .join(" ");
export function renewalAmount(c: RenewalCycle, asOf: string) {
  if (c.confirmedCost !== null && c.confirmedOn)
    return { amount: c.confirmedCost, basis: "confirmed" };
  if (
    ["RETIRED", "DECOMMISSION", "NON_RENEWAL_PLANNED"].includes(c.renewalStatus)
  )
    return { amount: "0.00", basis: "non-renewal" };
  if (
    c.quotedCost !== null &&
    // A renewed year keeps the quote it was renewed at, even after the quote lapses.
    (!c.quoteValidUntil ||
      c.quoteValidUntil >= asOf ||
      ["RENEWED", "COMPLETE"].includes(c.renewalStatus))
  )
    return { amount: c.quotedCost, basis: "quote" };
  if (c.estimatedCost !== null)
    return { amount: c.estimatedCost, basis: "estimate" };
  return { amount: c.currentAnnualCost, basis: "current" };
}
export function renewalAmountChange(
  current: string | null,
  next: string | null,
) {
  if (current === null || next === null)
    return { amount: null, percentage: null };
  const delta = new Prisma.Decimal(next).minus(current);
  return {
    amount: delta.toNumber(),
    percentage: new Prisma.Decimal(current).isZero()
      ? null
      : delta.div(current).toNumber(),
  };
}
export function renewalTotals(cycles: RenewalCycle[], asOf: string) {
  const sum = (values: (string | null)[]) => ({
    amount: values
      .reduce<InstanceType<typeof Prisma.Decimal>>(
        (s, v) => s.plus(v ?? 0),
        new Prisma.Decimal(0),
      )
      .toFixed(2),
    unknown: values.filter((v) => v === null).length,
  });
  return {
    current: sum(cycles.map((c) => c.currentAnnualCost)),
    estimate: sum(cycles.map((c) => c.estimatedCost)),
    quote: sum(cycles.map((c) => c.quotedCost)),
    confirmed: sum(cycles.map((c) => c.confirmedCost)),
    forecast: sum(cycles.map((c) => renewalAmount(c, asOf).amount)),
  };
}
export function coOpExpirationState(input: {
  expirationDate?: string | null;
  renewalDate?: string | null;
  today?: string;
}) {
  const expiration = input.expirationDate?.slice(0, 10),
    today = input.today ?? new Date().toISOString().slice(0, 10);
  if (!expiration) return "NONE";
  if (expiration < today) return "EXPIRED";
  if (input.renewalDate && expiration < input.renewalDate.slice(0, 10))
    return "BEFORE_RENEWAL";
  if (Date.parse(expiration) - Date.parse(today) <= 90 * 86400000)
    return "EXPIRING_SOON";
  return "CURRENT";
}
/** Monthly coverage matches the existing financial proration policy. Never choose a last row. */
/**
 * The whole months a service period pays for ("YYYY-MM"). A year runs from its start
 * month through its end month, or the month before when the end day is earlier than the
 * start day: 12/23/26–12/22/27 covers Dec 2026–Nov 2027, 12/1/26–11/12/27 Dec–Nov, and
 * 1/1–12/31 Jan–Dec. Back-to-back exact-day contracts therefore never share a month.
 */
export function coverageMonths(c: {
  serviceStart: string;
  serviceEnd: string;
}) {
  const first = c.serviceStart.slice(0, 7);
  let y = Number(c.serviceEnd.slice(0, 4)),
    m = Number(c.serviceEnd.slice(5, 7));
  if (c.serviceEnd.slice(8) < c.serviceStart.slice(8)) {
    m -= 1;
    if (m === 0) [y, m] = [y - 1, 12];
  }
  const last = `${y}-${String(m).padStart(2, "0")}`;
  return { first, last: last < first ? first : last };
}
/**
 * The last day of a service period's last paid month, for monthly finance. When the
 * next year of the same agreement starts in a month this one would also count, this one
 * stops the month before, so no month is paid twice.
 */
export function coverageEndDate(
  c: { serviceStart: string; serviceEnd: string },
  next?: { serviceStart: string; serviceEnd: string },
) {
  let { last } = coverageMonths(c);
  if (next) {
    const nextFirst = coverageMonths(next).first;
    if (nextFirst <= last) {
      const y = Number(nextFirst.slice(0, 4)),
        m = Number(nextFirst.slice(5, 7));
      const before =
        m === 1 ? `${y - 1}-12` : `${y}-${String(m - 1).padStart(2, "0")}`;
      last =
        before < c.serviceStart.slice(0, 7)
          ? c.serviceStart.slice(0, 7)
          : before;
    }
  }
  return new Date(
    Date.UTC(Number(last.slice(0, 4)), Number(last.slice(5, 7)), 0),
  )
    .toISOString()
    .slice(0, 10);
}
/** The first day of the month after a service period's coverage. */
export function afterCoverage(c: { serviceStart: string; serviceEnd: string }) {
  const { last } = coverageMonths(c);
  return new Date(
    Date.UTC(Number(last.slice(0, 4)), Number(last.slice(5, 7)), 1),
  )
    .toISOString()
    .slice(0, 10);
}

/**
 * Rejects invalid observations and overlapping coverage. With `only`, checks just those
 * cycles (and every pair involving them), so a save is never blocked by unrelated records.
 */
export function validateRenewalCoverage(
  data: Pick<RenewalsData, "obligations" | "cycles">,
  only?: ReadonlySet<string>,
) {
  for (const c of data.cycles) {
    const checked = !only || only.has(c.id);
    if (checked)
      cycleInput.parse(
        Object.fromEntries(
          Object.entries(c).filter(
            ([k]) =>
              ![
                "id",
                "obligationId",
                "priorCycleId",
                "revision",
                "createdAt",
              ].includes(k),
          ),
        ),
      );
    const o = data.obligations.find((o) => o.id === c.obligationId);
    if (!o) throw new Error("Renewal obligation missing");
    obligationInput.parse({
      technologyId: o.technologyId,
      coverage: o.coverage,
      currency: o.currency,
    });
    if (checked && c.priorCycleId) {
      const prior = data.cycles.find((p) => p.id === c.priorCycleId);
      if (
        !prior ||
        prior.obligationId !== c.obligationId ||
        prior.serviceEnd >= c.serviceStart
      )
        throw new Error(
          "Prior cycle must precede this cycle on the same obligation",
        );
    }
    for (const other of data.cycles) {
      // Each pair once; with `only`, just the pairs that involve a checked cycle.
      const pair = only
        ? only.has(c.id)
          ? other.id !== c.id && !(only.has(other.id) && other.id > c.id)
          : only.has(other.id)
        : other.id < c.id;
      if (
        !pair ||
        // Only real date overlaps block a save; finance counts a shared month once.
        other.serviceEnd < c.serviceStart ||
        c.serviceEnd < other.serviceStart
      )
        continue;
      const peer = data.obligations.find((o) => o.id === other.obligationId)!;
      const competing =
        o.technologyId &&
        o.technologyId === peer.technologyId &&
        o.coverage !== "additional" &&
        peer.coverage !== "additional" &&
        (o.coverage === peer.coverage ||
          o.coverage === "resource-recurring" ||
          peer.coverage === "resource-recurring");
      if (o.id === peer.id || competing)
        throw new Error(
          "Overlapping renewal coverage; use distinct licensing, operating or additional expenses and nonoverlapping service months",
        );
    }
  }
}

export const renewalProductInput = z
  .object({
    cycleId: reference.unwrap(),
    technologyId: reference,
    description: text.min(1).max(150),
    currentQuantity: z
      .string()
      .regex(/^\d{1,12}(\.\d{1,4})?$/)
      .nullable(),
    proposedQuantity: z
      .string()
      .regex(/^\d{1,12}(\.\d{1,4})?$/)
      .nullable(),
    action: z.enum(["KEEP", "CHANGE", "ADD", "REMOVE", "REPLACE"]),
  })
  .strict();
export type RenewalProduct = z.infer<typeof renewalProductInput> & {
  id: string;
  revision: string;
};

/** Register metrics describe current service, independently of historical/future rows in the view. */
export function renewalRegisterMetrics<
  T extends Pick<
    RenewalCycle,
    | "obligationId"
    | "serviceStart"
    | "serviceEnd"
    | "renewalDate"
    | "renewalStatus"
    | "coOpAgreementExpirationDate"
  >,
>(cycles: readonly T[], asOf: string) {
  const current = cycles.filter(
    (c) =>
      c.serviceStart <= asOf &&
      c.serviceEnd >= asOf &&
      c.renewalStatus !== "RETIRED",
  );
  const upcomingEnd = new Date(Date.parse(asOf) + 90 * 86400000)
    .toISOString()
    .slice(0, 10);
  return {
    current,
    open: current.filter(
      (c) => !["COMPLETE", "RENEWED"].includes(c.renewalStatus),
    ).length,
    upcoming: new Set(
      cycles
        .filter(
          (c) =>
            c.renewalStatus !== "RETIRED" &&
            c.serviceEnd >= asOf &&
            c.renewalDate >= asOf &&
            c.renewalDate <= upcomingEnd,
        )
        .map((c) => c.obligationId),
    ).size,
    coOpAttention: current.filter(
      (c) =>
        !["NONE", "CURRENT"].includes(
          coOpExpirationState({
            expirationDate: c.coOpAgreementExpirationDate,
            renewalDate: c.renewalDate,
            today: asOf,
          }),
        ),
    ).length,
  };
}
/** Decimal strings retain their entered precision; presentation omits insignificant zeros. */
export function formatRenewalQuantity(value: string | null | undefined) {
  return value == null ? "—" : new Prisma.Decimal(value).toFixed();
}
