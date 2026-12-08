# Planning integrity corrections

The owner authorized correcting the December 7 production assessment. This implementation corrects calculation and interpretation defects in the existing application. A separate private review package proposes source-data corrections and three scenario drafts; it does not manufacture validated estimates, prices, operating savings or approvals.

## Corrected behavior

- Staffing separates validated internal capacity deficits from external, unassigned and otherwise blocked work. Known internal unmet work keeps its team. Early scheduling exits retain all unattributed effort as awaiting validation. The enterprise Roadmap does not infer security hires for collaboration teams with no recorded positions.
- Post-implementation operating demand remains visible when sustainable service completion cannot be confirmed. Demand for an external or unknown operating owner is retained by month and year outside internal FTE. Completed services retain their ongoing unknown-owner demand. Recorded savings cannot create capacity above productive hours.
- Capability outcomes have independent absolute ratings and rationales on the existing improvement/capability links. A shared scalar ambition no longer advances every linked capability. Single-capability legacy values remain readable; clearing an explicit outcome also clears that single-capability fallback. Native saves, AI inputs and relational exchange retain the mappings. Labor is not copied or multiplied.
- Intended portfolio maturity is distinguished from resource-feasible scenario maturity. Target-gap closure is capped at each capability's target; above-target gains cannot inflate closure. Older captures remain frozen, and a capture without a recorded feasibility basis is described as historical.
- Overlapping but mismatched Annual Budget periods generate reconciliation notices rather than silently appearing as absent coverage. Existing plan periods, releases, approvals and amounts are not rewritten automatically.
- AI evaluations disclose both portfolio and affected-operation coverage, including BAU/position capacity changes and transitive dependencies. A small or empty Test scenario cannot certify the whole portfolio. Native structural validation and human acceptance remain distinct from a feasible complete strategy.

## Funding policy

The owner clarified that existing salaries and maintenance are tracked but do not limit new-investment forecasting. Requested headcount is an additional investment. New UI/AI scenarios therefore use an explicit `fundingLimitBasis: "new-investment"`; old scenarios with no basis retain their prior total-plan comparison until deliberately corrected.

The annual report retains total tracked costs, shows the amount tested against the applicable limit and reports additional funding above that limit. Spending not yet linked to a covering budget request is labelled separately from an actual additional cash requirement. Missing requirements remain unknown. Owner-confirmed salary, maintenance and new-budget references belong in Settings configuration and are never added again to native resource costs. References do not replace actual position compensation or contract costs.

## Data correction package

Private evidence and proposals are under ignored `outputs/planning-integrity`. The offline script reads the current production export/API observations and writes input hashes, all 89 record dispositions, six proposed corrections and three native-calculated scenario drafts. It does not connect to a database or call a model.

The six proposals cover the owner-confirmed budget policy/references, consolidation of the duplicate SOC evaluation while preserving its record, two narrow conditional maturity mappings in place of blanket forecasts, and current/future fiscal-period corrections. Prior releases, historical budget plans, identities and audit history remain preserved. The two outcome mappings express proposed Defined acceptance criteria, not achieved maturity; broader ambitions and current targets remain unchanged.

The scenarios are **Existing Workforce and Funding**, **Recommended Strategic Investment**, and **Accelerated AI Transformation**. Each explicitly uses the Information Security boundary and FY2027–FY2031, with the native first three years detailed and the final two directional. They are review drafts: external delivery, residual effort, most maturity mappings, proposed hires, costs and measurable net benefits still require validation. The conditional OpenAI grant is recorded as an unawarded eligible-usage cap, without an invented consumption forecast, cash offset or staffing saving. Earlier unaccepted AI drafts are retained as evidence and are not bulk-accepted over current records.

These drafts are not represented as the finished credible strategy. Software corrections make the constraints truthful; they cannot establish observed workload, supplier commitments or procurement terms. Those evidence gaps are explicit in the review package.

The owner confirmed that all 12 current BAU entries (10,300 hours/year) are placeholders requiring replacement. The earlier 6,200-hour strategic-capacity estimate is therefore unvalidated. The package preserves the existing records, marks this operating baseline unvalidated in the proposed configuration, and provides replacement fields for observed service volumes, handling time, fixed work, net reductions, evidence and owner validation. Scenario calculations are diagnostic replays only; their FTE, completion dates and maturity are not validated forecasts. Unknown operating demand is not replaced with zero or an arbitrary percentage.

The owner prefers BAU estimates as a percentage of each role's productive time. The replacement package records that basis with blank percentages and annual-hour equivalents: productive hours × FTE × percentage / 100. Multiple activities on one position share its total allowance; no duplicate capacity is created. Confirmed percentages can be converted into the existing native annual-hours records without another storage model. Actual percentages remain pending.

## Migration and release

The additive migration adds nullable `InitiativeCapability.expectedMaturity`, constrained to 1–6. It does not rewrite existing rows, actual assessments or applied migrations. No active Development/Production migration or data correction has been applied. Native isolated PostgreSQL is used for save/reload, relational restoration and browser fixtures.

The original checkout, existing edits, workbooks and evidence remain unchanged. The implementation is in `codex/planning-integrity`, based on the deployed `e4edc2a` revision. Commit/push, merge, hosting deployment and reviewed live data changes remain a separate release step under the standing project instructions.

Windows Git checkouts use CRLF while Prettier previously assumed LF. `endOfLine: "auto"` removes false repository-wide formatting failures without reformatting unrelated source or altering migration checksum rules.

Verification receipts and remaining limitations are recorded in CONTINUATION and PROJECT_STATUS after the final checks.
