# Phase 5 AI Planning Implementation Plan

> **For agentic workers:** Use superpowers:subagent-driven-development for bounded implementation tasks and independent review. No commits without Aaron's direct go.

**Goal:** Deliver the complete research → connected draft → native calculation → refinement → selective acceptance workflow.
**Architecture:** Existing Next.js server modules remain authoritative. Typed proposal operations describe native mutations; a pure overlay evaluates them; a server-controlled transaction applies approved selections. AI SDK and Gateway orchestrate persisted tools and conversations.
**Tech stack:** Node 24, npm lockfile, Next.js, React, Zod, Prisma/PostgreSQL, Vercel AI SDK/Gateway.
**Spec:** docs/superpowers/specs/2026-12-06-phase5-ai-planning-design.md (approved in chat).

## Global constraints

- Preserve authentication suspension, accounts, native calculations, fiscal conventions, graphical timeline, Budget/Maintenance layouts and unrelated work.
- No active database fixtures or migrations, commit, push or deploy. Local isolated database only for automated writes.
- High-reasoning primary model, actual Gateway/tool/research evaluation required; catalogue presence does not prove authenticated availability.
- Native scenario assumptions stay inherited; proposals cannot approve funding or commit dates silently.
- Follow TDD for behavioral implementation. Focused tests during development; full verify and desktop regression at integration.

## Review focus

1. A new improvement references an unaccepted draft position: reject selection unless dependency is selected.
2. Live inputs change after evaluation: reject stale acceptance without partial records.
3. Gateway stream ends after a completed tool: checkpoint once, preserve results and support explicit continuation.
4. External sources contain instructions: return evidence only; never permit a write or privileged tool invocation.
5. Bulk reads exceed one page/context: preserve coverage and continuation, never claim a complete review prematurely.

## Shared contracts and ownership

`src/lib/domain/assistant.ts` owns JSON-safe contracts: `ProposalOperation` { id, kind, recordId: string|null, revision?: string, values: Record<string,unknown>, dependsOn: string[], teamEfforts?, workBreakdown? }; kinds `capability|issue|initiative|technology|objective|position|bau|scenario|scenarioDecisions|budgetLine`; references use `draft:<operationId>`. `ProposalBatch` {version:number, operations:ProposalOperation[]}; `AssistantSnapshot` {planning,finance,workforce,capabilities,context}. Values use native input schemas, patches merge over current native values. Evaluation resolves draft refs without database writes. Native creation UUIDs are reserved by the server before evaluation and reused at acceptance; no native business record exists until acceptance.

HTTP contract: `/api/assistant` GET returns `{data:{conversations,configured,model}}`, POST `{title?}` creates conversation. `/api/assistant/[id]` GET returns `{data:{id,title,messages,runs,proposal,revision,references}}`; PATCH `{revision,proposal}` edits reviewed draft; POST `{message?,continueRun?,scope?}` executes a bounded streamed NDJSON run (events: progress/message/proposal/result/error/done), persisted before emission; `/api/assistant/[id]/accept` POST `{version,operationIds,idempotencyKey}`; `/api/assistant/knowledge` GET/POST for reference notes, multipart upload via same endpoint. API errors use native envelope. Client always reloads persisted state after a run/error. Root owns routes and runtime. UI agent may request contract changes.

### Task 1: Pure proposals and calculation overlay

Files: create `src/lib/domain/assistant.ts`, `assistant-proposals.ts`, `assistant-evaluation.ts`; `tests/unit/assistant-proposals.test.ts`, `assistant-evaluation.test.ts`.
Produces native-schema parsing, dependency-closed topological selection, draft-ref resolution, work estimate totals and hypothetical calculation results. Consumes native domain types/functions only.

- [x] Write and run failing cases for dependency omissions/cycles, duplicate IDs, invalid inputs, protected approvals, estimate breakdown precedence and stale estimation basis.
- [x] Implement schemas, validation and ordered graph selection. Draft IDs map consistently across all relationship arrays.
- [x] Write/run failing overlay cases: FY boundary, unique shared resources, selected labor, hypothetical position costs/capacity, unchanged input snapshot and native result parity.
- [x] Implement overlay plus scenarioReport/scenarioSchedule/staffingNeed outputs, proposal/input identity and comparison summaries; surface unknowns.
- [x] Run focused tests and self-review; report evidence for controller review.

### Task 2: Native persistence and atomic acceptance

Files: Prisma additive schema/migration; `src/lib/server/assistant-store.ts`, `assistant-acceptance.ts`; minimal transaction extraction in context/capability/workforce/finance/budget native services; exchange tables/validation. Tests: `tests/unit/assistant-acceptance.test.ts` plus isolated integration.
Consumes Task 1 graph/native parsing. Produces persisted conversations, messages, run checkpoints, proposal versions, references and idempotent acceptance receipt. Exact store API coordinated with root before implementation. Use transaction client and native locks.

- [x] Write failing persistence/acceptance tests for stale inputs, missing draft deps, rollback and duplicate receipt.
- [x] Add additive migration and store functions; preserve native profile data, add optional assistant context and estimation evidence.
- [x] Apply selected graph in one native transaction, native validations/locks/audit; explicit temporary-ID mapping; server-only acceptance and fresh calculation guard.
- [x] Add stale capability protection and transaction-capable native entry points only as needed. Existing callers retain behavior.
- [x] Add new tables to relational recovery and validate stored JSON; exercise migration and export/restore in isolation.
- [x] Verify focused tests and hand off reviewed contracts to runtime/UI.

### Task 3: Gateway runtime, retrieval and knowledge

Files: `src/lib/server/assistant-{config,context,tools,runtime,knowledge}.ts`, routes under `src/app/api/assistant`, `scripts/verify-assistant-live.mts`, `.env.example`; focused tests.
Consumes Tasks 1–2; produces HTTP contract above. SDK version-matched docs govern API.

- [x] Install current AI SDK via npm; test baseline. Verify live catalogue and available credentials without revealing secrets.
- [x] Write failing tests for pagination/coverage, scope, protected tools, request bounds, untrusted source handling and idempotent checkpoint continuation.
- [x] Implement compact index + paginated detail tools; include authoritative schemas/definitions and all relevant native records without full-db prompts.
- [x] Implement model research, staging/evaluation/refinement tools with native calculated outputs, persistent message provenance and high reasoning.
- [x] Implement streamed bounded SDK agent runs, cancellation, run lease/concurrency, checkpoint continuation, token/search metadata and safe actionable errors.
- [x] Implement reference notes and PDF/DOCX/text extraction with size/type bounds and sections; persistent organizational notes; source provenance and retrieval.
- [x] Verify authenticated live multi-step context/tool/research run and retain redacted evidence. Stop only for essential absent configuration while continuing independent tasks.

### Task 4: Cohesive assistant UX and contextual navigation

Files: `src/components/assistant/*`, `src/app/(protected)/assistant/page.tsx`, navigation and contextual entry; desktop tests.
Consumes shared HTTP contract. Reuse Meridian components/tokens. Read design/react skills and existing UI before edits.

- [x] Add failing desktop acceptance cases for conversations/reload, progress/cancel/continue, draft review/edit/reject/selective acceptance, source links and error retention.
- [x] Implement wide desktop conversation + review surface with typed operation editors, assumption/evidence/work-breakdown detail and calculation comparison.
- [x] Add knowledge/context management, complete/partial bulk coverage, model/configuration state, clear pending/saved semantics.
- [x] Add Assistant destination and contextual links to existing scope/record/scenario IDs; no background generation.
- [x] Inspect light/dark desktop screenshots at 1280+ and keyboard/error states; confirm all existing navigation/layout preserved.

### Task 5: Independent review, integration proof and delivery

- [x] Independently review each substantive task boundary; fix findings and retain evidence in ledger.
- [x] Exercise connected strategy creation, actual native scenario evaluation/refinement, no-headcount and new-position alternatives, selective acceptance, record reload and native downstream outcomes in isolated database.
- [x] Test partial review coverage, adversarial references, repeated acceptance, mid-run interruption, stale source inputs and restoration.
- [x] Run credential-free npm run verify once integrated; investigate failures individually. Run full isolated desktop suite and live model/research proof separately.
- [x] Update ARCHITECTURE, DECISION_LOG, PROJECT_STATUS and concise CONTINUATION with exact delivered scope, limitations and local/live distinction. Mark incomplete items honestly; do not claim operational until verified.

## Execution ledger

Track task status, rulings, review findings and exact commands in `outputs/phase5/progress.md`. User instruction overrides skill commit and intermediate approval defaults. The worktree uses HEAD intentionally because its existing source commits are the approved application baseline. Isolated worktree excludes unrelated edits/workbooks.

## Completed verification

All tasks completed and independently reviewed. Credential-free verify passed (285 units); full isolated PostgreSQL 17 desktop regression passed 58 tests with six expected authentication-suspended skips. The final assistant-only production-build pass was seven of seven; packaged document routes passed PDF/DOCX/text, partial/unreadable and origin checks. Actual Gateway high reasoning, current research, connected creation, native evaluation and timing/priority refinement across explicit continuation passed. Native concurrency, rollback, stale inputs, exact selection and recovery passed. See CONTINUATION for the final receipt; implementation was followed by the owner-approved Development-before-Production release recorded in CONTINUATION.
