import assert from "node:assert/strict";
import { assistantTools } from "../src/lib/server/assistant-tools";
import { defaultMethods } from "../src/lib/domain/methods";
import type {
  AssistantSnapshot,
  ProposalBatch,
} from "../src/lib/domain/assistant";
import { evaluateProposal } from "../src/lib/domain/assistant-evaluation";
import { consumptionBudget } from "../src/lib/domain/assistant-policy";
import { boundedResearch } from "../src/lib/server/assistant-research";

// Entirely synthetic data and in-memory services: no database or Gateway credentials.
const snapshot: AssistantSnapshot = {
  planning: {
    rows: [],
    options: { functions: [], capabilities: [], positions: [], objectives: [] },
  },
  context: { profile: null, objectives: [], positions: [], threats: [] },
  workforce: {
    positions: [],
    ownership: [],
    pillars: [],
    teams: [],
    defaultProductiveHours: 1200,
  },
  capabilities: [],
  finance: { rows: [], methods: [defaultMethods] },
};
let current = {
  revision: 0,
  proposal: null as ProposalBatch | null,
  evaluation: undefined as unknown,
  runs: [],
  messages: [],
};
let writes = 0;
let referenceReads = 0;
const events: Record<string, unknown>[] = [];
const services = {
  getConversation: (async () => current) as unknown as Parameters<
    typeof assistantTools
  >[5] extends infer S
    ? S extends { getConversation: infer F }
      ? F
      : never
    : never,
  listReferences: (async () => {
    referenceReads++;
    return [];
  }) as NonNullable<Parameters<typeof assistantTools>[5]>["listReferences"],
  saveProposal: (async (
    _id: string,
    _revision: number,
    batch: ProposalBatch,
    evaluation: unknown,
  ) => {
    writes++;
    current = {
      ...current,
      revision: batch.version,
      proposal: batch,
      evaluation,
    };
    return { revision: batch.version, proposal: batch, evaluation };
  }) as NonNullable<Parameters<typeof assistantTools>[5]>["saveProposal"],
};
const tools = assistantTools(
  snapshot,
  "synthetic",
  async (e) => {
    events.push(e);
  },
  new AbortController().signal,
  {
    revision: 0,
    runId: "synthetic",
    leaseToken: "synthetic",
    budget: consumptionBudget(false),
  },
  services,
);
const call = async (name: keyof typeof tools, input: unknown) =>
  (
    tools[name].execute as unknown as (
      input: unknown,
      options: object,
    ) => Promise<unknown>
  )(input, {});
await assert.rejects(
  call("research", { query: "public product documentation" }),
  /not enabled/i,
);
assert.equal(
  referenceReads,
  0,
  "Research denial must precede reference/database/model access",
);
const operations = Array.from({ length: 9 }, (_, i) => ({
  id: `objective-${i}`,
  kind: "objective" as const,
  recordId: null,
  dependsOn: [],
  values: {
    title: `Objective ${i}`,
    rationale: `Supplied text ${i}`,
    desiredOutcome: `Verbatim outcome ${i}`,
    outcomeConfirmation: `Exact confirmation ${i}`,
  },
}));
const response = (await call("prepare_changes", {
  mode: "upsert",
  operations,
})) as Record<string, unknown>;
assert.equal(response.validationError, undefined);
assert.equal(current.proposal?.operations.length, 9);
assert.equal(
  current.evaluation,
  undefined,
  "Preparation validates native records without scenario calculation",
);
assert.ok(JSON.stringify(response).length < 600);
assert.equal(
  current.proposal?.operations[3].values.desiredOutcome,
  "Verbatim outcome 3",
);
const draft = (await call("read_draft", {
  offset: 0,
  ids: ["objective-3"],
  detail: false,
})) as { records: Record<string, unknown>[] };
assert.equal(draft.records.length, 1);
assert.equal(draft.records[0].id, "objective-3");
assert.equal(draft.records[0].values, undefined);
const exact = (await call("record_detail", {
  kind: "draft",
  id: "objective-3",
  characterOffset: 0,
})) as { text: string };
assert.ok(exact.text.includes("Verbatim outcome 3"));
await call("evaluate_plan", {});
const evaluatedWrites = writes;
assert.ok(current.evaluation);
await call("evaluate_plan", {});
assert.equal(
  writes,
  evaluatedWrites,
  "Identical full-graph evaluation is reused without another version",
);
const expected = evaluateProposal(snapshot, current.proposal!);
assert.deepEqual(
  (current.evaluation as { operationIds: string[] }).operationIds,
  expected.operationIds,
);
await call("prepare_changes", {
  mode: "upsert",
  operations: [{ ...operations[0], values: { title: "Changed title" } }],
});
assert.equal(
  current.evaluation,
  undefined,
  "Any draft change invalidates evaluated acceptance evidence",
);
assert.equal(
  current.proposal?.operations.length,
  9,
  "Upsert preserves unrelated pending operations",
);
assert.equal(
  current.proposal?.operations.find((o) => o.id === "objective-0")?.values
    .desiredOutcome,
  "Verbatim outcome 0",
  "A compact title-only edit must preserve the pending operation's other supplied fields",
);
assert.ok(!events.some((e) => e.type === "research-usage"));
await call("prepare_changes", {
  mode: "upsert",
  operations: [
    {
      id: "plan",
      kind: "scenario",
      recordId: null,
      dependsOn: [],
      values: {
        title: "Three-year alternative",
        startYear: 2027,
        assumptions: JSON.stringify({ horizonYears: 3 }),
      },
    },
  ],
});
await call("evaluate_plan", { scenarioIds: [] });
const full = current.evaluation as ReturnType<typeof evaluateProposal>;
assert.equal(
  full.scenarios.length,
  1,
  "Exploratory filter never erases full-plan review evidence",
);
assert.equal(full.scenarios[0].annual.length, 3);
const composition = (await call("calculation_detail", {
  scenarioId: full.scenarios[0].id,
  section: "staffingComposition",
  offset: 0,
  characterOffset: 0,
})) as { text: string };
assert.deepEqual(
  JSON.parse(composition.text)[0].detail,
  full.scenarios[0].staffingComposition,
  "Workforce composition remains accessible after compact summary removal",
);
const calculationWrites = writes;
await call("calculation_detail", {
  scenarioId: full.scenarios[0].id,
  section: "annual",
  offset: 0,
});
assert.equal(
  writes,
  calculationWrites,
  "Reading calculation pages creates no additional draft version",
);
full.scenarios[0].unknowns = [
  "Large exact calculation evidence " + "x".repeat(25000),
];
const largeDetail = (await call("calculation_detail", {
  scenarioId: full.scenarios[0].id,
  section: "unknowns",
  offset: 0,
  characterOffset: 0,
})) as { text: string; nextCharacterOffset: number };
assert.equal(largeDetail.text.length, 8000);
assert.equal(largeDetail.nextCharacterOffset, 8000);
let requests = 0;
const search = await boundedResearch(
  "openai/gpt-6.2-sol",
  "public documentation",
  new AbortController().signal,
  {
    token: async () => "synthetic",
    fetcher: async (url, options) => {
      requests++;
      assert.equal(url, "https://ai-gateway.vercel.sh/v1/responses");
      const body = JSON.parse(String(options?.body));
      assert.equal(body.max_tool_calls, 1);
      assert.equal(body.tools[0].search_context_size, "low");
      assert.equal(body.max_output_tokens, 2048);
      return new Response(
        JSON.stringify({
          id: "synthetic-response",
          model: "gpt-6.2-sol",
          usage: {
            input_tokens: 100,
            output_tokens: 20,
            input_tokens_details: { cached_tokens: 40 },
          },
          output: [
            {
              type: "web_search_call",
              action: {
                sources: Array.from({ length: 64 }, (_, i) => ({
                  url: `https://vendor.example/${i % 8}`,
                  title: "Documentation",
                })),
              },
            },
          ],
        }),
        { headers: { "x-ai-gateway-generation-id": "synthetic-generation" } },
      );
    },
  },
);
assert.equal(requests, 1);
assert.equal(search.searchRequests, 1);
assert.equal(search.sources.length, 4);
assert.equal(search.usage.inputTokens, 100);
assert.equal(search.usage.inputTokenDetails.cacheReadTokens, 40);
assert.equal(search.gatewayGenerationId, "synthetic-generation");
const bodyIdentity = await boundedResearch(
  "openai/gpt-6.2-sol",
  "public query",
  new AbortController().signal,
  {
    token: async () => "synthetic",
    fetcher: async () =>
      new Response(JSON.stringify({ id: "gen_body_identity", output: [] })),
  },
);
assert.equal(
  bodyIdentity.gatewayGenerationId,
  "gen_body_identity",
  "Native Gateway Responses generation IDs in the body must remain billable evidence",
);
console.log(
  "Offline native tools: research denial, nine verbatim records, compact drafts, exact detail, evaluation reuse/invalidation and pending-graph preservation passed.",
);
