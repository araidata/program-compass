# Stabilization review — 2026-12-04

Local changes are prepared on codex/stabilization-clean-reset. The owner approved Development, which has now been reset, seeded and verified against the backup with GET-only application acceptance. Production remains unchanged; no code has been pushed or deployed. Production execution still requires confirmation of its reviewed operation and matching release in RESET_REVIEW.

## Delivered behavior

- Removed framework inventories, imports, mappings, assessments, scoring, APIs, navigation, settings, reference files and database structures. Governance-related capability definitions remain assessable.
- Established 45 capabilities with Email Security and one normal SOC retaining its original ID; removed physical security, components, old scale compatibility and duplicate ownership inputs. Business rationale and foundational definitions survive.
- Replaced planning employees and unlinked ownership titles with stable position FKs. Duplicate titles remain distinct. Team leads, skill observations, assignments and improvement labor use positions; login identities remain separate.
- Retired the duplicate source workforce model and automatic Acme/demo imports. Current capacity, budget and organizational configuration moves to Settings; initialization creates no assessments, initiatives or financial scenarios.
- Removed routine Data source prompts. Recovery, security, official-reference and financial/assumption provenance remain internal where necessary.
- Corrected labor/BAU export coverage, labor restoration ordering, stale summary hours, unknown capacity handling and inconsistent additional-FTE denominators. Product alternatives and shared work/cost identities count once.
- Preserved the visual design and editing workflow. Desktop tables contain overflow, long metric values wrap, and print tables reserve readable label widths.

## Measurements

Timings are single credential-free runs on the same checkout/machine, not a statistically controlled benchmark. Retired tests were removed and new integrity tests added, so unit-suite totals differ.

| Check             | Before, seconds |  After, seconds |
| ----------------- | --------------: | --------------: |
| Lint              |           14.74 |           13.48 |
| Typecheck         |            7.43 |            7.06 |
| Format check      |            6.02 |            5.11 |
| Schema validation |            1.62 |            1.67 |
| Units             | 1.54 (99 tests) | 1.60 (88 tests) |
| Build             |           16.61 |           14.80 |

Source/scripts decreased from 1,573,806 to 1,254,438 bytes (20.3%). Reference files decreased from 3,108,784 to 2,281,811 bytes (26.6%). AGENTS, CLAUDE and ARCHITECTURE together decreased from 50,401 to 15,157 bytes (69.9%). Historical documentation is explicitly archived and excluded from ordinary search; outputs/backups/logs/copied workspaces stay ignored. Source, migrations and tests remain visible.

The main coding-agent improvement is less compulsory context and fewer duplicate/retired models. The measurements do not establish a faster build or typecheck. Captures/reports now query only referenced NICE elements/relations rather than always copying all 2,269/5,864; the workforce editor retains the full pinned catalogue. No controlled before/after request-latency benchmark was taken. The largest remaining UI module is improvements-tab.tsx, about 51 KB; its save queue is tested and was retained rather than introducing a new abstraction. Dependencies and the committed lockfile remain unchanged.

## Recovery and reset evidence

Both private full-row backups include authentication records and their original migration ledgers. Read-back checksums, isolated restoration and foreign-key validation were completed. Both final guarded migrations were rehearsed. Operator rehearsals against restored Development and Production snapshots verified exact preserved configuration/login values, atomic migration receipts, wrong-approval rejection and stale-plan rejection. Fresh migration replay plus repeated foundational seeding produced 45 capabilities, no observations, no initiatives, one Email Security and one SOC.

| Environment | Preserved positions | Teams | BAU rows | Cleared initiatives | Cycles | Scenarios |
| ----------- | ------------------: | ----: | -------: | ------------------: | -----: | --------: |
| Development |                  24 |    10 |        0 |                   6 |      1 |         5 |
| Production  |                  26 |    13 |        3 |                   1 |      2 |         5 |

Production's genuine initiative **Establish a comprehensive, risk-based vulnerability management capability**, including its two labor lines, is included in the proposed deletion. The review also identifies imported technologies, objectives and threats. These are not all synthetic-only deletions. Responsibility definitions, current capacity/budget configuration, all position statuses, teams and login records survive.

Exact targets, backup hashes, record identities, table fingerprints and migration/review hashes are in private outputs/stabilization/reset-review-development.json and reset-review-production.json. These files and backups must not be committed. Any changed live data or migration requires a new review. Production needs a matching application release because the old deployment queries retired tables.

## Acceptance and limits

PROJECT_STATUS records the final command and desktop results. Acceptance includes all 13 desktop destinations; keyboard/save/reload/retry; zero/null assessments; position ownership and vacancies; workload/allocation/skills; 120-hour connected improvement demand; selected product alternatives and $1,500 first-year costs; scenario/capture isolation; exact relational round-trip, rollback, browser preview/apply and login exclusion; and management/executive print. Desktop screenshots and all six executive PDF pages were inspected. No mobile work was performed.

The database harness is isolated loopback PGlite/PostgreSQL protocol, not native Neon. It does not prove provider-specific concurrency, network performance or a deployed release. Existing pg concurrent-query/provider SSL deprecation messages remain maintenance issues. Six access-enforcement browser cases remain intentionally skipped under the standing authentication suspension. No active-database change or deployment is implied by local acceptance.
