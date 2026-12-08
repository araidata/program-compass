# Planning integrity implementation plan

> **For agentic workers:** Use superpowers:executing-plans. Execute inline, with one fresh review of the finished changes. The owner authorized correcting the assessment findings; do not reopen design selection.

**Goal:** Make Program Compass produce truthful security staffing, operating demand, maturity outcomes and financial coverage, and prepare a reconciled strategic planning change set using current records.

**Architecture:** Extend existing native calculations and existing improvement-to-capability relationships. Keep unresolved external work and unsupported outcome assumptions visible instead of turning them into internal hires or maturity. Preserve data and audit history; calculate corrections locally before proposing a live release.

**Tech stack:** Existing Next.js, TypeScript, Prisma/PostgreSQL, npm lockfile. No new dependency or replacement planning engine.

**Spec:** The December 7 production strategic planning assessment in the original checkout, outputs/assessment-20261207/Program Compass assessment.md; owner request to correct its findings.

## Global constraints

- Information Security is the workforce boundary; external IT is dependency context.
- Retain identities, captures, budgets, releases, audit history and login infrastructure. Authentication stays suspended.
- Never fabricate costs, approved funding, measured savings, grant terms, staffing availability or achieved outcomes.
- Do not remove legacy improvements merely because they lack objective links.
- Isolated local verification only; no active database fixtures, paid AI generation, commit/push or deployment.
- Production migration/release and planning-data changes must be concrete and verified before final owner release review.

## Review focus

- Mixed internal/external labor must not inflate internal hiring, or disappear from disclosed work.
- Operating demand must survive service infeasibility and be counted once; savings cannot manufacture capacity.
- Historical captures without new fields remain readable without reconstruction or changed stored values.
- A multi-capability improvement must not silently apply a scalar ambition to every capability.
- Conflicting fiscal periods and stale drafts must remain visibly unresolved rather than becoming approved coverage or accepted strategy.

## Tasks and execution ledger

### 1 Staffing and operating demand

Files: domain/resource-schedule.ts, plan-need.ts, scenario-schedule.ts, assistant-evaluation.ts; scenario-workspace.tsx, assistant-evidence.tsx; unit resource-schedule/plan-need tests.

- [ ] Add failing native tests for mixed external/internal work, capacity-only unmet effort, missing target dates and recurring operating shortfall.
- [ ] Preserve per-team unallocated demand and its cause. Count only validated internal capacity deficits toward FTE; disclose external/unassigned/blocked work separately.
- [ ] Retain future operating demand after implementation even when service completion is not feasible. Keep dependents/maturity blocked.
- [ ] Do not charge the same resource-month overload twice when already represented as late work.
- [ ] Run focused tests and update the UI and AI calculated output to explain the distinction.

### 2 Maturity outcomes and interpretation

Files: Prisma InitiativeCapability, additive migration; planning validation/persistence/export paths; maturity-projection, native AI draft validation, improvement maturity editor and projection/report labels; unit/integration tests.

- [ ] Add failing tests for distinct per-capability absolute ratings, missing mapping evidence and old multi-capability scalar ambition.
- [ ] Store absolute expected maturity on the existing capability relationship with its existing rationale; preserve legacy scalar values as ambitions, with conservative compatibility for single-capability records.
- [ ] Round-trip the mappings through native saves, AI proposals and exchange. Never duplicate labor to express an outcome.
- [ ] Distinguish intended portfolio outcomes from resource-feasible scenario outcomes, and expose capped target-gap closure separately from raw level increases.
- [ ] Run focused tests.

### 3 Fiscal and AI completeness safeguards

Files: plan-funding.ts, assistant-evaluation/runtime, calculated-result UI, relevant unit tests.

- [ ] Add failing tests for mismatched budget fiscal periods and incomplete evaluation coverage.
- [ ] Surface overlapping/mislabelled budget periods as reconciliation notices without silently changing historical budgets or treating requests as approvals.
- [ ] Include affected improvement coverage in AI evaluation; do not represent a four-item Test scenario as validation of a whole strategic portfolio.
- [ ] Preserve exact reviewed acceptance and revision guards; give missing assumptions concrete visibility.

### 4 Portfolio reconciliation and scenarios

Files: a deterministic read-only reconciliation script and local review artifacts.

- [ ] Refresh production evidence through read-only endpoints and preserve input hashes.
- [ ] Produce a record-by-record retain/reconcile/defer disposition using current identities and explicit overlap evidence, including residual work that requires owner validation.
- [ ] Prepare fiscal/calendar and maturity mapping corrections that preserve actual history and avoid unsupported reassessment.
- [ ] Prepare three explicit Information Security five-year scenario alternatives with detailed first three years, using native calculations; reuse earlier draft evidence only after source reconciliation.
- [ ] Separate known cost from missing requirements, conditional eligible grant consumption from cash, and proposed roles from measured hiring need. No invented savings or approved amounts.
- [ ] Leave unresolved funding and observed service demand explicitly pending owner evidence.

### 5 Verification and delivery

- [ ] Full credential-free npm run verify in this isolated checkout.
- [ ] Isolated local database tests and affected desktop flows at 1280px+, plus navigation checks where shared output is changed.
- [ ] Fresh review of the whole diff; address important findings with regression tests.
- [ ] Record architecture/decisions, concise continuation and delivery receipt. Present exact code/data scope and remaining factual inputs for release review.

## Rulings

- The user's correction request authorizes implementation of the concrete assessed path. A further brainstorming approval cycle would repeat the decision already made.
- Build from deployed e4edc2a in a new isolated checkout; do not alter the older original branch or carry over its unrelated edits.
- Funding conflicts require an authoritative amount and scope. Ask for that fact while independent code work continues; never choose an amount to make the scenario fit.

## Execution ledger

- Tasks 1–3 implemented with failing-then-passing native regressions. Added per-capability outcome persistence/editor, external/blocked labor disclosure, retained operating demand, intended/feasible labels, capped gap closure, explicit new-investment limits and AI portfolio coverage.
- Fresh review found three Important edge cases (BAU coverage, fixed-window remainder, unknown operating owner); all have red/green regressions and passed focused reviewer recheck.
- Task 4 prepared privately: 89 record dispositions, six proposed data corrections and three native-calculated review drafts. No live data changes. Remaining unknowns are evidence requirements, not fabricated values.
- Ruling: owner confirmed FY2027 baseline salary and maintenance plus new budget; use new-investment limits for new scenarios and retain old total-plan semantics until explicit correction.
- Ruling: owner confirmed all 12 BAU entries / 10,300 annual hours are placeholders. Preserve them as evidence and prepare observed-work replacement fields; strategic capacity and scenario replay outputs remain unvalidated.
- Ruling: keep one-off source-data reconciliation code and private financial values in ignored outputs, not a new application subsystem.
- Ruling: Windows CRLF caused 465 formatting-only warnings. Verified that endOfLine auto reduces these to only the changed unformatted files; adopt that formatter option without unrelated reformatting.
- Verification complete locally: credential-free verify passed all gates / 337 units; isolated native save/reload and exact 70-table / 8,338-row restore passed. All 62 desktop cases passed across full/focused runs, six authentication-suspended skips; eight fresh-database rechecks passed after old labels/fixture assumptions were corrected. Fixed an objective-save regression found by the broad suite; independent caller review passed. No commit/push/deploy or active database migration. Planning-data proposals remain unapplied and forecasts remain unvalidated pending observed BAU and other stated evidence.
