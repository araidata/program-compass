import test from "node:test";
import assert from "node:assert/strict";
import {
  technologyInUse,
  technologyAnnualPrice,
  technologyPriceSubtotal,
} from "../../src/lib/domain/technology";
import { normalizeWebsite, websiteDomain } from "../../src/lib/domain/website";
import {
  groupIds,
  techValues,
  toTech,
} from "../../src/components/technology/model";
import { newPlanningValues } from "../../src/lib/domain/planning-defaults";
import { defaultMethodValues } from "../../src/lib/domain/methods";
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

import {
  adoptionBand,
  adoptionQuadrant,
  functionCoverage,
  legacyTechnologyFields,
  technologyLifecycle,
} from "../../src/lib/domain/technology";
import { planningSchemas } from "../../src/lib/domain/planning";

test("lifecycle comes from the stored value, else from the older fields", () => {
  assert.equal(
    technologyLifecycle({ lifecycle: "evaluating", state: "existing" }),
    "evaluating",
  );
  assert.equal(technologyLifecycle({ state: "retired" }), "retired");
  assert.equal(
    technologyLifecycle({
      state: "existing",
      decision: "replacement",
      deploymentState: "partial",
    }),
    "retiring",
  );
  assert.equal(
    technologyLifecycle({ state: "existing", deploymentState: "pilot" }),
    "implementing",
  );
  assert.equal(
    technologyLifecycle({ state: "existing", deploymentState: "unknown" }),
    "operational",
  );
  assert.equal(
    technologyLifecycle({ state: "proposed", procurementStatus: "purchased" }),
    "planned",
  );
  assert.equal(
    technologyLifecycle({ state: "proposed", procurementStatus: "evaluating" }),
    "evaluating",
  );
  assert.equal(
    technologyLifecycle({ state: "proposed", deploymentState: "planned" }),
    "candidate",
  );
  assert.equal(
    technologyLifecycle({ lifecycle: "bogus", state: "proposed" }),
    "candidate",
  );
});

test("older fields stay consistent so finance and coverage pages keep working", () => {
  assert.deepEqual(
    legacyTechnologyFields("operational", {
      deploymentState: "partial",
      decision: "optimization",
    }),
    {
      state: "existing",
      deploymentState: "partial",
      decision: "optimization",
    },
  );
  assert.deepEqual(
    legacyTechnologyFields("retiring", {
      deploymentState: "unknown",
      decision: "inventory",
    }),
    {
      state: "existing",
      deploymentState: "deployed",
      decision: "retirement",
    },
  );
  assert.equal(legacyTechnologyFields("implementing", {}).state, "proposed");
  assert.equal(
    legacyTechnologyFields("implementing", {}).deploymentState,
    "pilot",
  );
  assert.equal(legacyTechnologyFields("retired", {}).state, "retired");
  assert.equal(legacyTechnologyFields("cataloged", {}).state, "proposed");
  // Round trip where the older fields can express it (Implementing is stored, not derived).
  for (const l of ["operational", "retiring", "retired"] as const)
    assert.equal(
      technologyLifecycle({
        ...legacyTechnologyFields(l, {}),
        lifecycle: null,
      }),
      l,
    );
});

test("adoption bands and quadrants", () => {
  assert.equal(adoptionBand(null), null);
  assert.equal(adoptionBand(80), "high");
  assert.equal(adoptionBand(50), "medium");
  assert.equal(adoptionBand(49), "low");
  assert.equal(adoptionQuadrant(90, 90), "adopted");
  assert.equal(adoptionQuadrant(90, 20), "underused");
  assert.equal(adoptionQuadrant(40, 90), "partial");
  assert.equal(adoptionQuadrant(40, 20), "low");
});

test("function coverage flags overlap and gaps by lifecycle group", () => {
  const fns = [
    { id: "f1", label: "Email security" },
    { id: "f2", label: "SIEM" },
    { id: "f3", label: "Mobile" },
  ];
  const rows = [
    { id: "a", values: { lifecycle: "operational", functionIds: ["f1"] } },
    {
      id: "b",
      values: { lifecycle: "operational", functionIds: ["f1", "f2"] },
    },
    { id: "c", values: { lifecycle: "candidate", functionIds: ["f3"] } },
    { id: "d", values: { lifecycle: "retiring", functionIds: ["f2"] } },
  ];
  const [email, siem, mobile] = functionCoverage(fns, rows);
  assert.equal(email.signal, "overlap");
  assert.equal(siem.signal, "covered");
  assert.deepEqual(
    siem.exiting.map((r) => r.id),
    ["d"],
  );
  assert.equal(mobile.signal, "gap");
  assert.deepEqual(
    mobile.exploring.map((r) => r.id),
    ["c"],
  );
});

test("technology records accept the new optional fields and reject unknown lifecycles", () => {
  const base = {
    title: "X",
    vendor: "",
    category: "",
    description: "",
    source: "",
    alternatives: "",
    deficiencyType: "none",
    state: "proposed",
    ownerId: null,
    coveragePercent: null,
    utilizationPercent: null,
    startDate: null,
    renewalDate: null,
    annualLicenseCost: 1200,
    annualOperatingCost: null,
    implementationCost: null,
    currency: "USD",
    capabilityIds: [],
    responsibilityIds: [],
    dependencyIds: [],
    maintenanceHoursPerMonth: 4,
  };
  const ok = planningSchemas.technology.safeParse({
    ...base,
    lifecycle: "cataloged",
    functionIds: ["f1"],
    initiativeIds: [],
    adoptionScope: "All laptops",
    adoptionUpdatedAt: "2026-12-11",
  });
  assert.equal(ok.success, true);
  assert.equal(planningSchemas.technology.safeParse(base).success, true);
  assert.equal(
    planningSchemas.technology.safeParse({ ...base, lifecycle: "identified" })
      .success,
    false,
  );
});
test("product websites are tidied, and anything but a web address is refused", () => {
  assert.equal(normalizeWebsite("  illumio.com "), "https://illumio.com/");
  assert.equal(
    normalizeWebsite("http://example.com/a?b=1"),
    "http://example.com/a?b=1",
  );
  assert.equal(
    normalizeWebsite("example.com:8443/x"),
    "https://example.com:8443/x",
  );
  assert.equal(normalizeWebsite(""), "");
  for (const bad of [
    "javascript:alert(1)",
    "data:text/html,x",
    "ftp://example.com",
    "not a link",
    "localhost",
    "https://user:pw@example.com",
    "https://",
  ])
    assert.equal(normalizeWebsite(bad), null, bad);
  assert.equal(
    websiteDomain("https://www.illumio.com/products"),
    "illumio.com",
  );
  assert.equal(websiteDomain("javascript:alert(1)"), "");
});
test("a product website survives a save and older records load without one", () => {
  const row = (extra: Record<string, unknown>) =>
    ({
      id: "t1",
      kind: "technology",
      revision: "r1",
      values: { ...values(), ...extra },
    }) as unknown as Parameters<typeof toTech>[0];
  assert.equal(toTech(row({})).websiteUrl, "");
  const tech = { ...toTech(row({})), websiteUrl: "illumio.com" };
  assert.equal(
    planningSchemas.technology.parse(techValues(tech)).websiteUrl,
    "https://illumio.com/",
  );
  assert.equal(
    planningSchemas.technology.parse(values()).websiteUrl,
    undefined,
  );
  assert.equal(
    planningSchemas.technology.safeParse({
      ...values(),
      websiteUrl: "javascript:alert(1)",
    }).success,
    false,
  );
});

test("a product is grouped only under the filtered functions", () => {
  assert.deepEqual(groupIds(["path", "firewall"], ["path"]), ["path"]);
  assert.deepEqual(groupIds(["path", "firewall"], []), ["path", "firewall"]);
});
