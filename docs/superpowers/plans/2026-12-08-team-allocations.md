# Team allocations implementation plan

**Goal:** Deliver the approved native allocation extension and cleaned planning records in both environments.
**Spec:** ../specs/2026-12-08-team-allocations-design.md
**Architecture:** Add fields to existing models; one monthly-demand adapter supplies existing calculations. Preserve scalar fallback and existing scope. Native transactional services own writes.
**Constraints:** No new dependencies, teams, pillars or external-resource support; no provenance in application records; exact source IDs and values; additive migration only.
**Review focus:** explicit zero overrides; mixed legacy/new records; completed and blocked operating demand; stale/duplicate import; scoped collaborator demand must remain visible without inventing capacity.

- [ ] Allocation/schema tests RED, additive migration/contracts/native persistence and editor GREEN.
- [ ] Monthly multi-team scheduling tests RED, shared operation adapter and all calculation consumers GREEN.
- [ ] Objective fields save/load/editor/exports and relational preservation.
- [ ] Validate cleaned workbook and build exact native import plan with team reconciliation.
- [ ] Full verify, isolated migration/restore/import/repeat/rollback tests and desktop routes/navigation; independent final review.
- [ ] Back up both databases, apply/verify Development first, then Production; deploy verified code and reconcile live APIs and unrelated rows.
- [ ] Record completion and remaining limitations in current handoff/status.
