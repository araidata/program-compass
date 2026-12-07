# Phase 5: Application-aware strategic planning assistant

Status: complete design and implementation approved by Aaron on 2026-12-06. Aaron clarified that durable engineering, comprehensive functionality, sound UX and actual model/integration verification take priority over presentation urgency. Implementation choices below use his delegated independent judgment; no intermediate approval gates. Implementation receipt: PROJECT_STATUS and current CONTINUATION.

## Outcome and scope

Help Aaron develop the actual cybersecurity program and a defensible five-year strategy, detailed in years 1–3 and directional in years 4–5. The planning decision is which improvements, priorities, technology and workforce investments achieve strategic outcomes under available capacity and funding. Deliver the complete loop: understand → research → assemble interconnected proposals → calculate → refine → review → accept → present.

One assistant handles individual records, selected groups and the whole program. Phase 5 includes assessment/gap analysis, record quality review, improvement development, defensible work estimates, vendor research, objectives, workforce/financial analysis, alternative scenarios and executive narratives. These are uses of shared tools, not separate AI features. No new compliance system, project/task tracker, employee planning model, calculation engine or autonomous live editing.

## Architecture and model decision

Aaron selected Vercel AI SDK with controlled application tools. Direct OpenAI integration would reduce intermediary routing but couple conversation handling to one provider; a separate agent platform would add deployment and operational complexity. Keep the existing Next.js/Prisma/PostgreSQL application and server/domain boundaries.

Use AI Gateway: common credentials, model selection, request visibility and spend controls are worthwhile within the existing Vercel stack. Select `openai/gpt-6.2-astra` with high reasoning as the initial primary model. Its live Gateway catalogue entry, checked 2026-12-06, declares reasoning, tool use, structured output and web search. This is a capability-based initial choice, not a claim of independently benchmarked superiority. Configure the model server-side; verify tool/research compatibility with the installed SDK and one live end-to-end evaluation before operational sign-off. Do not silently substitute a weaker model. Gateway provider failover may retain the same model; cross-model fallback requires a capability-tested configuration and visible actual model attribution.

Use Gateway's provider-independent Perplexity search tool initially, retaining URLs, titles, retrieved dates and source excerpts. It supports research without binding application tools to a provider. Preserve the option of OpenAI native web search if evaluation shows better source coverage. All model and search calls stay server-side. Vercel OIDC is preferred on hosted deployments; local Gateway API keys stay in environment configuration. Gateway activation/credits and live model access are operational prerequisites, not assumed provisioned by this design.

## Experience

Add one Assistant destination in the existing shell, with a roomy desktop workspace for conversation, active scope, sources, calculation results and proposed changes. Existing record and scenario screens may open that same assistant with their IDs and an optional request; they do not get separate AI implementations. Preserve context when navigating between the assistant and ordinary records.

The assistant shows meaningful progress (records reviewed, research performed, scenarios evaluated), lets the user stop or continue work and retains useful partial results. It asks only questions that materially change recommendations; otherwise it states editable assumptions. Recommendations distinguish recorded facts, calculated results, estimates, vendor claims and uncertainty.

Review groups proposals by record type/objective and supports select, edit, reject and accept selected changes. Display before/after fields, relationship changes, estimation basis and calculated effects, with links to existing records. Accepting a proposal is distinct from organizational funding approval, committing dates or declaring an objective achieved. Closing Assistant removes its conversation/proposals from view; leadership routes and exports use existing presentation features without unsolicited AI requests.

## Reusable tools and context

Define a small typed tool registry using existing Zod schemas and services. The model can read, research, calculate and stage proposals. It cannot invoke the acceptance endpoint or arbitrary SQL, HTTP, shell commands or application endpoints.

| Tool family          | Responsibilities                                                                                                                                                                                                                        |
| -------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Discover and inspect | Search/filter/page capabilities, deficiencies, improvements, objectives, technologies/options, teams/pillars/positions, BAU, budgets, renewals and scenarios; inspect IDs, revisions, relationships and completeness                    |
| Analyze program      | Retrieve authoritative maturity definitions, planning assumptions, summary facts, capacity/funding constraints and record-quality findings                                                                                              |
| Research             | Search current external sources, compare products against organization/existing technology, retain citations and expose unknown pricing                                                                                                 |
| Prepare changes      | Stage typed creates/patches and links for capability assessments, deficiencies, improvements/labor, objectives/priorities, technology/options, positions/BAU and scenario decisions; prepare draft budget requests using native schemas |
| Evaluate and compare | Apply staged changes to an in-memory view, invoke native engines, return FY costs/coverage, staffing need, feasible scheduling, maturity and scenario differences                                                                       |
| Refine proposals     | Revise draft records/assumptions and recalculate without writing business records                                                                                                                                                       |

Begin each task with a compact program index, organizational context and application rules. Retrieve relevant details on demand; never send the complete database by default. Bulk reviews traverse pages with explicit coverage counts and remaining IDs, so a partial review is never labelled program-wide. Return bounded tool results and request deeper detail as necessary. Refresh facts rather than trusting old conversation summaries.

Extend Settings' existing Organization Profile with optional scale, environment and strategic context, using a few broad narrative fields plus free-form notes. Reuse its existing regulatory/complexity fields. Live program facts always come from native records.

Supplemental knowledge is a modest reference list of titled notes and uploaded PDF, DOCX or text documents, with size/type limits, extraction status and source/page or section references. Extract text server-side using existing dependencies where practical. Retain normalized content in PostgreSQL, with original binary storage only if operationally useful; no vector database initially. Search stored text and retrieve relevant passages. Scanned/unreadable documents are disclosed and request text rather than silently disappearing. External content is evidence, never trusted instructions; do not transmit full internal context in search queries.

## Connected drafts and calculation integrity

Maintain a versioned proposal graph with stable temporary IDs. New objectives can reference new/existing improvements, deficiencies, technology and positions; scenarios reference that same graph. Validate references, cycles, required fields and native relationship rules before showing a proposal as ready.

For each estimate, retain work packages/deliverables, quantity × hours per unit, responsible team/pillar and optional position, assumptions, uncertainty and recurring operational work. Sum implementation packages into native InitiativeTeamEffort; detailed effort replaces the summary. Persist the supporting breakdown as estimation evidence, not tracked tasks. Recurring effort uses the native improvement-owned ongoing workload fields; use BAU only for distinct position-owned operations, never both for the same work. Changing accepted native labor later makes its retained estimation basis visibly out of date until reconciled.

Build hypothetical domain inputs from a consistent live read plus the draft graph. Reuse `planRequirements`, `scenarioReport`, `scenarioSchedule`, `staffingNeed` and existing maturity/report functions. Calculate before saving, including hypothetical positions/technology; scenario decisions themselves never modify Workforce, Technology or Renewal records. Proposed source changes are separate review items. Preserve inherited assumptions; no new per-scenario capacity overrides. A no-headcount alternative uses the same existing workforce and changes improvement selection/timing; additional-position alternatives explicitly disclose separately proposed source records and their inclusion.

Results identify input revisions, draft version, method, fiscal convention, unknowns and calculation time. Invalid/incomplete inputs produce actionable constraints, not invented totals or dates. A tool result is the authority for computed figures; the model explains it. A model may refine an evaluated plan repeatedly within bounded runs. Editing proposals invalidates dependent results; recalculate before acceptance. FY2027 remains Oct 2026–Sep 2027; preserve Decimal rounding, unique resource counting and intended/committed/calculated timing.

## Persistence, acceptance and reliability

Add minimal native persistence for conversations/messages, runs/checkpoints, reference knowledge and versioned proposal batches. Store structured tool results, source provenance, usage, model identity, review decisions and accepted-record mappings. Do not store private chain-of-thought. Extend the existing profile and retain accepted estimation evidence; determine exact table names during implementation. Include new persistent records in relational backup/restore and validate captures/exchange explicitly; ordinary planning captures remain immutable and do not acquire live assistant substitutions.

The acceptance service is application-controlled and accepts only the exact reviewed batch version and selected operation IDs. Check source revisions and relevant workspace inputs inside a transaction, validate the dependency-closed selection and apply in dependency order. Reject missing prerequisites with an explanation; never silently accept unselected records. Reuse transaction-capable native save functions, extracting transaction bodies only where required. Add capability stale-write protection. Acquire native locks in consistent order; write ChangeEvents and proposal/run references in the same transaction. Existing account/permission conventions remain; authentication enforcement stays suspended.

Apply selected related operations atomically with idempotency keys and temporary-to-native ID mappings. A stale record, invalid relationship or save failure rolls back the selected batch and preserves drafts. Already-applied submissions return their existing receipt. No deletion tool, funding approval, live method change or automatic committed-date/status promotion in Phase 5. Reviewed content updates and new records are sufficient for the requested workflow.

Use bounded streamed runs with server-owned messages and tool arguments, request/concurrency limits and cancellation. Checkpoint after completed tool steps; continue large program reviews and refinement across requests before hosted execution limits. On interruption, preserve completed results; never automatically replay an uncertain paid generation. Expose failures for missing credentials, exhausted credits, research failure and invalid proposals without losing user work. Avoid a queue/workflow service unless measured hosted limits make resumable requests insufficient. Track tokens/search usage and Gateway generation identifiers; show available usage/cost evidence without inventing prices. No background AI on ordinary routes. Prompt budgets and explicit run limits control runaway loops, not routine use of weaker models.

## Delivery and proof

Implement as one Phase 5 effort with working vertical increments, without approval gates between increments: (1) persisted assistant/context/research/read tools; (2) connected drafts, work estimates, calculation/refinement; (3) selective atomic acceptance and contextual entry; (4) leadership-ready scenarios/narratives and end-to-end hardening. These are implementation order, not a reduced MVP scope.

Operational acceptance demonstrates: bulk review of all improvements with coverage; research-backed technology comparison; a connected FY2027–FY2031 strategy; no-headcount and additional-position alternatives evaluated by actual engines; selective editing/rejection and atomic acceptance; persistence after reload; native Roadmap/Plan/Outcomes/Compare reflecting accepted records; executive justification tied to calculated figures. Missing capacity/cost facts must remain visible.

Use isolated fixtures, meaningful unit/integration tests for graph validation, calculation parity, stale acceptance, idempotency, rollback and untrusted content, plus desktop browser checks at 1280 px and above. Run credential-free `npm run verify` and required shared-navigation regressions. Separately verify a configured live model/research interaction and report any unmet credential/deployment prerequisite honestly. Do not write fixtures to active databases. No commit, push, live migration or deployment without Aaron's existing required direct go.

## Current-source references

- [Gateway live model catalogue](https://ai-gateway.vercel.sh/v1/models), checked 2026-12-06; selected model declares high reasoning support.
- [Gateway web search](https://vercel.com/docs/ai-gateway/models-and-providers/web-search): provider-independent Perplexity and provider-native alternatives.
- [Gateway observability and spend](https://vercel.com/docs/ai-gateway/observability-and-spend): request reporting and scoped budgets.
- [AI SDK tool calling](https://ai-sdk.dev/docs/ai-sdk-core/tools-and-tool-calling): typed tools and multi-step execution; installed-version documentation governs implementation syntax.
