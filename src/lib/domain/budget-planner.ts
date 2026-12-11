import { z } from "zod";
import {
  emptyDetails,
  newBudgetLine,
  requestedAmount,
  type BudgetLine,
  type BudgetPlan,
  type BudgetsData,
  type entryWorksheets,
} from "./budgets";

/** What the Annual Budget page shows and how its cells read and write a line. */
export type Section = (typeof entryWorksheets)[number];
export type CellKind =
  "text" | "long" | "count" | "money" | "choice" | "account";
export type SectionColumn = {
  /** "name" is the item; "d." reads the worksheet's detail field. */
  key: string;
  label: string;
  kind: CellKind;
  placeholder?: string;
  width?: number;
  options?: string[];
};
const text = (key: string, label: string): SectionColumn => ({
  key,
  label,
  kind: "long",
});
const count = (key: string, label: string): SectionColumn => ({
  key,
  label,
  kind: "count",
});
const money = (key: string, label: string): SectionColumn => ({
  key,
  label,
  kind: "money",
});
const name = (label: string, placeholder: string): SectionColumn => ({
  key: "name",
  label,
  kind: "long",
  placeholder,
});
export const sectionColumns: Record<Section, SectionColumn[]> = {
  "Software and SaaS": [
    name("Item", "Add software"),
    { key: "account", label: "Account", kind: "account", width: 72 },
    { ...text("vendor", "Vendor"), width: 101 },
    { ...text("d.reseller", "Reseller"), width: 101 },
    {
      key: "d.requestType",
      label: "Replacement?",
      kind: "choice",
      options: ["", "New", "Replacement"],
      width: 101,
    },
    { ...text("d.replaces", "Replacing"), width: 101 },
  ],
  Training: [
    name("Training", "Add training"),
    count("d.quantity", "Quantity"),
    money("d.costCents", "Unit cost"),
  ],
  Hardware: [
    name("Hardware", "Add hardware"),
    count("d.quantity", "Quantity"),
    money("d.unitCostCents", "Unit cost"),
  ],
  Conferences: [
    name("Conference", "Add a conference"),
    count("d.attendees", "Attendees"),
    money("d.registrationFeeCents", "Registration fee"),
  ],
  Travel: [
    name("Trip", "Add a trip"),
    count("d.attendees", "People"),
    money("d.airfareCents", "Air"),
    money("d.hotelCents", "Hotel"),
    money("d.perDiemCents", "Per diem"),
    money("d.luggageCents", "Luggage"),
    money("d.parkingCents", "Parking"),
    money("d.taxiUberCents", "Taxi / Uber"),
  ],
  "Organizational Dues": [
    name("Organization", "Add an organization"),
    text("d.employee", "Employee (optional)"),
    text("d.certification", "Certification"),
    count("d.peopleCount", "People"),
    money("d.annualFeeCents", "Annual fee each"),
  ],
  "Professional Services": [
    name("Vendor", "Add a vendor"),
    text("d.productOrEmployee", "Product / employee"),
    count("d.amount", "Amount"),
    money("d.rateCents", "Rate"),
  ],
};
/** The detail field that repeats the item name, kept in step for the workbook. */
const nameField: Partial<Record<Section, string>> = {
  Training: "training",
  Hardware: "equipment",
  Conferences: "conference",
  Travel: "conferenceOrTrip",
  "Organizational Dues": "organization",
  "Professional Services": "vendor",
};
const costFields: Record<string, string[]> = {
  Travel: [
    "airfareCents",
    "hotelCents",
    "perDiemCents",
    "luggageCents",
    "parkingCents",
    "taxiUberCents",
  ],
};

export const accountOf = (line: BudgetLine) =>
  line.accountOverrideId ?? line.accountId;
export const lineCents = (line: BudgetLine) =>
  line.requested === null ? 0 : Math.round(Number(line.requested) * 100);

export function readCell(
  line: BudgetLine,
  key: string,
): string | number | null {
  const d = line.details;
  if (key === "name") {
    const field = nameField[line.worksheet];
    return String(
      (field && d[field]) ||
        (line.worksheet === "Professional Services" && line.vendor) ||
        line.title,
    );
  }
  if (key === "account") return accountOf(line);
  if (key === "vendor") return line.vendor;
  if (key === "notes") return line.notes;
  if (key === "requested")
    return line.requested === null ? null : lineCents(line);
  const value = d[key.slice(2)] as string | number | null | undefined;
  if (key === "d.productOrEmployee" && !value) {
    const vendor = readCell(line, "name");
    return line.title === vendor ? "" : line.title;
  }
  return value ?? null;
}

/** Returns the edited line, or null when the value cannot be used. */
export function writeCell(
  line: BudgetLine,
  key: string,
  value: string | number | null,
): BudgetLine | null {
  const next = { ...line, details: { ...line.details } };
  if (key === "name") {
    const label = String(value ?? "").trim();
    if (!label || label.length > 150) return null;
    const field = nameField[line.worksheet];
    if (field) next.details[field] = label;
    next.title =
      line.worksheet === "Professional Services"
        ? String(next.details.productOrEmployee || label).slice(0, 150)
        : label;
  } else if (key === "account") {
    next.accountId = String(value);
    next.accountOverrideId = null;
  } else if (key === "vendor" || key === "notes")
    next[key] = String(value ?? "");
  else if (key === "requested")
    next.requested = value === null ? null : (Number(value) / 100).toFixed(2);
  else {
    const field = key.slice(2);
    next.details[field] = value;
    if (field === "productOrEmployee")
      next.title =
        String(value || readCell(line, "name")).slice(0, 150) || line.title;
    // One priced part is enough to total a trip: the blank parts count as zero.
    const costs = costFields[line.worksheet];
    if (costs?.includes(field) && value !== null)
      for (const cost of costs) next.details[cost] ??= 0;
  }
  next.requested = requestedAmount(
    next.worksheet,
    next.details,
    next.requested,
  );
  return next;
}

export function blankLine(
  plan: string,
  section: Section,
  accountId: string,
  id: string,
  sortOrder: number,
): BudgetLine {
  return {
    ...newBudgetLine(plan, section, accountId),
    id,
    revision: "",
    expenditureId: `budget:${id}`,
    attribution: {},
    title: `New ${section} item`,
    details: {
      ...emptyDetails(section),
      ...(section === "Software and SaaS"
        ? { reseller: "", requestType: "" }
        : {}),
    },
    sortOrder,
  };
}

/** Carried-forward items keep the identity of the item they were first copied from. */
export const lineageOf = (line: BudgetLine) =>
  typeof line.attribution.carriedFrom === "string"
    ? line.attribution.carriedFrom
    : line.id;
const label = (line: BudgetLine) =>
  [line.worksheet, readCell(line, "name"), line.title]
    .join("|")
    .trim()
    .toLowerCase();
/** Match each item to the prior year: by copy, otherwise by the same name in the same section. */
export function priorLines(current: BudgetLine[], previous: BudgetLine[]) {
  const matched = new Map<string, BudgetLine>(),
    used = new Set<string>();
  for (const same of [
    (a: BudgetLine, b: BudgetLine) => lineageOf(a) === lineageOf(b),
    (a: BudgetLine, b: BudgetLine) => label(a) === label(b),
  ])
    for (const line of current) {
      if (matched.has(line.id)) continue;
      const found = previous.find((p) => !used.has(p.id) && same(line, p));
      if (!found) continue;
      matched.set(line.id, found);
      used.add(found.id);
    }
  return matched;
}
export const planYear = (plan: BudgetPlan) =>
  Number(plan.periodStart.slice(0, 4));
export const sortedPlans = (data: BudgetsData) =>
  [...data.plans].sort((a, b) => a.periodStart.localeCompare(b.periodStart));
/** The plan for the fiscal year containing `today`, else the nearest earlier one. */
export const currentPlan = (sorted: BudgetPlan[], today: string) =>
  sorted.find((p) => p.periodStart <= today && today <= p.periodEnd) ??
  sorted.findLast((p) => p.periodStart <= today) ??
  sorted[0];

/** Copy one item into another year, optionally raising its costs (rounded to whole dollars). */
export function carryLine(
  line: BudgetLine,
  planId: string,
  id: string,
  percent: number,
): BudgetLine {
  const raise = (cents: number) =>
    percent ? Math.round((cents * (1 + percent / 100)) / 100) * 100 : cents;
  const details = Object.fromEntries(
    Object.entries(line.details).map(([key, value]) => [
      key,
      key.endsWith("Cents") && typeof value === "number" ? raise(value) : value,
    ]),
  );
  const entered =
    line.requested === null ? null : (raise(lineCents(line)) / 100).toFixed(2);
  return {
    ...line,
    id,
    planId,
    revision: "",
    expenditureId: `budget:${id}`,
    attribution: { source: "standalone", carriedFrom: lineageOf(line) },
    // Copies are stand-alone plans; links to other records stay with the original.
    departmentId: null,
    additionalExpense: false,
    technologyId: null,
    initiativeId: null,
    obligationId: null,
    improvementIds: [],
    approved: null,
    revisedApproved: null,
    details,
    requested: requestedAmount(line.worksheet, details, entered),
  };
}

/** Numbers the way people type them: $1,200, 12*450, 1.2k. Undefined when unusable. */
export function parseNumber(input: string): number | null | undefined {
  const s = input.replace(/[$,\s=]/g, "").toLowerCase();
  if (!s) return null;
  let i = 0;
  const factor = (): number => {
    if (s[i] === "(") {
      i++;
      const inner = sum();
      if (s[i++] !== ")") return NaN;
      return inner;
    }
    const found = /^(\d+\.?\d*|\.\d+)([km]?)/.exec(s.slice(i));
    if (!found) return NaN;
    i += found[0].length;
    return (
      Number(found[1]) * (found[2] === "k" ? 1e3 : found[2] === "m" ? 1e6 : 1)
    );
  };
  const product = (): number => {
    let value = factor();
    while (s[i] === "*" || s[i] === "/")
      value = s[i++] === "*" ? value * factor() : value / factor();
    return value;
  };
  function sum(): number {
    let value = product();
    while (s[i] === "+" || s[i] === "-")
      value = s[i++] === "+" ? value + product() : value - product();
    return value;
  }
  const value = sum();
  return i === s.length && Number.isFinite(value) && value >= 0 && value <= 1e12
    ? value
    : undefined;
}
/** A typed cell as its stored value; undefined when it is not a usable number. */
export function parseCell(kind: CellKind, input: string) {
  if (kind === "money") {
    const n = parseNumber(input);
    return typeof n === "number" ? Math.round(n * 100) : n;
  }
  if (kind === "count") {
    const n = parseNumber(input);
    return n === undefined || (n ?? 0) > 1e6 ? undefined : (n ?? 0);
  }
  return input.trim().slice(0, 4000);
}

const id = z.string().min(1).max(150);
const short = z.string().max(300);
const base = { id, planId: id, sortOrder: z.number().int().nonnegative() };
export const budgetPositionInput = z
  .object({
    ...base,
    department: short,
    name: short,
    description: z.string().max(4000),
    jobCode: short,
    grade: short,
  })
  .strict();
export const budgetReclassInput = z
  .object({
    ...base,
    currentTitle: short,
    currentGrade: short,
    requestedTitle: short,
    requestedGrade: short,
  })
  .strict();
export type BudgetPosition = z.infer<typeof budgetPositionInput>;
export type BudgetReclass = z.infer<typeof budgetReclassInput>;
