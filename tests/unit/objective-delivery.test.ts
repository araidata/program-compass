import assert from "node:assert/strict";
import test from "node:test";
import {
  objectiveInput,
  objectiveDelivery,
  deficiencyCoverage,
} from "../../src/lib/domain/context";
import type { PlanningRow, PlanningData } from "../../src/lib/domain/planning";
const objective = {
  ...objectiveInput.parse({
    title: "Service continuity",
    rationale: "",
    ownerId: null,
    active: true,
    capabilityIds: ["cap"],
  }),
  id: "objective",
  revision: "rev",
};
const work = (id: string, values: PlanningRow["values"]): PlanningRow => ({
  id,
  kind: "initiative",
  revision: "rev",
  values: {
    status: "planned",
    objectiveIds: ["objective"],
    capabilityIds: ["cap"],
    issueIds: [],
    investmentState: "approved",
    effortHours: 50,
    ...values,
  },
});
const data = (rows: PlanningRow[]) => ({ rows }) as PlanningData;
const issue: PlanningRow = {
  id: "gap",
  kind: "issue",
  revision: "rev",
  values: {
    status: "open",
    objectiveIds: ["objective"],
    initiativeIds: [],
    capabilityIds: ["cap"],
  },
};

test("only direct noncancelled/nondeferred delivery counts, with breakdown-first hours and unknown estimates", () => {
  const shared = work("shared", {
    objectiveIds: ["objective", "second"],
    status: "completed",
    effortHours: 999,
  });
  shared.teamEfforts = [
    {
      teamId: "t",
      hours: 120,
      role: "",
      notes: "",
      startDate: null,
      endDate: null,
    },
  ];
  const rows = [
    shared,
    work("missing", { effortHours: null }),
    work("related", { objectiveIds: [], effortHours: 1000 }),
    work("cancelled", { status: "cancelled" }),
    work("deferred", { status: "deferred" }),
    work("proposed", { investmentState: "proposed" }),
  ];
  const d = objectiveDelivery(objective, data(rows), "2026-12-05");
  assert.equal(d.total, 3);
  assert.equal(d.completed, 1);
  assert.equal(d.percent, 33);
  assert.equal(d.knownHours, 120);
  assert.equal(d.missingHours, 1);
  assert.equal(d.committedCount, 2);
  assert.deepEqual(
    d.indirect.map((r) => r.id),
    ["related"],
  );
  assert.equal(
    objectiveDelivery(objective, data([rows[2]]), "2026-12-05").percent,
    null,
  );
  assert.equal(
    objectiveDelivery({ ...objective, id: "second" }, data(rows), "2026-12-05")
      .knownHours,
    120,
  );
  assert.equal(rows.filter((r) => r.id === "shared").length, 1);
});
test("completed work awaits confirmation and cannot infer achieved lifecycle", () => {
  const d = objectiveDelivery(
    objective,
    data([work("done", { status: "completed" })]),
    "2026-12-05",
  );
  assert.equal(d.health, "Awaiting outcome confirmation");
  assert.equal(objective.lifecycleStatus, "not-started");
  assert.equal(
    objectiveInput.safeParse({
      ...objectiveInput.parse({
        title: objective.title,
        rationale: objective.rationale,
        ownerId: null,
        active: true,
        capabilityIds: ["cap"],
      }),
      lifecycleStatus: "achieved",
    }).success,
    false,
  );
  assert.equal(
    objectiveInput.safeParse({
      ...objectiveInput.parse({
        title: objective.title,
        rationale: objective.rationale,
        ownerId: null,
        active: true,
        capabilityIds: ["cap"],
      }),
      lifecycleStatus: "achieved",
      desiredOutcome: "Recovery validated",
      outcomeConfirmation: "Exercise passed",
    }).success,
    true,
  );
});
test("delivery health discloses blocked, overdue, conflicting and unknown schedules with fiscal targets", () => {
  const o = { ...objective, targetPeriod: "Q1 2027" };
  assert.equal(
    objectiveDelivery(o, data([work("w", { status: "blocked" })]), "2026-12-05")
      .health,
    "Blocked",
  );
  assert.equal(
    objectiveDelivery(
      o,
      data([work("w", { endDate: "2026-12-01" })]),
      "2026-12-05",
    ).health,
    "Overdue",
  );
  assert.equal(
    objectiveDelivery(
      o,
      data([work("w", { endDate: "2027-04-01" })]),
      "2026-12-05",
    ).health,
    "Schedule conflict",
  );
  assert.equal(
    objectiveDelivery(o, data([work("w", {})]), "2026-12-05").health,
    "Not assessed",
  );
  assert.equal(
    objectiveDelivery(o, data([]), "2026-12-05", 7).health,
    "Overdue",
  );
});
test("deficiency coverage ignores objective-only and cancelled links and requires explicit resolution", () => {
  // Approval comes only from the stored investment decision.
  assert.equal(
    deficiencyCoverage(issue, [
      work("a", {
        issueIds: ["gap"],
        status: "planned",
        investmentState: "approved",
      }),
    ]),
    "Remediation approved",
  );
  assert.equal(deficiencyCoverage(issue, []), "Unaddressed");
  const row = work("w", { issueIds: ["gap"], status: "cancelled" });
  assert.equal(deficiencyCoverage(issue, [row]), "Unaddressed");
  for (const [status, expected] of [
    ["proposed", "Improvement proposed"],
    ["planned", "Remediation planned"],
    ["in-progress", "Remediation under way"],
    ["blocked", "Remediation under way"],
    ["completed", "Remediation under way"],
    ["deferred", "Improvement deferred"],
  ]) {
    assert.equal(
      deficiencyCoverage(issue, [
        {
          ...row,
          values: { ...row.values, status, investmentState: "proposed" },
        },
      ]),
      expected,
    );
  }
  assert.equal(
    deficiencyCoverage(
      { ...issue, values: { ...issue.values, status: "resolved" } },
      [row],
    ),
    "Resolved",
  );
  assert.equal(
    deficiencyCoverage(
      { ...issue, values: { ...issue.values, status: "deferred" } },
      [],
    ),
    "Risk accepted",
  );
});
