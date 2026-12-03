# Revised workforce assessment — 2026-12-02

Release addendum (2026-12-03): Aaron subsequently requested push to main and the name **Acme**. This supersedes this review's original deployment exclusion/operator-only import boundary. The native hosted build now includes the idempotent provenance-bound source import and guarded legacy-title rename; local builds remain database-free. See PROJECT_STATUS for actual release evidence. The planning/evidence conclusions below remain unchanged.

Strategic objective: preserve credible cybersecurity leadership, enterprise architecture and emerging application/AI/cloud/data capabilities. Planning decision: which additions to fund now, sequence over three years, hold in the five-year outlook, or evaluate only after demonstrated demand.

## Authority and review

`plan/Program_Compass_Workforce_Spec.md` supersedes previous workforce narratives; its accompanying version-2 JSON is structured source data. Both supplied files remain unchanged. Review covered organization/person/position schema, reporting, SOF pillars/functions, capability ownership, sourced workload, dated incumbent capacity, scenario/Decimal finances, captures, reports, interchange and desktop components.

An authorized roster position with no person means vacant, while this reconstructed baseline has unknown occupancy. Therefore role-group planning lives in a database-backed assessment inside Workforce, without creating artificial people, vacancies or approved posts. Existing roster, assignments, responsibility records, observations, financial scenarios and captures remain intact.

## Calculated findings

| Alternative                     | FTE | Incremental salary | Incremental loaded at illustrative 30% |
| ------------------------------- | --: | -----------------: | -------------------------------------: |
| Reconstructed baseline          |  11 |                 $0 |                                     $0 |
| Immediate proposal              |  14 |           $535,000 |                               $695,500 |
| Preferred planning scenario     |  17 |         $1,015,000 |                             $1,319,500 |
| Conditional ceiling sensitivity |  24 |         $2,065,000 |                             $2,684,500 |

Preferred spending is $9,275,774: 9.52% of reported fixed IT spending, or 9.39% if IT increases by the same increment. These are annualized forecasts, not approved budgets or partial-year actuals. Existing benefits treatment remains unresolved; incremental benefits apply only to added salaries.

One phased plan produces 14/16/17/17/17 FTE and annualized loaded additions of $695,500/$1,105,000/$1,319,500/$1,319,500/$1,319,500. Three-/five-year views share that plan. Editable hiring phases permit acceleration/deferral; conditional roles have no default hiring year. Additional 18–20 and 21–24 scenarios require independent explicit selections, never automatic growth.

Productivity derives from deductions: 2,080 − 96 − 120 − 64 − 80 − 220 = 1,500 hours. Baseline/immediate/preferred ceilings are 16,500/21,000/25,500 hours. Editable planning allocations reserve CISO/Deputy time as leadership and Principal Architect time as protected strategy: preferred transactional ceiling 21,000 hours, protected strategy 1,500 hours, leadership 3,000 hours. Other management allocations require validation. None is actual incumbent capacity.

All three source examples total 3,000 hours, or 2 FTE at illustrative productivity. They remain separate sensitivity tests, excluded from default demand. Quarterly provider-inclusive activity is context only; raw event counts never become manual effort. Neither 17 nor 24 is workload-validated.

## Implementation mapping and decisions

- Additive `WorkforceAssessment` stores strict structured inputs, source Markdown verbatim, checksum, active/archive state and revisions. No existing table rows are migrated/deleted. SOF text is preserved, including organizational GRC duties; it introduces no GRC workflows.
- Workforce provides assessment cloning, comparison, role/reporting catalog, justification and capability links, editable context/cost/productivity, common hiring phases, unique demand/provider/shared allocations, evidence, CSV and print. Leadership is cross-functional; the three pillars remain unchanged. Deputy initially oversees SAE; Principal is technical lead with protected strategy capacity. Application Security, AI Security, AI Governance and combined Cloud/Data Security are proposed capabilities.
- Work identity is counted once across capability links. Verified distinct provider hours reduce internal demand. Same-year shared allocations plus management/protected shares cannot exceed role-group capacity. Required FTE remains fractional; leadership/coverage/skills remain separate decisions. Actual capacity continues to use existing dated incumbent assignments.
- Conditional stress cases confer no hiring authority. Conditional proposals require demand, impact, alternatives, funding and approval references. Added roles require workload/capability/risk/leadership justification. No automatic approval or scheduling.
- Existing workforce captures freeze assessments; older captures remain unavailable. Relational interchange includes the new table and domain/reference validation. Transactional history records before/after values; stale saves return 409.
- Management reporting/CSV uses the same calculations and plan. Assessment baseline-budget alternatives remain separate from itemized investment totals: the full baseline already contains personnel/tools/services. The funding view links to the assessment; automatic addition would double-count. Reconcile scope and actual roster before converting proposals into shared authorized resources or formal budget submissions.
- `npm run db:seed:workforce` explicitly reads the supplied files and imports once per source checksum, preserving subsequent edits. It never runs in builds or demo/catalogue seeding. Source review found no older 24-FTE default application seed. Existing financial scenarios lack provenance for automatic archival, so they remain intact; explicit archive controls preserve history. The new default assessment supersedes the obsolete narrative.

## Unresolved inputs and release boundary

Reconcile 11 versus the prior 12-person description with HR; validate authorized/filled positions, classifications, salaries, budgets, benefits treatment, organization metrics and provider activity. Collect measured/forecast demand, sustained backlog/SLA thresholds, periods/owners/confidence and distinct provider/shared capacity. Validate leadership/strategy and remaining manager allocations. Benchmark leads remain unverified and context-incomparable, retained only in source prose. Planned/discussed tools retain their uncertainty. No benchmark drives recommendations.

No new environment variables, authentication changes, integrations or infrastructure. Development receives the migration and source assessment; Production is unchanged. A later authorized rollout must apply the additive migration and explicitly import the supplied files. No deployment is requested or performed.

## Verification

Actual results are recorded in PROJECT_STATUS. Coverage includes Decimal totals, scenario isolation, editable timing/productivity, unknown costs, provider/shared-capacity validation, conditional gates, stale persistence, frozen captures, migration replay/relational restore, existing functionality and all 14 desktop routes. No mobile work.
