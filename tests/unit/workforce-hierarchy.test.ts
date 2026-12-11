import test from "node:test";
import assert from "node:assert/strict";
import {
  positionInput,
  workforceInput,
  type WorkforceData,
  type PositionView,
} from "../../src/lib/domain/workforce";
import {
  organizationPositions,
  placementError,
  leaderEligible,
  positionGroup,
  organizationCosts,
} from "../../src/lib/domain/workforce-hierarchy";

const position = (
  id: string,
  patch: Partial<PositionView> = {},
): PositionView => ({
  id,
  revision: "r",
  title: id,
  status: "filled",
  pillarId: null,
  teamId: null,
  departmentId: null,
  fte: 1,
  annualCost: 100,
  currency: "USD",
  startYear: null,
  justification: null,
  ...patch,
});
const data: WorkforceData = {
  departments: [
    {
      id: "it",
      name: "Information Technology",
      description: "",
      leadPositionId: "cio",
      revision: "r",
    },
  ],
  pillars: [
    { id: "security", key: "secops", name: "Security", departmentId: "it" },
  ],
  teams: [
    {
      id: "soc",
      name: "SOC",
      pillarId: "security",
      description: "",
      active: true,
      responsibilityCount: 0,
      revision: "r",
    },
  ],
  positions: [
    position("cio", { departmentId: "it" }),
    position("head", { pillarId: "security" }),
    position("analyst", { pillarId: "security", teamId: "soc" }),
    position("external"),
  ],
  ownership: [],
};
test("department and pillar leadership are explicit workforce inputs", () => {
  assert.equal(
    positionInput.safeParse({
      title: "CIO",
      departmentId: "it",
      pillarId: null,
      status: "filled",
      fte: 1,
      annualCost: null,
      currency: "USD",
      startYear: null,
      justification: null,
    }).success,
    true,
  );
  assert.equal(
    workforceInput.safeParse({
      kind: "department",
      values: {
        name: "Information Technology",
        description: "",
        leadPositionId: null,
      },
    }).success,
    true,
  );
  assert.equal(
    workforceInput.safeParse({
      kind: "pillar",
      values: { departmentId: "it", leadPositionId: "head" },
      revision: "r",
    }).success,
    true,
  );
});

test("department groups remain separate from each other and enterprise roles and preserve add context", () => {
  const other = position("other-cio", { departmentId: "other" });
  const workforce = {
    ...data,
    departments: [
      ...data.departments!,
      { id: "other", name: "Operations", description: "", revision: "r" },
    ],
  };
  for (const by of ["pillar", "team"] as const) {
    const it = positionGroup(workforce, data.positions[0], by);
    const operations = positionGroup(workforce, other, by);
    const enterprise = positionGroup(workforce, data.positions[3], by);
    assert.notEqual(it.id, operations.id);
    assert.notEqual(it.id, enterprise.id);
    assert.equal(it.label, "Information Technology");
    assert.deepEqual(it.context, {
      departmentId: "it",
      pillarId: null,
      teamId: null,
    });
  }
});

test("organization costs never add unlike currencies together", () => {
  const totals = organizationCosts(
    [
      position("usd", { annualCost: 100 }),
      position("eur", { currency: "EUR", annualCost: 80 }),
      position("unknown", { currency: "EUR", annualCost: null }),
    ],
    "2026-12-06",
  );
  assert.deepEqual(
    totals.map((t) => ({
      currency: t.currency,
      authorized: t.costs.authorized,
      unknown: t.costs.unknown.authorized,
    })),
    [
      { currency: "EUR", authorized: 80, unknown: 1 },
      { currency: "USD", authorized: 100, unknown: 0 },
    ],
  );
});
test("positions sit directly at one level and team ancestry stays consistent", () => {
  for (const p of data.positions) assert.equal(placementError(data, p), null);
  assert.match(
    placementError(
      data,
      position("bad", { departmentId: "it", pillarId: "security" }),
    )!,
    /directly/,
  );
  assert.match(
    placementError(data, position("bad", { pillarId: null, teamId: "soc" }))!,
    /pillar/,
  );
  assert.match(
    placementError(data, position("bad", { departmentId: "missing" }))!,
    /Department/,
  );
});
test("pillar leaders can also lead a team without changing placement", () => {
  const dualLead = data.positions[2];
  assert.equal(leaderEligible(dualLead, "pillar", "security"), true);
  assert.equal(leaderEligible(dualLead, "team", "soc"), true);
  assert.equal(leaderEligible(dualLead, "pillar", "other"), false);
  assert.equal(leaderEligible(dualLead, "team", "other"), false);
  assert.equal(
    leaderEligible({ ...dualLead, status: "eliminated" }, "pillar", "security"),
    false,
  );
});

test("department leaders sit directly at their department and leaders cannot be eliminated", () => {
  assert.equal(leaderEligible(data.positions[0], "department", "it"), true);
  assert.equal(leaderEligible(data.positions[1], "pillar", "security"), true);
  assert.equal(leaderEligible(data.positions[2], "pillar", "security"), true);
  assert.equal(leaderEligible(data.positions[1], "department", "it"), false);
  assert.equal(
    leaderEligible(
      position("gone", { departmentId: "it", status: "eliminated" }),
      "department",
      "it",
    ),
    false,
  );
});
test("department and pillar rollups count direct and descendant positions once", () => {
  const ledData = {
    ...data,
    pillars: data.pillars.map((p) => ({ ...p, leadPositionId: "analyst" })),
    teams: data.teams!.map((t) => ({ ...t, leadPositionId: "analyst" })),
  };
  assert.equal(
    organizationCosts(
      organizationPositions(ledData, "pillar", "security"),
      "2026-12-06",
    )[0].costs.authorized,
    200,
  );
  assert.equal(organizationPositions(ledData, "pillar", "security").length, 2);
  assert.deepEqual(
    organizationPositions(data, "department", "it").map((p) => p.id),
    ["cio", "head", "analyst"],
  );
  assert.deepEqual(
    organizationPositions(data, "pillar", "security").map((p) => p.id),
    ["head", "analyst"],
  );
  assert.deepEqual(
    organizationPositions(data, "team", "soc").map((p) => p.id),
    ["analyst"],
  );
  assert.equal(
    organizationPositions(data, "department", "it").reduce(
      (s, p) => s + p.annualCost!,
      0,
    ),
    300,
  );
});

test("pooled BAU belongs to its organizational boundary, not borrowed positions", async () => {
  const { planningWorkforce } =
    await import("../../src/lib/domain/planning-boundary");
  const { bauInput } = await import("../../src/lib/domain/workforce");
  const work = {
    id: "work",
    revision: "r",
    positionId: null,
    teamId: "soc",
    title: "Operations",
    hoursPerYear: 10000,
    notes: "",
    active: true,
  };
  const workforce = {
    ...data,
    teams: [...data.teams!, { ...data.teams![0], id: "other" }],
    bauWork: [work],
  };
  assert.equal(
    planningWorkforce(workforce, { kind: "team", id: "soc" }).bauWork!.length,
    1,
  );
  assert.equal(
    planningWorkforce(workforce, { kind: "enterprise" }).bauWork![0]
      .hoursPerYear,
    10000,
  );
  assert.equal(
    planningWorkforce(workforce, { kind: "department", id: "it" }).bauWork!
      .length,
    1,
  );
  assert.equal(
    planningWorkforce(workforce, {
      kind: "team",
      id: "other",
      sharedPositions: [{ positionId: "analyst", allocation: 0.5 }],
    }).bauWork!.length,
    0,
  );
  const { id, revision, ...values } = work;
  assert.ok(id && revision);
  assert.equal(bauInput.safeParse(values).success, true);
  assert.equal(
    bauInput.safeParse({ ...values, positionId: "analyst" }).success,
    false,
  );
  assert.equal(bauInput.safeParse({ ...values, teamId: null }).success, false);
});
