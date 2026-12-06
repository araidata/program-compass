import { test } from "node:test";
import assert from "node:assert/strict";
import {
  defaultFinancialDepartment,
  financialDepartmentConfiguration,
  financialDepartmentLabel,
} from "../../src/lib/domain/financial-department";
test("financial department configuration is single-department and independent of team identities", () => {
  assert.deepEqual(
    financialDepartmentConfiguration(null),
    defaultFinancialDepartment,
  );
  assert.throws(() =>
    financialDepartmentConfiguration({
      id: "architecture",
      name: "Architecture",
    }),
  );
  assert.equal(
    financialDepartmentLabel("it-security", defaultFinancialDepartment),
    "IT Security",
  );
  assert.equal(
    financialDepartmentLabel(undefined, defaultFinancialDepartment),
    "Not recorded",
  );
  assert.equal(
    financialDepartmentLabel("team-id", defaultFinancialDepartment),
    "Not recorded",
  );
});
