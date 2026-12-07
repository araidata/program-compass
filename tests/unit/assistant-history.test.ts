import assert from "node:assert/strict";
import test from "node:test";
import {
  checkpointMessages,
  boundedHistory,
  initiatingRequest,
  evaluatedDecisions,
  hasRefinedDecisions,
} from "../../src/lib/domain/assistant-history";

test("completed tool steps preserve paired context without private reasoning", () => {
  const messages = checkpointMessages({
    text: "Reviewed capacity",
    toolCalls: [
      {
        toolCallId: "c",
        toolName: "read_records",
        input: { kind: "position" },
      },
    ],
    toolResults: [
      { toolCallId: "c", toolName: "read_records", output: { total: 3 } },
    ],
    reasoning: "private",
  });
  assert.equal(messages.length, 2);
  assert.equal(messages[1].role, "tool");
  assert.ok(!JSON.stringify(messages).includes("private"));
  assert.ok(JSON.stringify(messages).includes('"total":3'));
});

test("refinement evidence requires a changed existing planning decision after evaluation", () => {
  const batch = {
    version: 1,
    operations: [
      {
        id: "work",
        kind: "initiative" as const,
        recordId: null,
        dependsOn: [],
        values: { title: "Work", priority: 3 },
      },
    ],
  };
  const first = evaluatedDecisions(batch),
    same = evaluatedDecisions({ ...batch, version: 2 }),
    changed = evaluatedDecisions({
      ...batch,
      operations: batch.operations.map((o) => ({
        ...o,
        values: { ...o.values, priority: 4 },
      })),
    });
  assert.equal(hasRefinedDecisions([first, same]), false);
  assert.equal(hasRefinedDecisions([first, changed]), true);
  assert.equal(hasRefinedDecisions([{}, first]), false);
});

test("continuation chains pin the original request and scope outside compacted history", () => {
  const context = initiatingRequest(
    [
      { id: "first", continuedFrom: null, scope: { pillar: "security" } },
      { id: "second", continuedFrom: "first", scope: null },
      { id: "third", continuedFrom: "second", scope: null },
    ],
    [
      {
        runId: "first",
        role: "user",
        content: "Build the five-year cloud security strategy",
      },
    ],
    "third",
  );
  assert.equal(context.message, "Build the five-year cloud security strategy");
  assert.deepEqual(context.scope, { pillar: "security" });
});
test("context bounds keep tool call/result groups intact and disclose omitted history", () => {
  const history = boundedHistory(
    [
      [{ role: "user", content: "old".repeat(200) }],
      [{ role: "user", content: "new" }],
    ],
    100,
  );
  assert.ok(history.omittedGroups === 1);
  assert.deepEqual(history.messages, [{ role: "user", content: "new" }]);
});
