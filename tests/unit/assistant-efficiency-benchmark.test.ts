import assert from "node:assert/strict";
import test from "node:test";
import {
  taskMessages,
  compactRecord,
} from "../../src/lib/domain/assistant-execution";
import { researchSources } from "../../src/lib/domain/assistant-policy";
import { utilizationBaseline as baseline } from "../fixtures/assistant-efficiency";

test("measured production-shaped requests stay below the context/retrieval regression budgets", () => {
  const current =
    "Create or update the following nine strategic initiatives. " +
    "Supplied planning direction. ".repeat(205);
  const seed =
    "Always preserve FY2027–FY2029, staffing constraints and the supplied direction. " +
    "User preference. ".repeat(90);
  const conversation = {
    messages: [
      { role: "user", runId: "seed", content: seed },
      { role: "user", runId: "current", content: current },
    ],
    runs: [
      {
        id: "seed",
        continuedFrom: null,
        scope: null,
        checkpoints: [
          {
            kind: "model-step",
            payload: {
              messages: [
                {
                  role: "tool",
                  content: "x".repeat(baseline.historyCharacters),
                },
              ],
            },
          },
        ],
      },
      { id: "current", continuedFrom: null, scope: null, checkpoints: [] },
    ],
    proposal: {
      operations: Array.from({ length: 100 }, (_, i) => ({
        id: `draft-${i}`,
        kind: "initiative",
      })),
    },
    revision: 100,
  };
  const newHistoryCharacters = JSON.stringify(
    taskMessages(conversation, "current"),
  ).length;
  const records = Array.from({ length: 45 }, (_, i) => ({
    id: `capability-${i}`,
    revision: "r1",
    values: {
      title: `Capability ${i}`,
      description: "Detailed native assessment. ".repeat(150),
      priority: 3,
    },
    relationships: Array.from({ length: 20 }, (_, j) => `related-${j}`),
  }));
  const newCapabilityCharacters = JSON.stringify(
    records.map((r) => compactRecord(r)),
  ).length;
  const newResearchCharacters = JSON.stringify(
    researchSources(
      Array.from({ length: 64 }, (_, i) => ({
        url: `https://vendor.example/${i}`,
        title: "Documentation",
        snippet: "x".repeat(8000),
      })),
    ),
  ).length;
  assert.ok(newHistoryCharacters < baseline.historyCharacters * 0.1);
  assert.ok(newCapabilityCharacters < baseline.capabilityCharacters * 0.3);
  assert.ok(newResearchCharacters < 6000);
  console.log(
    JSON.stringify({
      benchmark:
        "offline serialized payloads; not paid token or cost measurements",
      history: {
        before: baseline.historyCharacters,
        after: newHistoryCharacters,
        reductionPercent:
          100 * (1 - newHistoryCharacters / baseline.historyCharacters),
      },
      capabilities: {
        before: baseline.capabilityCharacters,
        after: newCapabilityCharacters,
        reductionPercent:
          100 * (1 - newCapabilityCharacters / baseline.capabilityCharacters),
      },
      research: {
        beforeSources: 64,
        afterSources: 4,
        afterCharacters: newResearchCharacters,
      },
    }),
  );
});
