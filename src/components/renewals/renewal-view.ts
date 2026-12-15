import {
  renewalAmount,
  type RenewalComment,
  type RenewalCycle,
  type RenewalsData,
} from "@/lib/domain/renewals";
import {
  assignedRenewalYear,
  isAdjustment,
  isRenewalComplete,
  progressLabels,
  renewalAlert,
  shortDate,
  stopsRenewals,
  statusLabel,
  type RenewalAlert,
} from "@/lib/domain/renewal-tracker";

export type RowState = "open" | "renewed" | "ending";
/** One annual renewal as the spreadsheet shows it. */
export type Row = {
  c: RenewalCycle;
  year: number;
  state: RowState;
  /** Last fiscal year's record for the same expense, when there is one. */
  prior: RenewalCycle | null;
  /** Previous-year invoiced amount: from the prior record, else the stored current cost. */
  previous: string | null;
  /** This year's amount for totals and Budget: invoiced, else quote/estimate/current. */
  projected: string | null;
  basis: string;
  next: RenewalCycle | null;
  alert: RenewalAlert | null;
  comments: RenewalComment[];
};

export const yearNumber = (c: Pick<RenewalCycle, "periodEnd">) =>
  Number(assignedRenewalYear(c).slice(2));
export const rowState = (c: RenewalCycle): RowState =>
  isRenewalComplete(c.renewalStatus)
    ? "renewed"
    : stopsRenewals(c.renewalStatus)
      ? "ending"
      : "open";
/** What the record was invoiced, or failing that what it was expected to cost. */
const invoicedOrExpected = (c: RenewalCycle, asOf: string) =>
  c.confirmedCost ?? renewalAmount(c, asOf).amount;

export function buildRows(data: RenewalsData): Row[] {
  const cycles = data.cycles.filter((c) => !isAdjustment(c));
  const byId = new Map(cycles.map((c) => [c.id, c]));
  return cycles.map((c) => {
    const year = yearNumber(c);
    const prior =
      (c.priorCycleId && byId.get(c.priorCycleId)) ||
      cycles.find(
        (p) => p.obligationId === c.obligationId && yearNumber(p) === year - 1,
      ) ||
      null;
    const next =
      cycles.find(
        (n) =>
          n.priorCycleId === c.id ||
          (n.obligationId === c.obligationId && yearNumber(n) === year + 1),
      ) ?? null;
    const resolved = data.resolved?.[c.id] ?? renewalAmount(c, data.asOf);
    return {
      c,
      year,
      state: rowState(c),
      prior,
      previous: prior
        ? invoicedOrExpected(prior, data.asOf)
        : c.currentAnnualCost,
      projected: resolved.amount,
      basis: resolved.basis,
      next,
      alert: renewalAlert(
        c,
        data.asOf,
        (data.alerts ?? []).filter((a) => a.cycleId === c.id),
      ),
      comments: data.comments
        .filter((x) => x.cycleId === c.id)
        .sort((a, b) => a.createdAt.localeCompare(b.createdAt)),
    };
  });
}

export const alertLabel = (m: number) =>
  m === 0 ? "Overdue" : `${m} month${m > 1 ? "s" : ""}`;
export const alertMessage = (a: RenewalAlert) =>
  a.missing.length
    ? `${a.missing.map((k) => progressLabels[k]).join(", ")} not done`
    : "On track";

const fieldLabels: Record<string, string> = {
  vendor: "Vendor",
  productOrService: "Product",
  serviceStart: "Service start",
  renewalDate: "Renewal date",
  confirmedCost: "Invoiced amount",
  currentAnnualCost: "Previous-year amount",
  quotedCost: "Quote amount",
  estimatedCost: "Estimate",
  renewalStatus: "Status",
  reseller: "Reseller",
  coOpAgreement: "Co-op agreement",
  coOpContractNumber: "Co-op contract #",
  coOpAgreementExpirationDate: "Co-op expiration",
  periodLabel: "Fiscal year",
  notes: "Note",
  ...progressLabels,
};
const show = (key: string, v: unknown) => {
  if (v === null || v === undefined || v === "") return "—";
  if (typeof v === "boolean") return v ? "Yes" : "No";
  if (key === "renewalStatus") return statusLabel(String(v));
  if (/^\d{4}-\d{2}-\d{2}$/.test(String(v))) return shortDate(String(v));
  if (/Cost$/.test(key))
    return Number(v).toLocaleString("en-US", {
      style: "currency",
      currency: "USD",
      maximumFractionDigits: 2,
    });
  return String(v);
};
export type Change = { field: string; from: string; to: string };
export type Activity = {
  id: string;
  cycleId: string;
  at: string;
  author: string;
  title: string;
  changes: Change[];
};
/** A readable account of one change event: what changed, from what, to what. */
export function describeEvent(h: RenewalsData["history"][number]): Activity {
  const d = (h.details ?? {}) as Record<string, unknown>;
  const base = {
    id: h.id,
    cycleId: h.entityId,
    at: h.createdAt,
    author: h.author,
    changes: [] as Change[],
  };
  switch (h.action) {
    case "renewal.updated": {
      const before = (d.before ?? {}) as Record<string, unknown>;
      const after = (d.after ?? {}) as Record<string, unknown>;
      const changes = Object.keys(fieldLabels)
        .filter(
          (k) =>
            k in after &&
            JSON.stringify(before[k] ?? null) !==
              JSON.stringify(after[k] ?? null),
        )
        .map((k) => ({
          field: fieldLabels[k],
          from: show(k, before[k]),
          to: show(k, after[k]),
        }));
      return { ...base, title: changes.length ? "Updated" : "Saved", changes };
    }
    case "renewal.created":
      return { ...base, title: "Renewal added" };
    case "renewal.generated":
      return { ...base, title: "Created from last year's renewal" };
    case "renewal.restored":
      return { ...base, title: "Restored after deletion" };
    case "renewal.removed":
      return { ...base, title: "Deleted" };
    case "renewal.commentAdded":
      return { ...base, title: "Comment added" };
    case "renewal.commentEdited":
      return {
        ...base,
        title: "Comment edited",
        changes: [
          {
            field: "Comment",
            from: String(d.before ?? ""),
            to: String(d.after ?? ""),
          },
        ],
      };
    case "renewal.linked":
      return { ...base, title: "Linked to last year's renewal" };
    case "renewal.alert": {
      const after = d.after as { action?: string; until?: string } | null;
      return {
        ...base,
        title: `${alertLabel(Number(d.milestone))} alert ${
          after?.action === "snoozed"
            ? `snoozed until ${after.until}`
            : after?.action === "dismissed"
              ? "dismissed"
              : "restored"
        }`,
      };
    }
    default:
      return { ...base, title: "Scope changed" };
  }
}
