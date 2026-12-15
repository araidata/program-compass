import {
  cycleInput,
  renewalAmount,
  renewalRegisterStatuses,
  type RenewalCycle,
} from "./renewals";
import type { z } from "zod";

export type RenewalStatus = (typeof renewalRegisterStatuses)[number];
export type RenewalValues = z.infer<typeof cycleInput>;

/** Entry fields with derived fiscal dates and an optional default service window. */
export type RenewalEntry = {
  vendor: string;
  product: string;
  date: string;
  serviceStart?: string;
  status: RenewalStatus;
  current: string | null;
  amount: string | null;
  reseller: string;
  coOp: string;
  contract: string;
  expires: string | null;
  comments: string;
};

export const renewalStages = [
  "Not started",
  "Getting quotes",
  "Purchasing",
  "Done",
  "Not renewing",
] as const;
export const doneStage = 3;

/** Stage index and progress percent. Any status can follow any other. */
const placement: Record<RenewalStatus, [stage: number, progress: number]> = {
  NOT_STARTED: [0, 0],
  PLANNING: [1, 12],
  QUOTE_REQUESTED: [1, 22],
  QUOTE_RECEIVED: [1, 34],
  NEGOTIATING: [1, 45],
  BUDGET_CONFIRMED: [2, 56],
  PURCHASE_REQUEST_SUBMITTED: [2, 67],
  APPROVED: [2, 78],
  ORDERED: [2, 90],
  RENEWED: [3, 100],
  COMPLETE: [3, 100],
  REPLACE: [4, 0],
  DECOMMISSION: [4, 0],
  NON_RENEWAL_PLANNED: [4, 0],
  RETIRED: [4, 0],
};
export const renewalStage = (status: RenewalStatus) => placement[status][0];
export const renewalProgress = (status: RenewalStatus) => placement[status][1];
export const statusLabel = (status: string) => {
  const s = status.toLowerCase().replaceAll("_", " ");
  return s[0].toUpperCase() + s.slice(1);
};

/** Budget plugs kept in the register are not contracts and stay out of totals. */
export const isAdjustment = (c: Pick<RenewalCycle, "vendor">) =>
  c.vendor.trim().toLowerCase() === "adjustment";

export const daysUntil = (date: string, asOf: string) =>
  Math.round((Date.parse(date) - Date.parse(asOf)) / 86400000);

const iso = (year: number, month: number, day: number) =>
  new Date(Date.UTC(year, month - 1, day)).toISOString().slice(0, 10);
const parts = (date: string) => date.split("-").map(Number);
/** Same day another year; 29 February becomes the 28th. */
export function shiftYears(date: string, years: number) {
  const [y, m, d] = parts(date);
  return iso(
    y + years,
    m,
    Math.min(d, new Date(Date.UTC(y + years, m, 0)).getUTCDate()),
  );
}

/** Twelve billing months ending with the renewal month, so consecutive years never overlap. */
export const renewalServiceWindow = (renewalDate: string) => {
  const [y, m] = parts(renewalDate);
  return { serviceStart: iso(y - 1, m + 1, 1), serviceEnd: renewalDate };
};
const fiscalPeriod = (startYear: number, startMonth: number) => {
  const periodEnd = iso(startYear + 1, startMonth, 0);
  return {
    periodStart: iso(startYear, startMonth, 1),
    periodEnd,
    periodLabel: `FY${periodEnd.slice(0, 4)}`,
  };
};
/** The amount entered for this renewal, ignoring a decision not to renew; null means "same as current". */
export function enteredAmount(c: RenewalCycle, asOf: string) {
  const a = renewalAmount({ ...c, renewalStatus: "NOT_STARTED" }, asOf);
  return a.basis === "current" ? null : a.amount;
}
/** Write the amount where the shared calculation will read it. */
export function amountPatch(
  c: RenewalCycle,
  amount: string | null,
  asOf: string,
): Partial<RenewalValues> {
  if (amount === null)
    return {
      estimatedCost: null,
      quotedCost: null,
      confirmedCost: null,
      confirmedOn: null,
    };
  if (isRenewalComplete(c.renewalStatus))
    return { confirmedCost: amount, confirmedOn: c.confirmedOn ?? asOf };
  const { basis } = renewalAmount({ ...c, renewalStatus: "NOT_STARTED" }, asOf);
  return basis === "confirmed"
    ? { confirmedCost: amount }
    : basis === "quote"
      ? { quotedCost: amount }
      : { estimatedCost: amount };
}

/** Date edits update service dates; moving the saved fiscal period is explicit. */
export function datePatch(
  c: RenewalCycle,
  renewalDate: string,
): Partial<RenewalValues> {
  return {
    renewalDate,
    ...(c.serviceEnd === c.renewalDate
      ? {
          serviceEnd: renewalDate,
          serviceStart:
            c.serviceStart === renewalServiceWindow(c.renewalDate).serviceStart
              ? renewalServiceWindow(renewalDate).serviceStart
              : c.serviceStart,
        }
      : {}),
  };
}

export function newRenewal(
  e: RenewalEntry,
  fiscalStartMonth: number,
  assignedYear?: number,
): RenewalValues {
  const [y, m] = parts(e.date);
  const service = renewalServiceWindow(e.date);
  return {
    vendor: e.vendor,
    productOrService: e.product,
    reseller: e.reseller,
    ownerId: null,
    departmentId: null,
    ...fiscalPeriod(
      assignedYear === undefined
        ? m < fiscalStartMonth
          ? y - 1
          : y
        : assignedYear - (fiscalStartMonth === 1 ? 0 : 1),
      fiscalStartMonth,
    ),
    ...service,
    serviceStart: e.serviceStart ?? service.serviceStart,
    renewalDate: e.date,
    noticeDate: null,
    currentAnnualCost: e.current,
    estimatedCost: e.amount,
    quotedCost: null,
    confirmedCost: null,
    quoteReference: "",
    quoteValidUntil: null,
    confirmedOn: null,
    renewalStatus: e.status,
    coOpAgreement: e.coOp,
    coOpContractNumber: e.contract,
    coOpAgreementExpirationDate: e.expires,
    notes: e.comments,
  };
}

/** The list year is the saved fiscal period, independent of the renewal date. */
export const assignedRenewalYear = (c: Pick<RenewalCycle, "periodEnd">) =>
  `FY${c.periodEnd.slice(0, 4)}`;

/** Send the existing entry to the fiscal period containing its renewal date. */
/** The saved fiscal period for a year labelled by its ending year (FY2028). */
export function fiscalYearPatch(year: number, fiscalStartMonth: number) {
  return fiscalPeriod(
    fiscalStartMonth === 1 ? year : year - 1,
    fiscalStartMonth,
  );
}
export function renewalPeriodPatch(
  renewalDate: string,
  fiscalStartMonth: number,
) {
  const [y, m] = parts(renewalDate);
  return fiscalPeriod(m < fiscalStartMonth ? y - 1 : y, fiscalStartMonth);
}

/** The editable values of a saved renewal, as the API expects them. */
export function renewalValues(c: RenewalCycle): RenewalValues {
  const values: RenewalValues & Partial<RenewalCycle> = { ...c };
  delete values.id;
  delete values.obligationId;
  delete values.priorCycleId;
  delete values.revision;
  delete values.createdAt;
  return values;
}

/**
 * Next fiscal year's independent annual record: identity, dates (+1 year) and procurement
 * references carry over; progress, amounts and notes start fresh. Last year's amount is
 * only a projection until the new year is invoiced.
 */
export function nextRenewal(c: RenewalCycle, asOf: string): RenewalValues {
  const renewalDate = shiftYears(c.renewalDate, 1);
  // Month-aligned years keep their month window; exact-day contracts (12/23–12/22) move
  // forward a year day for day.
  const service =
    c.serviceEnd === c.renewalDate && c.serviceStart.endsWith("-01")
      ? renewalServiceWindow(renewalDate)
      : {
          serviceStart: shiftYears(c.serviceStart, 1),
          serviceEnd: shiftYears(c.serviceEnd, 1),
        };
  // Coverage is monthly, so the next year starts after the last month already covered.
  // Next year starts after this one ends, never on an overlapping day.
  if (service.serviceStart <= c.serviceEnd)
    service.serviceStart = new Date(Date.parse(c.serviceEnd) + 86_400_000)
      .toISOString()
      .slice(0, 10);
  return {
    ...renewalValues(c),
    ...service,
    // Always the fiscal year after this one, even when the renewal date sits near the
    // year boundary (a November date on an FY2027 record must not skip to FY2029).
    ...fiscalPeriod(
      Number(c.periodStart.slice(0, 4)) + 1,
      Number(c.periodStart.slice(5, 7)),
    ),
    renewalDate,
    noticeDate: c.noticeDate ? shiftYears(c.noticeDate, 1) : null,
    currentAnnualCost: renewalAmount(c, asOf).amount,
    estimatedCost: renewalAmount(c, asOf).amount,
    // Retired contract-term fields are never carried into a new year.
    completedOn: null,
    contractRenewalDate: null,
    quotedCost: null,
    confirmedCost: null,
    // Each year is budgeted on its own.
    budgetedCost: null,
    confirmedOn: null,
    quoteReference: "",
    quoteValidUntil: null,
    renewalStatus: "NOT_STARTED",
    notes: "",
    ...noProgress,
  };
}

/** "$1,200.5" → "1200.50"; blank → null; anything else → undefined. */
export function readMoney(text: string): string | null | undefined {
  const t = text.replace(/^[A-Z]{1,3}(?=\p{Sc})|[\p{Sc},\s]/gu, "");
  if (!t) return null;
  return /^(\d{1,12}(\.\d{0,})?|\.\d+)$/.test(t)
    ? Number(t).toFixed(2)
    : undefined;
}

/** Spreadsheet date: 2026-12-20 → "12/20/26". */
export const shortDate = (date: string) =>
  `${+date.slice(5, 7)}/${+date.slice(8, 10)}/${date.slice(2, 4)}`;
/** "12/20/26", "12/20/2026" or "2026-12-20" → ISO date; anything else → null. */
export const readDate = (text: string) => pastedDate(text.trim());
const pastedDate = (text: string) => {
  const us = /^(\d{1,2})\/(\d{1,2})\/(\d{2}|\d{4})$/.exec(text),
    std = /^(\d{4})-(\d{2})-(\d{2})$/.exec(text);
  const [y, m, d] = us
    ? [Number(us[3]) + (us[3].length === 2 ? 2000 : 0), +us[1], +us[2]]
    : std
      ? [+std[1], +std[2], +std[3]]
      : [0, 0, 0];
  if (!y || m < 1 || m > 12 || d < 1 || d > 31) return null;
  const date = iso(y, m, d);
  return Number(date.slice(5, 7)) === m ? date : null;
};

/** Rows copied from Excel in the register's column order; header and incomplete rows are skipped. */
export function parsePastedRenewals(text: string): RenewalEntry[] {
  return text
    .split(/\r?\n/)
    .map((line) =>
      line.split("\t").map((cell) => cell.trim().replace(/^"|"$/g, "")),
    )
    .flatMap((c) => {
      const date = pastedDate(c[2] ?? "");
      if (!c[0] || !c[1] || !date) return [];
      const status = (c[4] ?? "").toUpperCase().replace(/[ -]+/g, "_");
      return [
        {
          vendor: c[0],
          product: c[1].slice(0, 150),
          date,
          status:
            renewalRegisterStatuses.find((s) => s === status) ?? "NOT_STARTED",
          current: readMoney(c[5] ?? "") ?? null,
          amount: readMoney(c[6] ?? "") ?? null,
          reseller: c[7] ?? "",
          coOp: c[8] ?? "",
          contract: c.length >= 12 ? (c[9] ?? "") : "",
          expires: pastedDate(c[c.length >= 12 ? 10 : 9] ?? ""),
          comments: c[c.length >= 12 ? 11 : 10] ?? "",
        },
      ];
    });
}

export const isRenewalComplete = (status: string) =>
  ["COMPLETE", "RENEWED"].includes(status);
export const stopsRenewals = (status: string) =>
  ["RETIRED", "DECOMMISSION", "NON_RENEWAL_PLANNED", "REPLACE"].includes(
    status,
  );
export const progressFlags = [
  "quoteRequested",
  "quoteReceived",
  "reviewFinalized",
  "reqRequested",
] as const;
export type ProgressFlag = (typeof progressFlags)[number];
const noProgress = Object.fromEntries(
  progressFlags.map((k) => [k, false]),
) as Record<ProgressFlag, false>;
export const progressLabels: Record<ProgressFlag, string> = {
  quoteRequested: "Quote requested",
  quoteReceived: "Quote received",
  reviewFinalized: "Finalized review",
  reqRequested: "Req requested",
};

/** Calendar date `months` before (negative) or after a date; month ends are clamped. */
export function shiftMonths(date: string, months: number) {
  const [y, m, d] = parts(date);
  const last = new Date(Date.UTC(y, m - 1 + months + 1, 0)).getUTCDate();
  return iso(y, m + months, Math.min(d, last));
}

export type RenewalAlert = {
  /** Months before the renewal date; 0 means the renewal date has passed. */
  milestone: 0 | 1 | 2 | 3;
  since: string;
  /** Steps expected by this point that are not yet Yes. */
  missing: ProgressFlag[];
  acknowledged: "dismissed" | "snoozed" | null;
};
const expected: Record<RenewalAlert["milestone"], ProgressFlag[]> = {
  3: ["quoteRequested"],
  2: ["quoteRequested", "quoteReceived"],
  1: [...progressFlags],
  0: [...progressFlags],
};
/**
 * The latest alert an open renewal has reached: 3, 2 and 1 calendar months before
 * its renewal date, then overdue. Renewed or retiring renewals have none.
 */
export function renewalAlert(
  c: Pick<RenewalCycle, "renewalDate" | "renewalStatus" | ProgressFlag>,
  asOf: string,
  acks: { milestone: number; action: string; until: string | null }[] = [],
): RenewalAlert | null {
  if (isRenewalComplete(c.renewalStatus) || stopsRenewals(c.renewalStatus))
    return null;
  const milestone =
    asOf > c.renewalDate
      ? 0
      : ([1, 2, 3] as const).find(
          (m) => asOf >= shiftMonths(c.renewalDate, -m),
        );
  if (milestone === undefined) return null;
  const ack = acks.find((a) => a.milestone === milestone);
  return {
    milestone,
    since:
      milestone === 0 ? c.renewalDate : shiftMonths(c.renewalDate, -milestone),
    missing: expected[milestone].filter((k) => !c[k]),
    acknowledged:
      ack?.action === "dismissed"
        ? "dismissed"
        : ack?.action === "snoozed" && ack.until && ack.until > asOf
          ? "snoozed"
          : null,
  };
}
