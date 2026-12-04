# Information architecture — implemented desktop application

Reconciled 2026-12-03 against `src/lib/navigation.ts` and explicit route entry points. Scope: PROJECT_SCOPE; behavior: FUNCTIONAL_REQUIREMENTS; technical conventions: ARCHITECTURE. Supported desktop width is 1280 px and above.

## Sidebar destinations

| Group      | Destination               | Route                    | Implemented purpose                                                                                                           |
| ---------- | ------------------------- | ------------------------ | ----------------------------------------------------------------------------------------------------------------------------- |
| Overview   | Overview                  | `/`                      | Executive position, deficiencies, plan, investment, staffing, trajectory, milestones and alignment                            |
| Assessment | Capabilities              | `/capabilities`          | 44 standard capabilities; maturity, coverage, risk, priority, planning decisions, components, ownership and cycles            |
| Assessment | Framework Alignment       | `/compliance`            | Official hierarchy, separate requirement assessments, mappings and coverage/gap/trend/projection analytics                    |
| Assessment | Responsibilities & issues | `/capabilities/planning` | Accountable responsibilities and lightweight planning deficiencies                                                            |
| Strategy   | Objectives                | `/objectives`            | Objectives table (gap, closing initiatives, effort, teams), threats, threat × objective matrix, profile; `/context` redirects |
| Strategy   | Roadmap                   | `/roadmap`               | Linked initiatives, dependencies, expected uplift; list, five-year timeline and gap-coverage views                            |
| Strategy   | Five-year plan & funding  | `/roadmap/plan`          | Detailed three-year plan/directional years 4–5, scenarios, annual targets/budgets/costs and constraints                       |
| Resources  | Workforce                 | `/workforce`             | Teams and capacity (BAU, initiative load, FTE needed), positions, people/reporting lines, assigned capabilities, source model |
| Resources  | Workload & capacity       | `/workforce/planning`    | Sourced demand/capacity, assignments, skills, constraints and justification                                                   |
| Resources  | Technology                | `/technology`            | Portfolio, coverage/utilization, lifecycle and investment alternatives                                                        |
| Reporting  | Reports                   | `/reports`               | Executive/management reports, narrative, source details, CSV and print                                                        |
| Reporting  | Data export & restore     | `/reports/data`          | Current Enterprise business export including captures, validated import preview and atomic restore                            |
| Footer     | How to use                | `/guide`                 | Workflow, illustrative example and glossary                                                                                   |
| Footer     | Settings                  | `/settings`              | Organization/pillars/functions, accounts, preferences/history and versioned planning methods                                  |

All 14 destinations have explicit page implementations. A legacy generic placeholder route remains in the codebase but does not represent a missing sidebar workspace. Navigation metadata's phase/view labels describe original organization, not an active completion ledger.

In-page views are URL state (`view=`): Roadmap/Technology/Responsibilities `list` · `timeline` · `gaps`; Objectives `objectives` · `threats` · `matrix` · `profile`; Framework Alignment `requirements` · `analysis` · `trends` · `projections`; Workforce `teams` (default) · `positions` · `people` · `ownership` · `source` (the staffing source model and sensitivity analysis, formerly a collapsed disclosure). Related destinations appear as page-header links (for example Roadmap → Five-year plan, Workforce → Responsibility ownership and Workload & capacity, Reports → Data export & restore).

## Compatibility and scope

`/compliance` remains the compatible route labelled Framework Alignment. Standalone Risks & Findings is retired from navigation; `/risks` redirects to capability planning issues while preserving valid pillar/cycle scope. A new `/framework-alignment` URL is not required. Items are flat within domain groups, and longest-path matching makes the selected nested destination exact.

Enterprise/SecOps/SA&E/GRC are global URL scopes over shared records. Pillar changes preserve other filters; scoped links carry captured-cycle selection. Historical modules use frozen data without falling back to current records. Data exchange explicitly operates on current Enterprise data plus all captures and clears cycle scope. Finance is labelled Enterprise scope to avoid fabricated pillar cost allocation.

## Workflow and presentation

The Cobalt design (2026-12-03; see DESIGN_SYSTEM) uses a light, quiet shell with an optional dark theme; one accent marks actions and selection, and status/pillar semantics remain distinct. Sidebar groups are by domain (Overview, Assessment, Strategy, Resources, Reporting) with How to use and Settings in the footer; routes and labels are unchanged. The top bar carries search (Ctrl/⌘K command palette over navigation and records), scope, planning cycle/capture and theme. Page guidance sits behind a "?" help button. Overview answers, top to bottom: program position, maturity by function, most significant deficiencies, the plan (Planning workflow), investment, staffing, trajectory, upcoming milestones, maturity by pillar (Enterprise) and indicative regulatory alignment. Largest gaps, strengths and distribution live in Capabilities → Analysis.

`/roadmap/plan?view=builder&step=1&scenario=new` starts the six-step guide: definition, investment selection, delivery sequencing, funding, targets, then review/report. Existing scenarios resume through Continue guided plan. Every step saves explicitly using existing finance records; shared assessments/resources remain authoritative. Captured cycles expose the read-only plan rather than the editing guide. The detailed first three years and directional years four/five stay one planning horizon.

Reports offer a six-page executive board brief (decision, capability priorities, delivery, investment, workforce/technology, conditions) and the complete management pack. Executive excerpts and top-five priorities link to full source records; management/CSV retain detail. Report filters preserve pillar/cycle context, finance is explicitly Enterprise, and optional scenario comparison does not invent allocations or ROI. Native SVG charts include legends, source/unknown labels and exact-value tables; the same composition prints to landscape PDF.

Start with capability assessment, targets and gaps; use objectives/requirements to prioritize; link responsibilities/issues, workforce and technology needs; sequence initiatives; compare three-year detail/five-year funding scenarios; report and capture a baseline for later comparison. Business Context is supporting information, not a prerequisite to assessment. The guide's illustrative example never inserts records.

Reusable page headers, summary strips, URL filters, side panels and dense tables coexist with cards, keyboard rating grids, KPI bands, hierarchy/heatmap views, timeline, org chart and textual analytical equivalents. Related-record panels retain context. Current/target/projected maturity, implementation observations and indicative coverage remain separately labelled; no verified compliance is inferred.

The five reference catalogue display groups (Respond/Recover combined) are distinct from official CSF's six functions and the three organizational pillars. Shared capability assessments are never copied per framework/pillar. Labels, keyboard paths, save/error states, readable desktop tables and WCAG AA contrast remain required.

Earlier proposed menus and context-first workflow are preserved in [history/INFORMATION_ARCHITECTURE.md](history/INFORMATION_ARCHITECTURE.md); they are superseded by the implemented assessment-first navigation.
