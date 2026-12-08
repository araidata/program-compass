# Planning terminology and relationship simplification

Status: approved by Aaron with the clarifications below; implementation and verification are recorded in the companion plan.

Owner clarifications: remove all direct Team, Role and Position associations with Domains and Objectives from active planning and user-facing controls; preserve unrelated organizational and BAU relationships. Verify and include the latest relevant origin/main development before branching.

## Intent and planning decision

Make it clear what the program intends to accomplish, which execution efforts deliver those accomplishments, which assessed domains those efforts impact, and what resources delivery requires. Reduce repeated relationship entry without changing native scheduling, capacity, financial or maturity calculation authority.

## Approach

Retain existing database tables, identifiers, route paths and internal capability/initiative keys. Change user-facing Capabilities to Domains, Improvements to Initiatives, Capability Maturity to Domain Maturity and Capability Assessment to Domain Assessment, including singular forms and help, exports, reports and assistant interactions.

Use existing Initiative relationships and labor records as the execution source of truth. Remove redundant editing and derive summaries at read/calculation time. Keep retired stored associations for preservation and historical recovery, but exclude them from current planning behavior. Do not migrate their values into invented initiatives, allocations or maturity effects.

Alternatives considered: a schema-wide rename would increase migration/restore risk without helping entry; copying derived links into stored association tables would create another maintenance obligation. Neither fits the requested simplification.

## Source boundary

The supplied checkout is branch codex/financial-department-and-budget-selectors at 1ad6d5d. It lacks the AI assistant. Local main at cb53b71 was stale. After fetching origin/main, implementation starts from 16eb17dc2a53d2448f9bcca2362af5e6e024310d on codex/planning-simplification in the attached Codex worktree. This includes the newer Roadmap redesign and Capacity plan page. Existing worktrees and uncommitted edits remain preserved.

The newer source already retired automated maturity forecasting from active interfaces and AI. Preserve that behavior, explicit manual assessments, stored historical forecasts and native calculations; this terminology/relationship change does not reactivate retired functionality.

## Authoritative relationships

- Objectives contain associated Initiatives using the existing relationship. Preserve existing many-to-many cardinality; no new exclusive parent requirement.
- Initiatives explicitly identify impacted Domains, dependencies on Initiatives, execution accountability and resource requirements.
- Remove all direct Team, Role and Position associations with Domains and Objectives from active planning, controls, summaries, filters and automatic defaults. Preserve stored former values.
- Remove direct Objective-to-Domain editing and current reliance on ObjectiveCapability rows. Return impacted Domains through associated Initiatives everywhere, including scope filters, reports and assistant context.
- Preserve BAU responsibilities, work activities, capacity assignments, organizational placement, leadership, reporting and baseline workforce capacity.
- Preserve unrelated deficiency, technology and financial relationships.

## Derived information

Extend existing objective delivery calculations rather than introduce a separate planning layer. Derive unique impacted Domains, participating Teams and Positions, known resource requirements and timing from associated Initiatives. Reuse existing explicit labor breakdown and fallback estimate rules; detailed labor replaces summary effort. Report unknown estimates and incomplete schedules as unknown/incomplete rather than zero or a complete date range.

Derive Team grouping from a named Position's organizational membership. Selecting a Position must not require a duplicate workforce allocation for its containing Team. Keep legitimate whole-team estimates and direct pillar-position labor supported. A Team link does not assign every team Position; a Position association does not invent hours or FTE. Preserve existing explicitly entered allocation amounts without silently merging ambiguous lines.

Domain contribution summaries use only Initiatives directly impacting that Domain. A shared Domain does not attribute an Initiative to another Objective. Count each Initiative and resource identity once within each summary; enterprise resource capacity is never summed repeatedly across Objectives or Domains.

Objective scheduled start is the earliest associated scheduled start, and scheduled completion is the latest associated scheduled completion, using the selected native scenario schedule where applicable. Keep intended, committed and calculated timing distinct. Preserve Objective target period as an outcome deadline; it is not a manually entered execution schedule.

The current Domain desired-by calculation reads direct Objective links. Replace that path with Objectives reached through explicitly Domain-linked Initiatives, retaining the existing target-period precedence and stored Domain timing fallback. This avoids circularly deriving execution dates from the Objective's calculated schedule.

## Roadmap and AI

Preserve the timeline, expandable Objective lanes, sequential and parallel execution, dependencies, scenario choices, capacity scheduling and explicit maturity forecasts. Domain links alone must not imply maturity improvement. Actual maturity still requires assessment; forecasts still require explicit existing impact assumptions and prerequisites.

Update assistant instructions, native input schemas, record context, draft validation/evaluation and acceptance together so the assistant cannot recreate retired direct associations. Keep internal tool keys stable where useful and explain their mapping to the user-facing terminology. Existing proposals/history remain preserved; incompatible proposed edits receive a clear validation message rather than silently reintroducing relationships.

## Affected implementation areas

- src/lib/domain/context.ts and src/lib/server/context.ts: derived Objective relationships and removal of editable direct associations.
- src/lib/server/capabilities.ts, assessment controls and workforce planning views: Domain contributors, target inheritance and removal of retired accountability defaults.
- Existing Initiative editor, team-effort-editor, planning validators and native save services: resource source of truth and inferred Team grouping for Position labor without inferred allocations.
- Roadmap model/workspace, scope filters, reports, exports, guide and navigation: consistent derived relationships and terminology.
- src/lib/server/assistant-runtime.ts, assistant-tools/context and shared proposal/evaluation/acceptance paths: matching model enforcement.
- Historical capture and exchange paths: preserve stored records and compatibility while preventing restored retired links from controlling current planning.

Exact files and tests will be pinned in the implementation plan against the selected newer source.

## Risks and verification

Previously direct-only Objective-Domain links will no longer contribute to current impacted-Domain lists. Former owners will no longer appear as current execution participants merely because they owned a Domain or Objective. Preserve those values rather than inventing execution records to retain old display results.

Test removal of stale-link influence, shared initiatives, duplicate resource identities, Position-Team grouping, missing effort and partial schedules, selected-scenario dates, cancelled/deferred work, explicit maturity impacts, unchanged BAU capacity, and assistant drafts/acceptance. Verify current and captured views separately.

Run focused units during development, then the credential-free npm run verify and broad isolated desktop regression for the shared relationship/navigation change. Inspect desktop routes and all navigation at widths of at least 1280 px. Never write fixtures to active Development or Production. Record pre-existing failures separately after investigating them. Preserve Decimal rounding and native financial/resource counting.

No live data changes, migration application, commit, push or deployment are part of this proposal. Update CONTINUATION, PROJECT_STATUS and relevant architecture/decision records with actual implementation and verification evidence when delivered.
