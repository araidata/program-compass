# Continuation handoff

## Position team leads and initiative accountable titles (2026-12-04)

Local implementation is complete: Workforce/Settings use position-based Team lead; legacy person assignments survive until explicitly replaced or cleared. Edit initiative has optional Accountable title alongside the existing person, reflected in roadmap/CSV/reports/print. Migrations `202612040005_team_lead_position` and `202612040006_initiative_accountable_title` passed ephemeral local testing and were applied by the native Production deployment. Development was not migrated by this task. Credential-free required checks and 99 units pass; the desktop case passes all 14 routes and workflow assertions, with the documented local runner shutdown limitation. See PROJECT_STATUS for exact restore/QA boundaries. Aaron subsequently requested push to main: application `ba251fa` is READY as `dpl_ATHjtMhxaRVYPwNs9py3TvneVcQq` on the stable site. Read-only live acceptance passed all 14 routes and both new field workflows with zero page errors/API writes. Publication is complete; next is owner use/review. Preserve concurrent publication work from other chats and the user's output/backups/spreadsheets.

## Connected improvement repair (2026-12-04)

Current local work fixes multi-role labor validation on both client and server, uses one draft editor in Capabilities/Roadmap, preserves queued edits on refresh/failure, simplifies details, and connects the timeline/reports to a pure improvement projection. Funding remains explicit. A report-capture transaction leak in workforce method loading is also fixed. Aaron subsequently authorized push to main. No migrations or external database data edits; commit/push and release verification are the current task. See PROJECT_STATUS's repair entry for final verification and next task; older statements that scenarios/reports are connected only in the forecast footer are superseded by this repair.

## Position Status (2026-12-04)

Position State and Incumbent are replaced by Position Status across the app (commit 3f8014f; see PROJECT_STATUS). Migration `202612040004_position_status` is applied to Development (backup `outputs/backups/pre-position-status-2026-12-04.json`) and verified against real data. Pushed and deployed (`4391414`); Production migrated and its 11 positions set to Filled. Review items resolved and all synthetic data removed from Development on 2026-12-04 (PROJECT_STATUS top section; backups in `outputs/backups/`). Resume: run the workforce/acme e2e specs.

## Improvement-driven capability planning (2026-12-04)

The capability slide-out has Assessment, Deficiencies and Improvements tabs. Improvements (Initiative records) drive labor, technology cost, readiness, the quarterly forecast, team demand and FTE through `src/lib/domain/improvements.ts`. Roadmap shows "Team demand and capacity" and "Improvement forecast".

Migration 202612040003 is applied to Development only, after a JSON backup. Everything is local and uncommitted; commits and pushes need Aaron's direct go.

Open items:

- No team has filled capacity yet, so forecasts show "Capacity unknown".
- `navigation.spec.ts` `/reports` timing (pre-existing).
- `context.spec.ts` rewrite.
- Scenario planning on improvements is deferred.

See PROJECT_STATUS and ARCHITECTURE.

## Capability deficiencies (2026-12-04)

Optional component assessments are replaced by Deficiencies (planning-issue records linked to a capability) that business objectives and initiatives address; the capability panel is wider. Additive migration 202612040002 is applied to Development only. Local and uncommitted; commits and pushes need Aaron's direct go. Open item: `context.spec.ts` needs rewriting for the Objectives table (pre-existing). See PROJECT_STATUS.

## Cobalt UI modernization — Phase 4 (2026-12-03)

Aaron authorized Phase 4 ("Start Phase 4"). All 14 routes are on the Cobalt component system; `.legacy-workspace` is gone and page-specific CSS lives in `src/app/styles/pages.css`. Changes are local and uncommitted; commits and pushes need Aaron's direct go in this thread. Open item: `navigation.spec.ts` main navigation test times out waiting for `/reports` after a click (server capture about 4.5–5 s against a 5 s budget); everything else in the desktop suite passed or was fixed and re-verified (see PROJECT_STATUS). Phase 5 (1920/2560 QA, axe, print/PDF) remains. DESIGN_SYSTEM documents the new table/toolbar primitives, ViewTabs toggle mode and labels helpers.

## Cobalt UI modernization — Phase 3 checkpoint (2026-12-03)

Aaron approved a staged modernization (light shell, Cobalt light default plus dark theme, domain navigation, Ctrl/⌘K palette, no synthetic-data notices) and asked to push to main when complete. Phase 3 (design system, shell, Overview, Capabilities) is implemented; required credential-free checks, 64 units and the full desktop suite (28 passed, 6 auth skips) pass. DESIGN_SYSTEM is the visual authority; PROJECT_STATUS records the exact checks and gaps. Phase 4 (migrate the other 11 pages and delete `.legacy-workspace` CSS page by page) and Phase 5 (QA at 1280/1440/1920/2560, axe, print) are not authorized until Aaron reviews Phase 3. Do not re-add demo notices; keep test-facing labels listed in the plan.

## Capability revision published and verified (2026-12-03)

Aaron requested push to main after local acceptance, superseding the no-deployment boundary below. Application `56ad60a956ac57f3ff757f44cdd6ac7d49f603c2` was pushed; Vercel reports successful deployment at [the release](https://vercel.com/araidatas-projects/program-compass/4F7E5F4HgYJAskf48NgBExst8z4V), and the stable site serves 44 capabilities. Fresh read-only acceptance passes all 14 desktop routes, 9/7/19/5/4 grouping, original 30 IDs/person ownership/target-date preservation, seven intended rating resets, 60 reported KPIs, immutable 30-capability Acme capture and unchanged connected Acme 24-slot/five-scenario structure. Screenshots inspected; zero page errors/API writes. No production mutation fixtures or provider-log inspection. PROJECT_STATUS records exact boundaries. User spreadsheets/outputs/environment/source artifacts remain excluded/preserved. No unfinished publication task; next is organizational reassessment/mapping review.

## Capability revision — local verification complete, no deployment (2026-12-03)

The supplied revision is implemented: 44 standard capabilities (9/7/19/5/4), exact 0–5 definitions with separate Not Assessed, signed gaps, independent planning dimensions, editable ownership and optional component records. Four additive migrations 202612030003–006 are applied to Development only. Preserve original IDs/history/KPIs/captures and the archived SOC; do not rerun source-only or old 30-topic seeding. Source imports translate old display codes without copying broad maturity ratings. CAPABILITY_REVISION contains the full map and 22 reassessment flags.

Credential-free required checks/build and 64 units pass. All 28 active desktop cases have passing evidence across full/corrective runs with six standing auth skips; the final focused run passed 12 cases, including all 14 routes, target zero, component reorder/add/remove, guided plan and report/exchange. Old/fresh migrations, repeat seeding and exact 59-table restore pass. The final desktop table/detail/component views, all six executive PDF pages and representative management pages were inspected. PROJECT_STATUS has exact verification boundaries. Environment files were restored, staged changes remain empty and user spreadsheets/source artifacts/outputs are preserved. No production changes, commit, push or deployment. Next: organizational reassessment/mapping review or separately requested rollout; no unfinished implementation task remains for this revision.

## Acme owner correction — published and verified (2026-12-03)

The owner rejected the source-only release. Earlier completion claims below are superseded. Read PROJECT_STATUS correction first. A JSON source model alone is not a program assessment. Connected Development data now populates existing context, positions, responsibilities, technology, activities, initiatives and five funding alternatives; current name and captured global cycle are Acme. Preserve all existing observations/accounts/user records. Credential-free checks, 59 units and isolated migration/restore pass. Desktop acceptance passes across the full focused run/corrective rerun, including all 14 routes and named Acme with core records/report totals. Application f28baf1 reached READY in Production as dpl_F2cQ6KJAtgXdGcwj4tM6FX7rSmSX. Fresh read-only acceptance passed the actual Acme current/global cycle and connected core modules, first-year cost reconciliation, all 14 desktop routes and exact preservation of existing people/capability ownership. Screenshots inspected; zero page errors/API writes. The software correction is complete. Next is organization-led evidence/input validation; do not convert 17 into a validated requirement or 24 into a recommendation. This evidence follow-up is documentation only.

## Acme released and verified — 2026-12-03

Aaron requested push to main and an assessment named Acme. Application `eb54cc2` reached READY as production `dpl_Dag3GHcmikD8rg6jeHMe1i9YoWFt`, with migration and source import confirmed. [Acme](https://program-compass.vercel.app/workforce?view=assessment) exists once as `8af0094f-ee5f-4d78-bf55-b80d56501763`. Source artifacts are byte-identical; idempotent import preserves data/custom titles and resolves the original source through history. Development retains its existing identity after rename. Required credential-free checks/57 units and both focused desktop tests passed; read-only live verification passed 14 routes, source/scenario/phase/report checks, zero page errors/writes, and visually inspected 1280 px screenshot. Concurrent PR.14 edits predating the migration were preserved and account for the baseline hash difference; all other workforce/ownership values reconcile exactly. Existing database deprecation notices remain maintenance only. This supersedes the earlier no-deployment/operator-only boundary below. Next: organizational evidence validation; no unfinished release task. Subsequent release-evidence documentation has equivalent application code.

## Revised workforce assessment — local implementation (2026-12-02)

The replacement `plan/Program_Compass_Workforce_Spec.md` and version-2 JSON govern this extension. Database-backed Workforce assessments separate reconstructed role-group planning from actual occupancy/capacity, preserve SOF/data/navigation and add editable scenarios/assumptions/shared workload/one three-/five-year plan with captures/reports/interchange. Development migration/import completed; Production is untouched and deployment excluded. Credential-free required checks, 56 units and the final six-case desktop suite pass, including all 14 routes, migration replay/relational restore and existing workforce/capacity/finance behavior; screen/management print-section screenshots were inspected. Read PROJECT_STATUS and WORKFORCE_ASSESSMENT_2026-12-02 for mapping, totals, caveats and separation of full-budget alternatives from itemized finances. Source import is explicit/idempotent, absent from builds. No automatic conversion into approved/filled/vacant positions or validated staffing requirements. Next: organizational evidence/input validation; rollout only on separate owner instruction. No unfinished implementation/acceptance task remains.

## Premium redesign deployed — 2026-12-02

The approved Dark Shell + Light Workspace implementation and local acceptance are complete: shared desktop polish, Overview analytical visuals, six-page executive board brief, complete management detail and six-step three-year scenario planning. Credential-free required checks/build and 48 units pass; all 24 active desktop cases have passing evidence across the full run/corrective reruns, with six intentional auth skips. All six executive PDF pages and management pages 1/44/87 were visually inspected. PROJECT_STATUS records the exact boundaries, fixes and files. No schema/dependency/auth/infrastructure changes. Aaron subsequently requested push to main: application `4b62834` reached READY as `dpl_3pvqksZQcN7Nub5pwmCB5zmPSrNe`, serving the stable alias. Fresh read-only production checks passed all 14 routes, six executive sections and guide entry, with zero page errors/writes; 1440 px Overview screenshot inspected. Preserve the earlier documentation reconciliation, `plan/` seed and unrelated `outputs/` artifacts. Next: organizational planning/input review or separately authorized operational work; no unfinished implementation/release task remains for this redesign.

Updated 2026-12-02 (America/Chicago). The approved eight-milestone application, in-product guidance and assessment-first sidebar are implemented and recorded as deployed/verified on 2026-11-24. There is no unfinished approved development slice to resume. [PROJECT_STATUS.md](PROJECT_STATUS.md) is the current delivery ledger; [COMPLETION_CHECKLIST.md](COMPLETION_CHECKLIST.md) contains acceptance evidence.

## Start here

Read PROJECT_SCOPE, FUNCTIONAL_REQUIREMENTS, ARCHITECTURE, PROJECT_STATUS, IMPLEMENTATION_PLAN and DECISION_LOG before changes. Scope, behavior and technical architecture have separate authorities. Follow the current owner request, preserve existing entered records/accounts, and inspect the actual working tree and remote state before any release. The documentation review baseline was local commit `665377e`; old session IDs and earlier “next” instructions are inactive.

Capability assessment is the primary entry point. Business Context supports prioritization without blocking assessment. Responsibilities, capacity, funding and data exchange are direct sidebar destinations; [INFORMATION_ARCHITECTURE.md](INFORMATION_ARCHITECTURE.md) lists all 14 routes. The three-year plan is the detailed first three years of the shared five-year planning horizon.

## Standing constraints

- Desktop only, 1280 px and above; retain keyboard access, labelled controls, readable tables and WCAG AA contrast. No mobile work or mobile test projects.
- Authentication, roles and mutation Origin gates stay suspended until Aaron explicitly requests restoration. Preserve the existing implementation and accounts.
- Preserve native GitHub/Vercel/Neon infrastructure, npm lockfile and additive migration history. No resets, broad cleanup, production fixtures or invented organizational inputs.
- Keep strategic-planning scope; no enterprise risk/audit/evidence/certification workflows or unrequested AI/integrations.
- Use Development-only database tests. Follow [TESTING.md](TESTING.md) and [DEPLOYMENT.md](DEPLOYMENT.md); local/CI builds require no database, while Vercel uses the approved migration/seed exception.

## Remaining work categories

There is no pending implementation or release action from the eight milestones or navigation/guidance corrections. The actual operational backlog is sensitive-data security review, restricted runtime credentials, external audit retention and dependency maintenance; authentication restoration needs explicit owner direction. Shared synthetic Preview/Development isolation and declared finance/import/history limits remain documented constraints. Organizational inputs and provisional-method validation are usage/configuration work, not missing modules. See PROJECT_STATUS for the complete limits and evidence dates.

## Verification and release evidence

Earlier provider-verified application release (superseded by the premium release above): sidebar commit `9522167cbddbfbdbc3f847cadf78af4dcc889232`, READY deployment `dpl_GembkGWVfHNQbjXsMYeSKFV22qLh`, stable [Program Compass](https://program-compass.vercel.app). Last full business acceptance: 22 desktop passes, six intentional auth skips; latest application unit count: 42. Required credential-free checks passed for that release. The 2026-12-02 documentation pass also passed the required credential-free checks, 42 units and a fresh read-only 14-route desktop walkthrough. No cycles were available on Production; the full mutation/restore suite and provider/runtime inspection were not repeated. PROJECT_STATUS records exact boundaries; do not describe historical full acceptance as newly rerun.

Full earlier handoffs, migrations, partial ledgers, release logs and superseded session/next-action details remain available as [historical continuation](history/CONTINUATION.md) and [historical status](history/PROJECT_STATUS.md). They are evidence, not active instructions or an unfinished backlog.
