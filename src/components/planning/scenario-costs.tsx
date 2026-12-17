"use client";
import { strategicInvestment } from "@/lib/domain/strategic-investment";
import { InvestmentSummary } from "./investment-summary";
import { InitiativeLink } from "@/components/planning/initiative-link";

import { useMemo, useState } from "react";
import { Prisma } from "@/generated/prisma/browser";
import { CompensationToggle } from "@/components/compensation-visibility";
import { ScopedLink } from "@/components/scoped-link";
import { InlineNotice } from "@/components/ui/states";
import { DataTable, RowHeader, Td, Th, Tr } from "@/components/ui/table";
import {
  scenarioReport,
  type FinanceData,
  type FinanceRow,
} from "@/lib/domain/finance";
import type { PlanningData } from "@/lib/domain/planning";
import { formatMoney } from "@/lib/domain/report-presentation";
import { sumMoney } from "@/lib/domain/scenario-workspace";
import type { WorkforceData } from "@/lib/domain/workforce";
import { useHistorical } from "./historical-provider";

type Report = ReturnType<typeof scenarioReport>;
const delta = (a: string, b: string) =>
  new Prisma.Decimal(a).minus(b).toFixed(2);

/** Every cost in the scenario, with pay hidden until it is asked for. */
export function ScenarioCosts({
  data,
  planning,
  workforce,
  row,
  onBack,
}: {
  data: FinanceData;
  planning: PlanningData;
  workforce: WorkforceData;
  row: FinanceRow;
  onBack: () => void;
}) {
  const historical = useHistorical();
  const [showCompensation, setShowCompensation] = useState(false);
  const { report, error } = useMemo<{
    report: Report | null;
    error: string;
  }>(() => {
    try {
      return {
        report: historical
          ? (historical.dataset?.scenarioResults?.[row.id] ?? null)
          : scenarioReport(data, planning, workforce, [], row),
        error: "",
      };
    } catch (e) {
      return {
        report: null,
        error: e instanceof Error ? e.message : "Costs could not be added up",
      };
    }
  }, [data, planning, workforce, row, historical]);
  return (
    <section className="pane fill" aria-label="Investment and operating ledger">
      <div className="ph hd">
        <button type="button" className="crumb" onClick={onBack}>
          ‹ Staff and funding
        </button>
        <h2 className="grow">Investment and operating ledger</h2>
        <CompensationToggle
          visible={showCompensation}
          onChange={setShowCompensation}
        />
      </div>
      <div className="scroll">
        <div className="sec last space-y-4">
          {error && <InlineNotice tone="caution">{error}</InlineNotice>}
          {!report && !error && (
            <InlineNotice>
              This older snapshot has no saved cost results.
            </InlineNotice>
          )}
          {report && (
            <>
              {report.fundingNotices.length > 0 && (
                <InlineNotice tone="caution">
                  {report.fundingNotices.join(" ")}{" "}
                  <ScopedLink className="link" href="/budgets">
                    Annual Budget
                  </ScopedLink>
                </InlineNotice>
              )}
              <InvestmentSummary
                investment={strategicInvestment(report, planning)}
                currency={report.scenario.currency}
              />
              <details className="pc-disclosure">
                <summary>
                  Workforce costs and existing operational ledger (excluded from
                  Strategic Investment)
                </summary>
                <FinancialTable
                  report={report}
                  showCompensation={showCompensation}
                />
              </details>
              {report.constraints.length > 0 && (
                <div>
                  <h3>Known constraints</h3>
                  <ul className="note">
                    {report.constraints.map((c, i) => (
                      <li key={i}>
                        <b>{c.type}.</b> {c.message}
                      </li>
                    ))}
                  </ul>
                </div>
              )}
              <details className="pc-disclosure">
                <summary>Financial details and sources</summary>
                <div className="space-y-4 p-4">
                  {report.annual.map((a) => (
                    <div key={a.year}>
                      <h3>
                        FY {a.year} · through {a.end}
                      </h3>
                      <DataTable>
                        <thead>
                          <tr>
                            <Th>Expense</Th>
                            <Th>Amount</Th>
                            <Th>Basis</Th>
                          </tr>
                        </thead>
                        <tbody>
                          {a.details.map((d) => (
                            <Tr key={d.identity}>
                              <RowHeader>
                                {(() => {
                                  const id = report.lines.find(
                                    (line) => line.identity === d.identity,
                                  )?.initiativeId;
                                  return typeof id === "string" && id ? (
                                    <InitiativeLink id={id} scenarioId={row.id}>
                                      {d.title}
                                    </InitiativeLink>
                                  ) : (
                                    d.title
                                  );
                                })()}
                                <p className="mini">{d.source}</p>
                              </RowHeader>
                              <Td>
                                {d.personnel && !showCompensation
                                  ? "Hidden"
                                  : d.total === null
                                    ? "Unknown"
                                    : formatMoney(
                                        d.total,
                                        report.scenario.currency,
                                      )}
                              </Td>
                              <Td>{d.basis}</Td>
                            </Tr>
                          ))}
                        </tbody>
                      </DataTable>
                    </div>
                  ))}
                </div>
              </details>
            </>
          )}
        </div>
      </div>
    </section>
  );
}
function FinancialTable({
  report,
  showCompensation,
}: {
  report: Report;
  showCompensation: boolean;
}) {
  const money = (v: string | null) =>
    v === null ? "Unknown" : formatMoney(v, report.scenario.currency);
  const subtotal = (
    a: Report["annual"][number],
    predicate: (d: Report["annual"][number]["details"][number]) => boolean,
    requireAllocation = false,
  ) => {
    if (
      requireAllocation &&
      a.details.some((d) => d.category === "reported-baseline")
    )
      return null;
    const values = a.details.filter(predicate).map((d) => d.total);
    return values.some((v) => v === null) ? null : sumMoney(values);
  };
  type Row = {
    label: string;
    values: (string | null)[];
    personnel?: boolean;
    sub?: boolean;
  };
  const covered = (key: keyof Report["annual"][number]["coverage"]) =>
    report.annual.map((a) => a.coverage?.[key] ?? null);
  const categories: Row[] = [
    // Committed: each funded through its own source, never compared with Annual Budget.
    {
      label: "Fully Burdened Employee Cost - existing workforce",
      personnel: true,
      values: report.annual.map((a) =>
        subtotal(a, (d) => d.personnel && d.existing, true),
      ),
    },
    {
      label: "Renewals · Maintenance",
      values: report.annual.map((a) =>
        subtotal(
          a,
          (d) => !d.personnel && d.existing && Boolean(d.renewalBasis),
          true,
        ),
      ),
    },
    {
      label: "Existing technology and services",
      values: report.annual.map((a) =>
        subtotal(
          a,
          (d) =>
            !d.personnel &&
            d.existing &&
            !d.renewalBasis &&
            d.category !== "reported-baseline",
          true,
        ),
      ),
    },
    {
      label: "Fully Burdened Employee Cost - proposed workforce",
      personnel: true,
      values: report.annual.map((a) =>
        subtotal(a, (d) => d.personnel && !d.existing),
      ),
    },
    {
      label: "New non-personnel ledger expenses",
      values: report.annual.map((a) =>
        subtotal(a, (d) => !d.personnel && !d.existing),
      ),
    },
    {
      label: "Approved in Annual Budget",
      sub: true,
      values: covered("approved"),
    },
    {
      label: "Requested, awaiting approval",
      sub: true,
      values: covered("submitted"),
    },
    { label: "In a draft Annual Budget", sub: true, values: covered("draft") },
    {
      label: "New spending awaiting budget allocation",
      sub: true,
      values: covered("notRequested"),
    },
    {
      label:
        "Whole operating ledger (includes workforce; not Strategic Investment)",
      values: report.annual.map((a) => a.total),
    },
    {
      label: "Operating ledger change (includes workforce)",
      values: report.annual.map((a) =>
        a.baselineComplete === false ? null : a.incremental,
      ),
    },
    {
      label: "Applicable separate savings",
      values: report.annual.map((a) =>
        subtotal(a, (d) => d.category === "savings"),
      ),
    },
    {
      label: "Funding surplus / (shortfall) · known costs",
      values: report.annual.map((a) =>
        a.budget === null ||
        (a.missing.length > 0 &&
          !new Prisma.Decimal(a.fundingRequirement ?? a.total).greaterThan(
            a.budget,
          ))
          ? null
          : delta(a.budget, a.fundingRequirement ?? a.total),
      ),
    },
  ];
  if (report.budgetReferences) {
    const refs = report.budgetReferences;
    const reference = (value: unknown) =>
      report.annual.map((a) =>
        Number(refs.year) === a.year &&
        (typeof value === "string" || typeof value === "number") &&
        /^\d+(\.\d+)?$/.test(String(value))
          ? String(value)
          : null,
      );
    categories.unshift(
      {
        label: "Employee cost budget reference (not a funding limit)",
        personnel: true,
        values: reference(refs.salary),
      },
      {
        label: "Maintenance budget reference (not a funding limit)",
        values: reference(refs.maintenance),
      },
      {
        label: "Approved new budget reference",
        values: reference(refs.newInvestment),
      },
    );
  }

  return (
    <DataTable tableClassName="table-fixed">
      <thead>
        <tr>
          <Th className="w-[24%]">Financial category</Th>
          {report.annual.map((a) => (
            <Th key={a.year}>
              FY {a.year}
              <span className="block text-meta">{a.detail}</span>
            </Th>
          ))}
          <Th>Cumulative</Th>
        </tr>
      </thead>
      <tbody>
        {categories.map((row) => (
          <Tr key={row.label}>
            <RowHeader
              className={
                row.sub ? "pl-8 font-normal text-muted-foreground" : undefined
              }
            >
              {row.label}
            </RowHeader>
            {row.values.map((v, i) => (
              <Td key={i}>
                {row.personnel && !showCompensation ? "Hidden" : money(v)}
              </Td>
            ))}
            <Td>
              {row.personnel && !showCompensation
                ? "Hidden"
                : row.values.some((v) => v === null)
                  ? "Unknown"
                  : money(sumMoney(row.values))}
            </Td>
          </Tr>
        ))}
        <Tr>
          <RowHeader>
            {report.annual[0]?.fundingLimitBasis === "new-investment"
              ? "New investment funding limit (excludes existing payroll and renewals)"
              : "Total plan funding limit (legacy comparison)"}
          </RowHeader>
          {report.annual.map((a) => (
            <Td key={a.year}>{money(a.budget)}</Td>
          ))}
          <Td>
            {report.annual.some((a) => a.budget === null)
              ? "Unknown"
              : money(sumMoney(report.annual.map((a) => a.budget)))}
          </Td>
        </Tr>
        <Tr>
          <RowHeader>Incomplete cost lines</RowHeader>
          {report.annual.map((a) => (
            <Td key={a.year}>{a.missing.length}</Td>
          ))}
          <Td>{report.complete ? "Complete" : "Incomplete"}</Td>
        </Tr>
      </tbody>
    </DataTable>
  );
}
