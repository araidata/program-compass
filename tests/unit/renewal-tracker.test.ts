import test from "node:test";
import assert from "node:assert/strict";
import {
  cycleInput,
  renewalAmount,
  renewalRegisterStatuses,
  validateRenewalCoverage,
  type RenewalsData,
} from "../../src/lib/domain/renewals";
import {
  amountPatch,
  completionPatch,
  assignedRenewalYear,
  datePatch,
  enteredAmount,
  isAdjustment,
  newRenewal,
  nextRenewal,
  parsePastedRenewals,
  readMoney,
  renewalProgress,
  renewalPeriodPatch,
  renewalStage,
  renewalValues,
  type RenewalEntry,
} from "../../src/lib/domain/renewal-tracker";
import { renewalFixture } from "../fixtures/renewal";

const asOf = "2026-12-10";
const entry: RenewalEntry = {
  vendor: "Vendor",
  product: "Product",
  date: "2027-11-12",
  status: "NOT_STARTED",
  current: "1200.00",
  amount: null,
  reseller: "SHI",
  coOp: "DIR-1",
  contract: "7",
  expires: null,
  comments: "",
};
const cycle = {
  ...renewalFixture,
  ...newRenewal(entry, 10),
};

test("every status has a stage and an ordered amount of progress", () => {
  for (const s of renewalRegisterStatuses) assert.ok(renewalStage(s) <= 4);
  const path = renewalRegisterStatuses.slice(0, 11).map(renewalProgress);
  assert.deepEqual(
    path,
    [...path].sort((a, b) => a - b),
  );
});

test("a new renewal derives valid fiscal and service dates from its renewal date", () => {
  const values = cycleInput.parse(newRenewal(entry, 10));
  assert.equal(values.periodStart, "2027-10-01");
  assert.equal(values.periodEnd, "2028-09-30");
  assert.equal(values.periodLabel, "FY2028");
  assert.equal(values.serviceStart, "2026-12-01");
  assert.equal(values.serviceEnd, "2027-11-12");
  for (const month of [1, 7, 10])
    cycleInput.parse(newRenewal({ ...entry, date: "2028-02-29" }, month));
});

test("next year's renewal carries details over and never overlaps the one before", () => {
  for (const c of [
    cycle,
    // Imported: service runs mid-month to mid-month and ends on the renewal date.
    { ...cycle, serviceStart: "2026-11-13" },
    // Entered in the earlier form: service starts on the renewal date.
    { ...renewalFixture, quotedCost: null },
    { ...cycle, renewalDate: "2028-02-29", serviceEnd: "2028-02-29" },
  ]) {
    const values = cycleInput.parse(nextRenewal(c, asOf));
    assert.equal(
      +values.renewalDate.slice(0, 4),
      +c.renewalDate.slice(0, 4) + 1,
    );
    assert.equal(values.coOpAgreement, c.coOpAgreement);
    assert.equal(values.currentAnnualCost, renewalAmount(c, asOf).amount);
    assert.equal(values.estimatedCost, renewalAmount(c, asOf).amount);
    assert.equal(values.renewalStatus, "NOT_STARTED");
    validateRenewalCoverage({
      obligations: [
        {
          id: c.obligationId,
          technologyId: null,
          coverage: "additional",
          currency: "USD",
        },
      ],
      cycles: [c, { ...c, ...values, id: "next", priorCycleId: c.id }],
    } as Pick<RenewalsData, "obligations" | "cycles">);
  }
});

test("the amount entered is always the amount calculated", () => {
  const confirmed = {
    ...cycle,
    confirmedCost: "900.00",
    confirmedOn: "2026-12-01",
  };
  const quoted = { ...cycle, quotedCost: "950.00" };
  for (const c of [cycle, confirmed, quoted]) {
    const next = { ...c, ...amountPatch(c, "1000.00", asOf) };
    assert.equal(renewalAmount(next, asOf).amount, "1000.00");
    assert.equal(enteredAmount(next, asOf), "1000.00");
    const cleared = { ...next, ...amountPatch(next, null, asOf) };
    assert.equal(renewalAmount(cleared, asOf).amount, "1200.00");
    assert.equal(enteredAmount(cleared, asOf), null);
  }
  const dropped = { ...quoted, renewalStatus: "NON_RENEWAL_PLANNED" as const };
  assert.equal(renewalAmount(dropped, asOf).amount, "0.00");
  assert.equal(enteredAmount(dropped, asOf), "950.00");
});

test("correcting a completed legacy amount records the actual cost", () => {
  const done = { ...cycle, renewalStatus: "RENEWED" as const };
  const patch = amountPatch(done, "1025.25", asOf);
  assert.deepEqual(patch, { confirmedCost: "1025.25", confirmedOn: asOf });
  assert.equal(renewalAmount({ ...done, ...patch }, asOf).amount, "1025.25");
});

test("date edits retain the assigned fiscal year until explicitly sent", () => {
  const moved = cycleInput.parse({
    ...renewalValues(cycle),
    ...datePatch(cycle, "2028-03-15"),
  });
  assert.equal(moved.serviceEnd, "2028-03-15");
  assert.equal(moved.serviceStart, "2027-04-01");
  assert.equal(moved.periodStart, "2027-10-01");
  assert.equal(assignedRenewalYear(moved), "FY2028");
  const independent = { ...cycle, serviceEnd: "2027-12-31" };
  assert.deepEqual(datePatch(independent, "2027-11-20"), {
    renewalDate: "2027-11-20",
  });
});

test("out-of-year entries remain assigned to the selected year across saves", () => {
  const added = cycleInput.parse(newRenewal(entry, 10, 2027));
  assert.equal(assignedRenewalYear(added), "FY2027");
  assert.equal(added.renewalDate, "2027-11-12");
  const sent = cycleInput.parse({
    ...added,
    ...renewalPeriodPatch(added.renewalDate, 10),
  });
  assert.equal(assignedRenewalYear(sent), "FY2028");
  assert.equal(sent.renewalDate, added.renewalDate);
  assert.equal(sent.serviceStart, added.serviceStart);
  assert.equal(sent.serviceEnd, added.serviceEnd);
  assert.equal(assignedRenewalYear(newRenewal(entry, 1, 2026)), "FY2026");
  assert.equal(
    assignedRenewalYear(renewalPeriodPatch("2027-09-30", 10)),
    "FY2027",
  );
  assert.equal(
    assignedRenewalYear(renewalPeriodPatch("2027-10-01", 10)),
    "FY2028",
  );
});

test("money and pasted Excel rows are read exactly or not at all", () => {
  assert.equal(readMoney("$17,740.80"), "17740.80");
  assert.equal(readMoney("CA$5"), "5.00");
  assert.equal(readMoney(" "), null);
  assert.equal(readMoney("about 5"), undefined);
  assert.equal(readMoney("-5"), undefined);
  const rows = parsePastedRenewals(
    [
      "Vendor\tProduct\tRenewal Date\tDays Remaining",
      "Acme\tTool\t6/1/2027\t29\tQuote Received\t$1,200\t$1,300.50\tSHI\tDIR-1\t44\t12/31/27\tNote",
      "No date\tTool\tsoon",
      "Bad date\tTool\t2/30/2027",
    ].join("\r\n"),
  );
  assert.deepEqual(rows, [
    {
      vendor: "Acme",
      product: "Tool",
      date: "2027-06-01",
      status: "QUOTE_RECEIVED",
      current: "1200.00",
      amount: "1300.50",
      reseller: "SHI",
      coOp: "DIR-1",
      contract: "44",
      expires: "2027-12-31",
      comments: "Note",
    },
  ]);
  assert.ok(isAdjustment({ vendor: "Adjustment" }));
  assert.ok(!isAdjustment({ vendor: "Adjustment Systems" }));
});

test("three-year contracts remain annual payments and retain a separate contract date", () => {
  const original = {
    ...cycle,
    contractTermYears: 3,
    contractRenewalDate: "2030-11-12",
    renewalDate: "2027-11-12",
    confirmedCost: "1350.25",
    confirmedOn: "2027-11-01",
    renewalStatus: "COMPLETE" as const,
  };
  const saved = { ...original, ...completionPatch(original, "2027-11-02") };
  const next = {
    ...saved,
    ...nextRenewal(saved, "2027-11-02"),
    id: "next",
    priorCycleId: saved.id,
  };
  assert.equal(saved.completedOn, "2027-11-02");
  assert.equal(saved.confirmedCost, "1350.25");
  assert.equal(next.renewalDate, "2028-11-12");
  assert.equal(next.contractRenewalDate, "2030-11-12");
  assert.equal(next.estimatedCost, "1350.25");
  assert.equal(next.confirmedCost, null);
  assert.equal(next.completedOn, null);
  const edited = { ...next, estimatedCost: "1500.00" };
  assert.equal(saved.confirmedCost, "1350.25");
  assert.equal(edited.estimatedCost, "1500.00");
  assert.equal(
    nextRenewal({ ...next, renewalDate: "2030-11-12" }, asOf)
      .contractRenewalDate,
    "2033-11-12",
  );
});
test("completion freezes quotes and preserves an existing completion date", () => {
  const c = {
    ...cycle,
    renewalStatus: "RENEWED" as const,
    quotedCost: "1450.00",
    quoteValidUntil: "2027-12-01",
  };
  const saved = { ...c, ...completionPatch(c, "2027-11-01") };
  assert.equal(renewalAmount(saved, "2030-01-01").amount, "1450.00");
  assert.deepEqual(completionPatch(saved, "2030-01-01"), {
    completedOn: "2027-11-01",
    confirmedCost: "1450.00",
    confirmedOn: "2027-11-01",
  });
});

test("entered service starts persist independently of renewal date corrections", () => {
  const values = newRenewal({ ...entry, serviceStart: "2027-03-01" }, 10);
  cycleInput.parse(values);
  assert.equal(values.serviceStart, "2027-03-01");
  const saved = { ...cycle, ...values };
  const changed = { ...saved, ...datePatch(saved, "2028-03-15") };
  assert.equal(changed.serviceStart, "2027-03-01");
  assert.equal(changed.serviceEnd, "2028-03-15");
  assert.equal(changed.periodStart, saved.periodStart);
  assert.equal(nextRenewal(saved, asOf).serviceStart, "2027-12-01");
});
