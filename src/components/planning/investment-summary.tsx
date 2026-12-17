import type { StrategicInvestment } from "@/lib/domain/strategic-investment";
import { formatMoney } from "@/lib/domain/report-presentation";

/** Same fiscal-year and three-year figures in every strategic decision view. */
export function InvestmentSummary({
  investment,
  currency,
}: {
  investment: StrategicInvestment;
  currency: string;
}) {
  const money = (value: string | null) => formatMoney(value, currency);
  return (
    <section aria-label="Strategic Investment" className="space-y-3">
      <h3>Strategic Investment</h3>
      <p className="text-meta text-muted-foreground">
        New purchased technology, subscriptions, contractors, consultants,
        professional and managed services, and other strategic expenditure.
        Employee costs, internal effort, existing renewals and baseline
        operations are excluded.
      </p>
      <div className="overflow-x-auto">
        <table className="pc-table">
          <thead>
            <tr>
              <th>Fiscal year</th>
              <th>One-time investment</th>
              <th>Recurring investment</th>
              <th>Annual investment</th>
            </tr>
          </thead>
          <tbody>
            {investment.annual.map((year) => (
              <tr key={year.year}>
                <th scope="row">FY{year.year}</th>
                <td>{money(year.oneTime)}</td>
                <td>{money(year.recurring)}</td>
                <td>{money(year.total)}</td>
              </tr>
            ))}
            <tr>
              <th scope="row">Total three-year investment</th>
              <td>{money(investment.oneTimeTotal)}</td>
              <td>{money(investment.recurringTotal)}</td>
              <td>{money(investment.threeYearTotal)}</td>
            </tr>
          </tbody>
        </table>
      </div>
      <p className="text-dense">
        Annual recurring financial commitment at plan completion
        {investment.closingYear
          ? ` (end of FY${investment.closingYear}, year three)`
          : ""}
        : <b>{money(investment.annualRecurringCommitment)}</b>. This is the
        annualized commitment active at that date, including escalation;
        final-year recurring spending may cover only part of a year.
      </p>
    </section>
  );
}
