# Planning Corrections Implementation Plan

**Goal:** Correct fiscal inheritance, calculation duration and workforce membership without rewriting history.
**Architecture:** Existing methods/configuration/scenario assumptions; shared pure projection; explicit draft refresh.
**Spec:** ../specs/2026-12-07-planning-boundary-design.md

## Constraints and review focus

Preserve organization, financial rollups, history, saved scenarios, approved budgets, conversation messages and proposal identities. No title exclusions or live fixtures. Missing assumptions preserve legacy five-year/enterprise behavior. Reject unknown scope references and out-of-horizon funding/targets. Refresh must not accept drafts or discard unrelated operations. Fractional shared cost/capacity/BAU must reconcile without duplicate resources.

## Task 1: Calculation horizon

- [ ] Add failing 3-year financial/scheduler tests (3 annual periods, 36 resource months, Oct 2026–Sep 2029).
- [ ] Add `horizonYears` to serialized assumptions and helper `scenarioHorizon`; propagate to native creation, finance, resource scheduling, capacity, report/UI arrays and validation. Missing remains 5.
- [ ] Run targeted tests, typecheck and review changed callers.

## Task 2: Workforce boundary

- [ ] Add failing stable-ID membership/fractional-shared/legacy tests.
- [ ] Add planning-boundary domain schema/projection and configuration default; add scenario boundary assumption; apply once at native financial/scheduler/forecast boundaries. Preserve full workforce sources for UI and relationships.
- [ ] Validate configuration references and new scenario defaults; expose small native scope controls and run regressions.

## Task 3: AI inheritance and deliberate refresh

- [ ] Add failing draft tests for duration, configured scope and refreshed scenario IDs/links/unchanged unrelated operations.
- [ ] Expose assumptions in AI schemas/context, support permitted calculation settings, add revision-checked native draft refresh endpoint/control and retain saved scenarios unchanged.
- [ ] Verify native acceptance/evaluation parity and stale-refresh rejection.

## Task 4: Release and evidence

- [ ] Capture private current Production conversation/configuration fingerprints and before calculations; refresh/recalculate only a local copy for comparison.
- [ ] Run credential-free verify, isolated integration and full desktop regression; independently review the branch and fix material findings.
- [ ] Deploy verified code to Development then Production; append reviewed October method and Security default through audited native APIs. Do not change saved scenarios or automatically refresh the owner's proposals.
- [ ] Confirm live config, preview corrected existing draft in memory, all desktop navigation, unchanged business/conversation/proposal data, document receipts and exact refresh user action.
