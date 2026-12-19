import ExcelJS from "exceljs";
import { Prisma } from "../../generated/prisma/browser";
import { worksheets, type BudgetLine, type BudgetsData } from "./budgets";
import {
  lineFunding,
  spendingTotals,
  toCents,
  type SpendingData,
} from "./budget-spending";
export const budgetColumns: Record<string, string[]> = {
  "Software and SaaS": [
    "Item",
    "Vendor",
    "Reseller",
    "Replacement?",
    "Replacing",
    "Budget Amount",
    "Notes",
  ],
  Training: ["Training", "Quantity", "Unit Cost", "Budget Amount", "Notes"],
  Hardware: ["Hardware", "Quantity", "Unit Cost", "Budget Amount", "Notes"],
  Conferences: [
    "Conference",
    "Attendees",
    "Registration Fee",
    "Budget Amount",
    "Notes",
  ],
  Travel: [
    "Trip",
    "Attendees",
    "Air",
    "Hotel",
    "Per Diem",
    "Luggage",
    "Parking",
    "Taxi / Uber",
    "Budget Amount",
    "Notes",
  ],
  "Organizational Dues": [
    "Employee (optional)",
    "Organization",
    "Certification",
    "People",
    "Annual Fee / Person",
    "Budget",
    "Notes",
  ],
  "Professional Services": [
    "Vendor",
    "Product / Employee",
    "Amount",
    "Rate",
    "Budget Amount",
    "Notes",
  ],
};
const amount = (v: unknown) =>
  v == null ? null : new Prisma.Decimal(String(v)).div(100).toNumber();
export function budgetWorksheetValues(
  line: BudgetLine,
): (string | number | null)[] {
  const d = line.details,
    request = line.requested == null ? null : Number(line.requested);
  const values: Record<string, (string | number | null)[]> = {
    "Software and SaaS": [
      line.title,
      line.vendor,
      String(d.reseller ?? ""),
      String(d.requestType),
      String(d.replaces),
    ],
    Training: [
      String(d.training || line.title),
      Number(d.quantity),
      amount(d.costCents),
    ],
    Hardware: [
      String(d.equipment || line.title),
      Number(d.quantity),
      amount(d.unitCostCents),
    ],
    Conferences: [
      String(d.conference || line.title),
      Number(d.attendees),
      amount(d.registrationFeeCents),
    ],
    Travel: [
      String(d.conferenceOrTrip || line.title),
      Number(d.attendees),
      ...[
        "airfareCents",
        "hotelCents",
        "perDiemCents",
        "luggageCents",
        "parkingCents",
        "taxiUberCents",
      ].map((k) => amount(d[k])),
    ],
    "Organizational Dues": [
      String(d.employee),
      String(d.organization),
      String(d.certification),
      Number(d.peopleCount),
      amount(d.annualFeeCents),
    ],
    "Professional Services": [
      String(d.vendor || line.vendor),
      String(d.productOrEmployee || line.title),
      Number(d.amount),
      amount(d.rateCents),
    ],
  };
  return [...values[line.worksheet], request, line.notes];
}
function spendingSheets(
  data: BudgetsData,
  planId: string,
  spending?: SpendingData,
): [string, string[], (string | number)[][]][] {
  if (!spending) return [];
  const dollars = (cents: number) => cents / 100;
  const { categories, total } = spendingTotals(planId, data.lines, spending);
  const lineName = (id: string | null) =>
    data.lines.find((l) => l.id === id)?.title ?? "Unplanned";
  const row = (name: string, v: typeof total) => [
    name,
    ...[v.budget, v.moved, v.funding, v.spent, v.committed, v.available].map(
      dollars,
    ),
  ];
  return [
    [
      "Spending Summary",
      [
        "Category",
        "Budget",
        "Moved",
        "Funding",
        "Spent",
        "Committed",
        "Available",
      ],
      [
        ...worksheets
          .slice(1)
          .map((w) => row(w, categories[w as keyof typeof categories])),
        row("Total", total),
      ],
    ],
    [
      "Expenditures",
      [
        "Date",
        "Category",
        "Description",
        "Vendor",
        "Planned Item",
        "Planned Amount",
        "Reference",
        "Status",
        "Amount",
      ],
      spending.spends
        .filter((s) => s.planId === planId)
        .sort((a, b) => a.spentOn.localeCompare(b.spentOn))
        .map((s) => {
          const line = data.lines.find((l) => l.id === s.lineId);
          return [
            s.spentOn,
            s.worksheet,
            s.description,
            s.vendor,
            lineName(s.lineId),
            line ? dollars(lineFunding(line)) : "",
            s.reference,
            s.status,
            dollars(toCents(s.amount)),
          ];
        }),
    ],
    [
      "Fund Moves",
      ["Date", "From", "To", "Reason", "Amount"],
      spending.transfers
        .filter((t) => t.planId === planId)
        .sort((a, b) => a.movedOn.localeCompare(b.movedOn))
        .map((t) => [
          t.movedOn,
          t.fromWorksheet,
          t.toWorksheet,
          t.reason,
          dollars(toCents(t.amount)),
        ]),
    ],
  ];
}
const sum = (lines: BudgetLine[]) =>
  lines
    .reduce((a, l) => a.plus(l.requested ?? 0), new Prisma.Decimal(0))
    .toNumber();
/** Live exports add spending; snapshots leave it out because spending is not frozen with them. */
export async function budgetWorkbook(
  data: BudgetsData,
  planId: string,
  spending?: SpendingData,
) {
  const plan = data.plans.find((p) => p.id === planId);
  if (!plan) throw new Error("Budget not found");
  const book = new ExcelJS.Workbook();
  book.creator = "Program Compass";
  const lines = data.lines.filter((l) => l.planId === planId);
  const priorPlan = data.plans.find(
    (p) =>
      new Date(p.periodEnd + "T00:00:00Z").getTime() + 86400000 ===
      new Date(plan.periodStart + "T00:00:00Z").getTime(),
  );
  const prior = data.lines.filter((l) => l.planId === priorPlan?.id);
  for (const w of worksheets) {
    const sheet = book.addWorksheet(
      w === "Software and SaaS" ? "Software" : w,
      { views: [{ state: "frozen", ySplit: 4 }] },
    );
    sheet.addRow([`${plan.label} Cybersecurity Budget`]);
    sheet.addRow([
      `${plan.periodStart} – ${plan.periodEnd}`,
      plan.currency,
      plan.status,
    ]);
    sheet.addRow([
      "Known requested amounts; blanks indicate unknown. This workbook is not an official submission-template export.",
    ]);
    if (w === "Summary") {
      sheet.addRow([
        "Category",
        "Budget",
        "Prior Year",
        "Dollar Change",
        "Percent Change",
        "Line Items",
      ]);
      for (const category of worksheets.slice(1)) {
        const current = lines.filter((l) => l.worksheet === category),
          previous = prior.filter((l) => l.worksheet === category);
        const a = sum(current),
          b = sum(previous);
        sheet.addRow([
          category === "Software and SaaS" ? "Software" : category,
          a,
          b,
          new Prisma.Decimal(a).minus(b).toNumber(),
          b === 0 ? (a === 0 ? 0 : null) : (a - b) / Math.abs(b),
          current.length,
        ]);
      }
      sheet.addRow([
        "Total",
        sum(lines),
        sum(prior),
        new Prisma.Decimal(sum(lines)).minus(sum(prior)).toNumber(),
        null,
        lines.length,
      ]);
      sheet.addRow([]);
      sheet.addRow(["Account Rollup"]);
      sheet.addRow(["Account", "Description", "Budget Amount"]);
      for (const account of data.accounts) {
        const rows = lines.filter(
          (l) => (l.accountOverrideId ?? l.accountId) === account.id,
        );
        if (rows.length || account.code === "62093")
          sheet.addRow([account.code, account.name, sum(rows)]);
      }
    } else {
      sheet.addRow(budgetColumns[w]);
      const rows = lines.filter((l) => l.worksheet === w);
      for (const line of rows) sheet.addRow(budgetWorksheetValues(line));
      const total = Array(budgetColumns[w].length).fill(null);
      total[0] = "Total";
      total[total.length - 2] = sum(rows);
      sheet.addRow(total);
      sheet.addRow([]);
      sheet.addRow([
        "Fiscal request detail",
        "Requested",
        "Approved",
        "Revised approved",
        "Account",
        "Business justification",
        "Risk if not funded",
        "Expenditure identity",
        "Component",
        "Recurrence",
      ]);
      for (const line of rows)
        sheet.addRow([
          line.title,
          line.requested == null ? null : Number(line.requested),
          line.approved == null ? null : Number(line.approved),
          line.revisedApproved == null ? null : Number(line.revisedApproved),
          data.accounts.find(
            (a) => a.id === (line.accountOverrideId ?? line.accountId),
          )?.code,
          line.justification,
          line.risk,
          line.expenditureId,
          line.component,
          line.recurrence,
        ]);
    }
    sheet.getRow(1).font = { bold: true, size: 16 };
    sheet.getRow(4).font = { bold: true };
    sheet.getRow(4).fill = {
      type: "pattern",
      pattern: "solid",
      fgColor: { argb: "FFE8EDF8" },
    };
    sheet.columns.forEach((column, i) => {
      column.width = i === 0 ? 34 : 22;
    });
    sheet.eachRow((row, index) => {
      row.eachCell((cell) => {
        cell.alignment = { vertical: "top", wrapText: true };
        if (index > 4 && typeof cell.value === "number")
          cell.numFmt = "#,##0.00;[Red](#,##0.00)";
      });
    });
    if (w === "Summary")
      for (let r = 5; r <= 11; r++) sheet.getCell(r, 5).numFmt = "0.0%";
    sheet.autoFilter = {
      from: { row: 4, column: 1 },
      to: { row: 4, column: w === "Summary" ? 6 : budgetColumns[w].length },
    };
  }
  for (const [name, headers, rows] of [
    [
      "Positions",
      [
        "Priority Order",
        "Department",
        "Position Name",
        "Description",
        "Job Code",
        "Grade",
      ],
      (data.positions ?? [])
        .filter((p) => p.planId === planId)
        .map((p, i) => [
          i + 1,
          p.department,
          p.name,
          p.description,
          p.jobCode,
          p.grade,
        ]),
    ],
    [
      "Reclass",
      [
        "Priority",
        "Current Title",
        "Current Grade",
        "Requested Title",
        "Requested Grade",
      ],
      (data.reclasses ?? [])
        .filter((r) => r.planId === planId)
        .map((r, i) => [
          i + 1,
          r.currentTitle,
          r.currentGrade,
          r.requestedTitle,
          r.requestedGrade,
        ]),
    ],
    ...spendingSheets(data, planId, spending),
  ] as [string, string[], (string | number)[][]][]) {
    const sheet = book.addWorksheet(name, {
      views: [{ state: "frozen", ySplit: 1 }],
    });
    sheet.addRow(headers).font = { bold: true };
    sheet.addRows(rows);
    sheet.columns.forEach((column, i) => {
      column.width = headers[i] === "Description" ? 60 : i === 0 ? 14 : 28;
      column.alignment = { vertical: "top", wrapText: true };
      if (
        [
          "Budget",
          "Moved",
          "Funding",
          "Spent",
          "Committed",
          "Available",
          "Amount",
        ].includes(headers[i])
      )
        column.numFmt = "#,##0.00;[Red](#,##0.00)";
    });
  }
  return book.xlsx.writeBuffer();
}
