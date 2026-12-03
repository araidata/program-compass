# Historical snapshot: PROJECT_STATUS.md

> Archived on 2026-12-02. This is superseded historical evidence, not current requirements, authorization, release state or an active backlog. Dates and pending/partial statements below describe their original checkpoints.

Current document: [../PROJECT_STATUS.md](../PROJECT_STATUS.md). See [history index](README.md) for interpretation.

---

## Sidebar correction deployed and verified — 2026-11-24 (America/Chicago)

Pushed application9522167cbddbfbdbc3f847cadf78af4dcc889232 normally to main at owner's explicit request. Native Vercel production dpl_GembkGWVfHNQbjXsMYeSKFV22qLh (`program-compass-dho1z59jq-araidatas-projects.vercel.app`) reached READY; stable https://program-compass.vercel.app serves the correction. Build43s, no pending migrations; idempotent seed preserved existing configuration. This follow-up is documentation only.

Production read-only verification passed14 sidebar destinations, exact active-page states, pillar navigation, collapsed-sidebar keyboard navigation, assessment-first Overview/guide,1280/1440 desktop checks,0 browser errors/0 writes. Captured-cycle propagation verified against Development (Production has no cycles). Screenshots of expanded Responsibilities1280 and Overview1440 inspected. Runtime error/fatal scan:10 records, all known pg SSL/query deprecation warnings,0 unexpected application errors. Final code checks passed credential-free lint/typecheck/format:check/db:validate/build and42 unit tests;11-file staged review found no environment files or secret-pattern matches. Full business mutation/restore suite was not repeated for navigation-only changes.

Permanent direct sidebar access now includes Responsibilities & issues (`/capabilities/planning`), Workload & capacity (`/workforce/planning`), Five-year plan & funding (`/roadmap/plan`), Data export & restore (`/reports/data`). Numbered groups show assessment-first order. Existing routes, data, calculations, infrastructure and disabled authentication preserved; desktop1280+ only. No schema/migrations/config/dependencies changed. Branch codex/reference-alignment-review; latest main after this evidence commit is docs-only, check origin/main for its SHA. No remaining implementation/verification for this navigation request. Next work only if owner identifies another concrete usability problem; do not replace real records with examples.

## Navigation correction verified locally — main release pending (2026-11-24)

Implemented visible sidebar destinations for Responsibilities & issues, Workload & capacity, Five-year plan & funding, Data export & restore. Numbered groups now follow assessment-first planning order. Overview and guide begin at capability maturity assessment; business objectives/framework requirements prioritize assessed gaps. Existing routes, records, calculations and disabled authentication preserved. Long sidebar labels wrap; longest-route matching fixes exact active states for nested workspaces. Strategic objective: discover and navigate accountable work, resources and funding decisions.

Required credential-free lint/typecheck/format:check/db:validate/build and42 unit tests passed. Added meaningful route-matching regression test. Read-only Development desktop walkthrough passed all14 sidebar destinations with exact active states,1280/1440 overflow checks, pillar/cycle preservation, collapsed keyboard navigation, guide assessment-first order,0 browser errors/0 writes. Overview1440 visually inspected; final screenshot of expanded Responsibilities1280 being captured after sidebar animation. No migration/config/dependency changes. Full business mutation suite not repeated for navigation/presentation-only change. Next: staged secret review, normal push main (owner explicitly reiterated), exact Vercel READY and live read-only sidebar walkthrough. Branch codex/reference-alignment-review from0fd5d62, changes uncommitted at this checkpoint.

## Navigation discoverability correction — in progress (2026-11-24)

Owner identified hidden Responsibilities and planning issues workspace and requested continuation. Added direct sidebar destinations for Responsibilities & issues, Workload & capacity, Five-year plan & funding, and Data export & restore. Sidebar groups follow assessment-first order: Assess → Prioritize → Resources → Plan & fund → Report & review. Long labels wrap, related subworkspaces indent, and active route selection uses longest matching route so nested pages do not highlight a parent incorrectly. Updated Overview/guide/worked example to lead with capability maturity assessment; Business Context supports prioritization and is not a prerequisite. No business data/schema/auth/calculation changes. Standing main push authorization applies.

Branch codex/reference-alignment-review from0fd5d62. Changes uncommitted; verification pending. Next: required credential-free lint/typecheck/format/schema/unit/build checks, read-only desktop click-through for every sidebar route and exact active state plus scope/cycle preservation/collapsed keyboard labels at1280/1440. Review screenshots and stage/secrets, push main normally and verify exact native Vercel READY/live routes. No migrations/config/dependency/mobile work.

## UX guidance published and verified — 2026-11-24 (America/Chicago)

Application commit675398cd77c6174753ca798cf14348954a91a960 is pushed to main. Vercel production deployment dpl_76VDwqsFHF9F4Zkx6EbaSvKmRtF8 (`program-compass-k1324evcx-araidatas-projects.vercel.app`) reached READY; stable https://program-compass.vercel.app/guide and Overview serve the new workflow guidance. Native build completed39s; no pending migrations, idempotent foundation seed preserved existing configuration. This follow-up changes documentation only.

Live read-only walkthrough passed14 routes,1280/1440 desktop checks, Overview→guide→scoped Context→Capabilities navigation, keyboard help, and issue/initiative editor open/cancel.0 browser errors and0 data writes. Production has no captured cycles, so historical guidance/link propagation was verified only against existing Development cycles. Live runtime scan:15 error-level records, all known pg SSL/query deprecation warnings;0 unexpected application errors. Final application checks before push: lint/typecheck/format:check/db:validate/41 units/build passed without credentials/env files; staged14-file review found no env files or secret patterns. All relevant local screenshots reviewed, including corrected scenario toolbar at1280.

New entry points: Overview task cards, persistent How to use sidebar item, `/guide` ten-step workflow/example/glossary, first-action and expandable instructions on business workspaces, and record-specific editor explanations. No business/schema/calculation/auth/config/dependency changes. Authentication stays disabled and desktop1280+ remains mandatory. Previous full feature/mutation/restore acceptance is below; this presentation-only pass did not rerun database mutation fixtures. UX clarity still benefits from owner feedback after using the new guidance; do not treat guidance as proof that every user finds the interaction intuitive. No implementation task remains from this targeted guidance pass. Next work, if requested: follow the owner's concrete usability feedback; preserve the implemented workflow and real records. Latest main after this evidence commit is a documentation-only follow-up; check origin/main for its SHA.

## UX guidance — local verification passed, release pending (2026-11-24)

Implemented the owner's usability correction: Overview task entry points; persistent How to use navigation and `/guide`; ten shared workflow steps with a worked example and glossary; visible first actions and optional page instructions; record-specific editor explanations; historical-cycle reminders. Fixed scenario action-toolbar overflow at1280px by allowing wrapping. Strategic purpose is to explain how a business need becomes an assessed gap, owned work, resource justification, initiative, funding scenario and leadership report. No records were generated and no schema, calculation, authentication, dependency or infrastructure changes were made.

Credential-free final-tree `npm run lint`, `typecheck`, `format:check`, `db:validate`, `test` (41/41) and `build` passed; ignored local environment restored afterward. Read-only Playwright walkthrough passed all14 current routes at1280px, Overview/guide1440px, keyboard disclosure, pillar links, actual captured-cycle navigation/read-only reminder and two editor open/cancel descriptions, with0 writes and0 browser errors. Overview1440, guide1280/1440 and expanded Business Context1280 screenshots visually inspected. First walkthrough found existing selected-scenario toolbar overflow (scroll1361px at1280); wrapping corrected it and the complete walkthrough rerun passed. Full database mutation/restore suite was not repeated for these presentation-only changes; previous release evidence below remains historical.

Branch codex/reference-alignment-review from42d4635; tested changes uncommitted at this checkpoint. Next: stage/review for secrets, commit and normal push HEAD:main, verify exact native Vercel READY and stable `/guide`/Overview plus guidance. No migrations or new config needed. Desktop-only and suspended authentication remain permanent/current owner constraints. Follow-up release evidence will supersede this pending state.

## UX guidance improvement — 2026-11-24 (in progress)

Owner reports that the site does not explain how to use it. Added a task-based Overview starting point, persistent How to use navigation, a full in-app `/guide` with ten linked workflow steps, an illustrative incident-response example and plain-language glossary. Shared PageHeader guidance shows the first action and expandable instructions/outcome/next step on the nine business workspaces plus planning issues and workforce/scenario subpages. Shared record editors now explain the record's purpose and relationship to the plan. Instructions distinguish inline autosave from form Save, current data from captured cycles, unknowns from zero, maturity from projection, and coverage from compliance. Guide links preserve pillar/cycle context. No new business data, database/schema/calculation/auth changes, dependencies, or mobile scope.

Branch remains codex/reference-alignment-review; main baseline42d4635. UI implementation is uncommitted. Required credential-free checks and desktop browser inspection are next; do not claim this UX follow-up released until its commit/deployment are verified. Exact next step: run lint/typecheck/format:check/db:validate/unit/build without environment files or credentials; inspect Overview, all module guidance and `/guide` at1280/1440, keyboard disclosure/navigation, scope/cycle propagation, and source record editors. Then normal push to main under standing authorization and verify exact Vercel READY/stable routes. Previous feature completion remains intact.

## Verified production release — 2026-11-24 (America/Chicago)

Completed the owner-approved eight-milestone implementation and pushed application commit **80fbcb72d5c816432d5549400c1f6f5eafdd51f4** normally to `main`. Native Vercel production deployment **dpl_2ruTBgzfRbcxooUfrFSKYaG6MCik** (`program-compass-5sgj75tw2-araidatas-projects.vercel.app`) reached **READY** and the stable URL **https://program-compass.vercel.app** serves it. This follow-up records verified release evidence; it changes documentation only. Check the latest main SHA/deployment if continuing after this follow-up.

Build logs confirm migrations004–011 all applied successfully to Production, then idempotent foundation/reference seed preserved configuration. The exact same migrations passed Development and isolated-schema replay. Original30 capabilities and60 catalogue KPIs remain present. Existing authentication/accounts/infrastructure were preserved; authentication and access gates remain disabled until Aaron explicitly requests restoration. Desktop-only1280+ remains permanent.

Final credential-free lint/typecheck/format:check/db:validate/41 unit tests/build all passed. Full desktop suite: **22 passed /6 intentional auth skips**, including the labelled objective→capability→responsibility/issue→workload/position/technology→initiative→scenarios→leadership report→isolated relational export/restore fixture. Final planning-history/report/import rerun: **3 passed** after print-summary polish. Management PDF48pages passed text/page checks and first/middle/last visual inspection; tables remain readable with repeated headers. No further required implementation or verification remains from the approved plan.

Production read-only verification passed15 routes, no1280px page overflow,1440px Overview inspection,0 browser page errors, migrated Context/Workforce/Planning/Capacity/Finance/Cycle/Method APIs,2 official frameworks with490 hierarchy/reference entries,2269 NICE semantic elements,30 capabilities/60 catalogue KPIs and a valid58-table relational export excluding login records/credentials/sessions. Legacy `/risks` redirect preserves pillar; login redirects to Overview and session endpoint remains404. Reports render/reconcile on the stable site. No synthetic Production test fixtures were created.

Vercel connector project lookup returned404 and log access403; authenticated CLI fallback confirmed the intended existing project/team and deployment. Error/fatal runtime scan for the exact deployment returned16 records, all the known pg SSL/query deprecation warnings, **0 unexpected application errors**. These warnings are a future dependency-maintenance item, not a failed planning feature. Staged146-file secret scan found0 matches and no environment files. Existing generated SQL trailing blank lines were retained to preserve applied migration checksums; substantive whitespace review passed.

All eight milestone acceptance rows are documented in COMPLETION_CHECKLIST.md. Current limitations are explicit product assumptions/limits: sourced organizational inputs may be unknown; provisional methods are editable/versioned; financial reports use Enterprise cost scope; import version1 requires a matching schema/pinned reference set, max128MiB,60-minute upload and15-minute reviewed-preview expiry; immutable source/history cannot be rewritten. These are not unimplemented placeholders. No enterprise GRC/evidence/audit/AI integrations or mobile development were added.

For future work: start from the latest origin/main, read current architecture/scope/functional authorities and preserve entered records/accounts. Do not rerun synthetic fixtures against Production, restore authentication or add mobile scope without Aaron's instruction. Use Development-only test commands in TESTING.md. Historical partial checkpoints below are retained as evidence and superseded by this verified release.

<!-- Final pre-push verification: lint, typecheck, format:check, db:validate,41 units and build passed without database credentials/local env files. Full desktop22 passed/6 intentional auth skips; final report/import/history rerun3 passed after print-summary polish. -->

## 2026-11-24 — Local integrated acceptance passed; main release in progress

All eight milestone workflows passed local acceptance. Final desktop suite:22 passed,6 intentional authentication skips;41 units pass. Labelled complete business→resource→investment→plan→report fixture includes exact isolated relational restore/rollback. Chunked browser import/stale/atomic apply preserves accounts/assessments. Reports reconcile to database aggregates;48-page management PDF inspected. COMPLETION_CHECKLIST records evidence. Final-tree print-summary/history refinements are under required credential-free checks before commit/push; Production still prior784f0e1 release at this checkpoint. Development migrations004–011 applied and replayed in isolated schema. No auth restoration, no mobile work, no secret/dependency/infrastructure replacement. Next: normal main push, exact Vercel READY/migration/runtime verification, then final release evidence. CONTINUATION has exact sessions and files.

## 2026-11-24 — Integrated candidate, full desktop verification in progress

All eight milestone workspaces now have implementations; completion is **not declared** until final acceptance and release checks pass. Isolated relational restore/rollback/version/reference/source-preservation passed; chunked browser import/stale/apply and corrected navigation passed. Versioned projection methods, topic guides, structured technology options/lifecycle, compact cycle trends, real Overview, reports and scoped risks redirect added. Development-only migrations004–011 applied. Latest required checks passed with41 units; full28-test desktop suite now running, including labelled context→investment→report→isolated-restore fixture. Six auth tests intentionally skip because authentication remains disabled. No new commit/push/Production deployment yet. See latest CONTINUATION checkpoint for exact sessions/files/failure fixes/next actions. Desktop-only1280+ remains permanent.

## 2026-11-24 — Scenario workflow verified; reports/interchange under development

Focused capacity/finance/methods desktop integration passed3/3; 36 unit tests passed before the latest report/interchange additions. Shared editor accessible labels and client-only URL tab preservation fixed. Executive/management report domain/UI/API written. Chunked relational export/import with rollback preview, pinned reference/schema/identity validation and stale atomic apply written but not yet integration-tested. Development-only additive migrations009/010 applied; no Production changes or new commits/push. Exact files, limits, pending tests and next step are at top of CONTINUATION.md. Full site remains incomplete pending interchange/print/final navigation and acceptance reconciliation. Authentication remains disabled, desktop only.

## 2026-11-24 — Workforce verified; scenarios/finance under verification

Workforce browser workflow passed with persisted workload/capacity/skills/justification, stale/duplicate/overlap rejection and frozen history; desktop1280/1440 screenshots inspected. Required credential-free checks passed at that checkpoint. Scenario/Decimal finance models/API/UI and immutable capture are now written; migration008 applied Development only. 36 unit tests pass. Latest required checks/build and finance browser workflow are running/pending; no new commit/push/deployment. Full eight-milestone project remains incomplete, particularly reports/relational data exchange and integrated acceptance/release. Exact next action and model/method limitations are at top of CONTINUATION.md.

## 2026-11-24 — Resumed implementation after Claude verification

Reviewed and retained Claude's cycle response-size fix and prior passing checkpoint (27 unit/18 desktop, 6 intentional auth skips). No new remote commits; origin/main and local baseline remain 784f0e1. Continuing the full owner-approved plan, not replacing Claude work.

Workforce calculation/assignment/skills/coverage/NICE/organization-chart/position-justification code now written; migration `202611240007_workforce_capacity` applied to Development only. APIs and immutable captures include the new domain. 31 unit tests pass. Credential-free required checks/build and new capacity desktop workflow are pending/running. CONTINUATION.md records exact formulas, files, tests, remaining verification and next steps. No production migration/push yet. Scenarios/finance and reports/import/export still require implementation; site is incomplete.

<!-- Current checkpoint supersedes historical release notes below. -->

## 2026-11-24 — Codex checkpoint verified (Claude Code)

Codex's uncommitted methods/snapshots, connected planning and framework alignment work was verified on branch `claude/project-thread-qfyx55` from baseline `784f0e1`. Migrations `202611240004`–`006` are purely additive (new tables, nullable or defaulted columns, FKs only on new tables) and safe for production deploy. Checks: typecheck, lint, format, credential-free build, 27 unit tests and 18 browser tests pass against isolated Development (6 security tests skipped while authentication is suspended). The earlier SSR cycle-navigation fix is confirmed by the methods test.

Fix: `GET /api/cycles`, `POST /api/cycles` and the capabilities cycle list no longer return the captured `dataset` (about 2 MB per cycle, mostly alignment and reference catalogues). Previously the list returned every cycle's full snapshot on each navigation and the capture test timed out. Open issue: the Compliance page still loads up to 30 full datasets to compute trends, and each capture duplicates the pinned reference catalogues; consider storing summaries per cycle. Remaining scope (workforce calculations, scenarios/finance, reports/import-export) is unchanged and not started. `data/references/` must stay committed because Vercel builds run the reference seed.

## 2026-11-24 — Active eight-milestone implementation checkpoint

Full plan is owner-approved and remains incomplete. Branch `codex/reference-alignment-review`, baseline `784f0e1`, uncommitted implementation. Methods/snapshot, connected planning and framework alignment code written; migrations `202611240004`–`006` applied only to isolated Development. Foundation plus pinned CSF/CJIS/NICE reference seed succeeded without replacing existing organizational values. Production remains prior release; no new push/deploy. See CONTINUATION.md for exact files, source counts/formulas, tests and next actions; COMPLETION_CHECKLIST.md remains the acceptance authority.

Current verification: typecheck passed; 27 unit tests passed. Credential-free release checks/build and methods/alignment desktop rechecks are pending/running. Earlier planning workflow passed; earlier methods test assertion and SSR cycle navigation were corrected but must be rerun. Workforce calculations, scenario finances, full reports/import-export and final integrated release remain untouched. Authentication stays disabled; desktop 1280+ only. Do not call the project complete.

# Project status

Last updated: 2026-11-24 (America/Chicago).

## Active methods and connected-planning implementation checkpoint — 2026-11-24

Written and applied to Development: migrations 202611240004_methods_and_snapshots and 202611240005_connected_planning. Added immutable method versions/settings; method-aware calculations; full currently implemented-domain cycle capture/read-only views; cards/comparison; responsibilities/issues, initiative dependencies/uplift/timeline/gaps and technology portfolio/coverage with transactional validated APIs, FK links and history. This is in-progress implementation, not whole-project completion. No new production release yet.

Lint/typecheck and credential-free format/schema/build passed; 21 prior/new method unit tests passed. Browser run confirms the connected planning workflow passes; a new historical-navigation test found an SSR fallback losing cycle context before hydration. Disabled fallback links now address that bug; rebuild/rerun still required. Exact files, source-download details, remaining tasks and failure are recorded at top of CONTINUATION.md. Official reference datasets are downloaded into ignored .vercel but not imported; Framework Alignment, workforce calculations/NICE, scenarios/finance and reports/import-export remain outstanding. Architectural/model/calculation documentation must be reconciled at the verified checkpoint before commit. No secrets/environment files changed.

## Full approved-plan implementation active — 2026-11-24

Aaron explicitly instructed implementation of the complete eight-milestone plan. Scope is all remaining strategic-planning requirements, including editable provisional methods, complete historical cycles, responsibilities/issues, roadmap, authoritative Framework Alignment, workforce/technology justification, multiyear scenarios/finance, reports/data exchange and verified release. See COMPLETION_CHECKLIST.md for acceptance. Starting checkout is clean at 784f0e1. No new feature is complete merely because this continuation begins. Current task: persistent versioned methods and historical data boundary, followed by connected planning domains. Desktop-only and suspended authentication remain mandatory.

## Main release verified — 2026-11-24

Pushed application commit `c9ee854` normally to remote main at Aaron's explicit instruction. Vercel native production deployment `dpl_HGyNE6idwadxo3oNWa4HjsgkX1Vz` (`program-compass-rc9as2fxc-araidatas-projects.vercel.app`) reached READY in 58 seconds and the stable URL https://program-compass.vercel.app resolves to that deployment. This documentation follow-up records the verified release; earlier local-only/uncommitted statements below are historical checkpoints.

Production build logs confirm both additive migrations applied, foundation/catalogue seed preserved configuration, and synthetic seeding skipped because assessment/demo history already existed. No new production test records were created. Live anonymous desktop checks: all ten navigation routes return 200 without horizontal page overflow; workforce/context/cycles APIs return 200 with migrated data shapes; personnel and objective editors open/cancel; invalid create bodies return 400 without inserting records; login redirects to Overview, sign-out remains absent and auth session endpoint returns 404. Zero browser page errors. Production error-level logs contained eight instances of the known pg SSL-mode deprecation warning written to stderr; no application exceptions were observed in that scan.

Before push: lint, typecheck, format:check, db:validate, 19 unit tests and build passed without database credentials/local environment files. Previous desktop integration results remain 15 passed/six deliberately skipped for suspended authentication, plus focused print/workflow checks 3/3. Staged review covered all 55 files with no secret-pattern matches or environment files; no dependency/lockfile or authentication-switch changes. Remaining modules/method-settings work is unchanged and documented in CONTINUATION.md. Site completion is still partial; this release makes the implemented continuation available in production.

## Main release authorized — 2026-11-24

Aaron explicitly requested **Push to main** for the completed continuation work and documentation. Release includes the desktop-only rule, personnel/positions/capability ownership, immutable capability snapshots, Business Context, seed reliability correction and provisional-assumption approval record; it does not represent completion of the remaining modules. Remote main was verified at `a205439` with no intervening changes. Native GitHub/Vercel production target confirmed: araidata/program-compass, branch main, project program-compass under araidatas-projects, Node 24/npm ci/npm run build. The connector returned its documented 404; authenticated CLI inspection confirmed the correct existing target.

Pre-push credential-free required checks are running; prior desktop workflow/print validation remains as recorded below. Staged review, commit/push and production verification follow. Authentication and mutation-origin suspension remain unchanged. The reviewed additive migrations will apply through the existing C-07 production build process; existing assessments/configuration are preserved and new domain tables are initially empty. No production test records will be created just to verify deployment.

## Owner method approval — 2026-11-24

Aaron answered the pending question: **Use editable provisional assumptions** for remaining planning tools where methods were undecided. Updated DECISION_LOG, ARCHITECTURE, CALCULATION_METHODOLOGY and CONTINUATION to record the approval and version/source/history requirements. This approves proceeding with the approach; it does not approve individual numeric defaults or change measured facts/reference standards. No application/schema/environment changes in this approval-record update. Existing fixed provisional constants still need persistent editable settings; this is now the next implementation task before extending quantitative tools. Prior validation results remain the latest code checks; changed documentation formatting checked separately.

## Validated desktop planning continuation — 2026-11-24

**Site completion remains in progress.** Implemented additional partial R1/R2: personnel/positions/reporting lines and capability person ownership; immutable capability/KPI snapshots with read-only cycle selection; organization profile, linked objectives/business threats, indicative readiness, dependency matrix and reciprocal capability links; safe CSV and initial print. Scope objectives/decisions and data/method contracts are in ARCHITECTURE, DATA_MODEL and CALCULATION_METHODOLOGY. Permanent desktop-only support is recorded in AGENTS.md; Playwright runs desktop only.

Both additive migrations (`202611240002_people_cycles`, `202611240003_business_context`) applied to isolated Development; db:status is current. No new dependencies/env values, production migrations, commit or deployment from this continuation. Working changes are unstaged on `codex/reference-alignment-review`, based on `a205439`; the independent authentication/save fix is already deployed and must remain intact.

Validation: all five required checks pass without database credentials/local environment files; 19 unit tests pass; full desktop suite 15 passed and six authentication-enforcement cases intentionally skipped. A focused three-workflow rerun with print-media assertions also passed. Desktop screenshots inspected. Final print-transition/metadata and post-save-refresh refinements were followed by another credential-free five-check run (passed); final focused browser rerun passed 3/3 and corrected print screenshots were visually inspected. Print styling is initial support, not multipage PDF/report certification. Credential-pattern scan: zero matches in changed/new files (including the seed follow-up); no staged files or environment files.

Fixed actual URL-checkbox pending-state behavior with optimistic URL updates and hydration gating. Corrected ambiguous test selectors/completion assertions. Removed only five identified orphan synthetic fixtures from initial timed-out tests in Development after checking for external links; successful reruns clean their own records. Existing pg deprecation warnings remain nonfatal. A final setup run exposed the existing seed transaction expiring after five seconds; `scripts/seed-foundation.ts` now uses two bulk catalogue lookups instead of 90 serial reads and a bounded 30-second timeout/10-second max wait, preserving idempotency and existing values. Focused browser setup/workflows pass afterward.

Next: responsibilities/lightweight planning issues → initiatives/roadmap → authoritative Framework Alignment → sourced workforce/technology justification → multiyear scenarios/costs/reports/import-export/release. Framework Alignment, Roadmap, Technology and Reports remain placeholders; workforce capacity/NICE/skills and full cycle comparison/global scope are unfinished. See CONTINUATION.md for exact files, constraints and step-by-step Claude handoff. Do not describe this checkpoint as the completed site.

## Personnel/cycle implementation checkpoint — 2026-11-24

Completed code: independent people/positions; manager hierarchy with cycle rejection; authorized/proposed/retired positions and explicit vacancies; aggregate incumbent position allocation capped at 1 FTE; revision conflict rejection; transactional field-name history; capability Person ownership alongside preserved function ownership; linked assigned-capability worklists with unique descendant rollups; filtered CSV; immutable capability/KPI cycle capture and read-only cycle selection. Strategic objectives/decisions are recorded in ARCHITECTURE.md. This is additional partial R1, not site completion or the full workforce/cycle tool.

Affected: schema/migration `202611240002_people_cycles`; new workforce domain/server/components/page/API, cycle API/control, CSV helper; capability domain/server/validation/panel/views/workspace/page; Overview and navigation test expectations; new unit and browser tests; architecture/model/decision/handoff docs. Additive migration applied successfully to isolated Development. No credentials, environment files, infrastructure replacements, production migrations or production deployment changes. Personnel remain planning data, separate from auth User.

Checks so far: typecheck, lint and 16 unit tests pass after implementation. The required five checks passed without database credentials for the earlier permanent desktop-only correction. Final credential-free build and desktop browser/database suite are pending for the implementation. Next: run/fix those tests and inspect desktop results, then continue remaining planning work. CONTINUATION.md lists unimplemented modules and known limits; authentication-removal chat has completed its independent save-fix deployment.

## Active continuation and desktop-only correction — 2026-11-24

Aaron requested completion of the remaining strategic-planning site/tools, superseding the earlier documentation-only implementation gate. Implementation remains bounded by the strategic scope correction and existing exclusions. See CONTINUATION.md for the durable Claude handoff and honest per-slice completion ledger. No new business functionality has been implemented by this checkpoint.

Permanent owner instruction: desktop only at 1280 px and above; no mobile layout/navigation development or QA. Updated AGENTS.md, ARCHITECTURE, PROJECT_SCOPE, DECISION_LOG, IMPLEMENTATION_PLAN, INFORMATION_ARCHITECTURE, UX_REVIEW, TESTING and playwright.config.ts. Existing mobile code/history is retained; Playwright now runs Desktop Chrome only. Desktop accessibility remains required. Validation is pending. No database/schema/environment changes are needed for this correction.

Concurrent authentication chat owns its save-guard fix and release. Its last snapshot reported passing checks and production publication underway. This chat has not changed authentication or organizational values. Next: finish validation for the rule change, then implement the remaining connected planning slices with incremental handoff updates.

## Open access until owner restoration - 2026-11-24

Owner explicitly requested removal of all access requirements before a later live launch. Fixed the shared save gate: mutation Origin restrictions are skipped with authentication; strict field/JSON validation remains. Vercel project SSO protection was set to null and verified; password/IP restrictions were already absent. Reported deployment URL reproduced 403 Access denied before this correction. Existing user values/accounts/schema are preserved. Use the stable production URL: deployment-specific URLs retain immutable old code.

Affected files: server/api.ts, capabilities browser tests, ARCHITECTURE, DECISION_LOG, DEPLOYMENT, TESTING and this status. Passed: lint, typecheck, format:check, db:validate, unit tests (13) and build without database credentials; browser/database suite 22 passed, 14 deliberately skipped (12 authentication-enforcement and two mobile keyboard-entry cases). New checks save and read back values with missing/foreign Origin headers on isolated Development and restore fixtures. Staged scope is reviewed for secrets; no environment files included. Native main deployment and final live checks follow in the delivery response. No new environment values, migration or organizational data edits required. Restore application checks and hosting protection only after an explicit owner instruction; see DEPLOYMENT.md.

## Current review and production rollup - 2026-11-23

The owner authorized review, fixes, updates and production rollup of the merged application. Synced main through `82a44ce` (capability slice PR #3). Authentication remains disabled until explicitly requested otherwise. This supersedes the older no-production-rollout statement for this release; other business slices and navigation changes remain deferred.

Completed fixes: portable build tool invocation with explicit spawn errors; fresh Prisma types during typecheck; ordered autosaves with stale-response protection and confirmed-value rollback; strict calendar dates and unique pillars; target-only edits preserve assessment age/assessor; month-end review arithmetic; URL-preserving pillar switches; URL KPI status/order shared with CSV; local KPIs included in topic exports; visible demo provenance on dashboards/exports; transactional demo loading/cleanup with persistent clear markers and positively identified demo functions. Demo data and account infrastructure are preserved. Legacy demo function creation cannot be proven, so cleanup retains those functions. Test history cleanup is restricted to the fixture's topic.

Affected files: package.json; scripts/build.mts, demo-data.ts, seed-synthetic.mts, clear-demo.mts, clear-demo-data.ts; Overview/Capabilities pages; capability workspace/performance view, scope switcher, demo notice; domain calculations, pillar helper, server capabilities and validation; capability/demo browser tests and unit tests; README and architecture/decision/deployment/testing/status docs. Formatting normalized locally; Git records substantive changes only. No schema, lockfile, environment or credential changes.

Validation: required lint, typecheck, format:check, db:validate and build pass with local environment files and database credentials absent. Thirteen unit tests pass. Browser/database suite against isolated Development: 20 passed, 14 deliberately skipped (12 authentication-enforcement cases while suspended; two desktop-only keyboard cases on mobile). Runtime dependency audit: zero vulnerabilities. Mobile overview screenshot inspected; all navigation routes, drawer behavior and page overflow checks pass. No pending development migrations. Final checks and native production deployment verification follow before completion.

Remaining limits: provisional scale/aggregation/cadence and function-based ownership remain as documented; Framework Alignment and other business modules are still placeholders. Cross-user edits remain last-write-wins. No new production configuration or migration is needed; production retains existing C-06/C-07 preparation. Next task after this release: methodology decisions and a separately authorized next slice, or explicit authentication restoration.

## Prior capability-slice authorization and delivery

Aaron authorized the first capability slice on 2026-11-24 in the project thread: build a working Capabilities assessment (decision card, then "continue your current implementation, including the backend and frontend", using the 30 reference topics, 60 KPIs and maturity scale from the reference review, and supporting future NIST CSF and CJIS mappings). This is a partial R1 slice. It does not authorize other R1 to R5 work, Framework Alignment screens, framework data import, navigation changes (S-05) or production rollout. Branch `claude/project-thread-jdje86` merges Codex's documentation branch `codex/reference-alignment-review` (908402c) so the implementation sits on the reconciled documents.

## Completed in this slice

- **Catalogue:** the original 30 topics (stable codes GV.01 to RR.03, five reference display groups with Respond & Recover combined) and 60 operational KPIs with their pass/fail boundaries and directions, seeded idempotently by `npm run db:seed` from `src/lib/domain/catalogue.ts`. Topic prose is not copied (provenance review pending). Default pillar involvement per topic is provisional and editable.
- **Schema (migration `202611240001_capability_assessment`, additive):** Capability (catalogue entry plus current assessment: applicability, current/target level, scale version, confidence, rationale, review state, target date, accountable OrganizationalFunction, assessor/time), CapabilityPillar (shared, non-exclusive pillar involvement), CapabilityIndicator (KPI with catalogue key, direction, pass/fail boundaries, value, measured date), and empty Framework, FrameworkRequirement (hierarchical) and CapabilityRequirementMapping tables for later NIST CSF 2.0 and CJIS 6.0 references. Check constraints enforce level range and boundary order.
- **API:** `PATCH /api/capabilities/[id]` (editor/admin), `GET /api/capabilities/[id]/history` (all roles), `POST /api/capabilities/[id]/indicators`, `PATCH`/`DELETE /api/indicators/[id]`. Strict Zod input, origin checks, transactional writes with ChangeEvent history (rationale text is recorded as changed, not copied). Catalogue KPIs cannot be deleted.
- **Capabilities screen:** clickable summary strip (assessed, average maturity, below target, KPIs passing, review due, no owner) that applies filters; four views held in the URL: Assessment (keyboard 1 to 5 rating grid grouped by display group, autosave with saved/error state, current-to-target profile, KPI status dots, owner and review age), Targets and gaps (sortable, quarter target dates), KPI performance (all KPIs with performance bands, inline value entry, status filters, worst first), Analysis (maturity by group and by pillar, distribution with table equivalent, strengths, largest gaps, deficiencies, failing KPIs). Search, group and quick filters live in the URL; CSV export of the filtered view; side panel per topic for rating, confidence, review state, rationale, accountable function, target date, pillars, applicability, KPI values and boundaries, local KPIs, framework reference placeholder and history. Viewers see everything read-only.
- **Overview:** rebuilt on recorded data only: summary strip linking into filtered Capabilities views, maturity by group, needs-attention list, maturity by pillar, largest gaps, strengths, distribution, and a compact planned-modules list. Empty state when nothing is assessed. Respects the pillar scope.
- **Visual system:** sequential maturity-level tokens (one hue, light to dark, never a status colour), hatched gap band and unassessed texture, KPI bands in muted status tints always paired with text labels. All colours remain tokens in `globals.css`.
- **Synthetic data:** `npm run db:seed:synthetic` writes deterministic, labelled synthetic ratings and KPI values to development or preview databases only and refuses production.

## Affected files

prisma/schema.prisma, new migration; scripts/seed-foundation.ts, new scripts/seed-synthetic.mts; package.json (script only); src/lib/domain/{catalogue,maturity,capabilities}.ts; src/lib/server/capabilities.ts; src/lib/validation.ts; API routes under src/app/api/capabilities and src/app/api/indicators; src/app/(protected)/capabilities/page.tsx, (protected)/page.tsx, [module]/page.tsx; src/components/analytics/_, src/components/capabilities/_; src/app/globals.css; tests/unit/capabilities.test.ts, tests/capabilities.spec.ts, tests/navigation.spec.ts; docs/ARCHITECTURE.md, DATA_MODEL.md, CALCULATION_METHODOLOGY.md, DECISION_LOG.md, PROJECT_STATUS.md.

## Checks

Passed: `npm run lint` (zero warnings), `npm run typecheck`, `npm run format:check`, `npm run db:validate`, `npm run build` with `.env.local` removed and no database credentials. Unit tests 10/10 (7 new: catalogue counts and boundary order, KPI status at exact boundaries in both directions including the reference 88 at risk / 95 pass fixture, unknown gaps, review cadence calendar boundaries, summary/distribution reconciliation, selectors, input validation). Browser suite 23 passed, 1 skipped (keyboard rating is desktop-only by P-08) against a local synthetic PostgreSQL 16 database at desktop and mobile widths: catalogue loads 30 topics and 60 KPIs; keyboard rating autosaves, survives reload, records assessor and history; anonymous 401, viewer 403, foreign origin 403, invalid levels 400, unknown topic 404, KPI boundary order 400, catalogue KPI delete 409, duplicate local KPI 409; all navigation, overflow and security tests still pass. Screens were inspected at 1440 px for admin and viewer roles.

## Merge with authentication suspension (84a41a1)

Main gained Aaron's temporary authentication suspension after this slice was written. The branch merges it: capability writes accept a null actor (history and assessor are then recorded as System), and capability tests skip login and role assertions while `authenticationDisabled` is true; validation, origin, 404 and KPI rule assertions still run. Re-run after merge: unit 10/10; browser 17 passed, 13 skipped (12 security tests skipped by the suspension, 1 desktop-only), 0 failed. While authentication is suspended anyone who can reach a deployment can change assessments.

## Known limitations and open decisions

- **Provisional, not approved:** scale level names other than Initial and Optimized (Developing, Defined, Managed); unweighted mean aggregation; six/twelve month review cadence (taken from the reference); deficiency = level 1 or 2; default pillar involvement per topic. Each is isolated in `src/lib/domain` and labelled in the UI.
- Owner is the accountable organizational function until person records exist (P-07). No planning cycles yet (P-03): one current assessment per topic, with history in ChangeEvent. Concurrent edits are last write wins.
- Framework tables are empty: no NIST CSF 2.0 or CJIS 6.0 data, mappings or Framework Alignment screens yet.
- **Preview database:** preview builds now migrate and seed the nonproduction database automatically (C-06). If tables are ever missing, Overview and Capabilities show "Database update pending" instead of failing.
- **Production (C-07):** production builds migrate, seed the catalogue and, only into an empty database, load demo data. Remove demo data with `DATABASE_ENVIRONMENT=production ALLOW_PRODUCTION_MIGRATION=true DIRECT_URL=<production direct URL> npm run db:demo:clear`; topics edited in the application are kept.
- **Small screens:** wide tables scroll inside their panels, so phones and narrow laptops no longer zoom out or scroll sideways.

## Next task

Aaron reviews the PR and preview. Then decide the open methodology items above and authorize the next slice (likely person records and planning cycles, then Framework Alignment with authoritative NIST CSF 2.0 and CJIS 6.0 references).

## Previous status — reference alignment review (preserved)

## Authentication suspension - current work

Owner authorized temporary removal of authentication after lockout, including deployment. Changes: shared auth-mode switch; page/API access guards; administrative transaction anonymous actor handling; login redirect; hidden sign-out; disabled auth endpoints; documentation. All visitors have administrative access while disabled. Existing accounts, schema and infrastructure are preserved. R1-R5 remain unapproved. Validation: lint, typecheck, Prisma validation and production build pass without database credentials; all three unit tests and eight anonymous desktop/mobile navigation/access checks pass. Full format:check reports existing issues in 48 untouched files; changed files pass Prettier. Mobile scope test retries its interaction until hydration completes. Authentication-enforcement browser tests are explicitly skipped while the owner-requested suspension is active. Reviewed scoped changes for secrets; no environment files staged. Pushed application commit `84a41a1` to main at the owner's explicit request; native Vercel production deployment reached READY. Verified https://program-compass.vercel.app without cookies: overview and all nine module routes return 200, login redirects to overview, settings API returns 200, auth session endpoint returns 404. Full browser suite: eight passed, twelve authentication-enforcement cases intentionally skipped during suspension. Next task: restore authentication only when explicitly requested; no additional configuration or migration required.

## Prior review authorization and delivery (superseded for authentication only)

Documentation-only reference alignment/corrective review incorporating the subsequent Strategic Planning Scope Correction and latest Framework Alignment and Maturity Assessment Requirements. Stop at plan review. No business development, navigation mutation, migration, infrastructure replacement or production rollout authorized by this review. Foundation Phase 1 is merged on main at `35465f6`; historical preview/merge instructions below are superseded by this verified repository state.

## Completed review work

- Interactively reviewed all seven reference views with Example Corp., all 30 topics/60 KPI names/thresholds, six editor types, roadmap/list, both reports, four framework views, representative filters, KPI recalculation, heat-map drilldown, org-chart owner detail, blank/example switching and one downloaded CSV's columns/rows.
- Created feature-level parity matrix separating implemented foundation, placeholders, missing business features, approved strategic exclusions and unverifiable reference print output. No placeholder is represented as completed functionality.
- Reconciled governing scope: dedicated Framework Alignment with editable requirement applicability/implementation, current/target maturity, observations/history/mappings and full analytical views is core. Reference versions are separate from organizational assessments; shared capability maturity remains authoritative. Enterprise GRC, evidence platforms, audit lifecycles, formal control testing, formal acceptance and continuous compliance monitoring remain excluded; framework assessment/implementation tracking are included.
- Proposed preserving shell/auth/database/deployment and additive domain development; lightweight planning issues replace a standalone enterprise risk module. R1–R5 sequence connects capabilities, context, framework assessment, resources and one three/five-year plan. Estimate 25–40 person-weeks including design/review, subject to documented assumptions.

## Affected files

AGENTS.md, CLAUDE.md; docs/ARCHITECTURE.md, PROJECT_SCOPE.md, FUNCTIONAL_REQUIREMENTS.md, REFERENCE_APPLICATION_REVIEW.md, REFERENCE_FUNCTIONAL_PARITY.md, INFORMATION_ARCHITECTURE.md, DATA_MODEL.md, CALCULATION_METHODOLOGY.md, IMPLEMENTATION_PLAN.md, DECISION_LOG.md, PROJECT_STATUS.md. No application/config/schema/lockfile changes.

## Validation and limits

Passed this delivery: npm run lint, npm run typecheck, npm run db:validate and npm run build with local environment file temporarily removed and database credential variables absent; local file restored afterward. All six existing navigation tests passed against synthetic nonproduction fixtures at desktop/mobile widths: all module routes, drawer dismissal, horizontal overflow, pillar scope preservation and unknown-route 404. All 13 changed documentation files pass targeted Prettier. Full npm run format:check failed on 53 untouched baseline files (including source/config/tests and other docs); no repository-wide reformat was performed. No application/schema/config changes or new tests. Staged documentation is reviewed for secret values and credential files before commit; environment files and initial credentials are excluded.

Reference review is broad but not exhaustive workflow certification. Saved retention/recovery, all valid/invalid save/delete/rename paths, all filter combinations, every export and final print pagination remain unverified. See review log for follow-up evidence. Framework source import/licensing/mapping verification and exact formula choices remain next-phase gates; this review does not claim official mapping accuracy.

## Decisions, configuration and next task

Accepted user scope S-01–S-04 and latest framework clarification; proposed navigation/implementation slices S-05–S-06. No new configuration required. Preserve production/nonproduction separation and existing hardening limitations below. Next: user reviews the corrective plan, closes methodology/schema decisions and explicitly authorizes R1. Claude Code should read the governing corrections and parity matrix before implementation. Do not automatically resume the historical rollout instruction.

## Historical secure persistence record (preserved)

# Previous status

Last updated: 2026-11-23 (America/Chicago).

## Current phase

The user’s Phase 4 request authorizes repository Phase 1 secure persistence only. Claude’s merged IA/UI shell from main at b250020 is preserved; merged into delivery branch codex/foundation-completion before development. No assessment, compliance dataset, workforce calculation, technology or strategy workflows implemented.

## Completed implementation

- Better Auth native login/logout, scrypt passwords, revocable eight-hour database sessions, database login rate limiting, no public registration/SSO/social providers.
- Current-account server role/activation checks on pages and APIs. Administrator, Editor and Viewer permission matrix. Administrator-only accounts/configuration/history, account activation/deactivation and session revocation, last-administrator protection. Operator-only first-admin CLI.
- Prisma foundational models: User, Account, Session, Verification, RateLimit, Organization, Pillar, OrganizationalFunction, ApplicationSettings, ChangeEvent. Reviewed additive migration 202611230001_foundation; applied to isolated nonproduction Neon and seeded without real organizational data.
- Three seeded pillars; Architecture and Engineering are distinct functions. Configurable names, new functions and singleton basic settings. Administrative writes/history are transactional and inputs strictly validated.
- Vercel native Neon integration configured on Free plan in iad1: program-compass-db (production), program-compass-nonproduction-db (Preview/Development). Verified all pooled/direct connections and distinct production/nonproduction endpoints. DIRECT_URL and distinct auth secrets/origins configured per environment; local secrets ignored. Node 24, npm ci and npm run build configured.

## Affected files

Prisma schema/migration/config; scripts for migrations, seed and first admin; server auth/access/API/administration helpers; protected route group, login, settings and API routes; modular authentication/settings/user UI; shell sign-out and response headers; npm manifest/lockfile; Playwright and unit tests; README, AGENTS and shared architecture/scope/data model/deployment/testing/plan/decision/status docs.

## Checks

Passed: lint (zero warnings), TypeScript, formatting, Prisma validation and production build with local environment file removed and no database credentials; 3 unit tests; runtime dependency audit (zero vulnerabilities); Neon pooled/direct SELECT connectivity for Production/Preview/Development; additive migration and idempotent seed on nonproduction.

Final browser run: 18/18 passed at desktop/mobile widths after correcting the duplicate synthetic account fixture. The last-administrator denial was exercised before initial operator account provisioning; future runs only exercise that assertion when their synthetic admin is the sole active administrator. Navigation, responsive drawer/scope/overflow, anonymous denial, login failure/rate limiting, role restrictions, deactivation, expiration, logout and account persistence are covered. Mobile settings screenshot inspected.

## Delivery/configuration state

Implementation committed and pushed as bc1f501. Native Git preview is READY at https://program-compass-git-codex-foundation-60b971-araidatas-projects.vercel.app/login. Production application remains the existing foundation until PR merge. The reviewed additive migration and idempotent seed are applied to both database resources. Hosted preview checks passed: login page, anonymous API denial, administrator sign-in, Settings and logout. Initial Aaron administrator accounts provisioned in both with independent random passwords saved only in ignored .vercel/initial-admin.credentials.txt. No destructive migration/reset executed; secrets excluded from commits.

## Known limitations and next task

Preview/Development share synthetic data; per-feature branches are not configured. Preview auth origin is bound to the delivery branch alias; other branches need their own scoped origin. Runtime still uses provider-issued ownership credentials: restrict database permissions and review audit retention before real organizational data. No email password recovery; authenticated password-change endpoint exists. Pillar scope labels remain canonical foundation labels even if configuration names are edited. Date format is a stored preference for future modules. Person ownership and planning cycles remain designed/deferred.

Next: review PR and perform production application rollout through main. Initial credentials are available in the ignored local file referenced above; no additional infrastructure configuration is required for the delivery branch. Further business modules require separate authorization and methodology decisions.
