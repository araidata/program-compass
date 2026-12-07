# Phase 5 handoff: AI-Powered Program Development & Strategic Planning

Prepared 2026-12-06 for Codex. Read [AGENTS.md](../AGENTS.md) first. This page points to the authorities; it does not repeat them.

## Where things stand

- **Code:** `main` = `f5ce6c0`. Production (Vercel `program-compass`, https://program-compass.vercel.app) auto-deploys from `main` and was verified after that push. The branch `codex/financial-department-and-budget-selectors` has the same commit.
- **Checkpoint tags on GitHub:**
  - `phase1-planning-requirements`
  - `phase2-funding-coverage`
  - `phase3-inherited-assumptions`
  - `phase4-results-first-plan`
  - `upstream-entry-simplification`
  - `roadmap-integrity`
- **Databases:**
  - Production: Neon `icy-glade-34064187`.
  - Development and Preview share Neon `sweet-grass-59000904`. That is the `.env.local` database, and it holds the owner's real working data.
  - Latest migration on both: `20261206200000_pillar_labor`.
  - Phases 1–4 added no migrations.
- **Hosted builds:** `scripts/build.mts` runs `migrate deploy` and the seed for Vercel Preview and Production builds. See [DEPLOYMENT.md](DEPLOYMENT.md).
- **No Phase 5 work has started.** The owner hasn't approved a Phase 5 design yet. Agree the design before building.

## Architecture (authorities)

- **Stack:** Next.js 16 App Router, Prisma (`src/generated/prisma`) with the Postgres adapter, Neon, Vercel. No AI SDK is installed yet.
- **Overview:** [ARCHITECTURE.md](ARCHITECTURE.md). Decisions and their reasons, newest first: [DECISION_LOG.md](DECISION_LOG.md).
- **Other references:**
  - Requirements: [FUNCTIONAL_REQUIREMENTS.md](FUNCTIONAL_REQUIREMENTS.md)
  - Navigation: [INFORMATION_ARCHITECTURE.md](INFORMATION_ARCHITECTURE.md)
  - UI: [DESIGN_SYSTEM.md](DESIGN_SYSTEM.md)
- **Layers:**
  - Pure calculation in `src/lib/domain/*`. No I/O; unit-tested in `tests/unit`.
  - Persistence and validation in `src/lib/server/*`.
  - Route handlers in `src/app/api/*`.
  - Pages in `src/app/(protected)/*`.
  - Client workspaces in `src/components/*`.
- **Fiscal convention:** federal. Fiscal years start in October and are named by their ending year: FY2027 = Oct 2026 – Sep 2027.
  - Use `fiscalYearStartIso`, `fiscalCalendarYear` and `fiscalYearFirstMonth` in `src/lib/domain/improvements.ts`. Never `Date.UTC(startYear, …)`.
  - Scenario `startYear` and `methods.planStartYear` are FY labels.

## Data model

The schema is [prisma/schema.prisma](../prisma/schema.prisma), with 54 models; the field guide is [DATA_MODEL.md](DATA_MODEL.md). Main relationships:

- **Strategy:** `BusinessObjective` ↔ `Capability` through `ObjectiveCapability`.
  - Objectives link deficiencies (`PlanningIssue`) and improvements.
  - `Capability` holds current and target maturity, exposure and its accountable position.
- **Improvements:** `Initiative` links to:
  - capabilities and their uplift, through `InitiativeCapability`
  - technologies and positions
  - prerequisites (`dependencyIds`)
  - team labour (`InitiativeTeamEffort`)
  - deficiencies and objectives

  Lifecycle comes from `improvementStage` and `committedWork` in `improvements.ts`.

- **Resources:**
  - `WorkforceDepartment` → `Pillar` → team (`OrganizationalFunction`) → `Position`. Positions carry a `JobGrade`, status and dates. `BauWork` is recurring workload.
  - `Technology`: state (baseline, proposed or retired), product options, alternatives and replacement.
  - `RenewalObligation` and `RenewalCycle`.
- **Finance:**
  - `AnnualBudgetPlan`, `AnnualBudgetLine` and `AnnualBudgetAccount`: the annual submission.
  - `FinancialCost`.
  - `PlanningScenario` with its `ScenarioItem`s (improvements chosen), `ScenarioBudget` (an optional funding target used only for comparison) and `AnnualCapabilityTarget`.
- **History:**
  - `PlanningCycle` and `CapabilitySnapshot`: frozen captures. Never recompute them.
  - `ChangeEvent`: the audit trail.

## Calculation engines (all in `src/lib/domain`)

| Concern                                                                                     | Entry points                                                                                                                                     |
| ------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------ |
| Plan requirements: derived technology, positions, prerequisites, alternatives, replacements | `plan-requirements.ts` (`planRequirements`)                                                                                                      |
| Cost and funding by FY, Annual Budget matching, coverage                                    | `finance.ts` (`costLines`, `annualCost`, `scenarioReport`), `plan-funding.ts`, `budgets.ts`, `budget-calculations.ts`, `renewal-finance.ts`      |
| Resource schedule: monthly capacity, allocation, tie-breaks                                 | `resource-schedule.ts` (`resourceSchedule`), `scenario-schedule.ts` (`scenarioSchedule`), `team-capacity.ts`, `capacity.ts`, `capacity-strip.ts` |
| Staffing need (FTE to meet intended dates)                                                  | `plan-need.ts` (`staffingNeed`)                                                                                                                  |
| Maturity                                                                                    | `maturity.ts`, `maturity-projection.ts`, `capability-assessment.ts`                                                                              |
| Roadmap model and layout, intended vs committed timing                                      | `roadmap-layout.ts`, `improvement-plan.ts` (`improvementTiming`), `src/components/planning/roadmap-model.ts`                                     |
| Scenario assumptions (inherited from Settings and Workforce)                                | `scenario-assumptions.ts`, `scenario-workspace.ts`, `methods.ts`                                                                                 |
| Compensation and labour                                                                     | `compensation.ts`, `labor.ts`, `position-status.ts`                                                                                              |
| Reports                                                                                     | `reports.ts`, `executive-report.ts`, `report-presentation.ts`                                                                                    |

Methodology: [CALCULATION_METHODOLOGY.md](CALCULATION_METHODOLOGY.md) and [FINANCIAL_INTEGRATION.md](FINANCIAL_INTEGRATION.md).

## Reusable services

- **Loaders:** `src/lib/server/{planning,finance,workforce,budgets,capabilities,context}.ts`.
  - Read endpoints: `/api/planning`, `/api/finance`, `/api/workforce`. They return the inputs the domain functions take.
  - An AI feature should call the same domain functions rather than re-deriving numbers.
- **Writes:** go through the existing server modules, which apply validation, revisions and `ChangeEvent` logging.
- **Other services:**
  - Search: `search.ts`
  - Captures: `capture.ts`, `snapshots.ts`
  - Data exchange: `exchange*.ts`
  - Spreadsheet import: `spreadsheet-*.ts`
  - Errors: `errors.ts` (`HttpError`)

## Phases 1–4 and upstream simplification (summary)

Details are in the DECISION_LOG entries dated 2026-12-05 and 2026-12-06 and in [CONTINUATION.md](CONTINUATION.md).

1. **Phase 1:** scenarios are built by choosing improvements. Commitments (Workforce positions, renewals, existing technology, BAU) are always included. Technology, positions and prerequisites are derived from the chosen improvements.
2. **Phase 2:** funding is never a gate. New non-personnel spending is matched automatically to Annual Budget lines, and coverage reads Approved, Submitted, Draft or Not yet requested.
3. **Phase 3:** scenario assumptions are inherited from Settings and Workforce. The per-scenario overrides were removed.
4. **Phase 4:** the plan leads with results. Tabs: Plan, Timeline and capacity, Outcomes, Compare. "What this plan needs" shows, by FY, cost, funding coverage and FTE needed. Each scenario has its own priority.
5. **Upstream simplification:** each fact is entered once and inherited or derived everywhere else. Removed fields are kept in storage.
6. **Roadmap integrity:**
   - One date pair per improvement: Intended for proposed or planned work, Committed only for approved, in-progress or completed work.
   - Fiscal labels follow the ending-year convention.
   - A selected scenario drives the whole Roadmap.
   - Pre-plan dates of unfinished work move to the plan start.

## Must preserve

- **Authentication:** stays suspended by standing owner instruction. Don't re-enable it or change accounts.
- **Never write from a scenario** to Technology, Renewal or Workforce records.
- **Never put test data** in Development or Production. Use the PGlite harnesses in [TESTING.md](TESTING.md).
- **Production:** no Production migration or manual operation without the owner's direct approval. Hosted builds already migrate on deploy.
- **Commits and pushes:** need the owner's direct approval in the thread. `main` is Production.
- **Calculations:** Decimal rounding, frozen captures and audit history; each shared resource is counted once.
- **Timeline features:** objective lanes, dependency highlighting, hover cards, capacity strip, filters, presentation and print/export.
- **AI output:** should be proposals the user accepts through the existing write paths, never silent edits.

## Outstanding defects and technical debt

- **Tests:** none failing. `npm run verify` passes, apart from formatting of the untracked `.claude/launch.json`. Isolated desktop suite: 51 passed; 6 are skipped until authentication returns. The full suite was last run at `7b9c4ba`; the later `f5ce6c0` table fix was checked in the browser only.
- **Development data gaps:**
  - 24 of 26 positions have no team, so team capacity reads 0.
  - There are no cost figures, so funding rows read Unknown.
- **Production scenario:** one saved scenario (`56d3ba71…`, start 2027) now reads as FY2027–FY2031. The owner should confirm that's intended; its funding limits are blank.
- **Guide gaps:**
  - The in-app guide still lacks Annual Budget, Maintenance & Renewals, export and restore, Settings and Overview sections.
  - Its Reports step still places Capture cycle in Capabilities; it is actually in the top bar.
- **Other debt:**
  - pg "concurrent query" deprecation warnings.
  - Six moderate npm audit advisories through archive and glob helpers.
  - Untracked `prototypes/access-worlds/` can break repository-wide lint.
  - Roadmap List view (`roadmap-list.tsx`) and Overview use calendar-year windows (`Date.UTC(startYear, 0, 1)`), unlike the fiscal Timeline.

## Uncommitted and unrelated work (preserve; do not commit)

- **`docs/CONTINUATION.md` working-copy edits** from another session: the "Deferred" line and the "Kinetic compass" paragraph about its prototype.
- **Untracked files:**
  - `.claude/`
  - `prototypes/` (another session's compass prototype, port 4179)
  - `Program_Compass_Assessment*.xlsx` (private owner workbooks, plus `~$` lock files)
- **Gitignored:** `outputs/` (evidence and screenshots) and the `.vercel/*.secret` files. Never print or commit their contents.
