# Implementation plan — delivered baseline

## Current owner task — capability revision (2026-12-03)

Implement the supplied 44-capability strategic assessment model through the existing application, with additive database transitions, exact 0–5 definitions, independent planning dimensions, optional component editing, preserved historical data and desktop acceptance. Production deployment is excluded. CAPABILITY_REVISION records the migration map and reassessment decisions; PROJECT_STATUS records actual completion/verification. Older redesign-only statements about no schema changes apply to that historical release, not this authorized revision.

## Approved premium experience — 2026-12-02

The owner approved Dark Shell + Light Workspace, reports-first implementation, equal screen/PDF quality, a six-page executive brief with a complete management pack, and a six-step three-year planning guide. This is an additional presentation/workflow improvement to the delivered baseline below. The strategic objective is to make funding decisions understandable and defensible, and make a three-year plan practical to assemble from existing assessments and resource records.

Implementation covers shared navy/sapphire/light design tokens, compact contextual guidance, readable tables/editors, Overview decision visuals, investment/maturity/projection/capacity charts, a delivery timeline, and a scenario guide with explicit saves through existing finance endpoints. It preserves authoritative calculations, capture isolation, source links, complete management/CSV content, accounts, infrastructure and the five-year horizon. No schema or dependency changes. PROJECT_STATUS records final acceptance and release state separately from implementation.

Reconciled 2026-12-02. Aaron authorized all eight strategic-planning milestones on 2026-11-24; all are implemented with recorded integrated acceptance and production verification. Subsequent guidance and sidebar corrections are also delivered. There is no remaining slice-approval, methodology-approval or production-release gate from that plan. This is a delivery map, not a new authorization or an estimate of future work.

| Milestone                     | Strategic objective and planning decision                      | Delivered outcome                                                                                                                     | Acceptance evidence                                                           |
| ----------------------------- | -------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------- |
| 1 Methods/history             | Reproduce assessments and compare planning states              | Editable immutable provisional-method versions; full captured datasets and source history, global selection and capability comparison | `methods.spec.ts`, method tests and cross-module frozen-cycle fixtures        |
| 2 Responsibilities/issues     | Explain gaps and assign accountable work                       | Responsibilities, linked deficiencies, owners, consequence/source/date and reciprocal context/capability links                        | `context.spec.ts`, `planning.spec.ts`, integrated finance fixture             |
| 3 Roadmap                     | Sequence improvement work without changing assessed facts      | Initiative portfolio, dependencies, approval/execution distinction, uplift, timeline/list and linked resources                        | `planning.spec.ts`, dependency/projection unit tests                          |
| 4 Framework Alignment         | Prioritize requirement-driven capability investment            | Official pinned CSF/CJIS references, separate assessments, reviewed mappings, coverage/gaps/trends/projections and contextual traces  | `alignment.spec.ts`, checksum/hierarchy/denominator tests                     |
| 5 Workforce                   | Justify positions from sourced demand/capacity and constraints | People, positions, reporting, NICE, unique workload, dated assignments, skills/coverage and position justifications                   | `workforce.spec.ts`, `capacity.spec.ts`, workforce/capacity tests             |
| 6 Technology                  | Compare coverage, lifecycle and investment alternatives        | Portfolio/utilization, structured options, lifecycle, dependency and resource/initiative links                                        | `planning.spec.ts`, integrated finance fixture and cost-identity tests        |
| 7 Plan/finance                | Choose timing and funding for one multiyear plan               | Detailed years 1–3/directional years 4–5, editable scenarios, annual targets/budgets, exact Decimal costs and constraints             | `finance.spec.ts`, finance tests and frozen captures                          |
| 8 Reports/exchange/navigation | Defend leadership decisions and reproduce planning records     | Executive/management reports, CSV/print, relational export/preview/atomic restore, connected Overview and compatible redirects        | `reports-exchange.spec.ts`, `relational-restore.mts`, full desktop acceptance |

[COMPLETION_CHECKLIST.md](COMPLETION_CHECKLIST.md) records results; [PROJECT_STATUS.md](PROJECT_STATUS.md) records release identifiers, evidence dates and the actual outstanding operational work. Tests are under `tests/`; a source file alone is not acceptance evidence.

## Delivered usability follow-ups

The in-app guide and contextual first-action/record-purpose explanations were deployed in `675398c`. Assessment-first navigation and direct Responsibilities & issues, Workload & capacity, Five-year plan & funding, and Data export & restore destinations were deployed in `9522167`. Recorded read-only desktop walkthroughs covered all 14 destinations; navigation has a dedicated unit regression test.

## Boundaries for future changes

Retain scope exclusions, desktop-only support, disabled authentication until explicit restoration, original catalogue IDs, shared authoritative capability observations, immutable history, sourced inputs, deterministic domain calculations, unique workload/cost identities, npm lockfile and infrastructure. Missing organizational inputs remain unknown. Provisional assumptions are editable/versioned; their default numeric values are not approved standards.

Any new feature must name a strategic objective, supported planning decision and meaningful acceptance evidence. Before delivery run the credential-free checks and relevant supported-desktop verification in TESTING, review changes for secrets and update PROJECT_STATUS. Follow current owner release instructions and the existing deployment process.

## Historical planning material

The original R0–R5 proposal, 25–40 person-week estimates, incomplete checkpoints and earlier review-only/slice gates are preserved in [history/IMPLEMENTATION_PLAN.md](history/IMPLEMENTATION_PLAN.md). They describe the earlier plan and must not be treated as remaining estimates, approvals to seek or evidence of present missing functionality.
