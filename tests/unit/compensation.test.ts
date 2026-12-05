import test from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import {
  jobGradeInput,
  positionCompensation,
} from "../../src/lib/domain/compensation";
import { initialJobGrades } from "../../src/lib/domain/job-grade-schedule";
import {
  positionAnnualCost,
  positionInput,
} from "../../src/lib/domain/workforce";

test("grade compensation rounds annual lines and applies FTE exactly once", () => {
  assert.deepEqual(positionCompensation("73966.68", 1), {
    annualSalary: 73966.68,
    insurance: 9800,
    retirement: 9615.67,
    fica: 5658.45,
    annualCost: 99040.8,
  });
  assert.deepEqual(positionCompensation("73966.68", 0.5), {
    annualSalary: 36983.34,
    insurance: 4900,
    retirement: 4807.83,
    fica: 2829.23,
    annualCost: 49520.4,
  });
  assert.deepEqual(positionCompensation("0", 0.5), {
    annualSalary: 0,
    insurance: 4900,
    retirement: 0,
    fica: 0,
    annualCost: 4900,
  });
  // Percentages use the cents-rounded salary, including a half-cent boundary.
  assert.deepEqual(positionCompensation("100.01", "0.5"), {
    annualSalary: 50.01,
    insurance: 4900,
    retirement: 6.5,
    fica: 3.83,
    annualCost: 4960.34,
  });
});

test("all FY2027 grade inputs are valid, unique and match the additive migration", () => {
  assert.equal(initialJobGrades.length, 37);
  assert.equal(new Set(initialJobGrades.map((g) => g.code)).size, 37);
  const sql = readFileSync(
    new URL(
      "../../prisma/migrations/202612050001_job_grades/migration.sql",
      import.meta.url,
    ),
    "utf8",
  );
  for (const g of initialJobGrades) {
    assert.deepEqual(jobGradeInput.parse(g), g);
    assert.ok(
      sql.includes(
        `('${g.code}',${g.annualSalary},${g.sortOrder},'2026-12-05 00:00:00')`,
      ),
    );
    const lines = positionCompensation(g.annualSalary, 0.3333);
    assert.equal(
      Math.round(lines.annualCost * 100),
      Math.round(lines.annualSalary * 100) +
        Math.round(lines.insurance * 100) +
        Math.round(lines.retirement * 100) +
        Math.round(lines.fica * 100),
    );
  }
  const pairs = initialJobGrades.map((g) => [g.code, g.annualSalary]);
  assert.equal(
    createHash("sha256").update(JSON.stringify(pairs)).digest("hex"),
    "a6cf6b3181d04e9ac06c09bb8f81eac62f55837674a742f3b33f893f6bf1fe06",
  );
});

test("grade costs ignore legacy overhead while ungraded records retain legacy calculations", () => {
  const p = positionInput.parse({
    title: "Test",
    pillarId: null,
    status: "proposed",
    fte: 0.5,
    annualCost: null,
    annualSalary: 73966.68,
    benefitsRate: 3,
    currency: "USD",
    startYear: null,
    justification: null,
    jobGradeCode: "IT1",
  });
  assert.equal(positionAnnualCost(p), 49520.4);
  assert.equal(positionInput.safeParse({ ...p, fte: 0.333333 }).success, false);
  assert.equal(positionAnnualCost({ ...p, annualSalary: null }), null);
  assert.equal(
    positionAnnualCost({
      ...p,
      jobGradeCode: null,
      annualSalary: 100000,
      benefitsRate: 0.3,
    }),
    65000,
  );
  assert.equal(
    positionAnnualCost({
      ...p,
      jobGradeCode: null,
      annualSalary: null,
      benefitsRate: null,
      annualCost: 12345,
    }),
    12345,
  );
  for (const g of [
    { code: "bad grade", annualSalary: 1, sortOrder: 0 },
    { code: "IT1", annualSalary: -1, sortOrder: 0 },
    { code: "IT1", annualSalary: 1.001, sortOrder: 0 },
  ])
    assert.equal(jobGradeInput.safeParse(g).success, false);
});
