# Planning simplification implementation plan

> **For agentic workers:** Use superpowers:executing-plans inline. Keep changes uncommitted until the owner requests otherwise.

**Goal:** Use Domains and Initiatives consistently and derive all Domain/Objective execution relationships exclusively through Initiatives.

**Architecture:** Preserve schema, stored history and native calculations. Extend existing context delivery derivations and remove retired relationships from active write contracts, reads and user controls. Start at fetched origin/main 16eb17dc2a53d2448f9bcca2362af5e6e024310d.

**Tech stack:** Existing Next.js, React, Prisma, Zod, npm and Playwright.

**Spec:** ../specs/2026-12-08-planning-simplification-design.md, approved with removal of all direct Team/Role/Position associations and latest-origin/main requirement.

## Global constraints

- Preserve organizational and BAU relationships, existing edits, captures, native IDs and schema.
- No added features, dependencies, live writes, commit, push or deployment.
- Preserve current origin/main behavior, including its retirement of automated maturity projections; do not reactivate retired functionality.
- Desktop >=1280 px, keyboard access and labelled controls.

## Review focus

- Stale direct Domain/Objective owners and links cannot affect current planning or AI proposals.
- Shared Initiatives/resources count once within summaries; detailed effort replaces summary hours.
- Unknown estimates and partial schedules remain incomplete; scenario timing uses native results.
- Team membership groups Position labor without creating another allocation; BAU is unchanged.
- Recent Roadmap and Capacity plan changes and historical/exchange compatibility remain intact.

## Tasks

- [x] 1. Domain/Objective derivations and write boundaries. Files: domain/context.ts, validation.ts, server/context.ts, server/capabilities.ts, domain/assistant-evaluation.ts, server/assistant-context.ts. Add regression cases in tests/unit/planning-relationships.test.ts; watch failures, implement minimal derivations/rejection, rerun focused cases.
- [x] 2. Remove retired association controls/defaults and show Initiative-derived resources and dates in existing views. Files: components/context, components/capabilities, components/workforce/workforce-workspace.tsx, server/workforce.ts, planning/team-effort-editor.tsx, domain/labor.ts. Test resource grouping and preserved labor/BAU totals. Keep stored historical fields intact.
- [x] 3. User-facing terminology and assistant rules. Change display strings/text in src and matching visible-text test assertions without renaming internal IDs/routes, imported symbols or stored values. Verify navigation/export labels, assistant schema rejection and proposals; preserve historical audit data.
- [x] 4. Verify and review. Run focused tests, npm run verify and isolated desktop regression; inspect screenshots and navigation. One fresh whole-change review after implementation. Resolve material findings and document actual results in CONTINUATION, PROJECT_STATUS, ARCHITECTURE and DECISION_LOG.

## Execution record

- Source check: git fetch origin main succeeded; local main cb53b71 was stale. New attached codex/planning-simplification worktree starts at origin/main 16eb17d, including the latest Capacity plan and Roadmap presentation work.
- Approved clarification: all direct Team, Role and Position associations with Domains/Objectives are retired from active functionality; unrelated organization and BAU remain.
- Source reconciliation: preserve the newer base's retired automated maturity functionality, rather than restoring it from the older proposal's assumptions.

- Completed verification: final credential-free npm run verify passed all six checks (361 units); 65 applicable desktop cases passed across broad and focused isolated runs, with six standing auth skips. Final seven-case navigation/Domain/Objective/AI smoke passed. Four fresh-review findings and the retained-draft control gap were covered with regressions and resolved. Desktop screenshots inspected. No unresolved findings or deferred changes.
- Source recheck: final fetch still reports origin/main and worktree base 16eb17dc2a53d2448f9bcca2362af5e6e024310d. No package/schema/auth/live-data changes, commit, push or deployment. Keep this attached worktree and branch for owner review.
