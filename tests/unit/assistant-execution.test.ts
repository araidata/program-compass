import assert from "node:assert/strict";
import test from "node:test";
import type { ModelMessage } from "ai";
import { referencePage } from "../../src/lib/domain/assistant-context";
import {
  taskMessages,
  stepMessages,
  compactRecord,
  executionPolicy,
  reusableEvaluation,
} from "../../src/lib/domain/assistant-execution";

const baseline = {
  retainedCharacters: 277098,
  inputTokens: 73972,
  capabilityCharacters: 186942,
  verbatimInputs: 321966,
};
test("production-shaped history drops old payloads but keeps durable user restrictions and pending work", () => {
  const old = JSON.stringify({
    operations: [
      {
        id: "pending",
        values: { description: "obsolete payload".repeat(20000) },
      },
    ],
  });
  const c = {
    messages: [
      {
        runId: "first",
        role: "user",
        content:
          "Always preserve FY2027–FY2029 and staffing constraints. Do not research without permission.",
      },
      {
        runId: "now",
        role: "user",
        content: "Update these nine supplied objective fields verbatim.",
      },
    ],
    runs: [
      {
        id: "first",
        continuedFrom: null,
        scope: null,
        checkpoints: [
          {
            kind: "model-step",
            payload: { messages: [{ role: "tool", content: old }] },
          },
        ],
      },
      { id: "now", continuedFrom: null, scope: null, checkpoints: [] },
    ],
    proposal: {
      version: 2,
      operations: [{ id: "pending", kind: "initiative" }],
    },
    revision: 2,
  };
  const text = JSON.stringify(taskMessages(c, "now"));
  assert.ok(text.includes("Always preserve FY2027"));
  assert.ok(text.includes("Do not research"));
  assert.ok(text.includes("pending"));
  assert.ok(!text.includes("obsolete payload"));
  assert.ok(text.length < baseline.retainedCharacters * 0.1);
});
test("per-step context stays bounded without orphaning tool results or changing the user request", () => {
  const initial: ModelMessage[] = [
    { role: "user", content: "Exact user text" },
  ];
  const responses: ModelMessage[] = Array.from(
    { length: 30 },
    (_, i) =>
      [
        {
          role: "assistant",
          content: [
            {
              type: "tool-call",
              toolCallId: String(i),
              toolName: "read_records",
              input: {},
            },
          ],
        },
        {
          role: "tool",
          content: [
            {
              type: "tool-result",
              toolCallId: String(i),
              toolName: "read_records",
              output: {
                type: "json",
                value: { records: [{ description: "old".repeat(10000) }] },
              },
            },
          ],
        },
      ] as ModelMessage[],
  ).flat();
  const messages = stepMessages(initial, [...initial, ...responses]);
  assert.ok(JSON.stringify(messages).length < 48000);
  assert.equal(messages[0].content, "Exact user text");
  const calls = new Set(
    messages.flatMap((m) =>
      m.role === "assistant" && Array.isArray(m.content)
        ? m.content
            .filter((c) => c.type === "tool-call")
            .map((c) => c.toolCallId)
        : [],
    ),
  );
  for (const m of messages)
    if (m.role === "tool")
      for (const r of m.content)
        if (r.type === "tool-result") assert.ok(calls.has(r.toolCallId));
});
test("a newly retrieved reference page retains exact content and both pagination cursors", () => {
  const output = referencePage(
    {
      id: "ref",
      title: "Reference",
      sections: [{ label: "page", text: "z".repeat(25000) }],
    },
    0,
    0,
  );
  const initial: ModelMessage[] = [
    { role: "user", content: "Read this reference" },
  ];
  const response: ModelMessage[] = [
    {
      role: "assistant",
      content: [
        {
          type: "tool-call",
          toolCallId: "ref",
          toolName: "read_reference",
          input: { id: "ref" },
        },
      ],
    },
    {
      role: "tool",
      content: [
        {
          type: "tool-result",
          toolCallId: "ref",
          toolName: "read_reference",
          output: { type: "json", value: output },
        },
      ],
    },
  ];
  const result = JSON.stringify(
    stepMessages(initial, [...initial, ...response]),
  );
  assert.ok(result.includes("z".repeat(10000)));
  assert.ok(result.includes('"nextCharacterOffset":10000'));
});
test("compact native projection retains identity and explicit values while exposing detail retrieval", () => {
  const row = {
    id: "record",
    revision: "r1",
    values: {
      title: "Objective",
      description: "x".repeat(12000),
      priority: 0,
      active: false,
      desiredOutcome: "Use exact supplied text",
    },
    nested: { legacy: "large".repeat(30000) },
  };
  const small = compactRecord(row);
  assert.equal(small.id, "record");
  assert.equal(small.revision, "r1");
  assert.ok(JSON.stringify(small).length < 2000);
  const selected = compactRecord(row, ["desiredOutcome", "priority", "active"]);
  assert.deepEqual(selected.values, {
    desiredOutcome: "Use exact supplied text",
    priority: 0,
    active: false,
  });
});
test("supplied record operations get low reasoning without downgrading strategic optimization", () => {
  assert.equal(
    executionPolicy(
      "Update the Desired Outcome fields for the following nine existing strategic objectives. Use supplied text verbatim.",
    ).reasoning,
    "low",
  );
  assert.equal(
    executionPolicy(
      "Create or update the following nine strategic initiatives; estimate resource requirements.",
    ).mode,
    "records",
  );
  assert.equal(
    executionPolicy(
      "Develop a comprehensive three-year strategy and optimize scenarios under staffing constraints.",
    ).reasoning,
    "high",
  );
  assert.equal(
    executionPolicy("Compare the existing plan with a no-headcount scenario.")
      .mode,
    "strategy",
  );
});
test("calculation reuse requires the same snapshot, proposal version and entire graph", () => {
  const e = {
    version: 3,
    inputIdentity: "snapshot",
    proposalIdentity: "graph",
    operationIds: ["a", "b"],
  };
  assert.equal(
    reusableEvaluation(e, {
      version: 3,
      inputIdentity: "snapshot",
      proposalIdentity: "graph",
      operationIds: ["a", "b"],
    }),
    true,
  );
  for (const changed of [
    { version: 4 },
    { inputIdentity: "changed" },
    { proposalIdentity: "changed" },
    { operationIds: ["a"] },
  ])
    assert.equal(
      reusableEvaluation(e, {
        version: 3,
        inputIdentity: "snapshot",
        proposalIdentity: "graph",
        operationIds: ["a", "b"],
        ...changed,
      }),
      false,
    );
});
