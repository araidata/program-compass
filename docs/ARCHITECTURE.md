# Architecture and development guide

## Authority and boundaries

The 2026-12-04 owner correction replaces framework/compliance management and employee-based planning with capability improvement and position-based strategic planning. PROJECT_SCOPE owns scope; FUNCTIONAL_REQUIREMENTS owns behavior; this file owns technical decisions. PROJECT_STATUS records actual delivery and checks. Earlier architecture is historical, not an active compatibility contract.

Program Compass is one desktop-only Next.js App Router application: Node 24, strict TypeScript, React, Tailwind/Cobalt UI, Prisma 7 and PostgreSQL. Use npm and package-lock.json. Preserve native GitHub/Vercel/Neon deployment and authentication infrastructure. Do not introduce another application framework, service layer or authoritative browser storage.

## Source map

| Change                                    | Primary files                                                                                                                                                                  |
| ----------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Catalogue and maturity definitions        | src/lib/domain/capability-catalogue.ts; maturity.ts; capability-assessment.ts                                                                                                  |
| Capability editing and persistence        | src/components/capabilities/assessment-tab.tsx; capability-panel.tsx; capability-workspace.tsx; src/lib/server/capabilities.ts; src/lib/validation.ts                          |
| Deficiencies and improvements             | src/components/capabilities/deficiencies-tab.tsx; improvements-tab.tsx; src/components/planning/planning-workspace.tsx; src/lib/domain/planning.ts; src/lib/server/planning.ts |
| Position/team/BAU configuration           | src/lib/domain/workforce.ts; position-status.ts; team-capacity.ts; workforce-configuration.ts; src/lib/server/workforce.ts; src/components/workforce                           |
| Annual workload and constraints           | src/lib/domain/capacity.ts; src/lib/server/capacity.ts; src/components/planning/capacity-workspace.tsx                                                                         |
| Improvement capacity and timing           | src/lib/domain/improvements.ts; improvement-plan.ts; src/lib/server/improvements.ts                                                                                            |
| Products, budgets and five-year scenarios | src/lib/domain/finance.ts; src/lib/server/finance.ts; src/components/planning/finance-workspace.tsx; plan-builder.tsx                                                          |
| Overview, reports, CSV and print          | src/app/(protected)/page.tsx; src/lib/domain/reports.ts; report-presentation.ts; src/components/planning/reports-workspace.tsx                                                 |
| Captures and data exchange                | src/lib/server/capture.ts; snapshots.ts; exchange-core.ts; exchange-validation.ts; exchange-references.ts                                                                      |
| Navigation, guidance and presentation     | src/lib/navigation.ts; planning-guide.ts; src/components/shell; docs/DESIGN_SYSTEM.md                                                                                          |
| Database and operator work                | prisma/schema.prisma; prisma/migrations; scripts/seed-foundation.ts; seed-references.ts; backup-database.mts; prepare-clean-reset.mts; apply-clean-reset.mts                   |

For a routine edit, read this guide and the current status, then inspect only affected modules and their callers/tests. Read other authorities when scope or behavior changes. A full inventory is appropriate for stabilization or shared structural changes, not every small request. Avoid duplicate implementations, unnecessary abstractions and compatibility for explicitly retired functionality.

## Authoritative relationships

The Prisma schema is the database authority. Capability holds its current assessment; there is no second scoring table. Shared PlanningIssue deficiencies and Initiative improvements use explicit joins to capabilities/objectives and to each other. Initiative links shared Technology records, dependencies and position requirements. A technology has product options and an explicit selection.

Position is the authority for title, team, reporting, status, FTE, costs and productive hours. OrganizationalFunction is shown as Team. Capability.ownerPositionId and existing ownerId fields on objectives, responsibilities, deficiencies, technologies and improvements reference Position. Team lead references Position. Identical titles never merge identities or capacity. CapacityAssignment and SkillObservation reference Position, not Person. User/Account/Session remain separate login infrastructure.

InitiativeTeamEffort is an improvement-owned labor breakdown, with an optional Position FK or whole-team estimate, hours and timing. Its surrogate ID supports relational restoration, and a unique improvement/position constraint prevents duplicate assignments. Position choice is restricted to its actual team. Role wording derives from the position, not a second entered identity. BauWork records recurring hours per position. Both tables belong in export/restore; load parents before children, defer team lead/position reporting FKs, and replace imported improvement-owned labor links transactionally.

The duplicate WorkforceAssessment JSON planning model is retired. Current capacity, budget and organizational configuration moves to ApplicationSettings.workforceConfiguration; live positions and financial scenarios are the sole planning records. Source-model roles or scenarios cannot repopulate the application.

## Assessment and unknowns

The canonical catalogue has 45 capabilities: 9 Govern, 7 Identify, 19 Protect, 6 Detect, 4 Respond & Recover. Codes are internal identifiers, not regulatory requirements. PR.11 is removed; PR.20 is Email Security; DE.06 is the restored SOC, preserving its original ID. Other definitions and IDs are preserved. Retire components, archived legacy classes and historical scale compatibility. Legacy free-text ownership classifications survive only in configuration history; new ownership uses team/position FKs.

Use the exact approved 0–5 maturity definitions with separate null Not Assessed. Averages include assessed zero and exclude null. Gaps require both current and target. Completion is a count/denominator, not maturity performance. Coverage, exposure, priority and planning decisions are independent. Forecasts and completed work never write actual assessments. Planning-method versions retain assumptions and freeze with future captures; scale definitions cannot be edited.

## Calculations entered once

- Improvement labor: sum the position/team breakdown when present; otherwise use the summary estimate. Never add both. Clearing the final breakdown clears its synchronized estimate instead of leaving stale demand. Capability/deficiency links never multiply work.
- Team gross capacity: sum Filled position FTE × entered productive hours. Vacant/future/proposed/conditional/eliminated positions provide no staffed capacity. Missing productive-hour settings stay unknown. BAU reduces available hours; dated improvement demand is prorated across years. Team shortfall converts to additional FTE using the configured productive-hours assumption, with unknowns disclosed.
- WorkActivity annual demand: (volume × frequency × hours/unit + fixed + project hours) × growth − distinct outsourced − distinct automated hours. Missing inputs remain incomplete; reductions cannot exceed gross demand. Dated assignments use productive hours × allocated FTE × inclusive calendar-day fraction, including leap years. Reject overlapping allocations above position FTE. Do not add this responsibility-workload view to the separate improvement/team view.
- Coverage, expertise and separation constraints count unique filled positions and their position-based observations. They are independent constraints, not extra additive workload FTE.
- Forecasts use priority/dependencies and available team hours across 20 quarters. Desired, forecast and committed timing stay distinct. Unknown capacity, missing estimates, blocked dependencies and work beyond the horizon remain explicit. This is a deterministic planning aid, not an optimizer or staffing approval.
- Financial costs use one Decimal path, source identities and cents-rounded annual lines. Selected product options replace estimates; unselected alternatives are excluded. Shared positions/technology count once, independent of mapping counts. Distinguish baseline, incremental, once/annual costs and savings. Missing amount/date/currency is incomplete, never fabricated zero. No currency conversion.
- Scenario inclusion/timing is explicit, with one five-year horizon and detailed years 1–3. An improvement does not fund itself. Management reports include all scoped improvements; executive priorities remain scenario-selected. Settings budget configuration is context, not automatically approved funding.

## Persistence and API conventions

Route handlers in src/app/api stay thin. Pure validation/calculations belong in src/lib/domain; persistence, locks and transactions belong in src/lib/server. Reuse calculations across UI, CSV, reports and print. Preserve strict Zod envelopes, sanitized errors, revision-conflict 409s, transactional change history and domain locks. Capability autosaves retain their ordered save queue/retry semantics; do not claim concurrency guarantees beyond those implemented.

Captures freeze methods and current business modules under repeatable-read. Capture/report workloads include only referenced NICE definitions and relationships, avoiding repeated transmission of the entire 2,269-element/5,864-relation catalogue. The live workforce editor still loads the full pinned reference. NICE describes work/skills, not regulatory controls or staffing ratios.

Relational interchange allowlists matching-schema business tables, excludes login credentials/accounts/sessions, validates references/methods/allocations and uses rollback preview then atomic apply against unchanged input/workspace hashes. Full recovery backups are separate: they include login tables and remain private and ignored. Retired-schema exports do not get compatibility adapters.

Spreadsheet entry has a separate versioned contract in `src/lib/domain/spreadsheet-contract.ts`. Server-side ExcelJS generates and reads typed .xlsx values; the pure spreadsheet compiler merges explicit edits over current planning records and validates the resulting graph. Workbook namespace/type/key hashes produce deterministic new UUIDs; existing edits require revisions. Templates expose current planning fields rather than database tables. Blank/omitted inputs preserve values; explicit clear/remove instructions are required.

`src/lib/server/spreadsheets.ts` reuses chunked DataUpload transport, ImportPreview storage, business-table locks and whole-business hashes. Preview rehearses transaction-scoped planning persistence and rolls it back; apply uses only the reviewed planning operations, never relational restore. `spreadsheet-persistence.ts` loads parents before children/joins. Validated new-record-only batches use bulk inserts plus parameterized, allowlisted relationship inserts; mixed create/update batches retain the shared revision-aware planning writer. The compiler validates the complete graph against the locked snapshot; database FKs and one transaction enforce atomicity, with per-record before/after history. No schema migration or new service is required.

Ignore annotation relationships in an in-memory ZIP copy when reading a workbook: ExcelJS otherwise assumes its own comments/VML package paths and rejects valid files saved by other editors. Cell values and original files remain unchanged, including formula/error cells which validation still rejects. JSZip is declared directly at its existing locked version. Record-content comparison canonicalizes nested object keys because PostgreSQL JSONB changes property order; product array order and every entered value remain significant. ExcelJS/JSZip stay out of client bundles; shared client imports use the contract or type-only references. SPREADSHEET_IMPORT documents limits and editing semantics.

## Initialization, checks and reset

Local/CI build generates Prisma and compiles Next.js without a database. Hosted preparation applies reviewed migrations and seeds foundational configuration plus NICE only. Acme, synthetic and source workforce imports are removed. Fresh observations/targets remain null. Repeated seeding preserves configuration and creates no assessments, initiatives or scenarios.

Use npm ci; npm run dev; npm run verify (credential-free lint, typecheck, format:check, db:validate, units and build); npm test; and targeted desktop Playwright tests against an isolated local database. TESTING describes acceptance. Generated Prisma, .next, node_modules, outputs, backups, logs and test results are excluded from routine analysis; never commit secrets. Source, migrations and tests remain visible.

The guarded 202612040007_strategic_stabilization migration intentionally breaks retired models. Never rewrite earlier applied migrations. RESET_REVIEW requires a recoverable backup, exact target, reviewed plan hash and owner confirmation. Apply checks unchanged table fingerprints, locks application tables and commits migration plus ledger atomically. Mismatches/failures roll back. Normal builds cannot approve this reset. Development precedes Production; coordinate Production with the verified matching application and retain a full recovery backup.

Authentication/role/Origin enforcement remains suspended under the standing owner instruction; accounts and security history survive. Restore enforcement only on an explicit request. PROJECT_STATUS records other operational limitations.
