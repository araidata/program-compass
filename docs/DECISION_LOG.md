# Decision log

## 2026-12-04 — Repair connected improvement entry and planning

Aaron approved the repair plan after reporting the labor-line limit, unreadable Improvements layout and disconnected roadmap/reports. Strategic objective: connect capability improvement needs to resource and investment planning. Planning decision: what work is needed, when it can be delivered and what to fund.

Owner choices: retain the summary table with full-width expanded details; show every scoped improvement in Roadmap/management reporting while keeping funding inclusion explicit. Preserve the existing unique team/role rule and 100-line limit, shared records and immutable captures. Failed saves retain input and pause for retry. Technical implementation is authoritative in ARCHITECTURE's connected improvement repair section. The implementation authorization excluded production data changes, commits, push and deployment. Aaron subsequently instructed "Push to main", authorizing publication through the existing Git/Vercel release process; no manual production data edits are included.

## 2026-12-04 — Review items resolved; synthetic data removed from Development

Aaron set the 11 reconstructed positions to Filled, deleted the duplicate AI Governance & Risk Lead and directed removal of all synthetic data. Synthetic records were deleted outright; synthetic capability ratings were cleared the way `clear-demo-data` does, except a later hand edit (GV.02 target 4), which was kept. The pre-import workspace cycle, a pure copy of synthetic data, was deleted; the Acme baseline cycle was scrubbed in place rather than deleted because it is the frozen Acme assessment. Audit events and reference framework text that mention "synthetic" were kept. Full backups are in `outputs/backups/`.

## 2026-12-04 — Position Status is the single source of truth; positions, not employees

Aaron directed that Program Compass track positions rather than people. Position State and the incumbent link are removed from the interface and logic and replaced by one Position Status: Filled, Vacant, Approved – Future, Proposed, Conditional, Eliminated. Only Filled supplies resource hours. Authorized headcount and budget = Filled + Vacant + Approved – Future once its effective date arrives. Proposed is projected from its target year; Conditional is kept apart from base figures; Eliminated drops out (and in the five-year plan runs until its elimination date). Status planning fields appear only for the statuses that use them and are never required. Old values are retained in `legacyState` / `legacyPersonId`. Ambiguous migrated records (reconstructed; authorized without an incumbent) receive a provisional status that adds no capacity and a `statusReview` note; a planner confirms by saving. Approved – Future positions are included in every scenario by default from their effective date; a scenario's reported baseline replaces only lines active at the horizon start. The People list, capability accountable person, team lead and person-based skill observations remain unchanged: they were outside this request.

## 2026-12-04 — Improvements drive capability planning; tabbed capability slide-out

Aaron supplied the "Capability Assessment and Integrated Strategic Planning Redesign" and asked for implementation in increments without stopping at a proposal.

- **Strategic objective:** plan how each capability reaches its target through costed, staffed improvements, and see what the whole portfolio demands of each team.
- **Planning decisions supported:** which improvements to fund and when; which technology option to plan with; how many additional FTE each team needs; when a capability is ready to be reassessed.

**Decisions:**

- **Panel.** Keep the existing slide-out and reorganize it into Assessment, Deficiencies and Improvements tabs, with a fixed header and a planning summary.
- **No new entity types.** Improvement = Initiative, deficiency = planning issue, technology requirement = Technology.
- **One shared calculation module** (`domain/improvements.ts`) for labor, technology cost, readiness, forecast, team demand and FTE. Workforce, finance, Roadmap and the panel all use it.
- **Labor and cost rules.** A labor breakdown replaces the summary estimate. A selected product option replaces the requirement estimate. Existing technology adds no cost. Unknown values stay unknown and are shown as "Undetermined", never zero.
- **Dates.** The desired completion period is stored separately from the forecast, and the forecast never overwrites it. Committed start and completion dates stay optional.
- **Maturity.** Completed improvements only flag the capability as ready for reassessment; maturity changes only through assessment.
- **Recurring workload.** Recurring operational hours start when the improvement completes or reaches its desired period, and are charged to the responsible team.
- **Renaming.** "Initiative" is renamed "Improvement" in the UI. Code, tables and API kinds keep `initiative` to protect exchange, restore and captured cycles.
- **Retired "on hold".** Improvement statuses are proposed, planned, in progress, blocked, completed and deferred. On hold became blocked in the migration; legacy values are still accepted.
- **Capability fields.** New fields: target state and desired target period. Current state reuses `rationale`.
- **Deficiency fields.** Deficiencies gain a risk rating.
- **Objective links.** Deficiency-to-objective links are no longer edited in the panel; they stay editable from the objective editor and the planning workspace.
- **Data safety.** The migration is additive apart from widening the team-effort key. A JSON backup was taken first (`outputs/backups/pre-improvement-planning-2026-12-04.json`), and the migration was applied to Development only.
- **Deferred.** Scenario planning stays on the existing scenario machinery.
- **Out of scope.** No formal risk acceptance, approvals or GRC workflow was added.

## 2026-12-04 — Edit and delete every record from the screen it is listed on

Aaron could not delete objectives and asked that every item across the site have an edit and a delete method, so he never needs a developer to change words or names. Strategic objective: keep the planning baseline correct by letting the planner fix or remove any record where it appears. Planning decision supported: every decision the plan informs (which objectives, initiatives, technology, scenarios and staffing to fund), since stale or misnamed records distort all of them. Decisions: every table of records gets an Actions column with a pencil (edit) and a trash icon (delete with a small confirmation box, keyboard reachable, Escape keeps the record). The shared record editor shows Delete by default; only framework requirement assessments (catalogue entries) and the single organization profile are not deletable. This partly supersedes the 2026-12-04 "Delete planning, workforce and capacity records" entry: initiatives and technology are now deletable, and deleting one also deletes its own scenario inclusions and cost lines (they exist only for that record), with the confirmation saying so. Objectives and threats delete with their links (linked capabilities, initiatives and deficiencies stay). Funding scenarios delete with their inclusions, yearly targets and budgets; scenario items, targets, budgets and cost overrides delete singly. Teams, people and positions keep the existing refusal when dependents exist, with the reason shown in place. Captured planning cycles get a Settings → Planning cycles tab to rename, edit notes or delete a snapshot (its frozen data is never edited). Capability names get a rename pencil in the panel title. Workforce source-model role groups and scenario alternatives get Remove. Every delete writes a `*.deleted` change event with the prior values. No schema change.

## 2026-12-04 — One tabbed Settings page for names and assumptions

Aaron asked for a settings page, reachable from Workforce and other pages, where everything (team names, source assumptions) can be edited. Strategic objective: let the planner correct the names and assumptions that drive capacity, staffing and investment figures without hunting through workspaces. Planning decision supported: how much capacity each team has, and so how many additional FTE and what funding the plan needs. Decisions: `/settings` becomes tabbed (`?tab=general|teams|workforce|methods|users`) and reuses the existing APIs. There is no new schema or endpoint. Pillars & teams edits pillar names and each team's name, pillar, lead, description and active state; it adds teams and deletes unused ones under the existing dependency guard. Workforce assumptions edits the active source model's hours and deductions, organization profile, budget, staffing policy, context and provenance. Roles, workload and scenarios stay in Workforce → Source model. The team-capacity default per FTE is now the calculated productive hours (gross minus deductions), not the stored reference figure, so editing deductions changes capacity. The stored figure is kept in step on save. Both equal 1,500 h today. Header links lead from Workforce, Workload & capacity, Objectives, Capabilities and the five-year plan to the matching tab. Form submit buttons now declare `type="submit"`, because the shared Button defaults to `type="button"`; the General tab's existing Save settings did not submit when clicked.

## 2026-12-04 — Deficiencies replace optional component assessments; wider capability panel

Aaron asked for the capability slide-out to open further so it is easier to edit, and for optional component assessments to become Deficiencies that objectives and planning can address. Strategic objective: turn specific capability gaps into planning inputs so objectives and initiatives state which gaps they close. Planning decision supported: which objectives and initiatives to fund to remove a named deficiency. Decisions: a deficiency is the existing planning-issue record (no new entity), linked to its capability; initiatives already address issues, and a new additive many-to-many lets business objectives address deficiencies, editable from the capability panel, the objective editor and the planning workspace. "Planning issue" is relabelled "Deficiency" in the UI; routes, `view=issue` and API kinds are unchanged. Deficiencies do not score maturity. The component JSON column is kept unchanged and is no longer edited or reported; any component already rated Needs Improvement or Not Established is copied into a deficiency by the migration (none existed in Development). The capability panel widens from 600 px to min(1040 px, 85 vw). No enterprise risk/audit workflow is added.

## 2026-12-04 — Minimal required fields

Aaron asked that required fields be limited to almost none. Strategic objective: lower the cost of getting planning records in, so gaps, responsibilities and resource needs are captured early and refined later. Decision: require only a name/title, links the database cannot store without, and pre-filled enum choices; narrative, provenance and capability-link fields become optional (stored as empty strings), missing record dates default to today and missing work keys/cost identities are generated. Data-consistency checks stay. This supersedes earlier rules that every issue, responsibility, initiative and technology must link a capability, that additional positions need a justification, that mapped requirements need a rationale and that a reported baseline needs a source; incomplete records remain visible as incomplete rather than blocked.

## 2026-12-04 — Delete planning, workforce and capacity records

Aaron asked to delete responsibilities, planning issues, workforce and capacity items. Strategic objective: keep the planning baseline accurate by removing records entered in error or no longer relevant, so staffing and investment decisions are not made from stale rows. Decisions: hard delete with a `*.deleted` change event holding the prior values (no soft-delete column, no schema change); refuse deletion with a message naming dependents rather than cascading, so assignments, activities, scenario items and costs are never removed implicitly; owner links are cleared as the schema already specifies; initiatives and technology are not deletable in this change because they carry scenario and cost lineage. People and positions keep "inactive" and "retired" as the non-destructive alternative, named in the refusal message.

## 2026-12-03 — Cobalt modernization Phase 4: all pages migrated

Aaron authorized Phase 4. Every remaining page moved to the shared component system and the `.legacy-workspace` wrapper was retired. Decisions: one shared DataTable/Toolbar vocabulary for workspace pages; `ViewTabs` gets a `toggle` mode (aria-pressed buttons) where view switches must remain buttons for assistive technology and tests; stored state values are shown through `humanize`/`stateTone`, with planned/proposed treated as neutral rather than warnings; the workforce source model becomes a first-class view (`/workforce?view=source`); Reports changes screen chrome only and keeps the print layout; long identifiers in report tables wrap instead of widening the page. Two presentation bugs were fixed in passing (staffing brief "Infinity" first year; dead `view=assessment` link on the five-year plan). No schema, API, domain or dependency changes. Commit and push await Aaron's go.

## 2026-12-03 — Cobalt enterprise UI modernization (Phase 3 checkpoint)

Aaron requested a full UI/UX modernization with all functionality, data, routes and business logic preserved, and no automatic deployment. Confirmed choices: a light, quiet shell (superseding the 2026-12-02 Dark Shell + Light Workspace approval); the Cobalt palette as default plus a switchable Cobalt dark theme (Light · Dark · System, cookie preference, print always light); sidebar regrouped by domain with all 14 routes, URLs and labels unchanged; a Ctrl/⌘K command palette backed by a new read-only `GET /api/search` (existing read guard, no schema change), the only new API surface; removal of every synthetic-data notice ("I know what it is and I'm the only one using it"), keeping server-side demo detection for export provenance. Presentation only: no schema, migration, API-contract, domain-calculation or dependency changes. Capabilities retires the duplicate Cards view (`view=cards` falls back to Assessment), clicking a selected level no longer clears it, and Overview moves Largest gaps/Strengths/Distribution to Capabilities → Analysis. Work stops after Phase 3 (design system, shell, Overview, Capabilities) for owner review; Phases 4–5 are not authorized yet. No commit, push or deployment. Conventions are in DESIGN_SYSTEM.

## 2026-12-03 — Publish the accepted capability revision

Aaron explicitly requested push to main after implementation and local acceptance. This supersedes the earlier deployment exclusion for this revision. Use the existing native GitHub/Vercel workflow, including its reviewed additive migration/idempotent seed preparation. Preserve user spreadsheets/outputs/environment files and existing records; do not introduce infrastructure changes or production test mutations. Record the actual application commit, deployment state and read-only verification in PROJECT_STATUS.

## 2026-12-03 — Revise strategic capability assessment without deployment

Owner supplied the complete 44-capability catalogue, exact six-level definitions and independent planning dimensions. This explicitly authorizes the catalogue/schema/UI migration, replacing the historical 30-live-topic and editable-scale requirements. Keep Program Compass strategic: optional component statuses identify deficiencies but do not score maturity, create compliance assessments or manufacture resource commitments. Preserve existing person/function records, KPI APIs/reporting, source artifacts and workforce scenarios. Seventeen FTE remains an evidence-dependent scenario.

Use stable IDs with explicit code translation, full pre-change assessment events and immutable captures. Reset seven materially changed assessments; fifteen new capabilities start unassessed. Retire the standalone SOC assessment into a visible legacy archive without deleting its links/KPIs/history. Keep unrelated user capabilities, including original-default-catalogue local codes. Source imports authored against old display codes translate explicitly; existing relational links retain IDs. Optional ordered components live within the existing capability transaction, with strict validation and no separate assessment workflow. Technical choices are authoritative in ARCHITECTURE; CAPABILITY_REVISION records the map/reassessment list. Apply/test Development migrations only; no push or automatic deployment is authorized by this request.

## 2026-12-03 — Correct Acme integration and staffing decision context

Owner rejected the source-only release. Supersede the prior decision that no global capture was needed. Reuse the single editable relational workspace with configurable current name and immutable PlanningCycle captures: pre-import preservation and complete Acme capture. Populate existing modules from the unchanged source authority. Retain WorkforceAssessment JSON only as secondary provenance/sensitivity data; editing it does not overwrite main records.

Distinguish reconstructed HR-unverified positions, proposals and conditional positions. Enterprise leadership has no fourth pillar. Persist reporting and salary/benefit inputs; derive cost with FTE. Six proposed hires each require a separate coverage, scope, alternatives, evidence and outcome case. Role counts confer no workload validation, incumbency or approval. Technology names are reported/proposed context with unknown deployment/cost; unselected options must not become mandatory dependencies. Preserve maturity observations because the source supplies none.

Reported aggregate security baseline replaces duplicate itemized baseline only for its own scenarios. Other scenarios retain their methods. Conditional expansions exclude unscheduled positions until individually justified. Dates and escalation remain labeled illustrative assumptions. Use additive migrations and provenance-event idempotency, preserving subsequent user edits. Existing owner authorization permits main publication after validation.

## 2026-12-03 — Publish the revised assessment as Acme

Owner explicitly requested push to main and visibility of an assessment named Acme. This supersedes the December 2 deployment exclusion. Extend the existing native build-preparation exception with the reviewed, source-checksum-idempotent workforce import; local/CI builds still never access a database. Resolve the original import via provenance history, preserve edited inputs and custom titles, and permit only the exact legacy default-title rename to Acme. Include the two supplied source artifacts unchanged. No global captured cycle, fictional incumbent, destructive restore or change to existing financial/assessment records is needed. Verify the exact deployment commit and live Workforce assessment after the native main release.

## 2026-12-02 — Revised workforce assessment

Owner supplied replacement Markdown authority/JSON seed and requested a new assessment and implementation without deployment. Preserve the app, data, navigation and SOF pillars. Store reconstructed role-group planning separately from verified occupancy. Preferred 17 FTE is evidence-dependent; 24 is a conditional sensitivity ceiling. Reserve editable leadership/enterprise-architecture strategy shares, keep conditional roles unscheduled, require justification and exclude illustrative examples from default demand. Extend existing workforce/capture/report/interchange boundaries with strict persisted inputs, Decimal costs and one three-/five-year plan. Preserve itemized finance scenarios and disclose scope reconciliation rather than adding a full baseline budget twice. Source import is explicit/idempotent, never automatic in builds. See WORKFORCE_ASSESSMENT_2026-12-02 and PROJECT_STATUS.

## 2026-12-02 — Requirement dropdowns and team ownership (owner requested)

Use dropdowns for independent requirement current/target maturity and the eight owner teams listed in ARCHITECTURE. Aaron explicitly clarified AI and Data is one combined option, then requested push to main after implementation. Keep existing person assignments separate and intact; team ownership requires a nullable assessment field rather than fabricated Person records. Include ownership in history, captured cycles, CSV/report presentation and matching-schema relational interchange. This supports accountable requirement-driven planning without changing maturity/coverage calculations or expanding into compliance workflows. Release verification is recorded in PROJECT_STATUS.

## 2026-12-02 — Premium desktop experience (owner approved)

Aaron selected Dark Shell + Light Workspace by name, approved full-application redesign with reports first, equal screen/PDF quality, a six-page landscape executive brief plus separate complete management pack, and guided three-year planning. This supersedes the earlier light-sidebar/large-guidance presentation conventions while preserving all 14 destinations, scope/cycle behavior, original data/calculations and strategic exclusions. Implement a presentation-only report model, accessible SVG analytical visuals and a six-step guide over existing scenario APIs; individual saves remain transactional and failures disclose partial saved progress. No new authentication, schema, dependencies, AI or infrastructure is part of the request. The implementation and verification state is tracked at the top of PROJECT_STATUS; this approval is not release evidence.

## Current disposition — reconciled 2026-12-02

The dated entries below are a chronological decision record. Stage-specific “not authorized,” “proposed,” “empty,” “pending” and “future” statements retain their original context and are not current delivery gates. Aaron's 2026-11-24 full-plan authorization superseded the review-only/slice gates; all eight milestones and guidance/navigation corrections have recorded acceptance/deployment in PROJECT_STATUS and COMPLETION_CHECKLIST.

- P-01/S-05 navigation evolved into implemented assessment-first groups and 14 direct destinations; `/compliance` is Framework Alignment and legacy `/risks` redirects to planning issues.
- P-03/P-07 cycles/people and C-03 reference datasets are implemented. P-08 mobile support is superseded permanently by desktop-only 1280+ support.
- C-04's numeric defaults remain provisional, but the editable persistent versioned-method workflow is implemented under the later assumption policy. Organization review of default values does not imply an unfinished settings module.
- C-06/C-07 supersede the original no-migrations-in-build rule only for Vercel Preview/Production; local/CI builds remain credential-free.
- Open-access instructions remain current: authentication/roles/Origin enforcement are suspended until explicit restoration. Sensitive-data security review, restricted runtime credentials and external audit retention remain outstanding.
- Proposed broad risk/audit features and optional enhancements do not expand the strategic scope; see PROJECT_SCOPE and FUNCTIONAL_REQUIREMENTS sections 6–7.

## 2026-12-02 — Documentation reconciliation

Owner explicitly requested full correction of outdated documentation contradicting the completed release. Replace living status, parity, plan, scope, architecture/model/calculation and navigation summaries with the implemented baseline; preserve prior text as clearly labelled historical snapshots rather than rewriting release evidence. Keep exact verification dates, deliberate auth skips, operational prerequisites and declared product limits visible. No new application feature, architecture change, deployment, dependency or data change is authorized or implied by this reconciliation. PROJECT_STATUS is the current delivery ledger; chronological entries and archived transient sessions do not establish pending tasks.

## Historical decision entries

Each entry records a decision, its status, and its rationale. Statuses: **Accepted** (approved, reflected in [ARCHITECTURE.md](ARCHITECTURE.md) or [PROJECT_SCOPE.md](PROJECT_SCOPE.md)), **Proposed** (awaiting Aaron's approval, not to be implemented), **Rejected**, **Superseded**. ARCHITECTURE.md stays the single authoritative source; when a proposal is accepted, update that file and change the status here.

## Accepted baseline (recorded from existing documentation)

| ID    | Date    | Decision                                                                                                     | Source           |
| ----- | ------- | ------------------------------------------------------------------------------------------------------------ | ---------------- |
| D-001 | Phase 0 | One Next.js App Router application, TypeScript strict, Tailwind CSS, shadcn/ui, npm with committed lockfile. | ARCHITECTURE.md  |
| D-002 | Phase 0 | Vercel via native GitHub integration; Neon PostgreSQL via Vercel Marketplace, not provisioned in Phase 0.    | ARCHITECTURE.md  |
| D-003 | Phase 0 | Prisma ORM; client generated without connectivity; migrations never run during builds.                       | ARCHITECTURE.md  |
| D-004 | Phase 0 | Native authentication and server-side authorization before any organizational data; no external SSO.         | ARCHITECTURE.md  |
| D-005 | Phase 0 | No browser storage as source of truth, no committed secrets, no fabricated metrics; synthetic data only.     | ARCHITECTURE.md  |
| D-006 | Phase 0 | Three pillars: Security Operations; Security Architecture & Engineering; Governance, Risk & Compliance.      | ARCHITECTURE.md  |
| D-007 | Phase 0 | Nine future modules plus Dashboard. Superseded by P-01 and P-11 (renamed and grouped; same module set).      | PROJECT_SCOPE.md |

## Accepted — from the IA and UI/UX review (approved by Aaron 2026-11-24)

Details and rationale for each are in [UX_REVIEW.md](UX_REVIEW.md). Aaron approved all thirteen proposals on 2026-11-24. The following list records the questions left open at that original checkpoint; the later full-plan authorization, editable-method policy and accepted implementation resolved their development gates. It is not a current approval queue:

- P-03 and P-07 constrain the Phase 1 schema design, but the schema itself is approved in Phase 1.
- P-09: how workforce demand is calculated.
- P-10: the rule that derives compliance status (for example weakest mapped capability) and its threshold.
- P-13: the assessment review cadence.
- The open questions in UX_REVIEW.md section 8 (capability catalogue, maturity scale, workforce granularity, concurrent editing).

| ID   | Decision                                                                                                                                                                                                                                                                                              | Affects                                            | Status   |
| ---- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------- | -------- |
| P-01 | Group navigation into Overview, Assess, Plan, Resources, Reports, Settings. Rename Dashboard → Overview, Current State → Capabilities, Strategic Planning → Roadmap, People & Resources → Workforce, Technology Portfolio → Technology, Reporting → Reports; shorten routes. Module set is unchanged. | Navigation, routes, tests                          | Accepted |
| P-02 | Pillar as a global scope switcher in the header (Enterprise or one pillar), stored in the URL and kept across modules, instead of separate pillar pages.                                                                                                                                              | Shell, all modules                                 | Accepted |
| P-03 | Planning cycle selector in the header for viewing and comparing past cycles.                                                                                                                                                                                                                          | **Phase 1 schema** (cycles or snapshots)           | Accepted |
| P-04 | One standard module layout: header, summary strip, view tabs, URL filters, dense table, side panel for detail and editing. Modals only for confirmations.                                                                                                                                             | All modules                                        | Accepted |
| P-05 | New visual direction: light collapsible sidebar, 48 px header, Inter or IBM Plex Sans with tabular numerals, neutral palette with one accent, separate status and pillar colour sets, token-only colours, high density.                                                                               | Shell, global styles                               | Accepted |
| P-06 | Remove taglines, logo tile, hero banner, watermark graphics, eyebrow labels, and the "Foundation" status pill from the UI. Drop the tagline line from PROJECT_SCOPE.md and README.md.                                                                                                                 | Shell, dashboard, docs                             | Accepted |
| P-07 | Owners and assignees reference person records through pickers, never free text.                                                                                                                                                                                                                       | **Phase 1 schema**                                 | Accepted |
| P-08 | Desktop-only, full function from 1280 px; phone support removed by permanent owner correction on 2026-11-24.                                                                                                                                                                                          | Responsive requirements                            | Accepted |
| P-09 | Workforce module scope: roster with positions and vacancies, FTE allocation across run and change work, supply versus demand by pillar and quarter, skills matrix. Demand calculation not decided.                                                                                                    | **Business requirements**                          | Accepted |
| P-10 | Compliance status derived from mapped capability maturity against a threshold. The derivation rule (for example weakest mapped capability) is a calculation method still to be chosen.                                                                                                                | **Calculation method**                             | Accepted |
| P-11 | Keep Business Context as its own module under Plan (alternative: a tab within Roadmap).                                                                                                                                                                                                               | Navigation, scope                                  | Accepted |
| P-12 | Single-module CSV export and print layout in every module; Reports composes multi-module packs.                                                                                                                                                                                                       | Reporting scope                                    | Accepted |
| P-13 | Capability assessment uses a keyboard-driven rating grid with autosave, level definitions in a legend, review states, and a staleness cadence (cadence value to be set by Aaron).                                                                                                                     | Assessment workflow, **business rule** for cadence | Accepted |

## 2026-11-23 — Secure persistence (accepted implementation decisions)

- Reconcile the request’s Phase 4 label to repository Phase 1 secure persistence. Preserve main’s merged Claude shell by merging origin/main before development.
- Use Better Auth with Prisma and fixed admin/editor/viewer roles; no hosted identity provider or public registration. Use transactional administrative history and guard the last active administrator.
- The user explicitly requested new Neon databases after the dashboard showed no database connected and rejected reuse of unrelated team resources. Use one production resource and one shared nonproduction resource on the Free plan, with no production credentials in previews.
- Vercel connector returned empty resources/404 despite the correct account, team, exact project ID and renewed consent. Authenticated Vercel CLI 66.6.0 resolved access and successfully provisioned resources. Prefer it for this handoff until the connector discrepancy is resolved.
- Align Vercel from Node 26 to repository Node 24, npm ci and npm run build. No migrations in builds.
- Defer cycles/snapshots and person ownership tables until their actual modules; retain P-03/P-07 as relationship constraints in DATA_MODEL.

## 2026-11-23 — Reference alignment and strategic scope correction

- **Accepted — S-01:** Reference functional parity is a baseline only for program development, assessment, performance, ownership, resource justification and strategic planning. The latest user correction supersedes earlier broad parity language.
- **Accepted — S-02:** NIST CSF 2.0/CJIS v6.0/NICE are reference inputs for their respective purposes. Capability mappings/coverage never establish verified compliance. The latest framework requirements supersede the earlier exclusion of dedicated framework views and requirement-specific assessments. Provide dedicated Framework Alignment, applicability/implementation tracking, maturity assessments, notes/history and analytics. Exclude formal certification, evidence platforms, audit lifecycle, formal control testing, exception approval, compensating control management, formal acceptance, continuous monitoring and comprehensive GRC. Verified-status/certification workflows remain excluded.
- **Accepted — S-03:** Risks/findings are lightweight planning issues or references linked to a development/resource/investment decision. No comprehensive enterprise risk register or audit finding management system. Broad risk heat maps/scoring are inventoried reference features, not required implementation.
- **Superseded — S-04:** Preserve all functioning infrastructure and stop at the documentation/plan review gate. Latest authorization is review only; no new business implementation or major architectural changes.
- **Implemented after later authorization — S-05:** The original proposal relabelled Compliance as Framework Alignment on the compatible route and retired standalone Risks & Findings navigation in favor of linked planning issues and scoped legacy redirects. This is implemented; the later assessment-first correction defines the current menu.
- **Delivered under full-plan authorization — S-06:** The original R1–R5 proposal sequenced connected capability/context/direction/reporting before resource/multiyear extensions. All eight completion milestones are now delivered; its per-slice approval gates are historical. Retain analytical presentations alongside tables and preserve the shell.

P-10 covers indicative alignment, extended by the latest explicit framework assessment requirements; it does not authorize verified compliance claims or GRC lifecycle management. P-04 is a consistent layout default, not a prohibition on capability cards, org charts or timelines. Historical 2026-11-24 approval dates above are preserved as recorded; this review uses the client date 2026-11-23 and does not infer new approvals from those dates.

## 2026-11-24 — First capability assessment slice (Claude Code)

- **Accepted — C-01:** Aaron authorized a working Capabilities assessment on 2026-11-24 (thread decision card, then explicit instruction to continue backend and frontend). Scope is a partial R1 slice: catalogue, assessment, KPIs, analysis and Overview. Other R1 to R5 work, Framework Alignment screens and S-05 navigation changes remain unauthorized.
- **Accepted — C-02:** Use the original 30 reference topics and 60 KPIs (REFERENCE_APPLICATION_REVIEW.md inventory) as catalogue version `reference-baseline-1`, preserving topic codes and per-KPI catalogue keys (for example GV.01-1). This replaced an initial NIST CSF 2.0 category catalogue at Aaron's direction. Reference display groups are not official CSF functions.
- **Accepted — C-03:** A topic is assessed once. Framework, FrameworkRequirement and CapabilityRequirementMapping tables exist (empty) so NIST CSF 2.0 and CJIS 6.0 requirements map to topics without creating a second maturity value.
- **Provisional — C-04:** 1 to 5 scale (Initial, Developing, Defined, Managed, Optimized; only the end names are evidenced by the reference review), unweighted means over assessed applicable topics, six/twelve month review cadence, deficiency at level 1 or 2, default pillar involvement per topic. Implemented as isolated, labelled constants pending approval.
- **Accepted — C-05:** Accountable owner is an OrganizationalFunction until person records exist (P-07). History uses ChangeEvent until planning cycles exist (P-03).

## 2026-11-23 - Authentication suspension (accepted)

The owner explicitly requested removal of authentication after account lockout until further instruction. Suspend page and API identity/role enforcement through one shared switch, retain accounts and auth implementation for restoration, and record anonymous administrative writes with null actor IDs. This narrow authorization supersedes the prior documentation-only/auth-preservation gate; it does not authorize business slices.

- **Accepted — C-06:** At Aaron's request (2026-11-24, he does not want manual database steps), Vercel **preview** builds run `migrate deploy`, the catalogue seed and the synthetic seed (`--if-empty`, so entered ratings are never overwritten) against the shared synthetic nonproduction database before `next build`. This is a deliberate exception to "never migrate during builds" for previews only. Production and local builds still never touch the database; how production is migrated at merge needs Aaron's decision.
- **Accepted — C-07:** At Aaron's request (2026-11-24: "push to main", demo data acceptable in production as long as it can be removed later), Vercel **production** builds also run `migrate deploy`, the catalogue seed and the synthetic demo seed with `--if-empty --allow-production` before `next build`. Demo data is written only when no topic has a rating, is marked (rationale "Synthetic development rating.", a `demo.seeded` change event), and is removed with `npm run db:demo:clear` (with `DATABASE_ENVIRONMENT=production ALLOW_PRODUCTION_MIGRATION=true`), which leaves any topic someone edited in the application untouched. Local and CI builds still never touch a database.

## 2026-11-23 - Corrective review and production rollup

- **Accepted - R-01:** The owner requested a review of all merged work, fixes and production rollup. Review covers the existing foundation and partial R1 capability slice; authentication stays disabled. Remaining R1-R5 scope and navigation proposals are not implemented by this instruction.
- **Accepted - R-02:** Preserve demo lifecycle history when clearing demo values. A cleared dataset must stay cleared on future deployments. Cleanup must use provenance IDs, retain edited topics/unmarked records and retain legacy demo functions whose creation cannot be proven. No production demo cleanup is performed in this release.
- **Accepted - R-03:** Changing a target is a planning edit, not a new current-state assessment. Preserve assessment age/assessor on target-only changes. Month-based review dates clamp at month end.
- **Accepted - R-04:** Export the current KPI view with the same URL filters/sort and all applicable local KPIs, and disclose synthetic data. Serialize browser writes to preserve rapid input order without claiming cross-user optimistic concurrency (last write wins remains).

## Open access until owner restoration - 2026-11-24

**Accepted:** The owner explicitly requested removal of all access requirements before a later live launch. Suspend the shared mutation Origin gate along with login/role enforcement, and disable Vercel project SSO protection. This supersedes prior origin/hosting restrictions during preparation; input validation and transactional integrity remain. The reported deployment-URL saves failed with 403 under the former canonical-only check. Restoration requires an explicit owner request; authoritative behavior is in ARCHITECTURE.md and operator steps in DEPLOYMENT.md.

## 2026-11-24 — Desktop-only support (accepted)

Aaron explicitly requested permanent removal of mobile site work and addition to project rules. Program Compass supports desktop viewports from 1280 px; mobile layout/navigation/testing are out of scope until explicit reinstatement. P-08 phone reading support is superseded. Playwright runs desktop only. Existing mobile code is retained without ongoing QA obligations; desktop accessibility is preserved.

## 2026-11-24 — Remaining strategic-planning implementation (accepted authorization)

Aaron requested review of status/docs and the active authentication-removal process, then completion of the site and remaining tool functionality with a durable Claude handoff. This supersedes S-04 and the earlier documentation-only/slice-approval implementation gates for strategic planning only. Preserve infrastructure, scope exclusions and suspended authentication. Provisional calculation methods remain explicitly labelled and documented; no implied framework certification or unsupported source claims. CONTINUATION.md tracks actual completion; authorization is not completion.

## 2026-11-24 — Personnel and immutable capability cycles (implementation decisions)

Under the owner's remaining-site authorization, add independent personnel/position records and Person capability ownership while preserving function accountability. Cap total authorized incumbent position FTE at 1; this is a position allocation constraint, not a workload-derived staffing recommendation. Use inactive/retired states rather than destructive record deletion. Reporting-line edits are serialized/cycle-checked; stale record revisions return 409. Capture current capability/KPI projections atomically with catalogue/scale versions; no backdated observations or automatic score uplift. Initial cycle selection is in the Capabilities header; full plan cycles and comparisons are still incomplete. These decisions support ownership, vacancy and maturity-change planning without inventing staffing or framework methods.

## 2026-11-24 — Business context and provisional readiness

Under the remaining-site authorization, retain high-level objective/threat planning context separate from enterprise risk management. Store actual organization-entered context and explicit joins; no example facts are inserted. Use inactive states to preserve relationships. `reference-readiness-1` is provisional: minimum and unweighted mean over unique applicable capabilities, incomplete whenever any mapped capability lacks an assessment, with 3+/2/lower labels inherited only as a disclosed reference planning method. It is not an approved measure of threat probability or compliance. Keep its pure implementation isolated for later method review. No unsupported benchmarks or formal risk scoring engine are added.

## 2026-11-24 — Catalogue seed reliability

A final Development browser setup failed before tests because the existing idempotent catalogue seed exceeded Prisma's default five-second interactive-transaction lifetime (5083 ms). Replace ninety repeated existence reads with two bulk lookups and bound the transaction to 30 seconds/max wait 10 seconds. Preserve the lock, identities and all existing edits. The focused three-workflow browser rerun passed after the fix. No seed data or production configuration changes were introduced.

## 2026-11-24 — Editable provisional planning assumptions (owner approved)

Aaron answered the pending planning-method question: **Use editable provisional assumptions.** Planning tools may use explicitly labelled provisional assumptions editable by the organization. Record input units, basis/source, effective date and calculation/method version; distinguish organizational estimates from measured facts and authoritative standards. This approves the provisional approach, not the permanent correctness of individual default values. Preserve captured historical inputs/results when assumptions change; missing inputs remain incomplete and unsupported benchmarks/regulatory claims remain prohibited. At this original checkpoint the editable workflow was still to be built; it was subsequently implemented and accepted as milestone 1. The approval alone was not its completion evidence.

## 2026-11-24 — Full completion plan and pinned references

Owner approved all eight strategic-planning milestones, expressly superseding previous review-only/slice gates. Keep desktop 1280+ and suspended authentication. Implement editable provisional methods as immutable versions and capture all module values/history with the method used. Use shared relational planning resources; separate investment approval from execution and actual maturity from expected uplift. Import official source-versioned CSF/CJIS/NICE with repeatable checksum validation, independent requirement observations and organization-reviewed mappings; no fabricated mappings or verified-compliance claims. CJIS source implementation dates are reference constraints, with explicit organizational applicability/deadline overrides. See ARCHITECTURE.md and CONTINUATION.md for the implemented boundaries and open work. This decision authorizes implementation, not a declaration that milestone acceptances passed.

## 2026-11-24 — Workforce calculation boundaries

Count unique sourced annual activities once across all mappings. Use explicit productive-hour inputs and calendar-day assignment proration, with vacancies contributing no actual capacity. Validate overlapping allocations under the roster lock. Keep coverage/continuity/expertise/separation constraints separate from workload FTE; no invented ratios or one-role-one-job inference. Justifications disclose shared-service overlap and missing inputs. Preserve version/provenance in record history and immutable cycles. See ARCHITECTURE.md and CALCULATION_METHODOLOGY.md for formulas.

## 2026-11-24 — Scenario and cost identity decisions

Keep scenario membership/timing and annual targets/budgets independent from shared resource/initiative records. Reference an immutable assumptions version. Use exact Decimal arithmetic and unique cost identities; financial overrides replace primary amounts, distinct costs need distinct sourced identities. Count shared positions/tools once across initiatives. Unknown/currency mismatch means incomplete totals. Preserve timing offsets and recurring costs beyond initiative completion; expose baseline differences, deferral/dependency/deadline/funding constraints. Do not silently optimize away mandatory work. See ARCHITECTURE.md and CALCULATION_METHODOLOGY.md.

## 2026-11-24 — Reports and atomic relational interchange

Use one deterministic calculation path across modules, reports/CSV/print/projections. Preserve immutable cycles and source references; cache only derived trend summaries. Interchange exports business rows/joins with exact Decimal strings and schema fingerprint, excluding login records/credentials/sessions while retaining display provenance. Validate pinned reference data and all domain relationships in rollback preview; apply only the reviewed unchanged payload against the same workspace hash, atomically and with history. Preserve unrelated business records; replace current imported relationships explicitly. Use chunked upload/streamed export within declared limits. Keep the existing Git/Vercel migration/seed release process, disabled authentication and desktop-only scope.

## 2026-11-24 — Explain the workflow inside the product

Owner reported difficulty understanding how to use the site. Provide task-based entry points, visible first-action guidance, expandable page instructions, record-purpose descriptions, a linked full workflow, a clearly illustrative worked example, and a plain-language glossary. Reuse instructional content between page guidance and the guide to reduce contradictory instructions. Preserve analytical workspaces, entered data, disabled authentication and desktop-only scope. This is product usability work, not a new planning method or business-data workflow.

## Assessment-first workflow and visible workspace navigation — 2026-11-24

Owner correction: capability/maturity assessment is the primary entry point; Business Context informs prioritization without blocking assessment. Strategic objective: make gaps, accountable work, resource needs and funding decisions discoverable. Numbered sidebar groups follow Assess, Prioritize, Resources, Plan & fund, Report & review. Responsibilities & issues has its own permanent destination at `/capabilities/planning`; Workload & capacity (`/workforce/planning`), Five-year plan & funding (`/roadmap/plan`), and Data export & restore (`/reports/data`) are directly accessible alongside their related modules. Existing routes/data remain unchanged. Long labels wrap; nested destinations use the longest matching path for exact active navigation. This supersedes context-first guidance and historical menus that hid these workspaces.

## 2026-12-02 — Offline framework assessment workbooks

Owner chose blank Excel assessments and full linked strategic-planning inputs, with one workbook each for pinned NIST CSF 2.0 and CJIS 6.0 plus one shared organizational assessment/planning workbook. Strategic objective: evaluate a practical offline entry workflow for requirement gaps and accountable resource/investment decisions. Shared capability maturity, resources, workload and costs are entered once; framework-specific assessment and mapping records remain separate. Preserve full reference text through ordered segments, stable workbook keys, separate mapping rationale/provenance and organization review fields. Excel upload is deferred: these files are not relational restore packets. Any later importer must reconcile workbook keys, method versions and the application's common per-requirement mapping rationale/review representation, including its text limit, through an explicit reviewed conversion. No application architecture, schema, database or deployment change is introduced.

## 2026-12-04 — Teams, BAU load, team-based initiative effort, Objectives page

Owner correction: "Business Context" was unclear, its tile/chip layout hard to read, objectives showed no effort, work could not be assigned to a team, and Workforce could not show how much of each team's time BAU work consumes. Owner decisions (2026-12-04): rename the page **Objectives** and present it as a table; promote the existing organizational function to **Team** (still within a pillar); enter BAU as **hours per role**; estimate effort **per initiative, per team**. Strategic objective: workforce sizing. Planning decision: does a team have room for the initiatives that close objective gaps, and if not, how many FTE is it short?

- `OrganizationalFunction` is shown as Team; table/model names are unchanged so responsibilities and capability accountability keep working. Teams gain description, lead and active. Positions gain an optional team (must match the position's pillar) and optional productive hours per 1.0 FTE.
- `BauWork` (hours per year per position) is the only BAU source for the team view. The existing `WorkActivity`/`CapacityAssignment` workload model is untouched and not summed with it, so hours are never counted twice.
- `InitiativeTeamEffort` (initiative × team, hours, optional dates inheriting the initiative's) replaces a single effort total when present; the initiative's `effortHours` is kept in step with the sum.
- Team capacity: filled authorized positions × FTE × productive hours (position value, else the active workforce assessment's productive hours, else 1,500). Vacant/proposed roles are shown but provide no capacity. Available = capacity − BAU; initiative hours are spread evenly over their dates and pro-rated per year, undated effort is reported as unscheduled; FTE needed = shortfall ÷ default productive hours.
- `/context` redirects to `/objectives` with its query string.
- Labels show readable names, never bare codes: capability codes removed from labels and tables; NICE tasks/knowledge/skills show their wording (their stored title repeats the code; the text is in the description).
