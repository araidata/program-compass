import { Prisma } from "../../generated/prisma/browser";
import {
  annualCost,
  scheduledCost,
  resourceIdentity,
  type scenarioReport,
  type ResolvedCostLine,
} from "./finance";
import { displaceLine } from "./plan-requirements";
import type { PlanningData } from "./planning";

type Report = ReturnType<typeof scenarioReport>;
type Detail = Report["annual"][number]["details"][number];

/** Purchased strategic expenditure only. Internal labor and avoided baseline costs
 * never become investment, even when an override is attached to an initiative. */
export function isStrategicInvestment(
  d: Pick<Detail, "personnel" | "existing" | "renewalBasis" | "category">,
) {
  return (
    d.personnel === false &&
    d.existing === false &&
    !d.renewalBasis &&
    !["salary", "reported-baseline", "savings"].includes(d.category)
  );
}

const sum = (values: (string | null)[]) =>
  values
    .reduce((total, value) => total.plus(value ?? 0), new Prisma.Decimal(0))
    .toFixed(2);
const month = (iso: string) =>
  Number(iso.slice(0, 4)) * 12 + Number(iso.slice(5, 7)) - 1;

/** Annualized recurring commitment at a date, not a prorated final-year expense.
 * Uses the ledger's monthly anniversary escalation and inclusive service dates. */
function recurringCommitment(
  line: ResolvedCostLine,
  end: string,
  report: Report,
) {
  if (!line.startDate) return null;
  const at = month(end),
    start = month(line.startDate);
  if (
    at < start ||
    (line.endDate && at > month(line.endDate)) ||
    line.excludedPeriods?.some(
      (p) => at >= month(p.start) && at <= month(p.end),
    )
  )
    return "0.00";
  if (line.amount === null || line.currency !== report.scenario.currency)
    return null;
  const escalation =
    line.escalationPercent ??
    (line.category === "licensing"
      ? report.methods.values.licensingEscalation
      : 0);
  return new Prisma.Decimal(line.amount)
    .times(
      new Prisma.Decimal(1)
        .plus(new Prisma.Decimal(escalation).div(100))
        .pow(Math.floor((at - start) / 12)),
    )
    .toFixed(2);
}

/** Read-only view of the reconciled ledger. Never changes ledger totals, funding
 * limits, scenario membership, workforce inputs or the allocator. Captured ledgers
 * use their saved amounts and metadata; missing provenance stays unknown. */
export function strategicInvestment(
  report: Report,
  planning?: PlanningData | null,
) {
  const lines = new Map(report.lines.map((line) => [line.identity, line]));
  const annual = report.annual.map((year) => {
    const details = year.details.filter((d) => {
      const line = lines.get(d.identity);
      return isStrategicInvestment(d) && !line?.saving;
    });
    const oneTime = details.filter(
      (d) => lines.get(d.identity)?.frequency === "once",
    );
    const recurring = details.filter(
      (d) => lines.get(d.identity)?.frequency === "annual",
    );
    const missing = details.filter(
      (d) => d.total === null || !lines.get(d.identity)?.frequency,
    );
    return {
      year: year.year,
      end: year.end,
      total: sum(details.map((d) => d.total)),
      oneTime: sum(oneTime.map((d) => d.total)),
      recurring: sum(recurring.map((d) => d.total)),
      complete: missing.length === 0,
      missing,
      details,
      // Strategic coverage never compares payroll or baseline obligations to investment.
      additionalFunding: details.every(
        (d) => d.gap !== null || d.total === "0.00",
      )
        ? sum(details.map((d) => d.gap))
        : null,
    };
  });
  const three = annual.slice(0, 3);
  const closing = three.length === 3 ? three[2] : null;
  const recurringLines = [
    ...new Set(three.flatMap((y) => y.details.map((d) => d.identity))),
  ].flatMap((identity) => {
    const line = lines.get(identity);
    if (!line || line.frequency !== "annual") return [];
    if (!planning || !closing) return [null];
    const member = report.members.find(
      (m) => resourceIdentity(m) === resourceIdentity(line),
    );
    const timed = displaceLine(
      scheduledCost(
        line,
        member,
        planning,
        { positions: [], pillars: [], ownership: [] },
        report.scenario,
      ),
      report.displaced,
    );
    const rate = recurringCommitment(timed, closing.end, report);
    const detail = closing.details.find((d) => d.identity === identity);
    // Annual Budget may replace a source estimate with a fiscal-period amount.
    // Normalize that amount over the same covered months before annualizing it.
    if (
      rate !== null &&
      rate !== "0.00" &&
      detail?.coverage &&
      detail.coverage !== "Not yet requested"
    ) {
      const source = annualCost(
        timed,
        report.scenario,
        closing.year,
        report.methods,
      ).amount;
      if (detail.total === null || source === null || source === "0.00")
        return [null];
      return [
        new Prisma.Decimal(rate).times(detail.total).div(source).toFixed(2),
      ];
    }
    return [rate];
  });
  return {
    annual,
    threeYearTotal: closing ? sum(three.map((y) => y.total)) : null,
    oneTimeTotal: closing ? sum(three.map((y) => y.oneTime)) : null,
    recurringTotal: closing ? sum(three.map((y) => y.recurring)) : null,
    annualRecurringCommitment:
      closing && !recurringLines.includes(null) ? sum(recurringLines) : null,
    closingYear: closing?.year ?? null,
    complete: !!closing && three.every((y) => y.complete),
  };
}
export type StrategicInvestment = ReturnType<typeof strategicInvestment>;
