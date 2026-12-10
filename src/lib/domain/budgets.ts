import {
  financialDepartmentSchema,
  type FinancialDepartment,
} from "./financial-department";
import { z } from "zod";
import { Prisma } from "../../generated/prisma/browser";
import type { BudgetPosition, BudgetReclass } from "./budget-planner";
import type { RenewalsData } from "./renewals";

export const worksheets = [
  "Summary",
  "Software and SaaS",
  "Training",
  "Hardware",
  "Conferences",
  "Travel",
  "Organizational Dues",
  "Professional Services",
] as const;
type BudgetWorksheetType = (typeof worksheets)[number];
export const entryWorksheets = worksheets.slice(1) as Exclude<
  (typeof worksheets)[number],
  "Summary"
>[];
const id = z.string().min(1).max(150);
const text = z.string().max(4000);
const count = z.number().finite().nonnegative().max(1e6);
const cents = z.number().int().nonnegative().max(1e14).nullable();
const money = z
  .string()
  .regex(/^\d{1,12}(\.\d{1,2})?$/)
  .nullable();
const detailSchemas = {
  "Software and SaaS": z
    .object({
      reseller: text,
      requestType: z.enum(["", "New", "Replacement"]),
      replaces: text,
      notes: text,
    })
    .strict(),
  Training: z
    .object({ training: text, quantity: count, costCents: cents })
    .strict(),
  Hardware: z
    .object({
      equipment: text,
      vendor: text,
      quantity: count,
      unitCostCents: cents,
      installationCents: cents,
      maintenanceCents: cents,
      replacementOrNew: z.enum(["New", "Replacement"]),
      replaces: text,
    })
    .strict(),
  Conferences: z
    .object({ conference: text, attendees: count, registrationFeeCents: cents })
    .strict(),
  Travel: z
    .object({
      conferenceOrTrip: text,
      attendees: count,
      airfareCents: cents,
      hotelCents: cents,
      perDiemCents: cents,
      luggageCents: cents,
      parkingCents: cents,
      taxiUberCents: cents,
    })
    .strict(),
  "Organizational Dues": z
    .object({
      employee: text,
      organization: text,
      certification: text,
      peopleCount: count,
      annualFeeCents: cents,
    })
    .strict(),
  "Professional Services": z
    .object({
      vendor: text,
      productOrEmployee: text,
      amount: count,
      rateCents: cents,
    })
    .strict(),
};
export const budgetLineInput = z
  .object({
    id: id.optional(),
    revision: z.iso.datetime().optional(),
    planId: id,
    accountId: id,
    accountOverrideId: id.nullable(),
    worksheet: z.enum([
      "Software and SaaS",
      "Training",
      "Hardware",
      "Conferences",
      "Travel",
      "Organizational Dues",
      "Professional Services",
    ]),
    component: z.enum([
      "resource-once",
      "resource-license",
      "resource-operating",
      "resource-recurring",
      "additional",
    ]),
    title: z.string().trim().min(1).max(150),
    description: text,
    vendor: text,
    financialDepartmentId: id.nullable().optional(),
    departmentId: id.nullable(),
    additionalExpense: z.boolean().default(false),
    technologyId: id.nullable(),
    initiativeId: id.nullable().default(null),
    obligationId: id.nullable(),
    improvementIds: z
      .array(id)
      .max(500)
      .refine((v) => new Set(v).size === v.length),
    requested: money,
    approved: money,
    revisedApproved: money,
    recurrence: z.enum(["One-Time", "Recurring"]),
    details: z.record(z.string(), z.unknown()),
    justification: text,
    risk: text,
    notes: text,
    sortOrder: z.number().int().nonnegative(),
  })
  .strict()
  .superRefine((v, ctx) => {
    const parsed = detailSchemas[v.worksheet].safeParse(v.details);
    if (!parsed.success)
      ctx.addIssue({
        code: "custom",
        path: ["details"],
        message: "Invalid category-specific fields",
      });
    if (
      [v.technologyId, v.obligationId, v.initiativeId].filter(Boolean).length >
      1
    )
      ctx.addIssue({
        code: "custom",
        message:
          "Select one cost authority; supporting initiatives remain separate",
      });
    if (v.recurrence === "One-Time" && v.component !== "resource-once")
      ctx.addIssue({
        code: "custom",
        message: "One-time requests require a one-time component",
      });
    if (v.recurrence === "Recurring" && v.component === "resource-once")
      ctx.addIssue({
        code: "custom",
        message: "Recurring requests require recurring coverage",
      });
  });
export type BudgetLineInput = z.infer<typeof budgetLineInput>;
export type BudgetLine = BudgetLineInput & {
  id: string;
  revision: string;
  expenditureId: string;
  attribution: Record<string, unknown>;
};
export type BudgetPlan = {
  id: string;
  label: string;
  periodStart: string;
  periodEnd: string;
  currency: string;
  status: string;
  revision: string;
};
export type BudgetAccount = {
  id: string;
  code: string;
  name: string;
  worksheet: string;
  active: boolean;
  sortOrder: number;
};
export type BudgetsData = {
  financialDepartment?: FinancialDepartment;
  plans: BudgetPlan[];
  accounts: BudgetAccount[];
  lines: BudgetLine[];
  /** Absent from captures and releases saved before these lists existed. */
  positions?: BudgetPosition[];
  reclasses?: BudgetReclass[];
  policy: "annual-budget-v1-fixed-fiscal";
  releases?: {
    id: string;
    planId: string;
    status: string;
    createdAt: string;
  }[];
};
/** Validate frozen releases and restore payloads without consulting changing live sources. */
export function validateBudgetDataset(input: unknown): BudgetsData {
  const planSchema = z
    .object({
      id,
      label: z.string().min(1).max(150),
      periodStart: z.iso.date(),
      periodEnd: z.iso.date(),
      currency: z.string().regex(/^[A-Z]{3}$/),
      status: z.enum(["Draft", "Submitted", "Approved"]),
      revision: z.iso.datetime(),
    })
    .refine((p) => {
      const start = new Date(p.periodStart + "T00:00:00Z");
      return (
        start.getUTCDate() === 1 &&
        new Date(Date.UTC(start.getUTCFullYear() + 1, start.getUTCMonth(), 0))
          .toISOString()
          .slice(0, 10) === p.periodEnd
      );
    }, "Budget must cover one complete fiscal year");
  const parsed = z
    .object({
      financialDepartment: financialDepartmentSchema.optional(),
      policy: z.literal("annual-budget-v1-fixed-fiscal"),
      plans: z.array(planSchema),
      accounts: z.array(
        z.object({
          id,
          code: z.string().min(1).max(30),
          name: z.string().min(1).max(150),
          worksheet: z.enum([
            "Software and SaaS",
            "Training",
            "Hardware",
            "Conferences",
            "Travel",
            "Organizational Dues",
            "Professional Services",
          ]),
          active: z.boolean(),
          sortOrder: z.number().int(),
        }),
      ),
      lines: z.array(
        budgetLineInput.safeExtend({
          id,
          revision: z.iso.datetime(),
          expenditureId: id,
          attribution: z.record(z.string(), z.unknown()),
        }),
      ),
    })
    .parse(input);
  for (const line of parsed.lines) {
    if (
      line.financialDepartmentId &&
      parsed.financialDepartment &&
      line.financialDepartmentId !== parsed.financialDepartment.id
    )
      throw new Error("Invalid financial department");
    if (
      !parsed.plans.some((p) => p.id === line.planId) ||
      !parsed.accounts.some((a) => a.id === line.accountId) ||
      (line.accountOverrideId &&
        !parsed.accounts.some((a) => a.id === line.accountOverrideId))
    )
      throw new Error("Invalid budget plan or account reference");
    const expected = line.additionalExpense
      ? `budget:${line.id}`
      : line.technologyId
        ? `technology:${line.technologyId}`
        : line.obligationId
          ? `obligation:${line.obligationId}`
          : line.initiativeId
            ? `initiative:${line.initiativeId}`
            : `budget:${line.id}`;
    if (
      expected !== line.expenditureId ||
      requestedAmount(line.worksheet, line.details, line.requested) !==
        line.requested
    )
      throw new Error(
        "Invalid budget expenditure identity or worksheet amount",
      );
  }
  for (const plan of parsed.plans)
    budgetFinancialOutputs(parsed, plan.id, "requested");
  return parsed;
}
export function toCents(value: string | number): number {
  const n = new Prisma.Decimal(value).times(100).toDecimalPlaces(0);
  if (!n.isFinite() || !Number.isSafeInteger(n.toNumber()))
    throw new Error("Amount exceeds safe cents precision");
  return n.toNumber();
}
export function fromCents(value: number): string {
  if (!Number.isSafeInteger(value)) throw new Error("Invalid cents");
  return new Prisma.Decimal(value).div(100).toFixed(2);
}
/** The source worksheet formulas, rounded once per line using the native Decimal policy. */
export function requestedAmount(
  worksheet: BudgetWorksheetType,
  details: Record<string, unknown>,
  entered: string | null,
): string | null {
  if (worksheet === "Software and SaaS") return entered;
  const fields: Record<string, [string, string[]]> = {
    Training: ["quantity", ["costCents"]],
    Hardware: ["quantity", ["unitCostCents"]],
    Conferences: ["attendees", ["registrationFeeCents"]],
    Travel: [
      "attendees",
      [
        "airfareCents",
        "hotelCents",
        "perDiemCents",
        "luggageCents",
        "parkingCents",
        "taxiUberCents",
      ],
    ],
    "Organizational Dues": ["peopleCount", ["annualFeeCents"]],
    "Professional Services": ["amount", ["rateCents"]],
  };
  const [quantity, costs] = fields[worksheet];
  if (costs.some((k) => details[k] == null)) return null;
  return costs
    .reduce((total, k) => total.plus(String(details[k])), new Prisma.Decimal(0))
    .times(String(details[quantity]))
    .div(100)
    .toDecimalPlaces(2)
    .toFixed(2);
}
export function emptyDetails(
  worksheet: BudgetWorksheetType,
): Record<string, unknown> {
  const all: Record<string, Record<string, unknown>> = {
    "Software and SaaS": {
      reseller: "Direct",
      requestType: "New",
      replaces: "",
      notes: "",
    },
    Training: { training: "", quantity: 1, costCents: null },
    Hardware: {
      equipment: "",
      vendor: "",
      quantity: 1,
      unitCostCents: null,
      installationCents: 0,
      maintenanceCents: 0,
      replacementOrNew: "New",
      replaces: "",
    },
    Conferences: { conference: "", attendees: 1, registrationFeeCents: null },
    Travel: {
      conferenceOrTrip: "",
      attendees: 1,
      airfareCents: null,
      hotelCents: null,
      perDiemCents: null,
      luggageCents: null,
      parkingCents: null,
      taxiUberCents: null,
    },
    "Organizational Dues": {
      employee: "",
      organization: "",
      certification: "",
      peopleCount: 1,
      annualFeeCents: null,
    },
    "Professional Services": {
      vendor: "",
      productOrEmployee: "",
      amount: 1,
      rateCents: null,
    },
  };
  return all[worksheet];
}
export function newBudgetLine(
  planId: string,
  worksheet: BudgetLineInput["worksheet"],
  accountId: string,
): BudgetLineInput {
  return {
    planId,
    worksheet,
    accountId,
    accountOverrideId: null,
    component: "resource-once",
    title: `New ${worksheet === "Software and SaaS" ? "Software" : worksheet} line`,
    description: "",
    vendor: "",
    departmentId: null,
    additionalExpense: false,
    technologyId: null,
    initiativeId: null,
    obligationId: null,
    improvementIds: [],
    requested: null,
    approved: null,
    revisedApproved: null,
    recurrence: "One-Time",
    details: emptyDetails(worksheet),
    justification: "",
    risk: "",
    notes: "",
    sortOrder: 0,
  };
}
/** Fixed fiscal outputs. Consumers select a perspective; these are never added to source estimates. */
export function budgetFinancialOutputs(
  data: BudgetsData,
  planId: string,
  perspective: "requested" | "approved",
) {
  const plan = data.plans.find((p) => p.id === planId);
  if (!plan) throw new Error("Unknown annual plan");
  const seen = new Set<string>();
  const components = new Map<string, string[]>();
  return data.lines
    .filter((l) => l.planId === planId)
    .map((line) => {
      const identity = `${line.expenditureId}:${line.component}`;
      if (seen.has(identity)) throw new Error("Duplicate expenditure coverage");
      seen.add(identity);
      const previous = components.get(line.expenditureId) ?? [];
      if (
        (line.component === "resource-recurring" &&
          previous.some((c) => c !== "resource-once")) ||
        (line.component !== "resource-once" &&
          previous.includes("resource-recurring"))
      )
        throw new Error("Overlapping annual expenditure coverage");
      components.set(line.expenditureId, [...previous, line.component]);
      return {
        identity,
        expenditureId: line.expenditureId,
        component: line.component,
        periodStart: plan.periodStart,
        periodEnd: plan.periodEnd,
        currency: plan.currency,
        amount:
          perspective === "requested"
            ? line.requested
            : (line.revisedApproved ?? line.approved),
        perspective,
        sourceId: line.id,
        revision: line.revision,
        replacesSource: line.additionalExpense
          ? null
          : line.technologyId
            ? `technology:${line.technologyId}`
            : line.obligationId
              ? `obligation:${line.obligationId}`
              : line.initiativeId
                ? `initiative:${line.initiativeId}`
                : null,
        basis: "fixed-fiscal-amount" as const,
      };
    });
}

export type FiscalExpense = {
  expenditureId: string;
  component: string;
  periodStart: string;
  periodEnd: string;
  currency: string;
  amount: string | null;
};
/** Explicit annual-request/approval perspective for subsequent consumers.
 * Resolve identities before the existing financial aggregation; never add all perspectives.
 * Inputs must already be resolved to the exact fiscal period (not annual run rates).
 */
export function reconcileBudgetPerspective<T extends FiscalExpense>(
  source: T[],
  data: BudgetsData,
  planId: string,
  perspective: "requested" | "approved",
  renewals?: Pick<RenewalsData, "obligations">,
) {
  const requests = budgetFinancialOutputs(data, planId, perspective);
  const covers = (component: string, other: string) =>
    component === other ||
    (component === "resource-recurring" &&
      ["resource-license", "resource-operating", "resource-recurring"].includes(
        other,
      ));
  if (
    !renewals &&
    source.some((s) => s.expenditureId.startsWith("obligation:")) &&
    requests.some(
      (r) =>
        r.expenditureId.startsWith("technology:") &&
        r.component !== "resource-once",
    )
  )
    throw new Error(
      "Supply native renewal ownership when reconciling Technology and obligations",
    );
  const origin = (s: FiscalExpense) => {
    const obligation = renewals?.obligations.find(
      (o) => s.expenditureId === `obligation:${o.id}`,
    );
    return {
      identity: obligation?.technologyId
        ? `technology:${obligation.technologyId}`
        : s.expenditureId,
      component: obligation?.coverage ?? s.component,
    };
  };
  const replaces = (request: (typeof requests)[number], s: FiscalExpense) => {
    const resolved = origin(s);
    return (
      (request.expenditureId === s.expenditureId &&
        covers(request.component, resolved.component)) ||
      (request.expenditureId === resolved.identity &&
        resolved.component !== "additional" &&
        covers(request.component, resolved.component))
    );
  };
  for (const request of requests)
    for (const other of requests) {
      if (request.sourceId === other.sourceId) continue;
      const resolved = origin(other);
      if (
        request.expenditureId === resolved.identity &&
        (covers(request.component, resolved.component) ||
          covers(resolved.component, request.component))
      )
        throw new Error("Competing Technology and obligation budget claims");
    }
  for (const request of requests) {
    if (
      ["resource-license", "resource-operating"].includes(request.component) &&
      source.some(
        (s) =>
          origin(s).identity === request.expenditureId &&
          origin(s).component === "resource-recurring",
      )
    )
      throw new Error(
        "Split request cannot replace an aggregate source estimate",
      );
    for (const s of source.filter((s) => replaces(request, s))) {
      if (
        s.periodStart !== request.periodStart ||
        s.periodEnd !== request.periodEnd ||
        s.currency !== request.currency
      )
        throw new Error(
          "Budget reconciliation requires exact period and currency",
        );
    }
  }
  return [
    ...source.filter((s) => !requests.some((r) => replaces(r, s))),
    ...requests,
  ];
}
