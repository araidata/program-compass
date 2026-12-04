# Project status

## Position team leads and initiative accountable titles published (2026-12-04)

Aaron requested the Team lead position selector and an optional title beside Accountable person on Edit initiative. Strategic objective: workforce and responsibility alignment. Planning decision: which role leads a team and is accountable for delivering an improvement. Aaron subsequently requested push to main. Application `ba251fa4e9b91330be9f4e26b4f808f23c136dc0` is pushed to main and deployed as READY `dpl_ATHjtMhxaRVYPwNs9py3TvneVcQq`, serving https://program-compass.vercel.app. Build logs confirm both additive migrations applied successfully, configuration preserved and no synthetic data written. No manual production data edits.

Completed:

- Workforce and Settings use one position lead selector with title/status/pillar, duplicate-title disambiguation, existing eliminated-position retention, save/reload and clearing. Leadership does not reassign a position or count its capacity twice. Legacy person leads remain visible and survive unrelated edits until explicitly replaced/cleared.
- Initiative Accountable title accepts optional free text (150 characters), independently of Accountable person. Both labels appear together when supplied; a title alone counts as assigned. Roadmap details/CSV, reports/CSV/print and executive priorities retain it.
- Two additive migrations: `202612040005_team_lead_position` and `202612040006_initiative_accountable_title`. Both replayed only on an ephemeral local PGlite database. Legacy references/captures remain intact; relational restore defers cyclic team/position lead references until their targets exist.
- Affected files: Prisma schema/migrations; workforce domain/service/team UI; Settings page/team UI; planning domain/field definitions/workspace; shared report domain/presentation; exchange-core; new team-lead-select.tsx; tests/team-lead-title.spec.ts and tests/unit/accountability.test.ts; report-presentation unit assertions; architecture/decision/continuation documents. TypeScript/ESLint/Prettier exclude outputs artifacts, whose copied source/backups were entering source checks; original artifact bytes are preserved.

Checks:

- Credential-free npm lint, typecheck, format:check, db:validate and production build pass. All 99 unit tests pass. Local environment files were temporarily withheld for those commands and restored unchanged.
- Desktop browser case passes at 1280 px: legacy preservation, Filled and Vacant lead selection across Workforce/Settings, invalid FK rejection, lead deletion clearing, title-only save/reload, person-plus-title persistence, report CSV/print, and all 14 navigation routes with no page errors or horizontal page overflow. Roadmap and print-report screenshots inspected. The local runner reports the case passed but hangs after per-case completion and requires interruption; no clean whole-run exit is claimed. This is the existing socket-emulator/runner limitation, not a production database test.
- Isolated baseline relational restore passes all seven checks (60 tables). A populated exact round trip also passes for the cyclic team/position lead, retained person link and accountable title. A populated run of the broader rollback helper reached its exact equality assertion but hit the PGlite metadata limitation after the deliberately rejected hierarchy; the focused exact round trip was rerun independently and passed. Full regression suite was not rerun.
- Staged changes are empty; reviewed actual working changes/new source for secrets and excluded environment files. Existing user spreadsheets, backups, output workspaces and unrelated work are preserved.

Configuration/next task: no new environment variables. Both migrations must be applied through the existing deployment process before this source runs against Development/Production. Production publication is complete. Read-only live acceptance passed all 14 desktop routes at 1280 px, both Workforce/Settings position lead selectors (26 position choices), initiative Accountable person/title controls, with zero page errors/API writes; team and initiative screenshots inspected. No live save/mutation fixtures or Development migrations were run. Next: owner use/review; no unfinished publication task.

## Connected improvement entry, roadmap and reports repaired (2026-12-04)

Aaron requested implementation of the reviewed repair plan. Strategic objective: connect capability improvement needs to resource and investment planning. Planning decision: what work is needed, when it can be delivered and what to fund. Aaron authorized push to main after reviewing the remaining test limitations. Publication preparation: no schema migration or external database data edits; the code will use the existing Git/Vercel release process. Deployment status must be verified separately.

Completed:

- **Labor:** both Capabilities and Roadmap use TeamEffortEditor with local Add/Save/Cancel drafts, positive hours, explicit duplicate-team/role validation and the existing 100-line limit. Multiple roles per team work. Fixed the server's distinct-team-count versus line-count comparison, which had rejected repeated teams. Stable draft identities prevent refresh/reorder from redirecting edits. Roadmap's outer Save waits for an open labor draft to be added or cancelled.
- **Saves:** PlanningSaveQueue separates confirmed revisions from pending previews, replays later edits after refresh, discards superseded reads, retains failed input and pauses for explicit retry. Successful creates are never repeated after a failed GET; bulk retries retain successful subrequest results. A visible Retry unsaved changes action is in the capability header.
- **Presentation:** summary columns leave space for titles; labor, technology, costs and schedule use full-width expanded sections. Desktop keyboard controls and normal/wide drawer modes are retained.
- **Connections:** pure buildImprovementPlan/improvementTiming serve live loaders, Roadmap, capability captures and reporting. Timeline/list/forecast expose desired versus calculated versus committed timing; unforecastable work remains visible. Planning refreshes on entry/focus; capability saves invalidate the router cache. Reports/CSV/print retain all scoped improvements, scenario membership, role hours, costs and readiness. Technology reconciliation lists shared selected products once. Executive priorities stay scenario-selected and disclose excluded open demand. Funding inclusion remains explicit, with direct links.
- **Captured inputs:** historical projections use captured methods/workforce/date; absent historical capacity is disclosed. Found and fixed loadWorkforce's fiscal-method read escaping its supplied transaction, so report/cycle capture uses the snapshot client throughout.

Affected areas: capability panel/tab/save hook; shared labor and record editors; Roadmap workspace/forecast/module; report domain/presentation/executive pack; improvement/method/workforce/planning services. New domain files: improvement-plan.ts and planning-save-queue.ts. New acceptance spec: improvement-connections.spec.ts. New/extended unit coverage: planning-save-queue.test.ts and report-presentation.test.ts. Architecture, decision log and continuation updated.

Verification:

- Required credential-free lint, typecheck, Prisma validation and production build pass. 98 unit tests pass (9 added), including the pre-push partial-bulk-retry regression.
- The new connected desktop case passes against an isolated in-memory PostgreSQL-compatible PGlite database with all 29 migrations replayed. It covers five lines across two teams, several roles in one team, duplicate refusal, rapid edits, edit/removal/reopen, 155-hour persistence, simulated failed-save retry, the shared Roadmap editor and its keyboard draft cancellation, desired-only timeline, workforce/report/CSV/print reconciliation, explicit scenario inclusion (+1,200 once), and immutable captured reporting after a live target-period edit. All 14 desktop navigation destinations load without page errors or horizontal page overflow. Screenshots at 1280/1440/1920 and both drawer widths were captured; representative narrow/wide screenshots inspected.
- Broader desktop run: 7 cases pass (connected case, capability revision, planning, three navigation cases, relational restore preview/apply). Three additional cases fail for environment/fixture reasons: finance expects a team under an arbitrarily selected pillar absent from the blank local fixture; the old navigation case expects Planning workflow in an empty Overview; the old reports case requires python/pypdf unavailable in this environment. The connected case independently verifies all routes and report/CSV/browser-print behavior. The local runner required interruption after its per-case results/cleanup, so no clean full-suite exit is claimed.
- Full npm run format:check flags four pre-existing, untracked backup JSON files under outputs/backups (pre-position-status, pre-snapshot-scrub, pre-synthetic-removal and production-pre-filled). Preserve their bytes. Changed source/documentation formatting is checked separately; generated acceptance artifacts stay untracked under outputs/improvement-repair. No dependency or lockfile changes.

Issues/configuration: no new configuration required. The full existing regression suite is not green under the blank local fixture/PDF-tool constraints above; do not claim otherwise. Test-harness protocol serialization was local to outputs because the PGlite socket emulator can mix unnamed prepared statements across connections; application PostgreSQL infrastructure is unchanged. Publication review covers the staged repair source, tests and documentation for secrets; .env files, user spreadsheets, backups and generated outputs are excluded.

Next: complete the owner-authorized commit/push, then verify the release. See ARCHITECTURE for implementation decisions.

## Pushed to main; Production positions set to Filled (2026-12-04)

Aaron directed the push: `4391414` (with Position Status `3f8014f`) deployed as `dpl_5oiV78xHeHH55Jg5iWHreWiHNTSL`, READY on program-compass.vercel.app, and the build applied the Position Status migration to Production. Production mapped as designed (11 Vacant flagged for review, 6 Proposed, 7 Conditional) and had no duplicate or synthetic positions. At Aaron's direction the 11 flagged positions were then saved as Filled through the live app's own position save (one logged save each, no direct database access); the prior status and review notes are in `outputs/backups/production-pre-filled-2026-12-04.json`. Production now shows 11 Filled / 6 Proposed / 7 Conditional, none needing review, and the preferred Acme scenario's 2027 figures are unchanged at 7,956,274 / 695,500 / 8,651,774. E2E suites not run.

## Review decisions applied; synthetic data removed from Development (2026-12-04)

Aaron decided the three review items: (1) set the 11 reconstructed positions to Filled, (2) delete the duplicate AI Governance & Risk Lead, (3) remove all synthetic data, including the synthetic financial position. Strategic objective: planning figures built only on real organizational data. Planning decision: which positions and ratings the capacity, cost and maturity plans rest on. Data-only change to Development; no code changed, nothing committed or pushed.

Backups first: `outputs/backups/pre-synthetic-removal-2026-12-04.json` (every affected row) and `outputs/backups/pre-snapshot-scrub-2026-12-04.json` (both frozen cycles before editing). Each step ran in one transaction and wrote a ChangeEvent.

- **11 reconstructed positions → Filled**, review flags cleared. Development now has 11 Filled, 6 Proposed, 7 Conditional; none needs review.
- **Duplicate AI Governance & Risk Lead** (`b24fb063-06b3-4ada-87c0-b6e67fee9e9a`) deleted; it had no dependents. The Acme record of the same title remains.
- **Synthetic records deleted:** the synthetic position (`d3809d33…`), 2 initiatives with their capability uplifts and position link, 3 scenarios ("Synthetic funded/deferred/premium plan") with 4 items, 2 budgets and 1 annual target, 1 financial cost, 6 "Synthetic manager/analyst" people, and the "Synthetic cycle" with its 30 snapshots.
- **28 synthetic capability ratings cleared** (rationale "Synthetic development rating."): levels, confidence, rationale, review state → draft, assessed date, target date and accountable function, plus their 56 indicator values, matching `scripts/clear-demo-data.ts`. Exception: GV.02 keeps target level 4, a later hand edit (3 → 4 on 2026-12-04); ID.02's later edits only re-saved the synthetic 3/4, so it was cleared.
- **Frozen cycles.** "Workspace before connected Acme import" (`acme-cycle-prior-workspace`) was only a copy of the old synthetic workspace and was deleted. The "Acme" baseline cycle was scrubbed in place: the 19 deleted records were dropped from its dataset and its 28 synthetic ratings cleared in the dataset and snapshots; its 24 positions and 28 technologies are intact.

Kept on purpose: the CJIS requirement SI-12(2) text containing "synthetic" (reference wording), and the ChangeEvent audit history that mentions the removed records.

Checks (production build against Development, 1280 px): all 12 main routes and the Acme baseline cycle views return 200 with no server errors and no synthetic data; one cycle (Acme) remains. Workforce reads "11 authorized FTE, of which 11 are filled". The five Acme scenarios are unchanged, e.g. the preferred plan is still 7,956,274 / 695,500 / 8,651,774 in 2027. E2E suites not run.

Next: run the workforce/acme e2e specs, then commit the doc updates and push when Aaron approves (Vercel runs `migrate deploy` on Production; the data changes above are Development-only and Production would need the same decisions applied separately).

## Position Status replaces Position State and incumbents (2026-12-04)

Aaron asked for positions, not employees: one **Position Status** (Filled, Vacant, Approved – Future, Proposed, Conditional, Eliminated) is now the single source of truth for authorization, occupancy and planning treatment. Strategic objective: resource capacity and funding plans that reflect real occupancy. Planning decision: which positions count toward current hours, the authorized budget and future projections. Nothing is committed or pushed.

Completed:

- **Schema.** Migration `202612040004_position_status` adds `PositionStatus`, `status`, `statusReview`, `effectiveDate`, `anticipatedFillDate` and `triggerCondition`. The old `state` and `personId` columns are kept as `legacyState` / `legacyPersonId` (incumbent FK, index and check constraint dropped). Mapping: authorized + incumbent → Filled; proposed → Proposed; conditional → Conditional (trigger extracted from the justification text); retired → Eliminated. Ambiguous rows are **flagged in `statusReview`** with a provisional status that adds no capacity: authorized without incumbent → Vacant (or Approved – Future when its start year is in the future); reconstructed → Vacant.
- **Rules.** `src/lib/domain/position-status.ts` holds every status rule: authorized headcount, capacity (Filled only), year projection, five-year cost start/end, personnel cost split and headcount. 10 unit tests in `tests/unit/position-status.test.ts` exercise every status.
- **Slide-out.** Position State and Incumbent removed; `position-status-fields.tsx` shows the status dropdown, its description and only that status's planning fields (none required). Existing justification text stays visible under any status. A migrated record shows a "Status needs review" note; saving confirms it and clears the flag.
- **Workforce.** Metrics now show authorized, filled, vacant and future/proposed FTE plus authorized personnel budget, occupied-position cost and projected future cost (conditional kept apart). Positions table has Status and Planning detail columns, a status filter including "Needs status review", and the CSV export carries status fields instead of an incumbent. Teams view shows each role's status; only Filled hours count.
- **Application-wide.** Team capacity and improvement scheduling (Filled only), Workload & capacity (actual capacity and coverage counted by filled positions; incumbent field removed from assignments; skills still person-based through legacy assignment links), staffing justifications, Overview staffing outlook (status-driven projection), connected staffing brief, five-year plan (filled/vacant/approved-future included by default, approved from its effective date, eliminated until its elimination date, proposed/conditional only when a scenario includes them; a reported baseline no longer swallows later approved positions), finance conditional-funding guard, reports, interchange validation, person delete (no incumbent blocker) and the Acme seed.

Checks: eslint, typecheck, prettier, `prisma validate`, 89 unit tests and the production build pass. All 29 migrations replayed on an in-memory Postgres (PGlite): the migrated Position table matches the Prisma schema column for column, and seven legacy sample rows mapped as designed. Browser (production build at 1280 px against that local database): each status shows exactly its specified fields; a Filled position saved through the slide-out; one position per status plus a second "Security Analyst" and an undated proposal saved; metrics, table, teams capacity (1,500 h from the one Filled role), five-year plan (320,000 → 278,333 → 320,000 as elimination and the approved position take effect) and staffing justifications reconcile; a flagged record was filtered, opened, confirmed and cleared.

**Applied to Development (2026-12-04, later).** Neon quota returned. Position-related tables were backed up to `outputs/backups/pre-position-status-2026-12-04.json`, then the migration was applied with `migrate deploy` (never resets); `prisma migrate diff` shows no drift. All 26 positions mapped as designed: 11 reconstructed → Vacant (flagged), 8 proposed → Proposed, 7 conditional → Conditional with triggers extracted. Against the Development data (production build, 1280 px): Overview loads (the earlier failure was a PGlite limitation) and projects 11 authorized FTE plus 4/7/8 proposed FTE for 2027/2028/2029+; Workforce shows 11 authorized / 0 filled / 11 vacant, projected cost 1,539,500 and conditional 1,365,000 apart; the preferred Acme scenario's first year is unchanged at 7,956,274 / 695,500 / 8,651,774 with complete inputs; Workforce teams, Workload & capacity (incl. justifications and coverage), Reports, Roadmap, Settings and the workforce/improvement APIs load with no server errors.

Records needing Aaron's review (resolved later the same day; see the section above):

- **11 reconstructed baseline positions** (CISO / AI Risk Officer; Security Analyst; Security Architect; Security Compliance Analyst; Security Compliance Manager; Security Engineer ×2; Security Operations Manager; Senior Security Analyst ×2; Senior Security Compliance Analyst): provisionally Vacant, no cost, no team. Confirm Filled or Vacant under Workforce → Positions → "Needs status review". Until confirmed, Filled FTE and occupied cost read 0 and the authorized budget shows "11 without a cost".
- **Duplicate "AI Governance & Risk Lead"** (id `b24fb063…`, not an Acme record, Proposed 2028, 208,000): it adds 1 FTE and 208,000 to the proposed projections. Keep or delete.
- **"Synthetic financial position 0df0b05d…"** (Proposed 2027, 12,000): leftover test data, still pending Aaron's decision.

Not verified: E2E suites were not run; no organizational chart component exists. No position has a team yet, so team capacity remains unknown.

Next: Aaron confirms the 11 flagged positions and decides on the duplicate and synthetic records; then push when ready.

## Improvement-driven capability planning and tabbed slide-out (2026-12-04)

Aaron supplied the "Capability Assessment and Integrated Strategic Planning Redesign" spec. The concise implementation plan (what was kept, the data model, the calculations and the tradeoffs) is in ARCHITECTURE → "Improvement-driven capability planning". The decision is in DECISION_LOG. Nothing is committed or pushed.

Completed:

- **Schema.** Migration `202612040003_improvement_planning` adds:
  - capability target state and period;
  - deficiency risk;
  - improvement responsible team, desired period and recurring hours;
  - the enhancement flag on capability links;
  - technology product options and the selected option;
  - a role on team effort.

  Status on-hold became blocked. Team was backfilled from single team-effort rows. Applied to Development after a JSON backup (`outputs/backups/pre-improvement-planning-2026-12-04.json`); `prisma migrate diff` shows no drift.

- **Calculations.** `src/lib/domain/improvements.ts` holds labor, technology cost, amounts with unknowns, readiness, the quarterly forecast, team plans, the capability summary and paste parsing. 11 new unit tests in `tests/unit/improvements.test.ts`.
- **Plan service.** `src/lib/server/improvements.ts` and `GET /api/improvements/plan`.
- **Workforce and finance.**
  - Workforce team efforts now come from every improvement through the shared labor rule, so simple team estimates count.
  - Finance costs undated improvements from their desired period and applies the selected product option.
- **Slide-out** (`capability-panel.tsx`, rewritten):
  - Fixed header with prev/next, stats and a widen toggle.
  - Assessment, Deficiencies and Improvements tabs. The selected tab persists across capabilities and J/K navigation still works.
  - Collapsed disclosures for less frequent fields; planning summary footer.
- **New files.**
  - `assessment-tab.tsx`, `deficiencies-tab.tsx`, `improvements-tab.tsx`, `planning-cells.tsx`, `planning-summary.tsx`, `use-capability-planning.ts`.
  - `planning/improvement-forecast.tsx`, shown on Roadmap under "Team demand and capacity" and "Improvement forecast".
- **Improvements tab.**
  - Spreadsheet rows with responsible team, hours, priority, target period, status, investment and forecast.
  - A bulk toolbar, and quick-add with paste from Excel (team names and aliases such as SecOps are matched).
  - Detail view:
    - deficiencies addressed and the enhancement flag;
    - prerequisites and notes;
    - labor breakdown by team and role;
    - technology requirements with product options and a planned-option radio;
    - other costs and recurring hours;
    - schedule: desired period, forecast with reasons, readiness and optional committed dates.
- **Deficiencies tab.** Inline name, risk and status. Create an improvement from a deficiency (it inherits the capability's team, priority and target period) or link an existing one. A "no improvement" flag and filter. Multi-line paste.
- **Assessment tab.** Ratings and definitions, coverage, risk, priority, responsible team, operational owner, desired target period, current state and target state, plus reassessment notices.
- **Renaming.** User-facing "Initiative" became "Improvement" across planning, finance, objectives, workforce, navigation and the guide. Generic planning fields gained risk, responsible team, desired period and recurring hours.
- **Fixed during verification:**
  - Escape in a cell editor or text area closed the whole slide-out. It now only cancels the cell edit, or saves and leaves the text area.
  - Table cells carry row-specific accessible names (for example "Status for <deficiency>").
  - The panel's "Responsibilities and technology" links no longer repeat improvements or show the raw kind "initiative".

Checks:

- **Delivery checks:** eslint, prettier, typecheck, schema validation, production build, 80 unit tests and the relational restore round trip (60 tables) pass.
- **Updated desktop e2e specs:** capability-revision (rewritten for the tabs: deficiency quick-add, rename and Escape cancel, risk, status, create improvement, hours, DB assertions), capabilities, planning, finance and premium guided plan. All pass.
- **Older test breakage fixed:** row labels now use names, not codes, in `capabilities.spec.ts` and the guided-plan target label.
- **Browser check (dev server, 1440 px, Vulnerability Management):**
  - Pasted six improvements and four deficiencies; bulk team change.
  - Linked an improvement and created one from a deficiency.
  - Technology requirement with two options: only the selected one is counted ($20,000 one-time, $60,000/yr).
  - The labor breakdown replaces the estimate (720 → 780 h).
  - Recurring hours appear in the summary.
  - The tab persists through prev/next.
  - Roadmap demand matches a hand calculation.

  All temporary ZZTEST records were removed afterwards, along with two synthetic capabilities left by interrupted test runs.

Issues and limits:

- **Capacity unknown everywhere.** No positions are assigned to teams in Development, so every team shows capacity unknown and forecasts read "Capacity unknown". Scheduling under known capacity is covered by unit tests only.
- **`navigation.spec.ts` still times out** waiting for `/reports`. The page builds a full dataset snapshot, including all change history, in about 5 s against a 5 s budget. This is the known open item from Phase 4.
- `context.spec.ts` still needs rewriting for the Objectives table.
- `workforce.spec.ts`, `capacity.spec.ts`, `methods.spec.ts` and `acme-connected.spec.ts` each have one failing test for an older reason:
  - Workforce opens on the investment case, so there is no "Add position" button on the default view.
  - The skills-matrix button label changed.
  - The Objectives heading changed.
  - A position without a justification is now accepted under the minimal-required-fields decision.
- Passing: alignment (2), demo-data, workforce-assessment, premium shell, the workforce captured-cycle test (updated to open "More details") and reports-exchange (2). Security tests are skipped while authentication is disabled.

Next: Aaron reviews the slide-out and the Roadmap forecast. Assign positions to teams so forecasts use real capacity. Scenario planning on improvements is the deferred follow-on.

## Edit and delete on every record (2026-12-04)

Aaron could not delete objectives and asked for an edit and delete method on every item across the site. Decision recorded in DECISION_LOG. Not committed or pushed.

Completed:

- New shared controls: `src/components/ui/row-actions.tsx` (pencil + trash with a floating confirmation popover; server refusals shown in place) and `src/components/ui/inline-rename.tsx`.
- Server deletes added: objectives and threats (`deleteContext`, `DELETE /api/context/[id]`); initiatives and technology (`deletePlanning`, also removes their scenario items and cost lines; locks taken in order 1, 4, 7); all finance kinds (`deleteFinance`, `DELETE /api/finance/[id]`; a scenario takes its items, targets and budgets); captured cycles (`PATCH`/`DELETE /api/cycles/[id]`).
- `RecordEditor` shows Delete by default (off for requirement assessments and the organization profile); delete confirmations explain what else is removed.
- Actions column (edit + delete) added to: Objectives, Business threats, Roadmap/Technology/Responsibilities/Deficiencies tables, Workload & capacity records, Positions, People, Teams and each BAU work item. Five-year plan: cost lines (delete only for saved overrides), scenario inclusions and saved budgets/targets/records. Scenario assumptions editor can delete the scenario.
- Settings → Planning cycles tab (`src/components/settings/cycle-settings.tsx`): rename, notes, delete.
- Capability panel title has a rename pencil (the "Capability name" field lower in the panel still works).
- Workforce source model: Remove role (also cleans phase plan, scenario selections and reporting lines) and Remove this scenario.
- Layout: Objectives column minimums narrowed and the cost table's Amount cell wraps, so no table scrolls sideways at 1280 px (the cost table already overflowed by 5 px before this change; now fixed).

Checks: eslint, typecheck, prettier, 69 unit tests, schema validation and production build pass. Verified in the dev server at 1280 px: a temporary objective deleted from its row; a temporary initiative linked into a funding scenario was deleted with its scenario inclusion (keyboard confirm); a temporary team with a position was refused with "Cannot delete: 1 position…" shown in the row, then the position and the team were deleted; a capability renamed from the panel title persisted across reload and was restored; Planning cycles tab lists the three cycles; no sideways overflow on Objectives, Threats, Roadmap, Technology, Responsibilities, Workforce teams/positions/people, Workload records or plan costs. All temporary records were removed. Not exercised in the browser: finance scenario/target/budget delete, cycle rename/delete, threat delete, source-model Remove role/scenario. E2E suites were not run.

Not covered: users (Settings → Users) can be edited and deactivated but not deleted, because authentication is disabled and user rows carry the audit trail. Pillars are a fixed set of three and can only be renamed.

Next: run the desktop e2e suites; rewrite `context.spec.ts`/`methods.spec.ts` objective-heading checks for the Objectives table.

## Settings page: edit team names and workforce assumptions in one place (2026-12-04)

Aaron asked for a settings page, under Workforce and other pages, where team names, source assumptions and everything else can be edited. Decision recorded in DECISION_LOG. Not committed or pushed.

Completed:

- `/settings` is tabbed: General (organization name, date format, assessment name), Pillars & teams, Workforce assumptions, Planning methods and Users (existing components moved to tabs).
- Pillars & teams (`src/components/settings/team-settings.tsx`): rename pillars; per team edit name, pillar, lead, description and active flag, see its position count, add or delete it. Saves use `/api/pillars/[id]` and `/api/workforce` (kind `team`, revision-checked). Delete is refused while the team still has dependents.
- Workforce assumptions (`src/components/settings/workforce-assumption-settings.tsx`): the active source model's name and active flag, plus working hours and deductions, organization profile, budget, staffing policy, governance/technology context and source/effective date. A live line shows productive hours = gross − deductions. Saves through `/api/workforce/assessments`.
- `loadWorkforce` takes the team-capacity default from the calculated productive hours, so editing deductions changes capacity (1,500 h before and after).
- `SettingsLink` header shortcuts: Workforce → Team settings, Workload & capacity → Workforce assumptions, Objectives → Settings, Capabilities → Maturity settings, Five-year plan → Planning assumptions.
- Fixed: the General tab's Save settings and Rename pillar buttons rendered `type="button"`, so clicking them did not submit.
- Tests: `methods.spec.ts` and `security.spec.ts` now open the methods/users tabs.

Checks: typecheck, eslint, prettier, 69 unit tests and production build all pass. Verified in a production build at 1280 px with no page or table overflow and no server errors:

- A team rename saved and appeared on Workforce, then was restored.
- A pillar rename by button click saved, then was restored.
- General settings saved.
- Vacation 120 → 140 saved, and productive hours and the team-capacity default became 1,480; restored to 120 and 1,500.
- All five tabs and all five linked pages returned 200 with their links.

The Development dev server on port 3001 (another session's) returns 500 on Objectives, Workload & capacity and the five-year plan because its Prisma client predates the deficiencies migration; restarting it fixes this. E2E: navigation passed. `methods.spec.ts` still fails at its objective-heading check (line 131), the same Objectives-table breakage noted for `context.spec.ts`, before reaching the edited settings step.

Next: rewrite the objective-heading checks in `context.spec.ts`/`methods.spec.ts` for the Objectives table.

## Deficiencies replace component assessments; wider capability panel (2026-12-04)

Aaron asked for a wider capability slide-out and for optional component assessments to become Deficiencies that objectives and planning can address. Decision recorded in DECISION_LOG. Not committed or pushed.

Completed:

- Migration `202612040002_capability_deficiencies` (additive; applied to Development, no drift): `_BusinessObjectiveToPlanningIssue`; copies any component rated Needs Improvement/Not Established into a deficiency (none in Development: all 253 were Not Assessed). Component JSON untouched.
- Capability panel (`capability-panel.tsx`) widens to min(1040 px, 85 vw). New `deficiencies-section.tsx`: add, rename, status, due date, description, link objectives and initiatives, delete; read-only in captured cycles. Component editor removed from `assessment-fields.tsx`; planning links no longer repeat deficiencies.
- Planning: issue kind gains `objectiveIds`; "Planning issue(s)" relabelled "Deficiency/Deficiencies" in the workspace, editor, nav ("Responsibilities & deficiencies"), guide and workforce link.
- Objectives: editor gains "Capability deficiencies this objective addresses" (`deficiencyIds`); table shows deficiency count/addressed; detail lists deficiencies with status and what addresses them; initiatives addressing an objective's deficiencies count as closing work (also in CSV).
- Reports: component section removed; the deficiency section adds Capability and Addressed by.

Checks: typecheck, eslint, 69 unit tests, production build, relational restore (60 tables). Desktop e2e passed: capability-revision (rewritten for deficiencies, including panel width > 1000 px at 1280), navigation (4), planning, reports-exchange (2, run before the final label rename). Screenshots of the panel and deficiencies at 1280 px inspected; Objectives detail checked in a production build on port 3102. Pre-existing test breakage from the previous commit's relabelling fixed in capability-revision (Accountable team, table label without code). `context.spec.ts` still fails: its checkbox selector was updated, but it expects objective headings that the rebuilt Objectives table no longer renders — needs rewriting for the table (pre-existing, not caused by this change). Leftover synthetic fixtures from interrupted runs were removed from Development.

Correction (same day, after push of 481366b): Aaron asked to keep the earlier format. Deficiencies now use the component layout again — collapsible rows ("name · status") after Strategic assessment, opened to edit, with an "Add deficiency" button and a text Remove (with confirm). Capability-revision e2e updated and passing; 1280 px screenshot inspected. Pushed as e4c6f49. Follow-up: the name box inside an open deficiency is replaced by a pencil (Rename) on the row that turns the title into an inline field (Enter or blur saves, Escape cancels); a newly added deficiency opens with its name ready to edit. Rows use a keyboard-accessible disclosure button (aria-expanded). Test covers rename, cancel and add; passing. Not committed.

Next: rewrite `context.spec.ts` for the Objectives table; record real deficiencies per capability.

## Teams, BAU load, team effort, Objectives page and readable labels (2026-12-04)

Aaron: Business Context was unclear and its tiles/chips unreadable; objectives had no effort; work needed assigning to teams to show capacity and the case for more people; Workforce needed teams, roles and BAU load; NICE items and capability codes showed meaningless codes. Decisions recorded in DECISION_LOG. Not committed or pushed.

Completed:

- Migration `202612040001_teams_bau_effort` (applied to the development database, no drift): team fields on `OrganizationalFunction`, `Position.teamId`/`productiveHours`, `BauWork`, `InitiativeTeamEffort`.
- `src/lib/domain/team-capacity.ts` + `tests/unit/team-capacity.test.ts` (5 tests).
- Workforce: new default **Teams and capacity** view (`src/components/workforce/teams-view.tsx`) — teams by pillar with capacity, BAU h/%, available, initiative hours, remaining, FTE needed; expand a team for roles (BAU per role, add/edit BAU work) and assigned initiatives; add/edit/delete teams; Team and productive-hours fields and a Team column on positions. Server kinds `team`/`bau` in `src/lib/server/workforce.ts`.
- Roadmap initiative editor: "Team effort" rows (team, hours, dates; `team-effort-editor.tsx`); total replaces the single effort field when used; rows show hours and teams. Saved via `teamEfforts` on `/api/planning`.
- Objectives page (`/objectives`, `/context` redirects; nav, guide, tests updated): objective tiles and chips replaced by a table (priority, owner, readiness, below target, initiatives, effort h, teams, reach target) with expandable detail (capability table with current/target/after planned work/source, initiative table with team hours, threats). CSV adds initiatives, effort and teams and uses names instead of IDs. "Function" relabelled "Team" across the UI.
- Readable labels: NICE tasks/knowledge/skills show their wording (`niceTitle`/`niceLabel` in `capacity.ts`); capability codes removed from labels/tables in overview, capabilities, gaps, alignment, finance, plan builder, executive board, workforce, roadmap and reports.

Checks: typecheck, eslint, 69 unit tests pass. Loaders and a save round-trip verified directly against the dev database. Browser at 1280 px (after restarting the stale dev server; now on port 3001): with temporary records created through the UI/API and then deleted — team created in the Teams view; filled 1.0 FTE role (1,500 h) with 900 h BAU shows 60% BAU, 600 h available, vacant role shown but not counted; keyboard expand works; initiative saved with 750 h team effort linked to an objective; Roadmap row shows "750 h · team"; Teams view in 2027 shows 750 initiative h, −150 remaining, 0.1 FTE needed; Objectives table and expanded detail show the effort and team; `/context?view=threats` redirects. Layout fixes made during verification: team-effort rows stacked so team names are readable, date labels "Start date"/"Completion date" (were "start Date"), Objectives table merged into "Capability gap" and "Planned work" columns to fit 960 px without horizontal scroll, team lead cell no longer wraps. No console errors.

Next: assign the 25 existing positions to teams (none have a team yet, so team capacity is empty until then).

## Planning "Details and relationships" shows names, not database keys (2026-12-04)

Aaron saw capability UUIDs, "Function id: acme-function-grc", "Owner id: Unknown" and "Active: true" in a responsibility's details. `RowDetails` (`src/components/planning/planning-workspace.tsx`) printed stored fields raw: its lookup omitted capabilities and people, single links were never resolved, and labels/values were not translated. Not committed or pushed.

Completed: `RowDetails` resolves every link (capabilities, people, positions, objectives, functions, requirements, planning rows; unresolvable → "Unknown record"), uses planner labels ("Capabilities", "Function (owning team)", "Accountable person", "Requirement drivers", …), shows Yes/No, "Unassigned"/"Not recorded"/"None linked", humanizes enum values and lists links one per line. Function option labels in `loadPlanning` no longer repeat the name when the pillar and function share it.

Checks: typecheck, eslint, 64 unit tests pass. Browser: no UUIDs or raw keys in the details panels on Responsibilities (10), Planning issues (6) and Technology (28); Roadmap's one hit is a record actually titled "Synthetic financial position 0df0b05d-…", leftover test data alongside "Synthetic financial initiative 0df0b05d-…", left in place pending Aaron's decision.

## Business Context: show where each objective capability comes from (2026-12-04)

Aaron asked what "Required capabilities" on objectives means. They are the capabilities an objective depends on; readiness (weakest, mean, unassessed, status badge), Closing the gap and the objectives report use them. The card also counted the defending capabilities of active linked threats (`objectiveCapabilities`), which cannot be removed in Edit objective, with no indication. Not committed or pushed.

Completed (`src/components/context/context-workspace.tsx`, presentation only): objective cards show "Required by this objective" (`o.capabilityIds`) and, only when non-empty, "Added by linked threats", whose chips name the threat(s) in their tooltip and carry a note on where to edit each group. The editor label is now "Capabilities this objective needs". Calculations are unchanged.

Checks: typecheck, eslint, 64 unit tests pass. Browser at 1280 px: six cards show the first group, readiness values unchanged (e.g. 1 / 3.0 / 1 of 4), no overflow, no new console errors. In current data no linked threat adds a capability beyond its objective's own list (checked via `/api/context`), so the threat group and tooltip did not render and were not seen in the browser.

## Business Context: what closes each objective's gap (2026-12-04)

Aaron asked how to edit an objective's required capabilities (Objectives view → Edit objective → Required capabilities checklist; threats use Defending capabilities) and agreed that objectives should show what improves them. Not committed or pushed.

Completed:

- Each objective card has a "Closing the gap" section (`GapClosure` in `src/components/context/context-workspace.tsx`): open initiatives (not completed or cancelled) linked to the objective or carrying positive uplift for one of its required capabilities, with investment state, status, per-capability uplift and completion date, linking to the roadmap; up to four, then a roadmap link. When none exist it says so and links to the roadmap. For lagging capabilities it states how many reach target after eligible initiatives using the roadmap's `projectedLevel` rule; assessed maturity is unchanged.
- Required/defending capability chips show the capability name (truncated) beside the code.
- The Business Context page now loads planning data (`loadPlanning`, or the captured cycle's planning dataset); if it fails the section is omitted.
- Threats no longer require a link to an objective or capability (`src/lib/server/context.ts`), finishing the minimal-required-fields change.

Checks: typecheck and eslint pass. Browser at 1280 px: all six objective cards render the section with real initiatives, no page or chip overflow, no new console errors. Not covered: unit tests for `GapClosure`, a captured-cycle view, and saving a threat with no links (threats have no delete).

## White primary-button text and minimal required fields (2026-12-04)

Aaron asked for white text on blue buttons and for required fields to be limited to the absolute essentials (naming "Estimate basis, source and planning consequence" among others). Not committed or pushed.

Completed:

- Button text: the `cn` class merger did not know the Cobalt type scale, treated `text-body`/`text-dense` as colors and dropped `text-primary-foreground`, so blue buttons inherited dark text. `src/lib/utils.ts` now builds `cn` with `createCn` and the `title/section/body/dense/meta/metric/display` font sizes; the 11 files importing the bare `cn` package now import `@/lib/utils`. This also restores any other color class that sat next to a type-scale class.
- Required fields: only names/titles, structural links the database needs (responsibility function, the responsibility/position/person/NICE element a capacity record belongs to, scenario and capability for scenario rows) and pre-filled enum selects stay required. Now optional: description, source/basis, consequence, justification, outcomes, deferral, alternatives, category, notes, threat scenario/basis, objective rationale, mapping rationale, uplift rationale, work key, cost identity, plan source, position justification, capability links on responsibilities/issues/initiatives/technology, and constraint coverage numbers. Blank text is stored as an empty string; blank opened/effective/start/assessed dates default to today; blank work keys and additional cost identities are generated. Consistency checks (date order, reductions within gross workload, separation-of-duties needs two distinct responsibilities, expertise needs a NICE element and level, one linked resource per scenario item/cost) remain.
- Files: `src/lib/domain/{planning,capacity,finance,context,alignment}.ts`, `src/lib/server/{capacity,finance,workforce}.ts`, `src/app/api/planning/[id]/uplift/route.ts`, field specs in `planning-fields.ts`, `capacity-fields.ts`, `finance-fields.ts`, `context-workspace.tsx`, and inputs in `plan-builder.tsx`, `planning-workspace.tsx`, `workforce-workspace.tsx`. Unit test for issues updated to the new rule.

Checks: typecheck, eslint, prettier, 64 unit tests pass. Browser: primary button computed text is white at unchanged size; the Add issue editor marks only Title and Status required and a title-only issue saved (empty narrative fields, opened date today) and was then deleted. Minimal threat, objective, constraint, activity and budget records pass schema validation (checked directly, not saved, because threats have no delete). Not covered: full Playwright suite; reports and justifications showing empty narrative fields were not reviewed.

## Delete for responsibilities, issues, workforce and capacity records (2026-12-04)

Aaron asked to be able to delete Responsibilities & issues, then workforce and capacity items. Not committed or pushed; that needs Aaron's go.

Completed:

- Server: `deletePlanning` (responsibility and issue only; initiatives and technology are excluded because they carry scenario/cost lineage), `deleteCapacity` (activity, assignment, skill, constraint) and `deleteWorkforce` (person, position) in `src/lib/server/planning.ts`, `capacity.ts` and `workforce.ts`. Each runs in a transaction under the existing advisory lock, checks the revision when supplied, records a `*.deleted` change event with the prior values, and removes implicit many-to-many links with the record.
- Records that others still depend on are refused with a 409 naming the dependents instead of failing on a foreign key: a responsibility with work activities, capacity assignments or workforce constraints; a person who is an incumbent, a manager, or has assignments or skill observations; a position with reporting positions, scenario items, financial costs or assignments. Owner links on capabilities, objectives and planning records are cleared (existing `onDelete: SetNull`).
- API: `DELETE /api/planning/[id]`, `/api/capacity/[id]`, `/api/workforce/[id]` with a JSON body `{ kind, revision? }`, behind the existing write guard and JSON/same-origin check.
- UI: shared `src/components/planning/delete-record-button.tsx` (inline two-step confirm, keyboard reachable, no modal) in the footer of saved records in `RecordEditor` (opt-in `deletable`; on for responsibilities, issues and all capacity kinds) and in the Workforce person/position editor. Status reads "Deleted" afterwards; Save no longer shows "Saving…" during a delete.

Checks: typecheck, eslint on the changed folders, prettier, 64 unit tests pass. Browser checks on the shared dev server (port 3000) using throwaway records, all deleted afterwards: planning issue deleted through the UI; responsibility deleted through the API; person delete refused while a skill observation existed ("Cannot delete: 1 skill observation…"); that skill deleted through the Workload & capacity UI; person then deleted through the Workforce UI. Not covered: Playwright e2e for delete, and the responsibility/position blocker messages against real dependent data (deliberately not attempted on real records).

Configuration: none (no schema or migration change). Next: Aaron's review, then commit and push on his go.

## Cobalt UI modernization — Phase 4 complete locally (2026-12-03)

Aaron said "Start Phase 4" after Phase 3 was pushed (`e5cd77e`, `dd20eb3`). All remaining 11 pages are now on the Cobalt component system and the `.legacy-workspace` wrapper is retired. Presentation only: no schema, migration, API-contract, domain-calculation, dependency or environment changes. Not committed or pushed; that needs Aaron's go.

Completed:

- Shared primitives: `ui/table.tsx` (DataTable, Th, Td, Tr, RowHeader, EmptyRow), `ui/toolbar.tsx` (Toolbar, ViewTabs with `tabs`/`toggle` modes, SearchField, FilterSelect, Count), `.pc-table` and `.pc-disclosure` in globals.css, and `src/lib/presentation/labels.ts` (`humanize`, `stateTone`). PageHeader keeps actions on the right of the title without wrapping.
- Roadmap, Technology, Responsibilities: metric strip, one toolbar, list table, a real five-year timeline, gap coverage; Technology alternatives comparison (five columns, fixed "�" characters) and coverage/overlap matrix. Roadmap's plan link moved to a header action.
- Business Context: metric strip, objective cards with readiness, threats and dependency matrix tables, profile. Framework Alignment: framework header and selector, metric strip, requirements hierarchy table (test hooks kept, CJIS policy text unclamped), analysis heatmap and tile map, trends and projections tables; old framework CSS removed.
- Workforce: positions, people, assigned capabilities and a new "Source model & sensitivity" view (`view=source`) replacing the collapsed disclosure; staffing brief restyled and its "Infinity" first-year bug fixed. Workload & capacity: metrics, demand vs capacity bars, toggle views, justification sections; skills matrix restyled.
- Five-year plan: scenario toolbar, scenario metrics, toggle views, annual finances with "Exceeded" badges, costs/constraints/resources/targets; the source notice now links to `/workforce?view=source` (the old `view=assessment` link was dead). Plan builder untouched.
- Reports: screen chrome only (pack toggle, labelled filters, management header, `.pc-table` report tables; print layout and board pages unchanged). Report cells and executive `.board-table` cells now wrap long source hashes, which had widened the page at 1280 px.
- Data export, Settings (now a PageHeader instead of a bare h1) and Guide (adds a page title) restyled. `src/app/styles/legacy-pages.css` renamed to `pages.css` and reduced to page-specific styles; dead `.cycle-toolbar` and `.report-detail-heading` rules removed.

Checks: credential-free lint, typecheck, format:check, db:validate and build pass (`.env.local` moved aside, database variables unset, restored); 64 unit tests pass. Full desktop Playwright run: 26 passed, 6 intentional authentication skips, 2 failed. Both failures were page overflow on `/reports` from an unwrappable source hash in the executive brief; fixed, and `premium-experience.spec.ts` then passed on a fresh build. `navigation.spec.ts` › "overview and all protected navigation modules work" still fails: after clicking Reports, the URL does not change within the test's 5 s `toHaveURL` budget. Measured server render on the production build is about 4.4–5.0 s for both `/reports` and the Phase-3-unchanged Overview (the same full dataset capture against the remote Development database), so this looks like capture latency, not this UI change; it is not resolved and was not re-verified with a full suite run after the fix. Strict containment check (no element past the viewport edge outside scroll containers) passes on all 14 routes at 1280 px. Visual review in light and dark: Settings, Data export, Guide, Five-year plan, Workload & capacity, Reports. Not done: 1920/2560 screenshots, axe scan, print/PDF re-inspection.

Configuration: none. User spreadsheets, `outputs/` and `.claude/` remain excluded. Next: Aaron's review and go-ahead to commit and push; then Phase 5 QA and a decision on the Reports navigation timing (speed up capture or loading boundary for `/reports`, versus widening the test budget).

## Cobalt UI modernization — Phase 3 checkpoint (2026-12-03)

Owner requested a complete enterprise UI/UX modernization preserving all functionality, data, routes and business logic, then requested push to main once complete ("push to main when complete"), superseding the brief's no-automatic-deployment line for this checkpoint. Confirmed direction: light, quiet shell (supersedes the 2026-12-02 Dark Shell approval), Cobalt palette with a switchable Cobalt dark theme, domain-grouped navigation, Ctrl/⌘K command palette and removal of every synthetic-data notice. Scope of this checkpoint is Phase 3 only: design system, shell, Overview and Capabilities. Phases 4–5 (remaining 11 pages, retirement of `.legacy-workspace`, full QA at 1280/1440/1920/2560) are pending owner review.

Completed:

- Tokens and themes: `globals.css` rewritten on Cobalt light/dark tokens; type scale; one print block forcing light; `pc-theme` cookie with server-rendered `data-theme` and System boot script (`src/lib/theme.ts`). Legacy page classes moved to tokenised `src/app/styles/legacy-pages.css` and scoped by `.legacy-workspace` for un-migrated routes.
- Primitives in `src/components/ui/` (tooltip, popover, menu, badge, kbd, skeleton, segmented, toast, dialog, metric, section, states) and native-SVG visuals in `src/components/analytics/visuals.tsx`.
- Shell: light sidebar with domain groups, 48 px top bar with breadcrumb, search trigger, scope segmented links, planning-cycle select/capture popover, theme menu, captured-cycle read-only bar; command palette over navigation plus read-only `GET /api/search` (`src/lib/server/search.ts`). The in-page cycle bands are removed; page guidance moved behind a "?" popover.
- Overview: metric strip, maturity by group dot plots, ranked deficiencies, Planning workflow roadmap strip, investment and staffing columns with values tables, trajectory, upcoming milestones, maturity by pillar and indicative regulatory alignment; Create three-year plan and board brief actions retained. Largest gaps/strengths/distribution remain in Capabilities → Analysis.
- Capabilities: metric-strip filters, segmented views (Cards retired; `view=cards` falls back to Assessment), debounced search with `/`, status filter, grouped collapsible table fitting 1280 px (profile column from 1440 px), quiet inline selects, Shift+digit target entry, explicit clearing, shared SaveIndicator plus error toast; detail panel with J/K stepping, position, inline level definitions and restyled sections. All existing labels used by tests and assistive technology are preserved.
- Loading skeletons for Overview and Capabilities and a protected-route error boundary. Synthetic-data notices deleted from Overview, Capabilities, Business Context and the executive board-brief footer; server-side detection remains only for the CSV provenance column.
- Removed dead components: cards-view, performance-view, cycle-control, global-cycle-control, demo-notice, planning-start, overview-planning, decision-overview.

Checks: credential-free `npm run lint`, `npm run typecheck`, `npm run format:check`, `npm run db:validate` and `npm run build` pass with `.env.local` moved aside and database variables unset, then restored; 64 unit tests pass. Full desktop Playwright suite on the final build: 28 passed, 6 intentional authentication skips. Earlier focused runs exposed and fixed: 404 status lost to a group-level loading boundary (moved to an in-page Suspense), the "Accountable · review" header label, the Overview "Create three-year plan" link, and one leftover synthetic test capability from a timed-out run (removed by its exact test code; Development back to 44). One self-inflicted failure came from regenerating Prisma during a run. Visual review in the built-in browser: Overview at 1280/1440 light and dark, Capabilities table and panel at 1280 light and dark, palette, and Roadmap/Workforce legacy pages in dark. Not yet done: systematic 1920/2560 screenshots, axe scan, print/PDF re-inspection of reports (report pages are unchanged Phase 4 surfaces).

Configuration: no schema, migration, dependency or environment changes. `.claude/launch.json` (local dev preview) is not committed. User spreadsheets and `outputs/` preserved and excluded. Next: owner review of Phase 3, then Phase 4 page migration on approval.

## Capability revision — published and verified (2026-12-03)

Aaron subsequently requested push to main, authorizing the existing native GitHub/Vercel production workflow and superseding the local-only deployment boundary below. Application `56ad60a956ac57f3ff757f44cdd6ac7d49f603c2` was committed and pushed to main. The Vercel GitHub status reports success for [the production deployment](https://vercel.com/araidatas-projects/program-compass/4F7E5F4HgYJAskf48NgBExst8z4V), and the stable site serves the revision. This records provider-reported success and fresh live observations, not a new provider build-log/runtime-log inspection.

Fresh read-only production acceptance passed all 14 routes, exact active states and 1280 px page/table containment; screenshots at 1280/1440 px and the AI Agent component view were inspected. The live catalogue has exactly 44 capabilities grouped 9/7/19/5/4, supports genuine level zero, and excludes KPI assessment controls. Migration history preserved all 30 original IDs, person owners and target dates; existing maturity/target values match each pre-migration event except the seven explicitly reset scopes. Management reporting retains 60 KPI records; the original Acme capture remains 30 capabilities and read-only. The connected Acme plan retains 24 position slots and five funding alternatives. Zero browser page errors and zero API writes were recorded; no production mutation fixtures were run. Local acceptance below remains the implementation check basis; it was not rerun merely for publication.

The staged 66-file application diff passed whitespace/secret review. User spreadsheets, outputs, environment files, supplied source artifacts and infrastructure were excluded/preserved. This release-evidence documentation is code-equivalent to the application commit. No new configuration or unresolved release failure. Next: organization-led reassessment of the 22 revised capabilities and review of split-scope/legacy relationships.

## Capability revision — implemented and verified locally (2026-12-03)

Owner supplied the 44-capability revision and explicitly excluded deployment. The catalogue, independent strategic assessment fields, canonical 0–5 scale, signed gaps, optional component editing, preserved legacy archive, framework links and reporting/capture/exchange support are implemented. Four additive migrations (202612030003–006) are applied only to Development. Existing original IDs/notes/owners, 60 KPIs, three prior captures and other business tables passed migration preservation comparison. Fifteen new and seven materially changed capabilities require manual reassessment; the explicit map and limitations are in CAPABILITY_REVISION. No production changes, push or deployment.

Validation: credential-free `npm run lint`, `npm run typecheck`, `npm run format:check`, `npm run db:validate` and `npm run build` pass with local environment files and database/auth/deployment variables absent, then restored. All 64 unit tests pass. All 28 active desktop cases have passing evidence across the full/corrective runs; six authentication-enforcement cases remain intentionally skipped under the standing owner instruction. The latest full run passed 27 active cases; its remaining guided-report navigation timeout was corrected to await the rendered report. The final focused run passes all 12 capability, component, navigation/guided-plan and reporting/exchange cases. The full suite was not repeated after the final table presentation correction. No mobile projects or acceptance work were added.

Old-catalogue migration tests verify exact group counts, stable IDs, prior observations/history/captures/KPIs/local records, seven rating resets, zero bounds and repeat seeds. Fresh schema replay and two seeds establish exactly 44 unassessed scoped capabilities and preserve subsequent edits. Exact standalone relational restore passes across 59 tables/9,562 rows, including rollback, schema/duplicate/source rejection and source preservation; the full finance fixture also passes integrated migration/restore. Native text-array exchange support was added after acceptance exposed the missing ownership-list type. No schema reset or production fixtures were used.

Visual review found and corrected table width at 1280 px: current rating buttons remain, target uses a compact selector, and all nine columns fit without page overflow. The final 1280/1440 px table, detail and reordered-component screenshots were inspected. All 14 desktop routes, active states, scope and collapsed keyboard navigation pass. Executive output remains six pages; all six were rendered and visually inspected, including the 0–5 profiles/trajectory. The 215-page stressed management pack passed text/page checks; pages 1/2/7/12/108/215 were rendered and inspected, covering summary, new planning/component sections, maturity, resource detail and the final assumptions. No clipped content was observed in inspected pages.

Affected files: `prisma/schema.prisma` and migrations 003–006; `scripts/seed-foundation.ts` and `seed-acme-connected.mts`; capability workspace/detail/component/framework controls and shared analytics; maturity/capability/assessment/catalogue/method/report/alignment/finance domain code; capability/capture/method/exchange server code and validation; desktop/unit/migration tests; README and governing scope, architecture, requirements, calculation, model, parity, plan, status and continuation documents. Secret-pattern and final diff review passed; the staging area is empty and no environment files are included. Existing user spreadsheets, planning source artifacts, outputs, infrastructure and lockfile are preserved. The existing PostgreSQL SSL/query deprecation notices remain maintenance work.

Configuration: all four migrations are applied to Development only; no new environment variables or dependencies. No push, commit or deployment was performed. Next task: organization-led reassessment of the 22 revised capabilities and review of split-scope/legacy relationships; deployment requires a separate owner request. No unresolved implementation defect remains from this revision. [CAPABILITY_REVISION.md](CAPABILITY_REVISION.md) records the complete map, decisions and backward-compatibility limits.

## Acme correction — connected assessment published and verified (2026-12-03)

Owner rejected the previous source-only release. Its completion claims below are superseded: it did not populate the global assessment, Business Context, Technology, position catalog or funding alternatives. This correction reuses the existing editable workspace and immutable global cycles. The current assessment is named Acme and a complete global capture is named Acme. A pre-import workspace capture preserves prior context. Existing capability observations, incumbents, accounts and user planning records remain intact.

Development now contains 24 position slots (11 reconstructed, six proposed, seven conditional), six distinct investment cases and initiatives, six objectives, four planning threats, ten responsibilities including original SOF text, 28 linked technology/service records, six unmeasured demand collection entries and five funding alternatives. Deputy initially oversees SAE. Principal protects strategic architecture capacity. Conditional positions remain unscheduled and excluded. Preferred 17 remains an evidence-dependent proposal. Technology deployments/prices remain unverified; discussed options are not mandatory dependencies.

Two additive migrations add position states/reporting, nullable enterprise leadership pillar, salary/benefit inputs, current assessment name and scenario baseline/provenance/evidence/conditional/default fields. Loaded position cost includes FTE once. Reported annual security baseline replaces itemized baseline only within its own scenarios. Initiative overhead is separately unestimated; zero entries do not establish free implementation or tools. Calendar dates and escalation remain illustrative. Source sensitivity inputs are retained under a secondary disclosure; main assessment uses relational records.

Affected: schema/migrations; connected source importer/build preparation; existing workforce, planning, finance, reporting, settings, capture and interchange modules; tests and governance documentation. Credential-free lint/typecheck/format/schema/build pass; 59 unit tests pass. Migration replay and exact relational restore passed across 59 tables/9,496 Development rows. Desktop acceptance now has 15 passing cases across the initial run and focused corrective rerun: actual named Acme/global capture, distinct staffing cases/report reconciliation, linked technology and funding isolation, all 14 routes at desktop widths, guided plan, source sensitivity isolation, capacity, finance with migration/restore, roster and immutable capability/KPI capture. Initial failures identified source-hash wrapping in Business Context and a five-second snapshot test race; wrapping was fixed and snapshot acceptance now awaits the actual successful response. Corrective three-case run passes. Credential-free checks were repeated after the fixes. Application f28baf1e522c8244d9dca08313c997f1a401b20b was pushed to main; native Production deployment dpl_F2cQ6KJAtgXdGcwj4tM6FX7rSmSX reached READY. Logs confirm both new migrations, connected Acme creation and no synthetic seed. Fresh read-only live acceptance passed all 14 desktop routes, Acme current/global capture, 24 position slots with six distinct cases and seven excluded conditionals, 28 linked technologies, ten responsibilities, six objectives and five funding alternatives. First-year baseline/additions/total reconcile to $7,956,274 / $695,500 / $8,651,774. Existing people/capability-ownership serialization is byte-equivalent to the pre-release copy (SHA-256 cbe60b1b1ea5aeaa69bd951d37a81bce6f2e518c23d7d804e5c286b0a2673247). Production workforce and technology screenshots were visually inspected; zero page errors/API writes. Source file checksums remain unchanged; staged diff/secret review passed, no env or user spreadsheets/outputs committed. This correction is complete; organizational evidence validation remains outstanding and is not a software acceptance claim. See ACME_CONNECTED_ASSESSMENT.md for decision mapping and unresolved evidence. This release-evidence follow-up changes documentation only.

## Acme assessment release — deployed and verified (2026-12-03)

Aaron requested push to main so the revised assessment appears in the tool named **Acme**. This supersedes the prior no-deployment boundary for this release. Native Vercel Preview/Production preparation now runs the source-checksum-idempotent workforce importer after migrations/catalogue seeding, creating Acme if absent. It resolves the original source record through its `assessment.imported` event rather than a matching clone; it preserves planning edits and custom titles. An explicit legacy-title rename changes only the original default title to Acme, with history. The same Development assessment ID was renamed and repeated import returned `created:false` twice. The two source files will be committed unchanged so the hosted build can import them. Existing organization/roster/assessments/accounts remain preserved. No environment, authentication, dependency or infrastructure changes.

Target verified: GitHub `araidata/program-compass`, production branch `main`, Vercel `prj_iPiolnA0tpGsLKIswoR4sqCKuz10`, team `team_o0Rcnek7usCNvoDCbTwgefWz`, Node 24/npm ci/npm run build. Connector returned the documented incorrect 404; authenticated CLI confirmed the correct project and native Git integration. Credential-free lint/typecheck/format/schema/build and **57 units pass**. Both focused desktop tests pass in one minute: all 14 routes/layouts and Acme-backed assessment editing/isolation/captures/reports/print. The prior six-case acceptance remains recorded below. Staged source artifacts are byte-identical to originals (Git attributes disable newline conversion); implementation diff checks and staged secret scan pass. Original source Markdown whitespace is intentionally preserved.

Application `eb54cc2857afa8a7b69db8d1938b16c0b635db30` was pushed to main and native production deployment `dpl_Dag3GHcmikD8rg6jeHMe1i9YoWFt` reached READY. Logs confirm migration 202612020003 applied, Acme created as `8af0094f-ee5f-4d78-bf55-b80d56501763`, existing configuration preserved and synthetic seed skipped. Fresh read-only live verification passed all **14 routes**, exact active states/1280 px containment, exactly one selected Acme assessment, exact source Markdown/checksum, 11/14/17/24 separation, 14/16/17/17/17 phases, Deputy role and management-report justifications/totals. The Acme production screenshot was visually inspected; zero page errors/API writes. Runtime error-level logs contain only the already documented database SSL/query warnings, with no unexpected application errors. No production test fixtures or global captured cycle were created.

Pre/post workforce serialization hashes initially differed. Audit history showed concurrent PR.14 edits at 20:51:14–20:51:21 UTC, **before** the migration at 20:51:37 UTC: current null→1, target 3→1→4. Those edits remain intact. Reconstructing just the two original fields in memory reproduces the exact before-release hash `68f3e1e6f302378305065fe5a6a93afcd86898df52dce8ac969c9fc6c22c057c`; every other people/position/pillar/ownership value is unchanged. Old/new API versions also agree on the current data. No rollback or overwrite was performed. This resolves the baseline-check discrepancy rather than treating concurrent entered data as a regression. Next: organizational input/evidence validation; no unfinished Acme release task remains. Release evidence is a subsequent documentation-only commit with equivalent application code.

## Revised workforce assessment — implemented and verified locally, not deployed (2026-12-02)

Owner requested a new assessment from replacement Markdown authority/version-2 JSON, implementation and no deployment. Strategic objective: evidence-dependent leadership/architecture/emerging-capability staffing and phased funding. Created the Acme County assessment in **Development only**; additive migration `202612020003_workforce_assessments` preserves existing tables/rows. Persisted strict inputs cover reconstructed/proposed/conditional role groups, proposed reporting, justifications/capability drivers, context/budget/productivity/evidence, unique demand/provider/shared allocations, one three-/five-year plan, comparison, clone/archive, CSV/print, captures and relational interchange. Deputy initially oversees SAE; Principal has protected strategy capacity; source SOF remains verbatim. Existing roster, navigation, actual capacity, observations, scenarios, accounts and infrastructure remain intact.

Calculated alternatives are 11/14/17 and conditional 24 FTE, loaded additions $0/$695,500/$1,319,500/$2,684,500. Plan totals 14/16/17/17/17. Illustrative examples never become measured demand; no occupancy or approvals are inferred. Preferred 17 remains unvalidated; conditional cases confer no hiring authority. Management/CSV retains alternatives, common plan, justifications and provenance. Full-budget forecasts remain separate from itemized investment totals pending scope reconciliation. No older 24-FTE application default seed was found, and existing financial scenarios lack provenance for automatic archival; preserve them with explicit archive controls. Repeated explicit import returned the same source ID with `created:false`; imports never run in builds.

Affected: assessment domain/server/API and two workforce components; existing workforce/funding/report/capture/interchange integration; schema/additive migration; explicit importer/source adapter/npm command; unit/browser tests; architecture/decision/data-model/method/testing/status/continuation/assessment documentation. Supplied plan files, spreadsheets, outputs and existing user work remain untouched. No dependency, lockfile, environment or authentication changes.

Verification: final credential-free lint/typecheck/format/schema/build and **56 units passed**, with local env files and DB credentials absent. Development migration passed; the final **six-case desktop suite passed in 2.7 minutes**: existing workload/capacity/skills/justifications; finance with migration replay/exact relational restore; all 14 routes and desktop layouts; assessment salary/shared-work persistence, stale/conditional validation, source/roster/scenario isolation, frozen capture and report reconciliation; roster/ownership; immutable capability/KPI cycles. Earlier failures were a label-text locator corrected to the native combobox's accessible role and a hidden generic Title input colliding with roster selectors, fixed by contextual assessment field labels. Newly entered workload quantities remain unknown rather than fabricated zeros. 1280 px assessment and complete management-justification print-section screenshots were visually inspected. This was a focused six-case run, not the entire application suite or a fresh PDF pagination certification. Staged changes are empty; reviewed source/diffs contain no credentials or environment files. Only exact interrupted synthetic assessment fixtures from this task were eligible for cleanup; source checksums and all preexisting records remain preserved.

Issues/configuration: reconcile 11 versus prior 12 with HR; validate classifications/salaries/budgets/benefit scope, metrics, actual demand/provider overlap and management shares. Conditional proposals need demand/impact/alternatives/funding/approval. Benchmarks remain unverified. Existing PostgreSQL SSL/query notices remain maintenance items. No new variables. **No Production migration/import, deployment, push or commit.** Next: organizational input/evidence validation or an explicitly requested rollout; no unfinished implementation or verification task remains for this request. See [WORKFORCE_ASSESSMENT_2026-12-02.md](WORKFORCE_ASSESSMENT_2026-12-02.md).

## Requirement maturity and owner dropdowns — deployed (2026-12-02)

Owner requested dropdown selection for requirement-specific current/target maturity, eight fixed team-owner options, and push to main. AI and Data was explicitly confirmed as one option. Strategic decision: assign team accountability for requirement-driven capability/resource planning while preserving independently assessed maturity. Implemented method-labelled numeric 1–5/null selects; nullable validated team ownership separate from preserved Person assignments; alignment labels, CSV/report ownership, history and capture/relational interchange propagation. Added migrations 202612020001/002, validated first in Development and subsequently applied by the native production build; the second preserves the first applied checksum after clarification. No authentication/infrastructure changes or fictional people. Existing user-supplied planning/spec/spreadsheet/output files remain untouched; the new supplied plan spec is excluded from formatting to preserve its bytes.

Affected files: schema/two migrations; alignment domain/server/workspace; shared record editor; report presentation; alignment unit/browser tests; architecture/decision/data-model/status documentation and formatting exclusions. Credential-free lint/typecheck/format/schema/build and all 49 units passed. Five focused desktop tests passed in 2.8 minutes: full CJIS text/structure; numeric/null maturity and all eight owner options, save/reload and preserved Person relation; immutable captured ownership; exact isolated relational restore while team ownership is populated; all 14 desktop routes; browser atomic exchange/stale rejection/account exclusion; and report/API/management PDF reconciliation. The dropdown screenshot was visually inspected. No outstanding implementation issue or new environment configuration.

Application `b10a2a8216ce187e8b14f0a40b08b628916830d7` was pushed to main and reached READY as production deployment `dpl_7UkcCnYG4g4pwZW5Bcrw5ZgbLuar`. Native build logs confirm both new migrations applied and existing configuration was preserved. Fresh read-only live verification at 1280 px confirmed both maturity dropdowns with 1–5/null choices, the eight exact team-owner labels and combined AI and Data option, with zero page errors/API writes. The production dropdown screenshot was visually inspected. No unfinished implementation/release task remains for this request.

## Framework structure and full CJIS text — deployed (2026-12-02)

Owner requested clearer Framework Alignment sections and complete policy-item text. Strategic objective: understand requirement drivers when prioritizing capability and resource investment. Added a named/versioned framework header with reference/filter counts and official source link, plus distinct hierarchy section bands that remain meaningful when searching/filtering. CJIS policy text is displayed in full with preserved line breaks, without a line clamp or nested scrolling; the selected policy's official text opens by default in the assessment panel. NIST reference descriptions also remain unabridged. Existing pinned references, assessments, mappings, scope/cycles, calculations, APIs and schema are unchanged.

Affected files: `alignment-workspace.tsx`, global styles, `tests/alignment.spec.ts` and this ledger. Credential-free lint/typecheck/format/schema/build and 48 units passed. Desktop acceptance passed: exact text reconciliation for all 356 CJIS reference items; visible untruncated AC-2 text, hierarchy filtering, keyboard detail opening; existing assessment/save/capture isolation; and all 14 navigation routes with no page errors or horizontal overflow. New structural screenshots at 1280/1440 px were visually inspected. An initial test locator and reference-title case mismatch were corrected; focused reruns pass. No new configuration, schema or architectural decision.

At Aaron's request, application `3f6868d949794c51a5e4913d15338af2e17823e3` was pushed to main. Production deployment `dpl_4gBAfSEsSca7SqV9qWpF7JBWuVps` reached READY and serves the stable site. Live read-only checks passed NIST/CJIS section bands, exact text for all 356 CJIS items, untruncated AC-2 text, expanded detail and hierarchy filtering at 1280/1440 px, with zero page errors/API writes; the 1440 px screenshot was visually inspected. Build logs confirm no pending migrations and preserved existing configuration. No unfinished implementation/release task remains for this request.

## Premium redesign — implemented, verified and deployed (2026-12-02)

Aaron approved the Dark Shell + Light Workspace redesign, reports-first delivery, equal screen/PDF quality, a six-page executive board brief plus complete management pack, and guided three-year planning. Implementation and local acceptance are complete. At Aaron’s subsequent request, application commit `4b62834ff2f3d2a27ddbeb0a0b178fc191f7236f` was pushed to main and deployed through native Git integration. Production deployment `dpl_3pvqksZQcN7Nub5pwmCB5zmPSrNe` reached READY and owns the stable alias. This supersedes the older deployed baseline recorded below.

Completed: navy shell/sapphire/light analytical tokens, compact context/help, stronger typography and shared tables/editors; deterministic report-presentation selectors, fixed-category investment/maturity/trajectory/workforce charts and initiative timeline; six-page executive composition with retained management/CSV data; six-step scenario guide using existing APIs; actionable Overview and explicit unentered workforce states. Save failures retain inputs; a committed write followed by a failed refresh blocks further saves until reload and retains the created scenario identity. Captures remain read only. No schema/migration/dependency/authentication or production-data changes. Prior uncommitted documentation and supplied `plan/`/`outputs/` files are preserved. The supplied planning JSON is excluded from formatting to preserve its bytes.

Affected files: shared shell/header/guidance/stats/editor/cycle/global styles; Overview and Reports pages; finance/capacity/Overview workspaces; new `decision-charts`, `decision-overview`, `executive-board`, `plan-builder` and `report-presentation` modules; guide content, presentation units and desktop regression tests; README and architecture/decision/implementation/IA/testing/status/continuation/checklist documentation. `.prettierignore` preserves the supplied seed JSON. Prior documentation reconciliation remains intact.

Verification: credential-free lint, typecheck, format:check, db:validate, all **48 unit tests** and production build passed. The complete **30-case desktop suite** ran against Development; 21 passed, six authentication-enforcement cases intentionally skipped, and three initial failures were resolved through focused reruns. Context/workforce print selectors now check every aside; workload row clicks no longer suffer sticky-header interception, and fixture selectors use their own identities. All **24 active cases** have passing evidence across the full run and corrective reruns, including integrated finance/isolated restore and exchange. Final focused workload/all-route tests passed; the final guided-plan save/failure/refresh recovery/isolation/capture/PDF test passed in 35.4 seconds. The entire suite was not repeated after the final print-only adjustment.

All 14 desktop destinations passed navigation, exact active state, scope and overflow checks; Overview screenshots were inspected at desktop widths including 1280 and 1440, with automated 1920 checks. Six-page Letter-landscape executive PDF passed content bounds, every footer and five lengthy priority records, with three technology/two position stress records. All six rendered pages were visually inspected. The complete management PDF had 87 pages with text on every page; pages 1/44/87 were rendered and visually inspected. The PDF interpreter is supplied through `PYTHON` when necessary. Initial clipping was corrected using bounded executive excerpts, separate delivery detail and explicit print padding; full records remain in management/CSV. Synthetic records left by timed-out workload fixtures were removed by exact run identity only. React component review and documentation/link/archive/secret checks passed. The release commit includes only reviewed source/tests/documentation; no environment, spreadsheet, planning-seed or unrelated output files were staged.

Issues/configuration: no new configuration or unresolved implementation defect found. Existing PostgreSQL SSL/query deprecation warnings remain maintenance work. Network-enabled Development access was needed after the sandbox denied database access. Production rollout completed through the existing GitHub/Vercel workflow at Aaron’s request. Build logs show no pending migrations and preserved existing configuration. Fresh read-only production verification passed all 14 routes/active states/1280 px containment, six executive sections and guided-plan entry; Overview was visually inspected at 1440 px, with zero page errors and zero API writes. No production mutation fixtures were run. Next task: organizational planning/input review or separately authorized operational work; no unfinished redesign or release task remains.

## Earlier baseline and documentation reconciliation

Updated 2026-12-02 (America/Chicago). The eight owner-approved strategic-planning milestones are implemented; the recorded production release and subsequent guidance/navigation corrections were deployed and verified on 2026-11-24. There is no remaining implementation milestone from that approved plan. This documentation reconciliation does not constitute a new deployment or a new full production acceptance run.

## Delivered functionality

| Area                         | Delivered behavior                                                                                                                                                                                                                |
| ---------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Assessment and methods       | Original 30 capabilities/60 KPIs; cards and rating grid; current/target maturity, performance, ownership, reviews, filters, CSV and history; editable immutable provisional-method versions                                       |
| Historical cycles            | Global captured-cycle selection; immutable methods, source values, relationships and history; capability comparison and framework trends; older capability-only captures disclose unavailable modules                             |
| Context and accountable work | Organizational profile, linked objectives/threats, readiness and dependency matrix; responsibilities and lightweight planning issues with owners, consequences and reciprocal links                                               |
| Framework Alignment          | Dedicated NIST CSF 2.0/CJIS 6.0 workspace; pinned official references; independent requirement applicability, implementation, maturity and notes/history; reviewed mappings, coverage, gaps, heat maps, trends and projections    |
| Workforce                    | People/positions/reporting hierarchy, ownership/worklists, authoritative NICE semantics, unique sourced workload, dated capacity, skills/coverage constraints and position justifications                                         |
| Technology                   | Portfolio, coverage/utilization, lifecycle, dependencies and structured investment/alternative decisions                                                                                                                          |
| Roadmap and finance          | Linked initiatives, dependencies, approval/execution distinction, expected uplift, timeline/list; one five-year horizon with detailed years 1–3, directional years 4–5, scenarios, annual targets/budgets and exact Decimal costs |
| Reporting and exchange       | Executive/management reports, CSV/multipage print, streamed relational export, chunked upload, rollback preview, stale rejection and atomic restore preserving accounts and immutable source history                              |
| Guidance and navigation      | Assessment-first Overview/guide, contextual instructions and 14 direct sidebar destinations, including responsibilities, capacity, funding and data exchange                                                                      |

See [COMPLETION_CHECKLIST.md](COMPLETION_CHECKLIST.md) for acceptance evidence and [REFERENCE_FUNCTIONAL_PARITY.md](REFERENCE_FUNCTIONAL_PARITY.md) for current feature dispositions. Scope and behavior remain governed separately by [PROJECT_SCOPE.md](PROJECT_SCOPE.md) and [FUNCTIONAL_REQUIREMENTS.md](FUNCTIONAL_REQUIREMENTS.md).

## Last recorded production evidence — 2026-11-24

Stable application: [Program Compass](https://program-compass.vercel.app). These are recorded observations, not a December 2 reinspection of the deployment provider.

| Release                             | Application commit                         | Recorded READY deployment / evidence                                                                                                       |
| ----------------------------------- | ------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------ |
| Complete eight-milestone release    | `80fbcb72d5c816432d5549400c1f6f5eafdd51f4` | `dpl_2ruTBgzfRbcxooUfrFSKYaG6MCik`; migrations 004–011 applied; seed preserved existing data; full integrated acceptance                   |
| In-product guidance                 | `675398cd77c6174753ca798cf14348954a91a960` | `dpl_76VDwqsFHF9F4Zkx6EbaSvKmRtF8`; read-only 14-route desktop walkthrough                                                                 |
| Assessment-first sidebar correction | `9522167cbddbfbdbc3f847cadf78af4dcc889232` | `dpl_GembkGWVfHNQbjXsMYeSKFV22qLh`; all 14 sidebar destinations, exact active states, pillar/cycle links and collapsed keyboard navigation |

The local review baseline is documentation commit `665377e` after the sidebar application release; this is not a claim about the latest remote main SHA. Original release logs and earlier checkpoints are preserved in [history/PROJECT_STATUS.md](history/PROJECT_STATUS.md).

Recorded final application checks passed credential-free lint, typecheck, format, schema validation and build; the latest sidebar release had 42 passing unit tests. Full business acceptance passed 22 desktop tests with six intentional authentication-enforcement skips, including the complete context-to-investment-to-report-to-isolated-restore fixture. A 48-page management PDF received text/page checks and first/middle/last visual inspection. The navigation-only follow-up did not repeat the full business mutation/restore suite.

Production read-only verification recorded no browser errors or unexpected application runtime errors. The complete release retained 30 capabilities, 60 original KPIs, two frameworks with 490 reference hierarchy entries, 2,269 NICE semantic elements and a valid 58-table business export. At that checkpoint Production had no captured cycles; captured-cycle behavior was verified against Development.

## Outstanding operational work and product limits

- **Open access by owner instruction:** login, role and mutation Origin enforcement remain disabled. Visitors receive administrative access. Existing authentication/accounts are preserved; restore only on Aaron's explicit instruction, then verify enforcement. No email password-reset delivery is configured.
- **Sensitive-data readiness:** hosting/handling and application security approval, a restricted database runtime role and external audit retention remain outstanding. Runtime uses integration-managed ownership credentials. Functional completion does not close these operational prerequisites.
- **Maintenance:** recorded PostgreSQL SSL/query deprecation warnings and the documented coordinated ESLint/plugin upgrade remain maintenance work. No new dependency audit or compatibility claim is made by this documentation pass.
- **Environment isolation:** Production is separate; Development and Preview share synthetic-only data. Per-feature database isolation is not configured.
- **Planning inputs:** organizational estimates may be incomplete. Editable provisional defaults are starting assumptions, not approved standards or fabricated measurements. Entered assessments, mappings, workload and costs require organizational review.
- **Declared limits:** finance uses Enterprise cost scope and no currency conversion. Import version 1 requires matching schema/pinned references, maximum 128 MiB, a 60-minute upload window and 15-minute reviewed-preview validity. Immutable source/history cannot be rewritten; old capability-only captures cannot supply absent module history.
- **Scope exclusions:** desktop 1280 px and above only; no mobile acceptance, enterprise GRC/audit/evidence/certification platform or AI integration. Additional frameworks require separate justification/approval.

## Documentation reconciliation — 2026-12-02

Completed: replaced obsolete implementation/authorization summaries in scope, architecture, data model, calculations, parity, plan, information architecture, status and continuation; corrected completion/testing/deployment/README guidance and labelled historical reviews/decisions. Prior text and exact release evidence are preserved under `docs/history/`. No application code, schema, data, environment, dependency or infrastructure changes.

Affected files: README; the current documents in `docs/`; labelled historical snapshots and their index. Documentation policy is recorded in DECISION_LOG; existing architectural decisions are reconciled in ARCHITECTURE without introducing a new design.

Validation on 2026-12-02: credential-free `npm run lint`, `npm run typecheck`, `npm run format:check`, `npm run db:validate`, `npm test` (42/42) and `npm run build` passed. Local environment files and database/auth/deployment variables were absent for these commands and restored afterward. Documentation audit passed all 29 Markdown files (including README and both agent instruction files), 72 local links and the 14 documented route/page matches; all nine archived snapshots preserve the original wording apart from formatting and relocated links. Documentation secret-pattern scan found no matches; final diff review covers only Markdown, with no environment files or application changes. The staging area is unchanged and empty; the scan covers the working-tree documents and new snapshots.

Fresh read-only production desktop navigation passed all 14 destinations at 1280 px, Overview at 1440 px, exact active states, pillar propagation, collapsed-sidebar keyboard navigation and assessment-first guide checks, with zero browser page errors and zero writes. Both captured screenshots were visually inspected. Production returned no captured cycles, so the cycle-specific branch was not exercised; prior Development evidence remains the basis for historical-cycle acceptance. The full business mutation/restore suite, provider deployment identity/migration inspection and runtime-log scan were not repeated for this documentation-only change. The first sandboxed browser attempt was network-denied; the approved network-enabled retry passed.

Configuration needs: none. No new application deployment is required for these documentation edits. Next task: only owner-directed follow-up or the operational work above; historical implementation sessions and slice-approval gates are not active tasks.

## Offline Excel assessment package — 2026-12-02

Completed the owner-approved workbook-first evaluation package under `outputs/framework-excel-20261202/`: NIST CSF 2.0 and CJIS 6.0 assessment workbooks (nine sheets each), Shared Organization & Planning (30 sheets), and READ-FIRST instructions. Includes all 490 pinned hierarchy entries with complete losslessly segmented text, blank organizational assessments, requirement-specific applicability/implementation/maturity/owner/deadline/notes, per-mapping rationale/provenance/review, shared capability/KPI observations, linked context/responsibilities/issues/investments, workforce/capacity, technology and five-year scenario/cost input tables. Shared lookup data includes 30 capabilities, 60 KPI definitions, 2,269 NICE elements and 5,864 official NICE relationships. No organizational assessments or mappings were invented.

Validation: pinned normalized source hashes, exact reference identifiers/counts, full text reconstruction, editable business-scalar coverage, 48-sheet visual review, saved XLSX tables/filters/frozen panes/validation, first/middle/last maturity-gap formulas, blank handling, multiple mappings and boolean applicability checks passed. No formula errors or external workbook links were found. Native Microsoft Excel interaction was not tested. Credential-free lint, typecheck, db:validate, 42 unit tests and build passed; local environment files were restored. Repository format:check reported 11 files outside this task's workbook/document edits, including the pre-existing workforce seed and concurrent application presentation changes; those files were preserved.

Read-only production desktop navigation passed all 14 sidebar destinations at 1280 px with HTTP 200, expected page headings, no page overflow, zero browser page errors and zero write requests. The first browser attempt was network-denied; the approved network-enabled retry passed. This was navigation verification, not business mutation/restore, provider release or immutable-cycle acceptance. The staging area remained empty; no environment files or credentials were added to the delivery.

Affected files: the three XLSX files and READ-FIRST instructions under the output directory, PROJECT_STATUS and DECISION_LOG. Existing working-tree documentation/application changes were preserved. No application code/schema/data/dependency/infrastructure changes were made for this task. Configuration needs: none. Direct Excel upload remains intentionally unimplemented; next task is owner evaluation of the entry workflow, followed by a separately requested validated conversion/import feature if desired. Mapping provenance is separate in Excel; future conversion must reconcile it and per-mapping review with the current common rationale/review representation without truncating text.
