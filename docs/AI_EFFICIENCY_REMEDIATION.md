# AI utilization remediation delivery

December 7, 2026. All three authorized phases are implemented in the isolated `codex/ai-efficiency` worktree, based on `cb53b7147d19a3e8632d9a9b56bcfd3289ffbe44`. Changes are uncommitted and undeployed. Production was not accessed during remediation; no active conversations, accepted records, pending drafts, scenarios, credentials or configuration were changed. No paid model/search test ran.

The planning objective remains the same: translate supplied direction into connected native records and estimate/evaluate workforce, investment, capacity and scenario decisions. The changes reduce repeated context and processing while retaining the full strategic toolset, authoritative native calculations and human acceptance.

## Phase 1 Immediate controls

- External research is disabled unless **Allow external research for this request** is checked. Permission resets after sending and must be explicitly enabled again, including on continuation. The API accepts a strict boolean; the server removes the tool when disabled and also denies execution inside the tool registry.
- Authorized research uses the **same configured model** through Gateway Responses native web search: one provider tool call per research execution, low search context, 2,048 output tokens and a 128 KB response-body limit. Parent tool context receives at most four normalized unique URLs with 200-character titles and 1,000-character excerpts. Queries remain private-content checked. Identical queries reuse recent evidence; explicit refresh is available when current facts must be rechecked. Recent-query reuse is limited to 24 hours.
- This replaces the earlier Perplexity wrapper: independent review and installed SDK inspection proved that replacing a provider-executed tool's `inputSchema` does not transmit those limits to Gateway. Mocked HTTP tests now verify the actual native request body and bounded response parsing. `@vercel/oidc` 3.2.0, already installed transitively, is declared directly for fresh hosted authentication; no additional model or provider credential was introduced.
- Submission controls cover explicit continuations and nested research: 24 model calls, 64 native tool executions, two research executions, one million input tokens and 96,000 output tokens. In-flight allowances are reserved before nested execution and reconciled against reported usage. Unknown prior generation usage retains conservative reservations. Legacy conversations begin accounting at their first new policy run rather than inheriting retroactive limits on old work. Limits preserve saved work and require another explicit submission to authorize further expenditure.
- Draft retrieval supports kind/ID/query filters and compact summaries. Preparation acknowledges the version, count and validation outcome instead of echoing full scenario calculations. Run details show combined main/research usage, cache reads/writes, submission input totals, known charges and explicit incomplete evidence; existing main/research detail remains available.

Validation: focused policy/usage tests and synthetic actual-server tool tests passed. Desktop requests prove research starts off, explicit permission reaches the request, permission resets, and server-owned policy metadata cannot leak into the next editable scope. No live Gateway request was used for validation.

## Phase 2 Context management

- Startup context contains the current initiating task, first user context, quoted durable guidance and compact pending-operation/work references. Historical tool arguments, drafts, native records, research snippets and calculations are not automatically replayed.
- Existing messages, checkpoints, proposal versions and source evidence remain stored. `conversation_history` retrieves earlier user/assistant text; `remember_guidance` retains exact verified user-message quotes for enduring preferences and constraints. Newer user instructions govern conflicts. Oversized pinned guidance stops explicitly instead of silently dropping restrictions.
- Context limits are reapplied before **every model step**, normally 32,000 characters for supplied record work and 48,000 for strategy, with sufficient room for exact pinned instructions and a retrieval page. Complete tool call/result pairs remain valid; large batches are split into pairs before selection. Compaction discloses archived results. Newly retrieved reference text and its pagination cursors are preserved.
- Native reads return compact projections with explicit field selection and a 12,000-character page budget. `record_detail` provides exact JSON character windows for long fields, relationships, labor evidence or pending operations. Calculation details expose exact character/row cursors, including annual, staffing, workforce composition, requirements, funding notices and the full scenario. All detailed modeling remains accessible without retransmitting it on ordinary edits.

Validation: production-shaped fixtures test payload exclusion, durable instruction retention, pending-operation access, valid tool pairs, exact reference cursors, selected-field fidelity and oversized calculation paging. They contain synthetic text and measured sizes, not copied Production records.

## Phase 3 Execution efficiency

- Supplied create/update tasks receive a compact execution policy: low reasoning, up to eight steps and 8,000 output tokens per call. Ambiguous requests, strategy development, scenario comparison and workforce/capacity modeling retain the full strategic policy with high reasoning, twelve steps and 16,000 output tokens. The configured model is unchanged. Explicit research and native calculation tools remain available when needed.
- Draft preparation uses native graph/input validation without automatically calculating every scenario. Upsert merges only supplied fields into an existing pending operation, preserves its other values/identity/dependencies and leaves unrelated operations intact. Intentional full-graph replacement remains explicit.
- Explicit evaluation is reused only when snapshot identity, proposal identity, version and the entire operation set match. Draft changes invalidate the evaluation. Detail paging reuses valid results; filtered summaries do not overwrite full reviewed evidence or trigger a second filtered calculation.
- The native preview and acceptance services are unchanged. Exact selected-set review, current locked inputs, revision checks, atomic acceptance, idempotency, rollback, audit events, Decimal rounding and unique resource counting remain authoritative.

Validation: actual server tools with in-memory services create nine verbatim objectives, preserve their exact outcomes through a later title-only patch, retain unrelated operations and identities, skip automatic scenario calculation, reuse/invalidate evaluation correctly and retain complete three-year scenario/workforce detail. Separate isolated PostgreSQL tests passed native tool coverage, all ten operation types, continuation, stale workspace/assessment checks, selective/repeated acceptance, rollback, financial parity and concurrent acceptance races.

## Measured offline improvements

| Representative payload                    | Investigation baseline |                            New offline result |                                 Reduction |
| ----------------------------------------- | ---------------------: | --------------------------------------------: | ----------------------------------------: |
| Startup history with prior drafts/records |     277,098 characters |                              9,666 characters |                                     96.5% |
| 45 capability records                     |     186,942 characters |                             32,381 characters |                                     82.7% |
| Research sources returned to the parent   |    64 observed sources | At most 4 sources; 4,289 benchmark characters | 93.8% fewer sources against that baseline |

The benchmark reuses the measured request shapes and counts from the investigation, including the 73,972-input/145-output step and the nine-objective 321,966-input-token update. It does **not** claim those old token counts have been reproduced or reduced by a measured percentage in a live provider run. Tokenization, cache writes, provider search behavior, output length and model tool choices affect actual charges. Character reductions cannot be added together or directly converted into cost savings.

Expected savings are substantial for supplied record edits because they avoid both raw history replay and routine scenario analysis. Complex strategic requests still incur the work needed for estimates, complete record review and native optimization. Actual paid-token, dollar, latency and planning-quality improvements remain unmeasured until a separately authorized, small live evaluation.

## Regression results

- Baseline: 310 unit tests passed before implementation. The final unit suite contains 324 passing tests, including offline actual-server/native search-request coverage.
- Independent review identified ineffective provider-tool schema limits, missing nested-call reservations and premature reference-page removal. Each received an explicit failing-then-passing regression and a correction. A later exact-field patch test additionally caught and corrected pending-field replacement.
- Desktop: all 61 executed cases passed across full/focused runs; six authentication-suspended cases remain skipped. The broad run initially had two fixture-interference failures after native tests left scenarios/positions in its database. Both passed against a newly initialized local database. No unrelated application change or assertion removal was used to resolve them.
- Affected Assistant flows cover explicit start/stop/continue, persisted drafts, selected acceptance, numeric fields, calculated alternatives, references, research opt-in/reset and policy scope. Navigation, desktop route smoke, scenario, Roadmap, staffing, funding, maturity, export/restore and other native flows were exercised by the broader suite. Browser plugin was unavailable; the repository's Playwright desktop workflow was used on loopback with a disposable PostgreSQL 17 instance.
- Credential-free `npm run verify` passes lint, typecheck, schema validation, units and production build. The overall command remains nonzero because repository-wide formatting flags existing untouched files, including checkout line-ending differences. Changed files are formatted and checked separately. No repository-wide reformat was performed.

Final receipts: [verification timings](../outputs/stabilization/verification-1796697205859/timings.json), [unit results](../outputs/stabilization/verification-1796697205859/test.log) and [desktop research control](../outputs/ai-efficiency/research-control.png). The final eight Assistant desktop cases passed again against the final build. The subsequent formatting check found 465 warnings, all outside the 28 changed/new files; every changed file passed its explicit Prettier check. Secret/environment review found no environment files or embedded credentials. Original checkout edits and workbooks remain untouched.

## Remaining risks and release boundary

The native Gateway Responses/OIDC/search path is covered with mocked wire requests, not a paid production invocation. Confirm its hosted behavior, native search limit enforcement, source quality and billing metadata in an authorized preview before a Production rollout. Provider-reported search input is not an application-measured exact token budget; the native call limit, low search context, parent response caps and shared submission counters provide the controls.

Task classification is conservative and defaults to strategic reasoning. A representative live review should verify that low reasoning still produces defensible work packages for supplied initiatives. Full reference/calculation detail is intentionally retrieved on demand; very broad reviews may require explicit continuation or another authorized submission. Missing usage/cost remains incomplete, and an aborted generation may have incurred charges without a completed checkpoint.

The runtime still loads the native server snapshot and conversation evidence; this work primarily reduces what is transmitted to the model and redundant scenario calculations. Database/snapshot time, billing metadata lookups and model latency should be timed separately before further server-side retrieval changes.

No migration, source-data rewrite, auth restoration or hosting change is required. Do not deploy, merge, push or commit without Aaron's separate authorization. Keep the worktree and original user artifacts intact. Operational instructions are in [AI_ASSISTANT](AI_ASSISTANT.md); implementation boundaries are in [ARCHITECTURE](ARCHITECTURE.md), with the rationale in [DECISION_LOG](DECISION_LOG.md).

## Subsequent release authorization

Aaron explicitly authorized committing, pushing, merging into main and deploying Production after this implementation report. That authorization supersedes the implementation-only release boundary above. The release preflight verified a read-only full snapshot of 79 tables / 14,705 rows, zero pending migrations and no active Assistant runs. Final commit, deployment and preservation results are recorded in the release receipt under ignored outputs/ai-release and the final delivery response.

Release smoke check (2026-12-07): one public-documentation native Gateway search using fresh project-scoped OIDC passed without application/database writes. Actual model openai/gpt-6.2-sol, provider OpenAI, one billed search, four sources, 8,666 input / 96 output tokens, 4.411 seconds and $0.030574. The response body carried its Gateway generation ID; a failing-then-passing regression added that identity fallback so research billing remains attributable. CLI access-token rejection occurred before generation; no repeated AI loop was run. Source/body/charge evidence is retained under ignored outputs/ai-release.
