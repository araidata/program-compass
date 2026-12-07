# Testing

## Required credential-free checks

Use Node 24 and npm ci. npm run verify sequentially runs lint, typecheck, format:check, db:validate, units and build without local environment files or database credentials. It restores environment files unchanged in a finally block and records logs/timings under ignored outputs/stabilization. Do not run other environment-file mutations concurrently with this check.

During routine edits, use focused unit cases and affected desktop tests. Run the broader suite for shared schema, calculations, workspaces or navigation changes. Do not change assertions simply to hide failures. PROJECT_STATUS contains actual results, not assumed historical acceptance.

## Isolated database and desktop tests

The Playwright suite permits Development mode only and refuses fixture writes unless DIRECT_URL points to an isolated loopback database (localhost or 127.0.0.1). Never point it at active Development, Preview or Production. Replay committed migrations in a disposable local PostgreSQL-compatible instance, seed foundation/NICE, and use process-scoped DATABASE_URL/DIRECT_URL, DATABASE_ENVIRONMENT=development, RUN_DATABASE_TESTS=true, and loopback BETTER_AUTH_URL. Use a dedicated test auth secret. No employee data or active-account credentials are required.

Build first, then run npm run test:e2e -- --project=desktop. Only the Desktop Chrome project exists. Supported widths begin at 1280 px; no mobile projects/screenshots. Six access-enforcement tests remain deliberately skipped during the standing owner-requested authentication suspension; deterministic guard/password tests still run.

Focused stabilization acceptance: tests/stabilization.spec.ts, team-lead-title.spec.ts, capability-revision.spec.ts, improvement-connections.spec.ts, navigation.spec.ts, planning.spec.ts, capacity.spec.ts, finance.spec.ts, methods.spec.ts, reports-exchange.spec.ts and renewals.spec.ts. Verify all 14 destinations, active navigation, keyboard paths, zero page overflow, retired route/API 404s, canonical Not Assessed states, save/reload/retry, duplicate position titles, vacancy capacity, selected product alternatives, unique hours/costs and scenario/report reconciliation. Inspect desktop screenshots and print output.

## Known desktop failures (resolve before Production deployment)

Recorded 2026-12-06. These specs fail at a6338a4 (before Planning & Funding Phase 1) on an empty isolated PGlite database; they are not caused by later work and block any Production release until fixed:

- budgets.spec.ts "all source worksheets…": unique constraint `AnnualBudgetPlan_label_key` when creating a fixture plan.
- connected-integrity.spec.ts: enterprise team recurring hours 135, expected 150.
- improvement-connections.spec.ts: the improvement cost dated Q2 2027 falls before the scenario's October fiscal year (federal calendar change, 3f52e2e); expected +1,200 in year 1.
- resource-scheduling.spec.ts and roadmap-preservation.spec.ts: expect the "Calculated improvement schedule" heading on Roadmap, removed by the scenario Roadmap layout (abca0b8).
- maturity-projection.spec.ts: the Roadmap bar hover times out (same layout change).
- workforce.spec.ts "captured cycles…" (intermittent): the header shows the fallback name "Historical snapshot" until captures load, so `getByText(/Historical snapshot/)` sometimes matches two elements (planning header, a6338a4).

Tests use unique identities and remove only their own fixtures. Normal application initialization must create no synthetic assessments, observations, improvements or financial scenarios. Do not reintroduce retired seed/demo imports to make old tests pass.

## Migration, backup and relational integrity

Rehearse both fresh initialization and exact old-backup restoration followed by the guarded migration. Confirm preserved positions, teams, BAU, responsibility definitions, capability definitions/IDs and current configuration, with no active framework/person/source-model tables or old observations. Confirm a normal initialized database rejects an unapproved reset and stale operator plans fail atomically.

npm run test:restore is Development-only. It reads the source and restores an export into a strictly named temporary compass_restore schema, replays migrations, compares canonical business hashes and checks rollback/schema/duplicate/reference rejection. It drops only that temporary schema. Do not run it against Production. Full recovery backup validation is separate and includes login rows; relational app exchange deliberately excludes them.

The local PGlite/socket harness used for recorded rehearsal is an existing verification tool, not an application runtime dependency. It serializes extended protocol exchanges and shares a backend: temporary restoration restores search_path to public before disconnecting. Windows desktop runs need ordinary process permissions to stop their own server/browser processes. Prefer native PostgreSQL for provider-specific locking/concurrency checks; the emulator does not establish those guarantees.

Review staged filenames/diffs for credentials, private keys, real backup rows and environment files. Only .env.example may be committed. Preserve user workbooks, plan artifacts and ignored outputs. Record checks, timings, skipped/failed/unexecuted cases and next action in PROJECT_STATUS.
