import { expect, test } from "@playwright/test";
import { loginPage } from "./helpers";
import { authenticationDisabled } from "../src/lib/auth-mode";

test.beforeEach(async ({ page }) => {
  if (!authenticationDisabled) await loginPage(page);
});

test("reopens persisted conversations and starts only on explicit submission", async ({
  page,
}, testInfo) => {
  let starts = 0;
  let saved = false;
  await page.route("**/api/assistant*", async (route) => {
    if (route.request().method() === "POST") {
      saved = true;
      return route.fulfill({ json: { data: { id: "planning-1" } } });
    }
    return route.fulfill({
      json: {
        data: {
          configured: true,
          model: "openai/gpt-6.2-astra",
          conversations: saved
            ? [{ id: "planning-1", title: "Strategy review" }]
            : [],
        },
      },
    });
  });
  await page.route("**/api/assistant/planning-1", async (route) => {
    if (route.request().method() === "POST") {
      starts++;
      expect(route.request().postDataJSON()).toMatchObject({
        message: "Review the strategy",
        research: false,
        scope: { kind: "scenario", recordId: "scenario-1" },
      });
      return route.fulfill({
        contentType: "application/x-ndjson",
        body: '{"type":"progress","message":"Read scenario"}\n{"type":"done"}\n',
      });
    }
    return route.fulfill({
      json: {
        data: {
          id: "planning-1",
          title: "Strategy review",
          messages: starts
            ? [
                { id: "m1", role: "user", content: "Review the strategy" },
                {
                  id: "m2",
                  role: "assistant",
                  content: "The scenario needs funding.",
                },
              ]
            : [],
          runs: [],
          references: [],
          receipts: [],
          revision: 0,
          proposal: null,
        },
      },
    });
  });
  await page.goto("/assistant?kind=scenario&recordId=scenario-1");
  await expect(
    page.getByRole("heading", { name: "Assistant", exact: true }),
  ).toBeVisible();
  await expect(page.getByText("Scenario", { exact: true })).toBeVisible();
  expect(starts).toBe(0);
  await page
    .getByRole("textbox", { name: "Planning request" })
    .fill("Review the strategy");
  await page.getByRole("button", { name: "Send request" }).click();
  await expect(page.getByText("The scenario needs funding.")).toBeVisible();
  await page.reload();
  await expect(page.getByText("The scenario needs funding.")).toBeVisible();
  expect(starts).toBe(1);
  await page.screenshot({
    path: testInfo.outputPath("assistant-conversation.png"),
  });
});

test("research permission is explicit for each request and server policy never leaks into editable scope", async ({
  page,
}, testInfo) => {
  const bodies: Record<string, unknown>[] = [];
  await page.route("**/api/assistant", (route) =>
    route.fulfill({
      json: {
        data: {
          configured: true,
          model: "openai/gpt-6.2-sol",
          conversations: [{ id: "efficiency", title: "Efficient planning" }],
        },
      },
    }),
  );
  await page.route("**/api/assistant/efficiency", (route) => {
    if (route.request().method() === "POST") {
      bodies.push(route.request().postDataJSON());
      return route.fulfill({
        contentType: "application/x-ndjson",
        body: '{"type":"done"}\n',
      });
    }
    return route.fulfill({
      json: {
        data: {
          id: "efficiency",
          title: "Efficient planning",
          messages: [],
          runs: [
            {
              id: "previous",
              status: "completed",
              scope: {
                kind: "objective",
                assistantPolicy: { version: 1, research: true },
              },
              checkpoints: [],
            },
          ],
          references: [],
          receipts: [],
          revision: 0,
          proposal: null,
        },
      },
    });
  });
  await page.setViewportSize({ width: 1440, height: 1000 });
  await page.goto("/assistant?conversation=efficiency");
  const research = page.getByRole("checkbox", {
    name: "Allow external research for this request",
  });
  await expect(research).not.toBeChecked();
  await research.check();
  await page
    .getByRole("textbox", { name: "Planning request" })
    .fill("Research the supplied technology.");
  await page.getByRole("button", { name: "Send request" }).click();
  await expect.poll(() => bodies.length).toBe(1);
  await expect(research).not.toBeChecked();
  await expect(research).toBeEnabled();
  await page
    .getByRole("textbox", { name: "Planning request" })
    .fill("Update these objective fields verbatim.");
  await page.getByRole("button", { name: "Send request" }).click();
  await expect.poll(() => bodies.length).toBe(2);
  expect(bodies[0].research).toBe(true);
  expect(bodies[1].research).toBe(false);
  expect(bodies[1].scope).toEqual({ kind: "objective" });
  await page.screenshot({ path: testInfo.outputPath("research-control.png") });
});

test("retains an interrupted run and continues it explicitly", async ({
  page,
}) => {
  let continued = false;
  const interrupted = {
    id: "run-1",
    status: "interrupted",
    model: "openai/gpt-6.2-astra",
    createdAt: "2026-12-06T12:00:00.000Z",
    error: "The model connection closed.",
    usage: {
      inputTokens: 1_230,
      outputTokens: 300,
      outputTokenDetails: { reasoningTokens: 70 },
      gatewayGenerationId: "gen-main-1",
      chargedCost: { amount: 0.000021, currency: "USD" },
    },
    checkpoints: [
      {
        kind: "progress",
        payload: { message: "Reviewed the first 10 improvements" },
      },
      { kind: "model-step", payload: { model: "gpt-6.2-astra-actual" } },
      {
        kind: "research-usage",
        payload: {
          query: "Public detection tools",
          sourceCount: 3,
          gatewayGenerationId: "gen-research-1",
          chargedCost: { amount: 0.001, currency: "USD" },
          usage: { inputTokens: 45, outputTokens: 10 },
        },
      },
    ],
  };
  await page.route("**/api/assistant", (route) =>
    route.fulfill({
      json: {
        data: {
          configured: true,
          model: "openai/gpt-6.2-astra",
          conversations: [{ id: "interrupted", title: "Bulk review" }],
        },
      },
    }),
  );
  await page.route("**/api/assistant/interrupted", async (route) => {
    if (route.request().method() === "POST") {
      expect(route.request().postDataJSON()).toMatchObject({
        continueRun: "run-1",
      });
      continued = true;
      return route.fulfill({
        contentType: "application/x-ndjson",
        body: '{"type":"progress","message":"Reviewing remaining improvements"}\n{"type":"done"}\n',
      });
    }
    return route.fulfill({
      json: {
        data: {
          id: "interrupted",
          title: "Bulk review",
          messages: [
            {
              id: "request",
              runId: "run-1",
              role: "user",
              content: "Review all improvements",
            },
            {
              id: "saved",
              role: "assistant",
              content: continued
                ? "Review complete."
                : "Reviewed the first batch.",
            },
          ],
          runs: continued
            ? [
                interrupted,
                {
                  id: "run-2",
                  status: "completed",
                  createdAt: "2026-12-06T12:05:00.000Z",
                  usage: {
                    gatewayCostEvidence: [
                      {
                        gatewayGenerationId: "gen-main-2",
                        chargedCost: { amount: 0.00234, currency: "USD" },
                      },
                      { gatewayGenerationId: "gen-main-3" },
                    ],
                  },
                  checkpoints: [
                    {
                      kind: "model-step",
                      payload: { model: "gpt-6.2-astra-continuation" },
                    },
                  ],
                },
              ]
            : [interrupted],
          references: [],
          receipts: [],
          revision: 0,
          proposal: null,
        },
      },
    });
  });
  await page.goto("/assistant?conversation=interrupted");
  await expect(page.getByText("Reviewed the first batch.")).toBeVisible();
  await expect(page.getByText("The model connection closed.")).toBeVisible();
  await page.getByText("Run details", { exact: true }).click();
  await expect(
    page.getByText("gpt-6.2-astra-actual", { exact: true }),
  ).toBeVisible();
  await expect(page.getByText("1,230", { exact: true })).toBeVisible();
  await expect(
    page
      .getByRole("heading", { name: "Main request usage", exact: true })
      .locator("..")
      .getByText("70", { exact: true }),
  ).toBeVisible();
  await expect(
    page
      .getByRole("heading", { name: "Main and research usage", exact: true })
      .locator("..")
      .getByText("1,275", { exact: true }),
  ).toBeVisible();
  await expect(
    page.getByText("Research usage (1 search)", { exact: true }),
  ).toBeVisible();
  await expect(
    page.getByText("Public detection tools", { exact: true }),
  ).toBeVisible();
  await expect(page.getByText("45", { exact: true })).toBeVisible();
  expect(continued).toBe(false);
  await page.getByRole("button", { name: "Continue work" }).click();
  await expect(page.getByText("Review complete.")).toBeVisible();
  await page.getByText("Run details", { exact: true }).click();
  await expect(
    page.getByText("gpt-6.2-astra-continuation", { exact: true }),
  ).toBeVisible();
  await expect(
    page.getByText("Reported generation charges", { exact: true }),
  ).toBeVisible();
  await expect(page.getByText("$0.00234", { exact: true })).toBeVisible();
  await page.getByText("Earlier runs (1)", { exact: true }).click();
  await page.getByText(/Run 1 · Review all improvements · Dec 6, 2026/).click();
  await expect(
    page.getByText("gpt-6.2-astra-actual", { exact: true }),
  ).toBeVisible();
  await expect(page.getByText("gen-main-1", { exact: true })).toBeVisible();
  await expect(page.getByText("gen-research-1", { exact: true })).toBeVisible();
  await expect(page.getByText("$0.000021", { exact: true })).toBeVisible();
  await expect(page.getByText("$0.001", { exact: true })).toBeVisible();
});

test("shows streamed progress, stops the response, and reloads the saved checkpoint", async ({
  page,
}, testInfo) => {
  await page.route("**/api/assistant", (route) =>
    route.fulfill({
      json: {
        data: {
          configured: true,
          model: "test",
          conversations: [{ id: "stop", title: "Review progress" }],
        },
      },
    }),
  );
  await page.route("**/api/assistant/stop", async (route) => {
    const stopped = await page.evaluate(
      () => sessionStorage.getItem("assistant-stopped") === "yes",
    );
    await route.fulfill({
      json: {
        data: {
          id: "stop",
          title: "Review progress",
          messages: stopped
            ? [
                {
                  id: "partial",
                  role: "assistant",
                  content: "I reviewed the first group.",
                },
              ]
            : [],
          runs: stopped
            ? [{ id: "run-1", status: "interrupted", checkpoints: [] }]
            : [],
          proposal: null,
          receipts: [],
          references: [],
          revision: 0,
        },
      },
    });
  });
  await page.addInitScript(() => {
    const fetchRequest = window.fetch.bind(window);
    window.fetch = (url, init) => {
      if (url !== "/api/assistant/stop" || init?.method !== "POST")
        return fetchRequest(url, init);
      return Promise.resolve(
        new Response(
          new ReadableStream({
            start(controller) {
              const write = (event: unknown) =>
                controller.enqueue(
                  new TextEncoder().encode(JSON.stringify(event) + "\n"),
                );
              write({ type: "progress", message: "Reviewing team capacity…" });
              write({ type: "message", text: "First group checkpointed." });
              init.signal?.addEventListener(
                "abort",
                () => {
                  sessionStorage.setItem("assistant-stopped", "yes");
                  controller.error(new DOMException("Stopped", "AbortError"));
                },
                { once: true },
              );
            },
          }),
          { headers: { "Content-Type": "application/x-ndjson" } },
        ),
      );
    };
  });
  await page
    .context()
    .addCookies([{ name: "pc-theme", value: "dark", url: "http://127.0.0.1" }]);
  await page.goto("/assistant?conversation=stop");
  await page
    .getByRole("textbox", { name: "Planning request" })
    .fill("Review capacity");
  await page.getByRole("button", { name: "Send request" }).click();
  await expect(
    page.getByRole("status").getByText("Reviewing team capacity…"),
  ).toBeVisible();
  await expect(page.getByText("First group checkpointed.")).toBeVisible();
  const stop = page.getByRole("button", { name: "Stop", exact: true });
  await stop.focus();
  await stop.press("Enter");
  await expect(page.getByText("I reviewed the first group.")).toBeVisible();
  await expect(
    page.getByRole("button", { name: "Continue work" }),
  ).toBeEnabled();
  await page.screenshot({ path: testInfo.outputPath("assistant-dark.png") });
});

test("edits a draft, explains a missing prerequisite, and accepts only selected records", async ({
  page,
}, testInfo) => {
  const position = {
    id: "position",
    kind: "position",
    recordId: null,
    values: { title: "Security engineer" },
    dependsOn: [],
  };
  const initiative = {
    id: "improvement",
    kind: "initiative",
    recordId: null,
    values: { title: "Improve detection" },
    dependsOn: ["position"],
  };
  const independent = {
    id: "another",
    kind: "objective",
    recordId: null,
    values: { title: "Evaluate tools" },
    dependsOn: [],
  };
  let proposal = {
    version: 1,
    operations: [position, initiative, independent],
  };
  let accepted = false;
  let acceptedOperations: typeof proposal.operations = [];
  let evaluatedIds: string[] = [];
  const detail = () => ({
    id: "review",
    title: "Proposal review",
    messages: [
      {
        id: "m1",
        role: "assistant",
        content: "I prepared three draft records.",
      },
    ],
    runs: [],
    references: [
      {
        url: "https://example.org/research",
        title: "External evidence",
        excerpt: "Published product details.",
      },
    ],
    receipts: accepted
      ? [
          {
            version: 3,
            operationIds: ["position", "improvement"],
            recordIds: { position: "p1", improvement: "i1" },
            operations: acceptedOperations,
          },
        ]
      : [],
    revision: proposal.version,
    evaluation: { version: proposal.version, operationIds: evaluatedIds },
    proposal,
  });
  await page.route("**/api/assistant", (route) =>
    route.fulfill({
      json: {
        data: {
          configured: true,
          model: "test",
          conversations: [{ id: "review", title: "Proposal review" }],
        },
      },
    }),
  );
  await page.route("**/api/assistant/review", async (route) => {
    if (route.request().method() === "PATCH") {
      const body = route.request().postDataJSON();
      expect(body.revision).toBe(proposal.version);
      if (proposal.version === 1) {
        expect(body.proposal.operations[1].values.title).toBe(
          "Improve monitoring",
        );
      } else {
        expect(
          body.proposal.operations.map((item: { id: string }) => item.id),
        ).toEqual([]);
      }
      proposal = { ...body.proposal, version: proposal.version + 1 };
    }
    await route.fulfill({ json: { data: detail() } });
  });
  await page.route("**/api/assistant/review/preview", async (route) => {
    const body = route.request().postDataJSON();
    expect(body.version).toBe(2);
    expect(new Set(body.operationIds)).toEqual(
      new Set(["position", "improvement"]),
    );
    evaluatedIds = body.operationIds;
    proposal = { ...proposal, version: 3 };
    await route.fulfill({ json: { data: detail() } });
  });
  await page.route("**/api/assistant/review/accept", async (route) => {
    const body = route.request().postDataJSON();
    expect(body).toMatchObject({
      version: 3,
      idempotencyKey: expect.any(String),
    });
    expect(new Set(body.operationIds)).toEqual(
      new Set(["position", "improvement"]),
    );
    acceptedOperations = proposal.operations.filter((operation) =>
      body.operationIds.includes(operation.id),
    );
    proposal = { version: 4, operations: [independent] };
    evaluatedIds = [];
    accepted = true;
    await route.fulfill({ json: { data: { receipt: detail().receipts[0] } } });
  });
  await page.goto("/assistant?conversation=review");
  await page.getByRole("button", { name: "Sources" }).click();
  await expect(
    page.getByRole("link", { name: "External evidence" }),
  ).toHaveAttribute("href", "https://example.org/research");
  await page.getByRole("button", { name: "Proposals" }).click();
  await page.getByRole("button", { name: "Edit Improve detection" }).click();
  await page.getByRole("textbox", { name: "Title" }).fill("Improve monitoring");
  await page.getByRole("button", { name: "Save draft edits" }).click();
  await expect(page.getByText("Draft updated")).toBeVisible();
  await page
    .getByRole("checkbox", { name: "Select Improve monitoring" })
    .check();
  await expect(
    page.getByText("Select Security engineer to include Improve monitoring."),
  ).toBeVisible();
  await expect(
    page.getByRole("button", { name: "Accept 1 selected" }),
  ).toBeDisabled();
  await page
    .getByRole("checkbox", { name: "Select Security engineer" })
    .check();
  await expect(
    page.getByRole("button", { name: "Accept 2 selected" }),
  ).toBeDisabled();
  await page.getByRole("button", { name: "Review selected effects" }).click();
  await expect(
    page.getByText("Draft version 3 · 2 records evaluated"),
  ).toBeVisible();
  await page.getByRole("button", { name: "Proposals" }).click();
  await page.getByRole("checkbox", { name: "Select Evaluate tools" }).check();
  await expect(
    page.getByRole("button", { name: "Accept 3 selected" }),
  ).toBeDisabled();
  await page.getByRole("checkbox", { name: "Select Evaluate tools" }).uncheck();
  await page.getByRole("button", { name: "Accept 2 selected" }).click();
  await page.getByRole("button", { name: "Confirm and save records" }).click();
  await expect(page.getByText("2 records saved")).toBeVisible();
  await page.screenshot({
    path: testInfo.outputPath("assistant-reviewed.png"),
  });
  await page.reload();
  await expect(
    page.getByRole("link", { name: "Improve monitoring", exact: true }),
  ).toHaveAttribute(
    "href",
    "/roadmap?view=initiative&search=Improve+monitoring",
  );
  await expect(
    page.getByRole("link", { name: "Security engineer", exact: true }),
  ).toHaveAttribute(
    "href",
    "/workforce?view=positions&search=Security+engineer",
  );
  await page
    .getByRole("region", { name: "Objective", exact: true })
    .getByText("Review fields")
    .click();
  await page.getByRole("button", { name: "Reject draft" }).click();
  await page.getByRole("button", { name: "Confirm rejection" }).click();
  await expect(page.getByText("Draft rejected")).toBeVisible();
  await expect(page.getByText("Evaluate tools")).toHaveCount(0);
});

test("edits nullable native numbers and decimal strings in draft fields", async ({
  page,
}) => {
  let revision = 1;
  let operations = [
    {
      id: "technology",
      kind: "technology",
      recordId: null,
      dependsOn: [],
      values: {
        title: "Detection tool",
        annualLicenseCost: null,
        maintenanceHoursPerMonth: null,
      },
    },
    {
      id: "funding",
      kind: "scenarioDecisions",
      recordId: "scenario-1",
      dependsOn: [],
      values: { budgets: [{ amount: null, year: 2027 }] },
    },
  ];
  await page.route("**/api/assistant", (route) =>
    route.fulfill({
      json: {
        data: {
          configured: true,
          model: "test",
          conversations: [{ id: "costs", title: "Cost assumptions" }],
        },
      },
    }),
  );
  await page.route("**/api/assistant/costs", async (route) => {
    if (route.request().method() === "PATCH") {
      const body = route.request().postDataJSON();
      expect(body.proposal.operations[0].values).toMatchObject({
        annualLicenseCost: 1200,
        maintenanceHoursPerMonth: 6.25,
      });
      if (revision === 2)
        expect(body.proposal.operations[1].values.budgets[0].amount).toBe(
          "1200.50",
        );
      operations = body.proposal.operations;
      revision++;
    }
    await route.fulfill({
      json: {
        data: {
          id: "costs",
          title: "Cost assumptions",
          messages: [],
          runs: [],
          references: [],
          receipts: [],
          revision,
          proposal: { version: revision, operations },
          evaluation: null,
        },
      },
    });
  });
  await page.goto("/assistant?conversation=costs");
  await page
    .getByRole("button", { name: "Edit Detection tool", exact: true })
    .click();
  await page
    .getByRole("spinbutton", { name: "Annual license cost" })
    .fill("1200");
  await page
    .getByRole("spinbutton", { name: "Maintenance hours per month" })
    .fill("6.25");
  await page.getByRole("button", { name: "Save draft edits" }).click();
  await expect(page.getByText("Version 2", { exact: true })).toBeVisible();
  await page
    .getByRole("button", { name: "Edit Scenario decisions", exact: true })
    .click();
  await page
    .getByRole("textbox", { name: "Amount", exact: true })
    .fill("1200.50");
  await page.getByRole("button", { name: "Save draft edits" }).click();
  await expect(page.getByText("Version 3", { exact: true })).toBeVisible();
});

test("compares calculated alternatives and adds reference notes", async ({
  page,
}) => {
  const scenarios = [
    {
      title: "Current staffing",
      cost: "450000.00",
      additionalFte: 0.6,
      positions: 0,
    },
    {
      title: "Additional position",
      cost: "615000.00",
      additionalFte: 0.1,
      positions: 1,
    },
  ];
  await page.route("**/api/assistant", (route) =>
    route.fulfill({
      json: {
        data: {
          configured: true,
          model: "test",
          conversations: [{ id: "alternatives", title: "Compare plans" }],
        },
      },
    }),
  );
  await page.route("**/api/assistant/alternatives", (route) =>
    route.fulfill({
      json: {
        data: {
          id: "alternatives",
          title: "Compare plans",
          messages: [],
          references: [],
          receipts: [],
          proposal: null,
          revision: 0,
          runs: [
            {
              id: "run",
              status: "completed",
              checkpoints: [
                {
                  kind: "model-step",
                  payload: {
                    retrievedPages: ["Reviewed improvements 1–4 of 10"],
                  },
                },
                {
                  kind: "coverage",
                  payload: {
                    kind: "initiative",
                    reviewed: 4,
                    total: 10,
                    complete: false,
                  },
                },
              ],
            },
          ],
          evaluation: {
            version: 0,
            comparison: scenarios.map((scenario) => ({
              title: scenario.title,
              knownCumulativeCost: scenario.cost,
              currency: "USD",
              proposedPositions: scenario.positions,
              peakAdditionalFte: scenario.additionalFte,
            })),
            scenarios: scenarios.map((scenario) => ({
              title: scenario.title,
              knownCumulativeCost: scenario.cost,
              fiscalStartMonth: 10,
              currency: "USD",
              annual: [
                {
                  year: 2027,
                  knownCost: "100000.00",
                  coverage: { notRequested: null },
                  staffingNeed: { fte: scenario.additionalFte },
                },
              ],
            })),
          },
        },
      },
    }),
  );
  await page.route("**/api/assistant/knowledge", (route) => {
    if (route.request().method() === "GET")
      return route.fulfill({
        json: { data: { references: [], maxUploadBytes: 4 * 1024 * 1024 } },
      });
    expect(route.request().postDataJSON()).toEqual({
      kind: "note",
      title: "Operating constraints",
      content: "The first year retains current staffing.",
    });
    return route.fulfill({
      json: {
        data: {
          id: "note-1",
          title: "Operating constraints",
          kind: "note",
          status: "ready",
        },
      },
    });
  });
  await page.goto("/assistant?conversation=alternatives");
  await page.getByRole("button", { name: "Results" }).click();
  const comparison = page.getByRole("table", {
    name: "Scenario comparison over each recorded planning period",
  });
  await expect(
    comparison.getByRole("row", { name: /Current staffing.*450,000.*0.6/ }),
  ).toBeVisible();
  await expect(
    comparison.getByRole("row", { name: /Additional position.*615,000.*0.1/ }),
  ).toBeVisible();
  await expect(
    page.getByText("Initiative · Partial retrieval · 4 retrieved of 10"),
  ).toBeVisible();
  await page.getByText("Retrieved pages (1)", { exact: true }).click();
  await expect(page.getByText("Reviewed improvements 1–4 of 10")).toBeVisible();
  await page.getByRole("button", { name: "Knowledge" }).click();
  await expect(
    page.getByRole("link", { name: "Edit in Settings" }),
  ).toHaveAttribute("href", "/settings?tab=general#organization-profile");
  await page.getByRole("button", { name: "Add note" }).click();
  await page
    .getByRole("textbox", { name: "Title" })
    .fill("Operating constraints");
  await page
    .getByRole("textbox", { name: "Note", exact: true })
    .fill("The first year retains current staffing.");
  await page.getByRole("button", { name: "Save reference" }).click();
  await expect(page.getByText("Reference saved")).toBeVisible();
  await expect(page.getByText("Operating constraints")).toBeVisible();
  await page.getByRole("button", { name: "Upload reference" }).click();
  await expect(
    page.getByText("(PDF, DOCX or text; up to 4 MiB)"),
  ).toBeVisible();
});
