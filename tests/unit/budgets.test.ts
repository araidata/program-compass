import { test } from "node:test";
import assert from "node:assert/strict";
import ExcelJS from "exceljs";
import {
  budgetLineInput,
  newBudgetLine,
  requestedAmount,
  toCents,
  fromCents,
  budgetFinancialOutputs,
  validateBudgetDataset,
  reconcileBudgetPerspective,
  type BudgetsData,
  type BudgetLine,
} from "../../src/lib/domain/budgets";
import { budgetWorkbook } from "../../src/lib/domain/budget-export";
const line = (patch: Partial<BudgetLine> = {}): BudgetLine => ({
  ...newBudgetLine("plan", "Software and SaaS", "account"),
  id: "line",
  revision: "2026-12-05T00:00:00.000Z",
  expenditureId: "budget:line",
  attribution: {},
  requested: "100.00",
  ...patch,
});
const data = (lines: BudgetLine[]): BudgetsData => ({
  policy: "annual-budget-v1-fixed-fiscal",
  plans: [
    {
      id: "plan",
      label: "FY2028",
      periodStart: "2027-07-01",
      periodEnd: "2028-06-30",
      currency: "USD",
      status: "Draft",
      revision: "2026-12-05T00:00:00.000Z",
    },
  ],
  accounts: [
    {
      id: "account",
      code: "62094",
      name: "Software",
      worksheet: "Software and SaaS",
      active: true,
      sortOrder: 1,
    },
  ],
  lines,
});
test("worksheet formulas match the seven implemented source paths with Decimal rounding", () => {
  assert.equal(requestedAmount("Software and SaaS", {}, "0.00"), "0.00");
  assert.equal(
    requestedAmount("Training", { quantity: 3, costCents: 1005 }, null),
    "30.15",
  );
  assert.equal(
    requestedAmount(
      "Hardware",
      {
        quantity: 2,
        unitCostCents: 25000,
        installationCents: 900,
        maintenanceCents: 800,
      },
      null,
    ),
    "500.00",
  );
  assert.equal(
    requestedAmount(
      "Conferences",
      { attendees: 3, registrationFeeCents: 89900 },
      null,
    ),
    "2697.00",
  );
  assert.equal(
    requestedAmount(
      "Travel",
      {
        attendees: 2,
        airfareCents: 30000,
        hotelCents: 40000,
        perDiemCents: 6000,
        luggageCents: 3000,
        parkingCents: 2000,
        taxiUberCents: 4000,
      },
      null,
    ),
    "1700.00",
  );
  assert.equal(
    requestedAmount(
      "Organizational Dues",
      { peopleCount: 4, annualFeeCents: 12500 },
      null,
    ),
    "500.00",
  );
  assert.equal(
    requestedAmount(
      "Professional Services",
      { amount: 1.5, rateCents: 101 },
      null,
    ),
    "1.52",
  );
});
test("unknown price and explicit zero stay distinct; conversions avoid binary rounding", () => {
  assert.equal(
    requestedAmount("Training", { quantity: 0, costCents: null }, null),
    null,
  );
  assert.equal(
    requestedAmount("Training", { quantity: 3, costCents: 0 }, null),
    "0.00",
  );
  assert.equal(toCents("1.005"), 101);
  assert.equal(fromCents(101), "1.01");
  assert.throws(() => toCents("900719925474099.99"));
});
test("server validation rejects extra category fields, negative quantities, competing references and invalid recurrence", () => {
  const values = newBudgetLine("plan", "Training", "account");
  assert.equal(budgetLineInput.safeParse(values).success, true);
  for (const patch of [
    { details: { ...values.details, quantity: -1 } },
    { details: { ...values.details, salaryCents: 100 } },
    { technologyId: "t", obligationId: "o" },
    { component: "resource-license" },
    { approved: "-1.00" },
  ])
    assert.equal(
      budgetLineInput.safeParse({ ...values, ...patch }).success,
      false,
    );
});
test("fixed fiscal outputs preserve identity, approval zero and unknown without multiplying initiative links", () => {
  const source = line({
    technologyId: "tech",
    expenditureId: "technology:tech",
    improvementIds: ["one", "two"],
    approved: "0.00",
  });
  const result = budgetFinancialOutputs(data([source]), "plan", "approved");
  assert.equal(result.length, 1);
  assert.equal(result[0].amount, "0.00");
  assert.equal(result[0].periodStart, "2027-07-01");
  assert.equal(result[0].replacesSource, "technology:tech");
  assert.equal(
    budgetFinancialOutputs(data([line()]), "plan", "approved")[0].amount,
    null,
  );
  assert.throws(
    () =>
      budgetFinancialOutputs(
        data([source, { ...source, id: "copy" }]),
        "plan",
        "requested",
      ),
    /Duplicate/,
  );
});
test("workbook has the eight budget sheets then positions and reclass, source columns, blank unknowns and independent approvals", async () => {
  const book = new ExcelJS.Workbook();
  await book.xlsx.load(
    await budgetWorkbook(
      data([
        line({ approved: "0.00" }),
        line({
          id: "unknown",
          expenditureId: "budget:unknown",
          requested: null,
        }),
      ]),
      "plan",
    ),
  );
  assert.deepEqual(
    book.worksheets.map((w) => w.name),
    [
      "Summary",
      "Software",
      "Training",
      "Hardware",
      "Conferences",
      "Travel",
      "Organizational Dues",
      "Professional Services",
      "Positions",
      "Reclass",
    ],
  );
  const software = book.getWorksheet("Software")!;
  assert.deepEqual((software.getRow(4).values as unknown[]).slice(1), [
    "Item",
    "Vendor",
    "Reseller",
    "Replacement?",
    "Replacing",
    "Budget Amount",
    "Notes",
  ]);
  assert.equal(software.getCell("F5").value, 100);
  assert.equal(software.getCell("F6").value, null);
  assert.equal(book.getWorksheet("Summary")!.getCell("B5").value, 100);
});

test("explicit budget perspectives replace covered technology and renewal fiscal values without altering other expenses", () => {
  const period = {
    periodStart: "2027-07-01",
    periodEnd: "2028-06-30",
    currency: "USD",
  };
  const inputs = [
    {
      ...period,
      expenditureId: "technology:tech",
      component: "resource-license",
      amount: "1200.00",
    },
    {
      ...period,
      expenditureId: "technology:tech",
      component: "resource-operating",
      amount: "600.00",
    },
    {
      ...period,
      expenditureId: "obligation:renewal",
      component: "resource-license",
      amount: "300.00",
    },
    {
      ...period,
      expenditureId: "position:staff",
      component: "resource-recurring",
      amount: "50000.00",
    },
  ];
  const requests = data([
    line({
      technologyId: "tech",
      expenditureId: "technology:tech",
      component: "resource-recurring",
      recurrence: "Recurring",
      requested: "2000.00",
    }),
    line({
      id: "renewal-line",
      obligationId: "renewal",
      expenditureId: "obligation:renewal",
      component: "resource-license",
      recurrence: "Recurring",
      requested: "350.00",
    }),
  ]);
  const result = reconcileBudgetPerspective(
    inputs,
    requests,
    "plan",
    "requested",
    {
      obligations: [
        {
          id: "renewal",
          technologyId: null,
          coverage: "resource-license",
          currency: "USD",
        },
      ],
    },
  );
  assert.equal(result.length, 3);
  assert.equal(
    result.find((l) => l.expenditureId === "position:staff")!.amount,
    "50000.00",
  );
  assert.equal(
    result.filter((l) => l.expenditureId === "technology:tech").length,
    1,
  );
  assert.equal(
    result.find((l) => l.expenditureId === "obligation:renewal")!.amount,
    "350.00",
  );
  assert.equal(inputs[0].amount, "1200.00");
  assert.throws(
    () =>
      reconcileBudgetPerspective(
        [{ ...inputs[0], currency: "EUR" }],
        requests,
        "plan",
        "requested",
      ),
    /currency/,
  );
});

test("frozen budget validation rejects altered formulas, incomplete references and overlapping identities", () => {
  assert.equal(
    validateBudgetDataset(data([line()])).lines[0].requested,
    "100.00",
  );
  assert.throws(() =>
    validateBudgetDataset(
      data([
        line({
          worksheet: "Training",
          details: { training: "Course", quantity: 2, costCents: 100 },
          requested: "100.00",
        }),
      ]),
    ),
  );
  assert.throws(() =>
    validateBudgetDataset(data([line({ accountId: "missing" })])),
  );
  assert.throws(() =>
    validateBudgetDataset(
      data([
        line({
          technologyId: "tech",
          expenditureId: "technology:tech",
          recurrence: "Recurring",
          component: "resource-recurring",
        }),
        line({
          id: "other",
          technologyId: "tech",
          expenditureId: "technology:tech",
          recurrence: "Recurring",
          component: "resource-license",
        }),
      ]),
    ),
  );
});

test("distinct incremental expenses retain supporting source references without replacing that source", () => {
  const extra = line({
    id: "extra",
    technologyId: "tech",
    additionalExpense: true,
    expenditureId: "budget:extra",
  });
  assert.equal(validateBudgetDataset(data([extra])).lines.length, 1);
  const output = budgetFinancialOutputs(data([extra]), "plan", "requested")[0];
  assert.equal(output.replacesSource, null);
  const period = {
    periodStart: "2027-07-01",
    periodEnd: "2028-06-30",
    currency: "USD",
  };
  assert.equal(
    reconcileBudgetPerspective(
      [
        {
          ...period,
          expenditureId: "technology:tech",
          component: "resource-once",
          amount: "1000.00",
        },
      ],
      data([extra]),
      "plan",
      "requested",
    ).length,
    2,
  );
});

test("Technology request perspective reconciles its native renewal coverage and requires ownership evidence", () => {
  const period = {
    periodStart: "2027-07-01",
    periodEnd: "2028-06-30",
    currency: "USD",
  };
  const source = [
    {
      ...period,
      expenditureId: "technology:tech",
      component: "resource-license",
      amount: "900.00",
    },
    {
      ...period,
      expenditureId: "obligation:renewal",
      component: "additional",
      amount: "300.00",
    },
  ];
  const request = data([
    line({
      technologyId: "tech",
      expenditureId: "technology:tech",
      component: "resource-license",
      recurrence: "Recurring",
      requested: "1400.00",
    }),
  ]);
  const renewals = {
    obligations: [
      {
        id: "renewal",
        technologyId: "tech",
        coverage: "resource-license" as const,
        currency: "USD",
      },
    ],
  };
  assert.throws(
    () => reconcileBudgetPerspective(source, request, "plan", "requested"),
    /ownership/,
  );
  const resolved = reconcileBudgetPerspective(
    source,
    request,
    "plan",
    "requested",
    renewals,
  );
  assert.equal(resolved.length, 1);
  assert.equal(resolved[0].amount, "1400.00");
  const standalone = data([
    line({
      obligationId: "standalone",
      expenditureId: "obligation:standalone",
      component: "additional",
      recurrence: "Recurring",
      requested: "250.00",
    }),
  ]);
  assert.equal(validateBudgetDataset(standalone).lines.length, 1);
  assert.equal(
    reconcileBudgetPerspective(
      [
        {
          ...period,
          expenditureId: "obligation:standalone",
          component: "additional",
          amount: "200.00",
        },
      ],
      standalone,
      "plan",
      "requested",
      {
        obligations: [
          {
            id: "standalone",
            technologyId: null,
            coverage: "additional",
            currency: "USD",
          },
        ],
      },
    ).length,
    1,
  );
  const competing = data([
    ...request.lines,
    line({
      id: "other",
      obligationId: "renewal",
      expenditureId: "obligation:renewal",
      component: "resource-license",
      recurrence: "Recurring",
    }),
  ]);
  assert.throws(
    () =>
      reconcileBudgetPerspective(
        source,
        competing,
        "plan",
        "requested",
        renewals,
      ),
    /Competing/,
  );
});
