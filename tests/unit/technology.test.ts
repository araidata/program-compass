import test from "node:test";
import assert from "node:assert/strict";
import {
  technologyInUse,
  technologyAnnualPrice,
  technologyPriceSubtotal,
} from "../../src/lib/domain/technology";
import { newPlanningValues } from "../../src/lib/domain/planning-defaults";
import { defaultMethodValues } from "../../src/lib/domain/methods";
import { planningSchemas } from "../../src/lib/domain/planning";
const values = () => ({
  ...newPlanningValues("technology", defaultMethodValues, "2026-12-05"),
  title: "Endpoint protection",
});
test("technology separates need, procurement and deployment; preserves unknown and zero maintenance", () => {
  const parsed = planningSchemas.technology.parse({
    ...values(),
    recordType: "need",
    procurementStatus: "purchased",
    deploymentState: "planned",
    owningDepartmentId: "team-a",
    payingDepartmentId: "team-b",
    maintenanceHoursPerMonth: 0,
  });
  assert.equal(parsed.recordType, "need");
  assert.equal(parsed.procurementStatus, "purchased");
  assert.equal(parsed.deploymentState, "planned");
  assert.equal(parsed.maintenanceHoursPerMonth, 0);
  assert.equal(
    planningSchemas.technology.parse(values()).maintenanceHoursPerMonth,
    null,
  );
  assert.equal(
    planningSchemas.technology.safeParse({
      ...values(),
      maintenanceHoursPerMonth: -1,
    }).success,
    false,
  );
  assert.equal(
    planningSchemas.technology.safeParse({
      ...values(),
      procurementStatus: "deployed",
    }).success,
    false,
  );
});
test("annual price uses the selected candidate once, baseline actuals, and explicit incomplete values", () => {
  const v = {
    ...values(),
    annualLicenseCost: 0.1,
    annualOperatingCost: 0.2,
    selectedOption: "Selected",
    productOptions: [
      { name: "Selected", annualCost: 10.01, oneTimeCost: 500, notes: "" },
      { name: "Alternative", annualCost: 9000, oneTimeCost: 0, notes: "" },
    ],
  };
  assert.equal(technologyAnnualPrice(v).amount, "10.01");
  assert.equal(
    technologyAnnualPrice({ ...v, state: "existing" }).amount,
    "0.30",
  );
  assert.equal(
    technologyAnnualPrice({
      ...v,
      selectedOption: null,
      annualOperatingCost: null,
    }).incomplete,
    true,
  );
  assert.equal(technologyAnnualPrice(values()).amount, null);
  assert.equal(
    technologyAnnualPrice({
      ...values(),
      annualLicenseCost: 0,
      annualOperatingCost: 0,
    }).amount,
    "0.00",
  );
  assert.equal(
    technologyPriceSubtotal([
      technologyAnnualPrice(v),
      technologyAnnualPrice({ ...v, currency: "EUR" }),
    ]).amount,
    null,
  );
  assert.equal(
    technologyPriceSubtotal([
      technologyAnnualPrice(v),
      technologyAnnualPrice({ ...v, currency: "" }),
    ]).amount,
    null,
  );
});

test("purchased or existing technology is not deployed coverage without an in-use deployment", () => {
  for (const deploymentState of ["unknown", "planned", "pilot", "offline"])
    assert.equal(
      technologyInUse({
        ...values(),
        state: "existing",
        procurementStatus: "purchased",
        deploymentState,
      }),
      false,
    );
  assert.equal(
    technologyInUse({
      ...values(),
      state: "existing",
      deploymentState: "partial",
    }),
    true,
  );
  assert.equal(
    technologyInUse({
      ...values(),
      state: "existing",
      deploymentState: "deployed",
    }),
    true,
  );
  assert.equal(
    technologyInUse({
      ...values(),
      state: "retired",
      deploymentState: "deployed",
    }),
    false,
  );
});
