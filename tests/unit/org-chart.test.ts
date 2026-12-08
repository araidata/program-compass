import test from "node:test";
import assert from "node:assert/strict";
import { orgChart, fitOrgChart } from "../../src/lib/domain/org-chart";
import type {
  PositionView,
  WorkforceData,
} from "../../src/lib/domain/workforce";
const role = (id: string, extra: Partial<PositionView> = {}): PositionView => ({
  id,
  title: id,
  status: "filled",
  revision: "r",
  pillarId: null,
  fte: 1,
  annualCost: null,
  currency: "USD",
  startYear: null,
  justification: null,
  ...extra,
});
const data: WorkforceData = {
  departments: [
    {
      id: "it",
      name: "Information Technology",
      leadPositionId: "cio",
      description: "",
      revision: "r",
    },
    {
      id: "security",
      name: "Information Security",
      leadPositionId: "cpo",
      description: "",
      revision: "r",
    },
  ],
  pillars: [
    {
      id: "courts",
      name: "Software Engineering: Courts, Justice, Law Enforcement",
      key: "courts",
      departmentId: "it",
    },
    {
      id: "sec",
      name: "Information Security",
      key: "security",
      departmentId: "security",
      leadPositionId: "ciso",
    },
  ],
  teams: [
    {
      id: "apps",
      name: "Application Architecture & Support",
      pillarId: "courts",
      active: true,
      leadPositionId: "manager",
      description: "",
      responsibilityCount: 0,
      revision: "r",
    },
    {
      id: "eng",
      name: "Security Engineering",
      pillarId: "sec",
      active: true,
      description: "",
      responsibilityCount: 0,
      revision: "r",
    },
  ],
  positions: [
    role("cio", { departmentId: "it" }),
    role("cpo", { departmentId: "security" }),
    role("ciso", { pillarId: "sec" }),
    role("manager", { pillarId: "courts", teamId: "apps" }),
    role("developer", {
      pillarId: "courts",
      teamId: "apps",
      managerPositionId: "manager",
    }),
    role("unplaced"),
  ],
  ownership: [],
};

test("explicit fit includes the entire focused branch while initial focused zoom remains readable", () => {
  const bounds = { width: 624, height: 1400 };
  const viewport = { width: 1144, height: 440 };
  const fit = fitOrgChart(bounds, viewport, true);
  assert.ok(bounds.height * fit <= viewport.height - 32);
  assert.equal(fitOrgChart(bounds, viewport, false), 1);
});
test("overview shows executives and pillars without dumping all positions", () => {
  const before = structuredClone(data),
    chart = orgChart(data, {
      expanded: new Set(["department:it", "department:security"]),
    });
  assert.equal(chart.nodes.filter((n) => n.kind === "department").length, 2);
  assert.equal(chart.nodes.filter((n) => n.kind === "pillar").length, 2);
  assert.equal(chart.nodes.filter((n) => n.kind === "position").length, 0);
  assert.equal(
    chart.nodes.find((n) => n.id === "department:it")?.leader?.id,
    "cio",
  );
  assert.equal(
    chart.nodes.find((n) => n.id === "pillar:sec")?.leader?.id,
    "ciso",
  );
  assert.equal(chart.unplaced, 1);
  assert.deepEqual(data, before);
});
test("team focus has unique role placement and saved reporting lines", () => {
  const chart = orgChart(data, {
    focus: "team:apps",
    expanded: new Set(["team:apps"]),
  });
  assert.deepEqual(
    chart.nodes.filter((n) => n.position).map((n) => n.position!.id),
    ["developer"],
  );
  assert.equal(
    chart.nodes.find((n) => n.id === "team:apps")?.leader?.id,
    "manager",
  );
  assert.deepEqual(
    chart.reporting.map((e) => [e.from, e.to]),
    [["team:apps", "position:developer"]],
  );
  assert.deepEqual(
    chart.breadcrumbs.map((b) => b.id),
    ["department:it", "pillar:courts", "team:apps"],
  );
  assert.ok(
    chart.nodes.every(
      (n) => n.x >= 0 && n.y >= 0 && n.x + n.width <= chart.width,
    ),
  );
});

test("a shared pillar and team leader has one consistent reporting anchor", () => {
  const shared = {
    ...data,
    pillars: data.pillars.map((p) =>
      p.id === "courts" ? { ...p, leadPositionId: "manager" } : p,
    ),
  };
  const chart = orgChart(shared, {
    focus: "pillar:courts",
    expanded: new Set(["pillar:courts", "team:apps"]),
  });
  assert.equal(chart.nodes.filter((n) => n.leader?.id === "manager").length, 2);
  assert.equal(chart.positionNode?.get("manager")?.id, chart.reporting[0].from);
  assert.equal(chart.reporting[0].to, "position:developer");
});
test("expanded nodes do not overlap, collapse hides children and invalid focus stays safe", () => {
  const many = {
    ...data,
    positions: [
      ...data.positions,
      ...Array.from({ length: 13 }, (_, i) =>
        role("extra" + i, { pillarId: "courts", teamId: "apps" }),
      ),
    ],
  };
  const chart = orgChart(many, {
    focus: "team:apps",
    expanded: new Set(["team:apps"]),
  });
  for (const [i, a] of chart.nodes.entries())
    for (const b of chart.nodes.slice(i + 1))
      assert.ok(
        a.x + a.width <= b.x ||
          b.x + b.width <= a.x ||
          a.y + a.height <= b.y ||
          b.y + b.height <= a.y,
      );
  assert.equal(
    orgChart(data, { focus: "team:apps", expanded: new Set() }).nodes.length,
    1,
  );
  assert.ok(
    orgChart(data, { focus: "missing", expanded: new Set() }).nodes.length >= 2,
  );
  assert.equal(
    orgChart(
      { ...data, departments: [], pillars: [], teams: [], positions: [] },
      { expanded: new Set() },
    ).nodes.length,
    0,
  );
});
