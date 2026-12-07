import assert from "node:assert/strict";
import test from "node:test";
import {
  assistantJson,
  clientConversation,
  knowledgeUploadLimit,
  assistantRequestOrigins,
  gatewayAuthenticationAvailable,
} from "../../src/lib/server/assistant-http";
test("Gateway recognizes hosted request-context OIDC as well as local credentials", () => {
  assert.equal(gatewayAuthenticationAvailable({ VERCEL: "1" }), true);
  assert.equal(
    gatewayAuthenticationAvailable({ VERCEL_OIDC_TOKEN: "local-test" }),
    true,
  );
  assert.equal(
    gatewayAuthenticationAvailable({ AI_GATEWAY_API_KEY: "local-test" }),
    true,
  );
  assert.equal(gatewayAuthenticationAvailable({}), false);
});
test("assistant origins include only configured and platform-owned deployment origins", () => {
  const origins = assistantRequestOrigins(
    "https://preview.example/api/assistant",
    {
      BETTER_AUTH_URL: "https://configured.example",
      VERCEL: "1",
      VERCEL_URL: "program-compass-unique.vercel.app",
      VERCEL_BRANCH_URL: "program-compass-git-release.vercel.app",
    },
  );
  assert.deepEqual(origins, [
    "https://configured.example",
    "https://program-compass-unique.vercel.app",
    "https://program-compass-git-release.vercel.app",
  ]);
  assert.equal(origins.includes("https://preview.example"), false);
  assert.deepEqual(
    assistantRequestOrigins("http://localhost:3100/api/assistant", {}),
    ["http://localhost:3100"],
  );
  assert.deepEqual(
    assistantRequestOrigins("https://foreign.example", {
      BETTER_AUTH_URL: "https://configured.example",
      VERCEL_URL: "untrusted.example",
    }),
    ["https://configured.example"],
  );
});
test("large Unicode assistant data uses a streamed native JSON envelope", async () => {
  const response = assistantJson({ text: "☁".repeat(1600000) });
  const copy = response.clone().json();
  let chunks = 0;
  const reader = response.body!.getReader();
  while (!(await reader.read()).done) chunks++;
  assert.ok(chunks > 1);
  assert.equal((await copy).data.text.length, 1600000);
  assert.match(response.headers.get("content-type")!, /application\/json/);
});
test("browser conversation views retain usage while omitting repeated model tool context", () => {
  const view = clientConversation({
    id: "c",
    runs: [
      {
        checkpoints: [
          {
            kind: "model-step",
            payload: {
              messages: [
                {
                  role: "tool",
                  content: [
                    {
                      toolName: "read_records",
                      output: {
                        type: "json",
                        value: {
                          coverage: "Reviewed improvements 1–20 of 93",
                          records: [{ privateContext: "Large context" }],
                        },
                      },
                    },
                  ],
                },
              ],
              model: "model",
              usage: { inputTokens: 2 },
            },
          },
          {
            kind: "source",
            payload: { source: { url: "https://example.com" } },
          },
        ],
      },
    ],
  });
  const payload = view.runs[0].checkpoints[0].payload as Record<
    string,
    unknown
  >;
  assert.equal("messages" in payload, false);
  assert.equal(payload.model, "model");
  assert.deepEqual(payload.retrievedPages, [
    "Reviewed improvements 1–20 of 93",
  ]);
});
test("hosted uploads fit the default body cap unless the large-body feature is configured", () => {
  assert.equal(knowledgeUploadLimit({ VERCEL: "1" }), 4 * 1024 * 1024);
  assert.equal(
    knowledgeUploadLimit({
      VERCEL: "1",
      VERCEL_SUPPORT_LARGE_REQUEST_BODY: "1",
    }),
    10 * 1024 * 1024,
  );
  assert.equal(knowledgeUploadLimit({}), 10 * 1024 * 1024);
});
