# Functional requirements

## 1. Purpose and planning decisions

Support decisions about necessary security capabilities, current/target maturity and coverage, deficiencies, improvements, technology investments, accountable teams/positions, required hours, available capacity, staffing/funding shortfalls and realistic delivery timing. One five-year plan provides detailed years 1–3 and directional years 4–5.

## Strategic objectives

Objectives describe desired strategic outcomes with business rationale, accountable position, target period and supporting capabilities. Priority is optional. Lifecycle: Not Started, Planning, In Progress, Achieved, Deferred. Achievement requires explicit desired-outcome confirmation, independent of completed improvements. Delivery health discloses known blocked/overdue/conflicting conditions; unknown planning conditions stay Not assessed. Show supporting capability maturity separately, with no weakest-capability readiness classification.

Directly associated improvements alone contribute to objective delivery counts and approved effort. Progress is completed / noncancelled, nondeferred direct improvements, with no percentage without a denominator. Indirect capability/deficiency work appears separately as context. Shared improvements/resources count once in enterprise totals; do not sum per-objective totals. Existing joins support multiple objectives/capabilities/deficiencies without repeated deficiency association. Deficiency coverage is Unaddressed, Planned, In Progress, Resolved or Deferred; objective links and cancelled improvements provide no remediation. Completed improvements await explicit deficiency resolution.

The compact objectives table expands outcome, rationale, confirmation, maturity, direct/indirect work and deficiency coverage. Organization Profile is in Settings General. Retire primary threat and matrix experiences and write/delete APIs while preserving existing threat records/joins, history, captures and complete exchange. No destructive migration or later modernization phase is included.

## 2. Capability assessment

Use one authoritative catalogue and model. Remove Physical & Environmental Security; add Email Security; restore the original Security Operations Center (SOC) record as a normal capability, exactly once. Preserve other names, definitions and IDs unless a functional correction is required. The standard catalogue has 45 entries.

Use the approved fixed 0–5 maturity definitions. Null is Not Assessed; assessed zero is valid. Exclude unassessed values from current maturity averages and gaps; report completion separately from performance. Do not infer risk, deficient ratings or zero scores from missing observations. Current maturity, coverage, target, exposure and priority remain independent. Improvements and projections never update actual maturity automatically.

Support description, business rationale, responsible team/position, current/target state, deficiencies, improvements, priority, status and notes through the existing panel. Retire old components, scale compatibility warnings, legacy catalogue classifications and duplicate ownership inputs. Position ownership uses foreign keys; login assessor identity stays separate.

## 3. Connected improvement planning

A deficiency links capabilities and can be addressed by shared improvements. An improvement may support capabilities directly and address several deficiencies without multiplying its hours or costs. Preserve dependencies, desired/committed timing, approval/execution status and planning notes.

Technology requirements support product alternatives and one selected product. Selection replaces the estimate; alternatives are not summed as purchases. Shared technology and initiative costs count once across links. Preserve explicit financial scenario inclusion rather than silently approving funding.

Technology distinguishes an unclassified existing record, a capability-driven need and a specific product. Procurement (unknown, considering, evaluating, selected, purchased) is independent of portfolio baseline/proposed/retired and deployment (unknown, planned, pilot, partial, deployed, offline). Existing partial/full deployments count as recorded technology coverage; other nonretired records remain pending/unverified and do not prove operational coverage or assessed maturity. Preserve prior data without guessing the new classifications. The Technology editor supports candidate products and one selected product; selection does not imply funding or purchase. The portfolio shows annual licensing plus operating cost, or the selected proposed product's replacement price, with currency, basis and incomplete values. Never sum alternative prices or different currencies. Record separate owning/paying departments using existing Workforce teams, alongside the accountable position. Capture nullable nonnegative maintenance hours per month and display annual hours; this is a planning estimate, not automatically added to BAU, workload or salary. Include all new fields in Technology spreadsheets and relational recovery.

## 4. Positions, workload and capacity

Support staffing affordability decisions with an editable USD job-grade salary schedule, initially the 37 supplied FY2027 grades. Selecting a grade fixes its salary for 1.0 FTE; position salary is grade salary × FTE. General Group Insurance is $9,800 × FTE, Retirement is 13% of position salary, and FICA is 7.65% of position salary. Round each annual line to cents, then sum Fully Burdened Annual Cost. Grade and FTE edits preview immediately; server-derived values are authoritative. Ungraded existing compensation is preserved until conversion; new ungraded positions have unknown costs. Clearing an assigned grade clears derived compensation. Settings salary changes recalculate all matching live positions atomically, disclose affected position count, retain history and leave captures unchanged. Referenced grades cannot be deleted.

Individual grade, salary, benefits and cost details are hidden by default across Workforce, capacity justifications, financial planning/builders, editors, history and reports. Each affected page provides a labelled Show compensation details toggle using page-local state, reset on entry/reload. Ordinary CSV and print follow that toggle. Aggregate personnel budgets and financial totals, calculations and completeness warnings remain available. Complete relational exchange and recovery artifacts retain compensation; this is presentation control, not authorization enforcement.

The Workforce Positions view supports URL-backed pillar and team filters alongside search/status, including cross-pillar Enterprise leadership and No team. Pillar changes clear the team filter; team choices respect pillar and global scope. Default to expanded team groups, with optional pillar grouping or an ungrouped list, individual keyboard-accessible expand/collapse controls and Expand all / Collapse all. Group headers show position count and total position FTE (not staffed capacity). New positions inherit the selected team/pillar or the group used to add them, retaining proposed status. Position metrics follow pillar/team/search; status narrows the table only. CSV includes team and all filtered rows; printing includes filtered positions even when groups are collapsed. These controls do not change Teams/capacity or Assigned capabilities filters.

Use authoritative position IDs for ownership, assignments and labor. Multiple positions can share a title and remain distinct. Filled, vacant, approved-future, proposed, conditional and eliminated status is independent of employee identity. Team ownership remains supported. Preserve login users for security and audit history.

Only Filled positions provide actual capacity. Productive capacity is configured hours times FTE; BAU consumes capacity, and improvement breakdowns consume it once. Missing productive-hour settings stay unknown. Improvement resource demand feeds capacity, forecasts and reports automatically. Dated assignments cannot exceed position FTE. Coverage/skills constraints count distinct filled positions separately from workload-derived FTE.

Preserve current position statuses, titles, team assignments, reporting, FTE, pay/cost settings, capacity configuration, BAU and ongoing responsibility definitions. Preserve current capacity/budget/organizational configuration when retiring the duplicate imported staffing model. Its parallel roles, scenarios and historical workload observations do not remain active.

## 5. Financial and roadmap integrity

In the Roadmap List and Timeline, team demand follows the visible improvement filters, including capability and pillar scope. Annual selected demand, undated hours and role detail include only matching improvements, counted once per improvement. Show only contributing teams. Capacity and total team shortfall (including additional FTE and recurring-workload adjustments) retain the full enterprise plan. Label the figures Selected demand and Total team shortfall and explain: "Demand follows your filters. Capacity and total team shortfall include all roadmap work." The separate Improvement forecast remains enterprise-wide.

Planning & Funding's Choose investments step separates Improvements, Technology and Staff into searchable tabs with included/total counts and an inclusion filter. Compact rows show resource status, baseline inclusion, financial cost components and delivery effort or position FTE/productive hours. Expandable details show scope, activation/timing, labor breakdown, linked technology/positions with their inclusion state, selected product basis and scenario deferral notes. Use financial source identities/overrides and breakdown-first labor calculations; hours are not converted into salary. Linked resources remain explicitly selected, and staff costs follow the compensation toggle. Explain that separately budgeted resource costs must not also be entered in improvement estimates. The page/navigation labels are Planning & Funding and Responsibilities & Deficiencies.

Use the shared exact Decimal path. Distinguish baseline versus incremental costs, one-time versus recurring costs, product alternatives versus selected purchases, budgets versus estimates, filled versus vacant staffing, and known subtotals versus incomplete inputs. Count each cost identity once. Forecasts disclose dependency, staffing, timing and funding constraints and do not invent an achievable plan from missing inputs.

The Roadmap is the leadership view. Its header shows improvements by pillar, delivery effort and entered costs, maturity uplift against open target levels, and the funded share; record hygiene sits in a Data quality control that filters the list. The Timeline groups improvements into pillar swimlanes (capability lanes when scoped to one pillar) of packed bars labelled with the improvement name. Commitment is shown by fill (funded, proposed, timing not committed, complete, blocked or deferred), never by status text on the bar; full detail is on hover/focus and in the record editor. Undated or out-of-window work is listed beneath, never silently dropped. The List shows one line per improvement with group/sort and an expandable details drawer. Gap coverage shows current, approved-plan projection, the display-only result if all proposed work were approved, target and remaining gap per capability; observed maturity and the configured projection are unchanged.

## 6. Scope and reset boundary

Regulatory/compliance framework inventories, mappings, requirement assessments, formal control testing, evidence/certification/audit lifecycles, exception approvals, compensating controls, formal risk acceptance and continuous compliance monitoring are excluded. NICE remains a workforce work/skills reference, not compliance management or a staffing-ratio standard.

The controlled reset clears observations/targets, old captures, deficiencies, improvements, obsolete workload/allocations, scenarios and transactional finances, plus specifically reviewed imported Acme/demo objectives, threats and technologies. It retires framework/person/duplicate-source structures. Preserve foundational configuration and login/security records. Identify genuine planning data in the inventory; a generic demo label is insufficient.

Verified recovery backup, exact target and owner confirmation precede destructive execution. Applied migration files/checksums remain unchanged. Development precedes Production, which requires coordinated rollout of the verified matching application.

## 7. Interaction and validation

Retain the desktop design, inline saves, queued-edit retry, accessible panels, labelled controls and readable tables. Saves persist through reload; failed edits retain input. Empty states are actionable and do not imply false assessment results.

Remove routine Data source inputs/notices. Retain internal provenance only where necessary for recovery, security auditing, fixed reference integrity or calculation assumptions. Require no employee names for planning.

Run credential-free lint, typecheck, format:check, db:validate, units and build. Verify all 13 desktop destinations, retired-route/API rejection, persistence, a representative capability→deficiency→improvement→product→position-hours→funding/report chain, migration/initialization and restoration. Fixtures are isolated from both active databases. Do not weaken tests to conceal failures.

## 8. Spreadsheet planning entry

Provide Capability Planning and Technology Excel templates plus populated editing exports in Data Exchange. Support multiple deficiencies/improvements per capability, shared links, capability uplift and target/enhancement classification, position/team labor, all Technology planning fields and product selection. Reference existing organizational/context records; funding scenarios and separate financial records remain explicit outside this import.

Use one row per record/link/detail. Existing records carry IDs/revisions; new records use stable workbook-namespaced keys. Blank cells and omitted rows/tabs preserve existing data, `[[CLEAR]]` clears optional scalar values, and explicit Remove actions remove links/details. Reject formulas, invalid references, dependency cycles, invalid labor, unsupported templates, files above 10 MiB or more than 20,000 populated import rows. Errors identify worksheet/row/column. Preview without changing business records, then apply the reviewed batch atomically with history and stale-workspace/revision rejection. Provide an updated editing workbook after apply. See SPREADSHEET_IMPORT for the user workflow.
