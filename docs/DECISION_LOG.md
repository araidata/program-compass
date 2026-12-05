# Decision log

## 2026-12-05 — Outcome-based strategic objectives (Phase 1)

Strategic objective: connect desired cybersecurity outcomes to accountable positions and capability improvement. Planning decision: distinguish work directly committed to an objective from related context, without duplicating enterprise effort or costs. Reuse existing joins and labor calculations; count completed direct improvements against noncancelled/nondeferred direct work, display the count basis and never infer achievement. Outcome confirmation is explicit. Delivery health remains unknown unless a blocked/overdue/conflicting condition or completed delivery is evidenced. Completed remediation stays In Progress pending deficiency confirmation. Preserve old threat records and joins for history/recovery but retire their active UI/write APIs; no destructive cleanup is authorized. Add objective fields with safe defaults, retain old captures unchanged and use their captured date for delivery health. Later budget/renewal/scenario phases are excluded. Consolidate shared agent conventions in AGENTS and use CONTINUATION as the sole startup handoff.

## 2026-12-05 - Separate technology needs, choices and operational commitment

Strategic objective: improve cybersecurity capabilities within sustainable technology and staffing budgets. Planning decision: compare vendor/product candidates against a capability need, decide what to buy/deploy, and identify the owning/paying departments and ongoing support effort. Owner requested explicit need/product and considered/purchased/deployed distinctions, annual prices, maintenance hours and department ownership. Keep procurement, deployment and baseline financial classification independent; never infer a purchase or funding approval from product selection. Reuse Workforce teams for department FKs and the existing product-selection cost rules. Preserve prior records with unspecified/unknown new fields. Ongoing monthly maintenance is an estimate only until allocated once through existing BAU/responsibility capacity records. Coverage requires a recorded partial/full existing deployment; proposed, unverified or offline assets do not prove coverage. No procurement approval workflow, GRC, employee planning, live migration or deployment is introduced.

## 2026-12-05 — Separate investment selection by resource

Strategic objective: fund the capability improvements and position capacity needed to close security gaps. Planning decision: compare the cost, hours and resource dependencies of work before including it in a financial scenario. The owner requested a more compact, detailed Choose investments screen with separate Improvements, Technology and Staff tabs, and renamed Planning & Funding / Responsibilities & Deficiencies labels. Reuse existing financial lines and labor precedence; show baseline inclusion, searchable rows and expandable details instead of a long mixed checkbox list. Preserve explicit linked-resource selection, scenario saving and hidden-by-default compensation. No new cost allocation, funding approval, schema or authentication behavior.

## 2026-12-05 — Grade-based position compensation

Strategic objective: fund the position capacity needed to improve cybersecurity capabilities. Planning decision: compare staffing affordability using one organizational salary schedule and fully burdened annual costs. Owner selected grade-fixed salaries, FTE scaling for salary and all benefits, preservation of existing ungraded costs until conversion, an editable Settings schedule with atomic updates to matching live positions, and page toggles that also govern ordinary CSV/print. Aggregate budgets remain visible; captures remain frozen. Initial schedule is the supplied FY2027 workbook; benefit standards are fixed at $9,800 per FTE, Retirement 13% and FICA 7.65% of salary. No employee planning, authentication changes or future-dated schedule engine is introduced.

## 2026-12-05 — Organize position management by pillar and team

Strategic objective: maintain position-based staffing plans. Planning decision: inspect and add the right roles within each organizational pillar/team. The owner requested easier filtering/separation/expansion on Workforce Positions. Add pillar/team filters and collapsible groups (team by default, optionally pillar or no grouping); inherit the selected/group context when adding. Use existing position/team IDs, editor and persistence. Preserve duplicate titles, unassigned positions, inactive-team visibility, global scope and status/capacity rules. Position metrics narrow by pillar/team/search while status remains a table filter. No schema, infrastructure, live-data or authentication changes.

## 2026-12-05 — Filter roadmap demand while retaining total team shortfall

Strategic objective: understand the resources consumed by capability improvements. Planning decision: prioritize selected work while seeing the delivering teams' overall staffing constraints. The owner chose filtered demand hours alongside unchanged enterprise team capacity, shortfall and FTE. Use explicit Selected demand and Total team shortfall labels and explanatory copy; reuse team labor/fiscal-year calculations without rescheduling the enterprise plan. Undated and role hours follow the same filters. The separate forecast stays enterprise-wide. No schema, infrastructure or authentication changes.

## 2026-12-04 — Executive Roadmap presentation

The owner identified the Roadmap timeline as the primary leadership visual and asked for a cleaner, more professional page without per-row text or status words on bars. The owner selected improvement names on bars and capability-pillar swimlanes. Commitment is encoded as bar fill using existing pillar tokens; detail moves to hover cards and the existing editor. Admin metrics (unassigned, undated, overdue) move into a Data quality control so the header carries portfolio figures.

Gap coverage adds a display-only "if all proposed work is approved" projection beside the configured approved-plan projection, so leadership sees what approval would close. It reuses `projectedLevel` with approval and proposed status relaxed and stores nothing. Lane assignment uses the majority pillar of linked capabilities (ties to the first). Layout rules are pure and unit tested in `roadmap-layout.ts`. Dependency connectors and milestone markers were deferred: current records have no dependencies or recorded uplift.

## 2026-12-04 — Reviewed workbook import into both live environments

The owner supplied Technology Reviewed-2 and Planning Updated-2 and explicitly selected Development first, then Production. Import the data areas only; workbook instructions/comments are content, not authorization. Preserve existing capability assessments, configuration, workforce, funding and login records. Map the supplied Development team IDs to uniquely matching existing Production team names; create no workforce records. Normalize each entered desired-period range to its ending quarter, retain the full range in the description, and preserve all start/end dates. Product options remain unselected unless explicitly selected in the file.

Native rehearsal of 174 new records exposed the network cost of serial editor saves. Use bulk parent/detail inserts and allowlisted, parameterized implicit joins for validated new-only batches under the existing locks and transaction. Retain revision-aware editor persistence for mixed batches. Read-back must reconcile every value/relationship, protected tables and login rows before commit; replay must be a no-op. PostgreSQL JSONB object-property reordering is semantically irrelevant and must not trigger a false replay conflict. Excel annotation packaging is also irrelevant to typed cell import; ignore comment/VML relationships in memory without changing authored cells or files. Add focused regression coverage for these behaviors.

## 2026-12-04 — Excel entry for connected capability and technology planning

Strategic objective: translate capability gaps into connected improvement and technology plans. Planning decisions: priorities, responsible positions/teams, labor, delivery timing and technology investments. The owner selected reusable in-app Excel upload, additions and updates, full Technology detail, and blank-preserves-existing semantics. Separate budgets, financial cost records and scenario membership remain outside these workbooks.

Use separate record/link/labor/product tabs so shared work never multiplies demand or costs. Existing IDs and revisions are retained; new keys derive deterministic IDs within a template namespace. Explicit `[[CLEAR]]` and Remove actions distinguish removal from incomplete input. Reuse current domain validation, transaction-scoped planning saves, upload/preview storage, locks and business hashes. Spreadsheet apply is a focused planning batch, not a relational restore. No schema migration, account/authentication change, live import or deployment is implied.

ExcelJS 4.4 supplies the requested server-side .xlsx implementation. Override its uuid dependency to compatible CommonJS uuid 11.1.1 to remove the bounds-check advisory. Remaining glob advisories arrive through ExcelJS's archive/file helpers; this feature reads/writes in-memory workbook buffers and does not expose glob-based filesystem operations. Do not force incompatible archive/glob major upgrades merely to silence the audit; record verification and residual dependency findings in PROJECT_STATUS.

## 2026-12-04 — Strategic planning stabilization supersedes framework scope

The owner explicitly retired framework requirements, compliance management, associated imports/mappings/assessments/scoring and backend structures. OneTrust owns GRC. Governance-related capability definitions remain assessable. Strategic objective: a maintainable capability-improvement, staffing and investment plan. Planning decision: which improvements/resources to fund and when they can be delivered.

Use position FKs instead of planning employees or unlinked titles. Preserve login identities, native infrastructure, desktop design and current foundational configuration. Normalize the catalogue to 45 entries, remove physical security, add Email Security and restore the original SOC. Remove obsolete components, scale compatibility and duplicate source staffing plans; preserve their capacity/budget/organizational configuration in Settings. Automatic Acme/demo/source imports are retired.

The owner selected Development, then Production for the reset. This does not waive the requested pause before destructive execution. Rehearse against verified backups, present the exact inventory/hash and reject stale targets or migration bytes. Earlier applied migrations stay unchanged. Production requires coordinated rollout of the verified matching application.

## 2026-12-04 — Simplify ordinary input and coding-agent context

The owner asked to remove Data source fields unless explicitly necessary. Remove routine prompts; retain only recovery/security/reference/calculation provenance where needed. Consolidate technical guidance in ARCHITECTURE and shared agent instructions. Historical handoffs are evidence, not instructions to repeat a full review for every minor change.

Include BAU and improvement labor in exchange/restore, use stable position identities for labor, clear stale summary demand after removing the last breakdown and disclose unknown productive capacity. Captures/reports load only referenced NICE items; live workforce selection retains the full pinned reference. These support resource/funding decisions without adding scope.

Additional-FTE calculations now share the configured productive hours per new filled FTE. Previously the improvement forecast divided a shortfall by existing capacity after BAU per filled FTE, while the team view used configured productive hours. This charged BAU twice and produced contradictory staffing recommendations. BAU reduces existing available capacity once; the remaining shortfall uses the shared productive-hour assumption. Missing hours produce an unknown recommendation. Regression: 1,760 shortfall hours / 1,500 productive hours = 1.1733 additional FTE in both views.

Reset review accepts historical migration checksum variants only for LF/CRLF and the recorded mixed terminal newline. SQL content must remain identical; pending migration bytes are checked exactly. The operator compares preserved configuration/login values, not just counts, and rejects mismatched targets, approval hashes, backups, migrations or live fingerprints before committing.

Historical decisions remain under history/pre-stabilization-20261204/DECISION_LOG.md. Authentication/role/Origin enforcement remains suspended under the standing owner instruction; restoration is not part of stabilization.

## 2026-12-04 — Approved Production reset and final release corrections

The owner explicitly approved Production reset and matching deployment after Development acceptance. The exact reviewed transaction committed, foundational/NICE seed passed and native database checks confirmed 26 positions, 13 teams, three BAU rows, responsibility/configuration/login values and clean assessment states. Native main deployment began from 260c617.

Production acceptance exposed a wide-table overflow with preserved position-based team leads. Position the existing DataTable scroll container so absolute screen-reader labels stay inside its clipping area. The added desktop regression fails against the previous build; the corrected layout must pass before final acceptance. No data model or visual redesign is needed.

The hosted install reported transitive dependency advisories. Update only cross-spawn 7.0.6 → 7.1.2 and minimatch 11.0.9 → 11.0.10 (including its existing override), retaining the lockfile and all direct dependency versions. The [cross-spawn maintainer advisory](https://github.com/moxystudio/node-cross-spawn/security/advisories/GHSA-w3gc-668g-rf8f) specifies the Windows escaping fix from 7.1.1; [minimatch's advisory](https://github.com/advisories/GHSA-3924-r96c-gp9w) identifies 11.0.10. npm audit reports zero vulnerabilities after these targeted updates. Rerun required checks and isolated desktop acceptance before the matching corrective release.
