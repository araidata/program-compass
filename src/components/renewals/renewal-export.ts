import ExcelJS from "exceljs";
import type { RenewalsData } from "@/lib/domain/renewals";
import type { Row } from "./renewal-view";
import {
  assignedRenewalYear,
  daysUntil,
  statusLabel,
} from "@/lib/domain/renewal-tracker";

/** Export the displayed annual observations, including captured and filtered views. */
export async function renewalWorkbook(data: RenewalsData, rows: Row[]) {
  const book = new ExcelJS.Workbook();
  const sheet = book.addWorksheet("Maintenance and Renewals", {
    views: [{ state: "frozen", ySplit: 1 }],
  });
  const headers = [
    "Fiscal year",
    "Vendor",
    "Product",
    "Service start",
    "Renewal date",
    "Days until renewal",
    "Status",
    "Currency",
    "Previous FY invoiced",
    "Projected amount",
    "Amount basis",
    "Reseller",
    "Co-op agreement",
    "Co-op contract number",
    "Co-op exp. date",
    "Comments",
    "FY invoiced",
    "Quote requested",
    "Quote received",
    "Finalized review",
    "Req requested",
    "Budgeted amount",
  ];
  sheet.addRow(headers).font = { bold: true };
  for (const row of rows) {
    const { c } = row;
    sheet.addRow([
      assignedRenewalYear(c),
      c.vendor,
      c.productOrService,
      c.serviceStart,
      c.renewalDate,
      daysUntil(c.renewalDate, data.asOf),
      statusLabel(c.renewalStatus),
      data.obligations.find((o) => o.id === c.obligationId)?.currency ?? "USD",
      row.previous === null ? null : Number(row.previous),
      row.projected === null ? null : Number(row.projected),
      row.basis,
      c.reseller,
      c.coOpAgreement,
      c.coOpContractNumber,
      c.coOpAgreementExpirationDate,
      [
        c.notes,
        ...data.comments.filter((x) => x.cycleId === c.id).map((x) => x.body),
      ]
        .filter(Boolean)
        .join("\n"),
      c.confirmedCost === null ? null : Number(c.confirmedCost),
      c.quoteRequested ? "Yes" : "No",
      c.quoteReceived ? "Yes" : "No",
      c.reviewFinalized ? "Yes" : "No",
      c.reqRequested ? "Yes" : "No",
      c.budgetedCost == null ? null : Number(c.budgetedCost),
    ]);
  }
  sheet.autoFilter = { from: "A1", to: "V1" };
  sheet.columns.forEach((column, i) => {
    column.width = i === 15 ? 60 : 22;
    column.alignment = { vertical: "top", wrapText: true };
  });
  for (const index of [9, 10, 17, 22])
    sheet.getColumn(index).numFmt = "#,##0.00";
  return book.xlsx.writeBuffer();
}
