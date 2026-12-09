import assert from "node:assert/strict";
import test from "node:test";
import { matchTeam } from "../../src/components/capabilities/improvements-tab";
import { prepareProposal } from "../../src/lib/domain/assistant-evaluation";
import type { AssistantSnapshot } from "../../src/lib/domain/assistant";
import { defaultMethods } from "../../src/lib/domain/methods";

const teams = [
  {
    id: "one",
    name: "Security Operations",
    label: "Defense · Security Operations",
  },
  {
    id: "two",
    name: "Security Operations",
    label: "Response · Security Operations",
  },
  { id: "three", name: "Analysis", label: "Response · Analysis" },
];
test("pasted teams require a saved ID or one exact configured label or name", () => {
  for (const [text, id] of [
    ["one", "one"],
    ["Defense · Security Operations", "one"],
    ["Analysis", "three"],
  ])
    assert.equal(matchTeam(text, teams), id);
  for (const text of [
    "Defense",
    "Response",
    "Security Operations",
    "SOC",
    "SecOps",
    "Oper",
    "SecurityOperations",
  ])
    assert.equal(matchTeam(text, teams), null, text);
});
test("inactive names cannot redirect a pasted identity to a different active team", () => {
  const configured = [
    { ...teams[0], active: true },
    { ...teams[1], active: false },
  ];
  assert.equal(matchTeam("Security Operations", configured), null);
  assert.equal(matchTeam(configured[1].id, configured), null);
  assert.equal(matchTeam(configured[1].label, configured), null);
});
test("AI position preview rejects an existing named labor relationship that would leave its scope", () => {
  const input: AssistantSnapshot = {
    planning: {
      rows: [],
      options: {
        functions: [],
        positions: [],
        capabilities: [],
        objectives: [],
      },
    },
    workforce: {
      positions: [],
      ownership: [],
      pillars: [{ id: "p", key: "custom", name: "Custom" }],
      teams: [
        {
          id: "t",
          name: "Named",
          pillarId: "p",
          description: "",
          active: true,
          revision: "r",
          responsibilityCount: 0,
        },
      ],
    },
    context: { positions: [], objectives: [], profile: null, threats: [] },
    capabilities: [],
    finance: { rows: [], methods: [defaultMethods] },
  };
  const personId = "6b7173d5-eca3-430a-927a-09c73f5efaed";
  const workId = "a6bd6273-00c5-43af-a7f2-83dd9dc27ee6";
  const prepared = prepareProposal(input, {
    version: 1,
    operations: [
      {
        id: "person",
        kind: "position",
        recordId: null,
        createId: personId,
        dependsOn: [],
        values: { title: "Person", teamId: "t" },
      },
      {
        id: "work",
        kind: "initiative",
        recordId: null,
        createId: workId,
        dependsOn: [],
        values: { title: "Work" },
        teamEfforts: [
          {
            positionId: personId,
            teamId: "t",
            hours: 10,
            notes: "",
            role: "",
            startDate: null,
            endDate: null,
          },
        ],
      },
    ],
  }).snapshot;
  const revision = prepared.workforce.positions[0].revision;
  assert.throws(
    () =>
      prepareProposal(prepared, {
        version: 1,
        operations: [
          {
            id: "move",
            kind: "position",
            recordId: personId,
            revision,
            dependsOn: [],
            values: { teamId: null, pillarId: "p" },
          },
        ],
      }),
    new RegExp(workId),
  );
});
