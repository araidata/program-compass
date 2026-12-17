import test from "node:test";
import assert from "node:assert/strict";
import ExcelJS from "exceljs";
import { renewalWorkbook } from "../../src/components/renewals/renewal-export";
import { buildRows } from "../../src/components/renewals/renewal-view";
import type { RenewalsData } from "../../src/lib/domain/renewals";
import { renewalFixture } from "../fixtures/renewal";

test("renewal Excel preserves selected rows, numeric money, currencies, blanks and literal text", async () => {
  const row = { ...renewalFixture, vendor: "=1+1", notes: "A note" };
  const missing = {
    ...row,
    id: "missing",
    currentAnnualCost: null,
    estimatedCost: null,
    quotedCost: null,
  };
  const data: RenewalsData = {
    asOf: "2027-07-01",
    policy: "renewals-v1-monthly",
    cycles: [row, missing, { ...row, id: "excluded" }],
    obligations: [
      {
        id: row.obligationId,
        technologyId: null,
        coverage: "additional",
        currency: "EUR",
      },
    ],
    comments: [
      {
        id: "comment",
        cycleId: row.id,
        body: "Follow-up",
        author: "Tester",
        createdAt: "2027-07-01",
      },
    ],
    history: [],
  };
  const book = new ExcelJS.Workbook();
  await book.xlsx.load(
    await renewalWorkbook(
      data,
      buildRows(data).filter((r) => r.c.id !== "excluded"),
    ),
  );
  const sheet = book.worksheets[0];
  assert.equal(sheet.rowCount, 3);
  assert.equal(sheet.getCell("A2").value, "FY2028");
  assert.equal(sheet.getCell("B2").value, "=1+1");
  assert.equal(sheet.getCell("H2").value, "EUR");
  assert.equal(sheet.getCell("I2").value, 1200);
  assert.equal(sheet.getCell("J2").value, 1400);
  assert.equal(sheet.getCell("K2").value, "quote");
  assert.equal(sheet.getCell("P2").value, "A note\nFollow-up");
  assert.equal(sheet.getCell("J3").value, null);
  assert.equal(sheet.getCell("I3").value, null);
});

test("an empty filtered renewal export still contains usable column headings", async () => {
  const book = new ExcelJS.Workbook();
  await book.xlsx.load(
    await renewalWorkbook({ asOf: "2027-07-01" } as RenewalsData, []),
  );
  assert.equal(book.worksheets[0].rowCount, 1);
  assert.equal(book.worksheets[0].columnCount, 22);
});
