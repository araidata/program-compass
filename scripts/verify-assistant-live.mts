/** Explicit opt-in live model verification against an isolated local application. */
import { mkdir, writeFile } from "node:fs/promises";
import { randomUUID } from "node:crypto";
import { validLiveProof } from "./assistant-live-proof";
import { hasRefinedDecisions } from "../src/lib/domain/assistant-history";

const base = process.env.ASSISTANT_TEST_BASE_URL;
if (
  !base ||
  !["127.0.0.1", "localhost"].includes(new URL(base).hostname) ||
  !process.env.DIRECT_URL ||
  !["127.0.0.1", "localhost"].includes(new URL(process.env.DIRECT_URL).hostname)
)
  throw new Error(
    "Set ASSISTANT_TEST_BASE_URL and DIRECT_URL to the isolated loopback application/database. Never use active Development/Production.",
  );
const headers = {
  "Content-Type": "application/json",
  Origin: new URL(base).origin,
};
async function call(path: string, body?: unknown) {
  const response = await fetch(base + path, {
    method: body ? "POST" : "GET",
    headers,
    body: body ? JSON.stringify(body) : undefined,
  });
  const result = await response.json();
  if (!response.ok)
    throw new Error(result.error?.message ?? `HTTP ${response.status}`);
  return result.data;
}
const title = `Live verification ${randomUUID()}`;
const config = await call("/api/assistant");
if (!config.configured) throw new Error("Gateway is not configured");
const continuing = process.env.ASSISTANT_TEST_CONVERSATION;
const conversation = continuing
  ? await call(`/api/assistant/${continuing}`)
  : await call("/api/assistant", { title });
const prompt = continuing
  ? `Continue this saved strategic planning work using actual tools and keep its pending records. Retrieve the draft and the available native job grades, pillars and teams. Add two proposed security engineering positions with defensible productive hours and grade-based compensation where the native schedule supplies a suitable grade; disclose unknowns rather than guessing salaries. Create an alternative FY2027–FY2031 scenario that includes those positions and the same pending improvement, with an explicit hire date, compared with the no-additional-headcount scenario. Reuse existing drafted objectives and technology. Use actual native calculations to evaluate and compare both alternatives, then refine one timing or priority choice and recalculate. Explain what the comparison proves and cannot prove with the recorded labor estimates. Keep everything pending review; do not accept or create business records. This is an authorized real-model test with synthetic isolated data.`
  : `This is an authorized integration test using synthetic isolated data. Use actual application tools, not hypothetical tool descriptions. Inspect organizational context and real capability records. Search current public documentation for Microsoft Defender for Cloud security posture management and cite one primary documentation source. Prepare one coherent draft five-year strategy starting FY2027: create an objective, a technology requirement with an explicitly unknown acquisition cost, an improvement linked to that technology and one actual capability, and a scenario with scenarioDecisions including the improvement. Give the improvement a defensible 40-hour implementation work breakdown if a real team/pillar exists; otherwise retain an explicit unknown-resource constraint. Mark all work proposed/planning, never approved or committed. Use draft:<operationId> and dependsOn. Evaluate the actual draft using native engines and explain one constraint. Do not accept any records. Keep the scope bounded to this one connected example. Correct any tool validation errors before concluding.`;
const runs: {
  types: string[];
  tools: string[];
  sourceCount: number;
  errors: string[];
  done?: { runId: string; status: string };
}[] = [];
let continuation: string | undefined;
for (let attempt = 0; attempt < 4; attempt++) {
  const response = await fetch(base + `/api/assistant/${conversation.id}`, {
    method: "POST",
    headers,
    body: JSON.stringify(
      continuation ? { continueRun: continuation } : { message: prompt },
    ),
    signal: AbortSignal.timeout(290000),
  });
  const raw = await response.text();
  if (!response.ok) throw new Error(raw);
  const events = raw
    .trim()
    .split("\n")
    .filter(Boolean)
    .map((line) => JSON.parse(line));
  runs.push({
    types: events.map((e) => e.type),
    tools: events.filter((e) => e.tool).map((e) => e.tool),
    sourceCount: events.filter((e) => e.type === "source").length,
    errors: events.filter((e) => e.type === "error").map((e) => e.message),
    done: events.findLast((e) => e.type === "done"),
  });
  const done = events.findLast((e) => e.type === "done");
  if (done?.status === "failed") break;
  if (done?.status !== "interrupted") break;
  continuation = done.runId;
}
const result = await call(`/api/assistant/${conversation.id}`);
const runIds = new Set(runs.map((r) => r.done?.runId));
const fresh = result.runs
  .filter((r: { id: string }) => runIds.has(r.id))
  .flatMap((r: { checkpoints: { kind: string }[] }) => r.checkpoints);
const proof = {
  continuing: Boolean(continuing),
  status: runs.at(-1)?.done?.status ?? "missing",
  errors: runs.reduce((n, r) => n + r.errors.length, 0),
  beforeVersion: conversation.revision ?? 0,
  afterVersion: result.revision,
  newModelSteps: fresh.filter((c: { kind: string }) => c.kind === "model-step")
    .length,
  newSources: fresh.filter((c: { kind: string }) => c.kind === "source").length,
  newResults: fresh.filter((c: { kind: string }) => c.kind === "result").length,
  kinds: [
    ...new Set<string>(
      (result.proposal?.operations ?? []).map((o: { kind: string }) => o.kind),
    ),
  ],
  positions: (result.proposal?.operations ?? []).filter(
    (o: { kind: string }) => o.kind === "position",
  ).length,
  scenarios: result.evaluation?.scenarios.length ?? 0,
  positionCounts: (result.evaluation?.comparison ?? []).map(
    (s: { proposedPositions: number }) => s.proposedPositions,
  ),
  refined: hasRefinedDecisions(
    fresh
      .filter((c: { kind: string }) => c.kind === "result")
      .map(
        (c: { payload: { decisions?: Record<string, string> } }) =>
          c.payload.decisions ?? {},
      ),
  ),
};
const kinds = [
  ...new Set(
    (result.proposal?.operations ?? []).map((o: { kind: string }) => o.kind),
  ),
];
const evidence = {
  verifiedAt: new Date().toISOString(),
  model: config.model,
  conversationId: conversation.id,
  proof,
  runs,
  proposalKinds: kinds,
  proposalCount: result.proposal?.operations.length ?? 0,
  evaluated: Boolean(result.evaluation),
  scenarioCount: result.evaluation?.scenarios?.length ?? 0,
  validationError: result.validationError,
  checkpoints: result.runs.flatMap((r: { checkpoints: { kind: string }[] }) =>
    r.checkpoints.map((c) => c.kind),
  ),
  messages: result.messages.map((m: { role: string; content: string }) => ({
    role: m.role,
    content: m.content,
  })),
  notes:
    "Actual model calls against synthetic isolated program inputs. No acceptance or active database writes.",
};
await mkdir("outputs/phase5", { recursive: true });
await writeFile(
  continuing
    ? "outputs/phase5/live-refinement.json"
    : "outputs/phase5/live-assistant.json",
  JSON.stringify(evidence, null, 2),
);
console.log(
  JSON.stringify({
    model: evidence.model,
    runs,
    proposalKinds: kinds,
    proposalCount: evidence.proposalCount,
    evaluated: evidence.evaluated,
    scenarioCount: evidence.scenarioCount,
  }),
);
if (!validLiveProof(proof)) process.exitCode = 1;
