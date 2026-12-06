# Workforce hierarchy implementation plan

**Goal:** Support Department → Pillar → Team and direct leadership positions so planners can decide where accountability, staffing and capacity sit without placeholder teams.

**Approved design:** Aaron approved extending Workforce, then specified departments contain pillars, pillars contain teams, and leaders sit directly at their department or pillar level. Position reporting remains independently editable. Department membership on a position means direct membership; pillar/team positions inherit their department through the pillar. Existing enterprise positions remain valid. The owner named the initial department Information Technology; the migration places existing pillars beneath it without guessing leaders. Pillars may subsequently be unassigned or moved. Financial department configuration is independent.

**Architecture:** Add WorkforceDepartment, optional pillar department/leader references and optional direct position department membership. Reuse Workforce APIs, audit/revision handling, position reporting, compensation and capacity calculations. Add an Organization view alongside the existing views. Preserve existing records through an additive migration and include hierarchy in captures and relational exchange.

**Constraints:** No new dependencies; no authentication changes; desktop >=1280 px; no live fixtures, commit or Production deployment. Back up and migrate configured Development only after verification. Preserve unrelated edits and workbooks. Work in the current feature checkout to retain existing local changes; no separate worktree required for this bounded change.

## Tasks

- [x] 1. Domain and persistence: tests first for direct placement, leader eligibility and unique rollups; extend Prisma with an additive migration; extend Workforce schemas/load/save/delete with revision/audit protection and placement validation. Existing team-leader associations are preserved; new leaders at department/pillar level must be directly assigned there.
- [x] 2. UI: Organization tree with department creation/editing, pillar placement/leadership, direct position creation and existing team links. Position editor and register show department placement. Reuse existing components and shared calculations; retain existing teams/capacity flows.
- [x] 3. Integration: include new hierarchy in relational exports/restores; check historical capture compatibility, deletion protection, settings team leadership and position projections. Add desktop coverage for CIO → pillar leader → team leader, persistence, invalid placements and no duplicate totals.
- [x] 4. Verify: targeted units, credential-free npm run verify, isolated desktop route/navigation regression and visual inspection. Record migration readiness and any preexisting failures separately from live deployment. Update CONTINUATION, PROJECT_STATUS, ARCHITECTURE and DECISION_LOG.

## Review focus

- Initial Information Technology contains the existing pillars per owner steering; no position or leader is fabricated.
- A leader changing placement must not silently leave an invalid department/pillar leader reference.
- Department rollups include direct positions plus descendant positions exactly once.
- Department/pillar leadership must not create team capacity or duplicate financial costs.
- Relational import ordering must handle leader-to-position references in both creates and updates.

## Progress

Planning complete; implementation authorized by Aaron's “Ok do that.” No additional approval gate for reversible local implementation.

Implementation and review: direct placement, leadership, grouping context and unique currency/capacity totals implemented. Reviewer found department group collision and mixed currency totals; both covered by regression tests and corrected. Newly valid team leads also cannot move/be eliminated until reassigned; unchanged historical cross-team lead links remain valid. Initial full-hierarchy restore exposed seed revision conflicts; deterministic initial timestamps corrected it, then exact restore passed (63 tables, 8340 rows). Final credential-free verify passed all six stages; full desktop suite passed (49 passed, 6 authentication-suspended skips).

Development delivery: migration applied after verified private full backup; original rows preserved across 70 tables. Read-only UI/API smoke at 1280 passed with Information Technology and three pillars, no page errors or overflow. No Production migration/deployment, commit or push.
