# Pillar labor implementation plan

**Goal:** Assign improvement labor to a pillar and its directly assigned leader without creating a team, so staffing and delivery forecasts include leadership work.

**Design:** Labor lines choose exactly one team or pillar. Pillar position choices include only non-eliminated positions sitting directly at that pillar; whole-pillar-level estimates use that same direct pool. Existing team lines are preserved. Internal capacity adapters use a prefixed pillar resource key to reuse forecasting calculations without creating organizational teams or duplicating descendant team capacity. Scenario scheduling continues to allocate against unique position IDs. Detailed labor replaces summary hours as before.

**Constraints:** Preserve unrelated edits, financial rounding, history, authentication suspension and native infrastructure. Add a new migration; do not rewrite applied migrations. No fixtures in active databases. Current request authorizes implementation; no additional approval needed for local edits. No commit/push unless requested.

- [x] Domain/persistence: failing tests for pillar selection, exclusive scope, direct-position eligibility, duplicate lines and forecast/scenario allocation. Make teamId nullable and add pillarId with FK/check. Extend shared schemas, load/save and restore validation.
- [x] UI/integration: shared labor editor adds Pillar mode, direct position picker and readable labels. Carry pillar IDs through capabilities/Roadmap editors, spreadsheet exchange and reports. Reuse current capacity buckets with direct pillar pools.
- [x] Verify: targeted tests, credential-free npm run verify, isolated full desktop regression and relational restore with pillar labor; inspect 1280+ desktop. Review final changes, update handoff/status/architecture and apply verified additive migration to configured Development with backup/preservation checks.

## Review focus

No double-counting of direct and descendant capacity; no silent removal of existing labor; whole-unit and position lines remain distinct; captures keep frozen IDs/labels; old team workbooks still import; direct pillar labor appears in reports/forecast rather than as missing team or external effort.

Completed. Final verify: all six stages green, 206 units. Desktop: 50 passed / 6 intentional authentication skips. Full exact restore: 63 tables / 8350 rows with mixed pillar/team labor and leaders/reporting. Initial roundtrip unit fixture needed its authoritative summary hours set to the detailed total; scope-null normalization fixed false team-workbook changes. Existing desktop test exposed unstable relation ordering; explicit stable ordering corrected it. Reviewer found forecast labels and eliminated picker omissions; both corrected. Development migration backed up and preserved original rows in 71 tables; read-only 1280 Roadmap/API smoke passed. No commit, push or Production action.
