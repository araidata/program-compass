# Organizational authority remediation implementation plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task by task. Read the plan ledger before resuming; do not repeat completed stages.

**Goal:** Resolve all confirmed O01–O24 defects through the existing saved Workforce hierarchy while preserving source data, planning functionality and visual design.

**Architecture:** Persistent department/pillar/team/position IDs and existing FKs remain the only organizational authority. Extend existing native readers, hierarchy/context helpers, validators and calculations; remove active name/catalogue authority. Saved keys remain immutable route/serialization identifiers resolved against actual saved rows. No new registry, tables, classifications or configuration screens.

**Tech stack:** Existing Next.js/React/TypeScript/Prisma/Postgres, npm and committed lockfile.

**Spec:** ../specs/2026-12-08-org-authority-remediation.md (owner's verbatim approval). Audit: C:/Users/Aaron/Projects/program-compass/outputs/org-authority-audit-20261208/Assessment.html and Mapping inventory.csv.

## Global constraints

- Dedicated branch `codex/org-authority-remediation`, existing isolated worktree C:/Users/Aaron/.codex/worktrees/team-allocation-import/program-compass; base3faea760af7fec26bee5c6da23bd0d612a0ff028. Preserve original checkout and existing handoff edits.
- No Production deploy, main merge/push, Production schema or record edits. Final owner approval is required after verified Development evidence.
- Preserve Production independently:28objectives/92initiatives/379allocations/32092implementation/1585monthly/2departments/5pillars/26teams/130positions/28budgetlines/19renewals. Do not restore removed1.2Leadership16h.
- Preserve Development independently:28objectives/92initiatives/380allocations/32108implementation/1585monthly/2departments/8pillars/35teams/144positions; other records/IDs/amounts/statuses/BAU/history unchanged, except approved capacity edits below.
- Active Development gets no synthetic fixtures. Test data and mutation rehearsals use isolated loopback databases only. Development application validation uses existing data read-only unless an exact approved operation is applied.
- Budget/Maintenance bucket, layouts, amounts, currencies and dates intentionally remain. Actual operating-team FK null means unspecified, never infer from bucket name.
- No applied migration/history rewrites, reimport, reset, planning-data reconstruction or unrelated refactor. Any additional schema/business-data/material-assumption change requires a concrete approval request while independent fixes continue.
- **Approved capacity exception:** owner approved allowing0in existing Position.productiveHours and changing null→0 for exactly11Development positions in outputs/org-remediation-20261208/capacity-proposal.json. Approval received in this chat. Production counterparts remain proposals until final release approval. No CISO/status/FTE/BAU/title/hierarchy/cost changes. Additive constraint migration, not a new field or runtime ID/title classification.
- Preserve Roadmap modes, controls, timeline/list, dependencies, capacity strips and styling; desktop1280+ only; auth enforcement remains suspended.

## Review focus

1. Custom keys, duplicate names and invalid scopes must never silently collapse/broaden membership; current and captured identities must remain distinct.
2. Responsible team, contributing allocation and Domain classification are separate saved relationships; multi-pillar hours split by allocation and must not multiply whole initiative totals.
3. Boundary/shared fractions and explicit0capacity must survive rename, move, scenario inheritance and resource commitments without duplicated supply or missing demand.
4. Moves/deletes must protect named labor, redundant ancestry, leadership, JSON boundaries and historical data consistently across native/AI/import/restore.
5. Historical rendering must use captured organization/assumptions/results; changes to present-day code must not silently reinterpret recorded results.

## Stage 1 — Dynamic saved organizations and native primary Roadmap ownership

**Files:** src/lib/pillars.ts; src/lib/domain/roadmap-layout.ts; src/components/planning/roadmap-model.ts,roadmap-list.tsx,roadmap-timeline.tsx; server/planning.ts; validation.ts; server/capabilities.ts; Domain assessment/analysis/tags/charts; shell/scope routing and reports route; scripts/seed-foundation.ts; affected unit/desktop fixture setup.

**Interfaces:** Existing Pillar/PlanningData option shapes carry saved identity/key/parent metadata; no second catalogue. Scope parsing requires actual options and rejects a supplied unknown key. Primary Roadmap ownership uses explicitly saved responsible team before contributors, never largest hours/name/Domain inference; team grouping retains IDs. Domain membership editor enumerates actual saved pillars and validates existing IDs/keys. Bootstrap must not recreate a legacy organization to fit a static catalogue; isolated tests explicitly own synthetic organizations.

- [x] Write RED cases for TRC280→InformationSecurity, all17classification discrepancies, arbitrary saved pillars, duplicate labels, rename invariance, invalid scope, custom Domain membership and seed preservation.
- [x] Implement smallest complete native-ID/key/UI-reader changes, retaining legitimate historical compatibility and palette-only styling.
- [x] Run affected unit/desktop checks; reconcile both environment baselines using detached projections and confirm no record writes.
- [x] Review spec/quality and record exact O dispositions/evidence before next stage.

## Stage 2 — Organizational scope and truthful reports

**Files:** domain/workforce-hierarchy.ts,context.ts,reports.ts,report-presentation.ts,executive-report.ts; planning/context/capability/workforce/report components and route loaders.

**Interfaces:** Reuse saved hierarchy and explicit initiative/objective resources to determine organizational membership. Keep Domain analysis independent. Report notes identify organization, Domain, planning-boundary or Enterprise totals. Organizational labor is summed by actual allocation parent; no whole-total duplication.

- [x] RED current92initiatives/28objectives with no Domain links, mixed-pillar contributors, direct-pillar resources, duplicate names and custom scope/report route behavior.
- [x] Fix planning/objective/dashboard/report filters and rollups using existing helpers/native relationships; preserve unspecified financial ownership and existing financial bucket behavior.
- [x] Verify organizational views and native totals across scopes; isolated desktop navigation/report/export tests and independent review.

## Stage 3 — Boundary and capacity preservation

**Files:** domain/position-status.ts,team-capacity.ts,capacity.ts,priority-schedule.ts,resource-schedule.ts,workforce.ts; position editor and matching AI/import/restore contracts; new approved additive constraint migration.

**Interfaces:** Eligibility and supply use configured productive hours/status/BAU, not title. Explicit0preserves approved no-delivery treatment; CISO defaults remain1500lessBAU. Capacity Plan consumes defaultPlanningBoundary through existing planningWorkforce exactly once. What-if templates select stable native identity/saved attributes, not title frequency/alphabetical sorting.

- [x] RED Development16500vs177000boundary discrepancy,25%shared fractions, duplicate shared/internal, title rename, explicit0and stable templates; before/after staffing metrics.
- [x] Implement boundary correction and approved zero-capacity contract; preserve source assumptions and expose unsupported inputs rather than inventing availability.
- [x] Fresh backup, verified isolated restore/migration and capacity-update rehearsal; guard all11approved Development IDs/revisions/fields; apply only after checks. No Production mutation.
- [x] Verify original effective capacity remains after explicit0settings, sources/hours unchanged; run units/desktop and independent review.

## Stage 4 — Move, delete, input, history and audit integrity

**Files:** server/workforce.ts,planning.ts,capabilities.ts,exchange-validation.ts; domain/workforce-hierarchy.ts,assistant-evaluation.ts,spreadsheet-import.ts,planning-archive.ts; paste component; capture.ts,snapshots.ts and report readers.

**Interfaces:** Team moves update redundant child ancestry atomically with identity/hours/BAU preserved and validate leaders/boundaries. Position moves cannot invalidate named allocation scope; block with actionable native-ID references unless an explicit reassignment is part of an approved operation. Delete guards include existing FKs and settings/scenario JSON references. Native/AI/import/restore use consistent rules. Future audit after-values reflect persisted reconciliation. Captured state/results stay frozen; request approval if additional schema/data changes prove necessary.

- [x] RED populated team moves, named position moves, direct-pillar placements, leaders, boundary/shared-resource deletes, ambiguous pasted names, custom restore memberships and reconciled audit values.
- [x] Implement guarded moves/deletes and matching native/AI/restore validation; no silent relationship clearing. Preserve applied migrations and old audit records.
- [x] Freeze/reuse existing captured inputs/results consistently; test captured versus live renames/moves and legacy-data handling explicitly.
- [x] Isolated relational roundtrip/mutation/rollback and desktop native workflows; independent review plus baseline reconciliation.

## Stage 5 — Complete Development acceptance and release packet

- [x] Give all O01–O24 final dispositions: fixed+verified; verified working; or intentional preserved design with justification. Confirmed defects cannot be parked as complete.
- [x] Full credential-free npmrunverify; broad isolated desktop/navigation/light-dark1280+/1,3,5year fiscal windows; native/AI/import/restore and financial preservation checks.
- [x] Start isolated or Development-bound application through established browser-test workflow; validate existing Development records read-only, actual17classifications, objectives/initiatives under all saved org scopes, TRC280+12, default boundary16500 and source totals. No synthetic writes to Development.
- [x] Before/after Development and Production hash/record reconciliation, exceptions only for exact approved Development constraint/position edits and appended truthful audits. Production must be unchanged.
- [x] Whole-branch review qualification: independent reviewer stopped on usage limit after seven confirmed findings; single executor corrected them and completed regression acceptance. Consolidated owner deliverable with all13requested sections, numerical staffing/resource deltas, screenshots, unresolved limitations, deployment/rollback procedure and Production readiness.
- [x] Stop before Production release, main merge/push or any Production schema/record changes. Concrete verified packet delivered for owner review; no release performed.

## Finding tracker

| Finding                                | Owner stage | Initial disposition                                                       |
| -------------------------------------- | ----------- | ------------------------------------------------------------------------- |
| O01 legacy catalogue/parser            | 1           | Open                                                                      |
| O02 global scope/routes                | 1/2         | Open                                                                      |
| O03 Roadmap ownership/inference        | 1           | Open                                                                      |
| O04 groups/duplicate names             | 1           | Open                                                                      |
| O05 palette                            | 1           | Open: keep presentation-only, support arbitrary records                   |
| O06 Domain labels/editor               | 1           | Open                                                                      |
| O07 Domain validation/bootstrap        | 1           | Open                                                                      |
| O08 pasted matching                    | 4           | Open                                                                      |
| O09 organizational visibility          | 2           | Open                                                                      |
| O10 report scope                       | 2           | Open                                                                      |
| O11 Capacity Plan boundary             | 3           | Open                                                                      |
| O12 title-based capacity               | 3           | Open; exact Development preservation approved                             |
| O13 what-if templates                  | 3           | Open                                                                      |
| O14 native hierarchy                   | 4/5         | Verify existing ID model; no new registry                                 |
| O15 moves                              | 4           | Open                                                                      |
| O16 deletes/JSON references            | 4           | Open                                                                      |
| O17 import/restore/export              | 4           | Open                                                                      |
| O18 unique labor accounting            | 3/5         | Verify working across repaired paths                                      |
| O19 normal forecasts/scenarios/finance | 2/3/5       | Verify current ID accounting and scope parity                             |
| O20 captures/history                   | 4/5         | Open: protect frozen results                                              |
| O21 AI/native consistency              | 4           | Open                                                                      |
| O22 financial bucket                   | 2/5         | Intentional design preserved; validate actual org attribution/unspecified |
| O23 audit after-values                 | 4           | Open                                                                      |
| O24 dormant/historical assumptions     | 1/4/5       | Preserve legitimate history; remove obsolete active dependencies          |
