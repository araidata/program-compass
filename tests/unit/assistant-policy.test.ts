import assert from "node:assert/strict";
import test from "node:test";
import {
  consumptionBudget,
  researchSources,
  researchRequest,
  submissionRuns,
} from "../../src/lib/domain/assistant-policy";
import { combinedUsage } from "../../src/lib/domain/assistant-usage";

test("research is denied before any execution unless this request explicitly enables it", () => {
  const budget = consumptionBudget(false);
  assert.throws(() => budget.research(), /not enabled/i);
  assert.equal(budget.counts.researchCalls, 0);
  const enabled = consumptionBudget(true);
  enabled.research();
  enabled.research();
  assert.throws(() => enabled.research(), /limit/i);
});
test("research request sends a native hard call limit instead of an ignored provider-tool schema", () => {
  const request = researchRequest(
    "openai/gpt-6.2-sol",
    "public product documentation",
  );
  assert.equal(request.max_tool_calls, 1);
  assert.equal(request.max_output_tokens, 2048);
  assert.deepEqual(request.tools, [
    { type: "web_search", search_context_size: "low" },
  ]);
  assert.equal(request.model, "openai/gpt-6.2-sol");
});
test("nested calls reserve their input and output allowance before the main step completes", () => {
  const budget = consumptionBudget(true, { outputTokens: 79000 });
  budget.model(1000, 16000);
  assert.throws(() => budget.model(1000, 2048), /limit/i);
  const normal = consumptionBudget(true);
  normal.model(12000, 8000);
  normal.model(16000, 2048);
  normal.record({ inputTokens: 1000, outputTokens: 100 });
  normal.record({ inputTokens: 2000, outputTokens: 200 });
  assert.equal(normal.counts.inputTokens, 3000);
  assert.equal(normal.counts.outputTokens, 300);
});
test("combined research output has a hard size cap and normalized URL deduplication", () => {
  const seen = new Set<string>();
  const rows = researchSources(
    Array.from({ length: 64 }, (_, i) => ({
      url: `https://vendor.example/page-${i % 8}?utm_source=search#part`,
      title: "Vendor",
      snippet: "x".repeat(10000),
    })),
    seen,
  );
  assert.equal(rows.length, 4);
  assert.ok(JSON.stringify(rows).length < 6000);
  assert.equal(researchSources(rows, seen).length, 0);
});
test("model, tool and token limits persist across explicit continuation", () => {
  const budget = consumptionBudget(false, {
    modelCalls: 23,
    toolCalls: 63,
    researchCalls: 0,
    inputTokens: 999990,
    outputTokens: 0,
  });
  assert.throws(() => budget.model(100, 100), /limit/i);
  const tools = consumptionBudget(false, {
    modelCalls: 0,
    toolCalls: 64,
    researchCalls: 0,
    inputTokens: 0,
    outputTokens: 0,
  });
  assert.throws(() => tools.tool(), /limit/i);
  assert.deepEqual(
    submissionRuns(
      [
        { id: "root", continuedFrom: null },
        { id: "child", continuedFrom: "root" },
        { id: "other", continuedFrom: null },
      ],
      "child",
    ).map((r) => r.id),
    ["root", "child"],
  );
});
test("usage combines main and nested research without inventing missing charges", () => {
  const rows = [
    {
      inputTokens: 10,
      outputTokens: 3,
      inputTokenDetails: { cacheReadTokens: 7 },
      outputTokenDetails: { reasoningTokens: 1 },
    },
    { inputTokens: 20, outputTokens: 4 },
  ];
  assert.deepEqual(
    combinedUsage(rows, [
      {
        gatewayGenerationId: "a",
        chargedCost: { amount: 0.1, currency: "USD" },
      },
      { gatewayGenerationId: "b" },
    ]),
    {
      inputTokens: 30,
      outputTokens: 7,
      totalTokens: 37,
      inputTokenDetails: {
        cacheReadTokens: 7,
        cacheWriteTokens: undefined,
        noCacheTokens: undefined,
      },
      outputTokenDetails: { reasoningTokens: 1 },
      modelCalls: 2,
      tokenUsageComplete: true,
      knownCost: { amount: 0.1, currency: "USD" },
      costComplete: false,
    },
  );
});
