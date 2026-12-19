# Testing

## Required credential-free checks

Use Node 24 and npm ci. npm run verify sequentially runs lint, typecheck, format:check, db:validate, units and build without local environment files or database credentials. It restores environment files unchanged in a finally block and records logs/timings under ignored outputs/stabilization. Do not run other environment-file mutations concurrently with this check.

During routine edits, use focused unit cases and affected desktop tests. Run the broader suite for shared schema, calculations, workspaces or navigation changes. Do not change assertions simply to hide failures. PROJECT_STATUS contains actual results, not assumed historical acceptance.

## Supervised isolated server

Use the existing disposable database harness and a verified production build. Launch the local app with one foreground command:

```powershell
npm run serve:isolated -- --database-url postgresql://postgres:postgres@127.0.0.1:55446/initiative_access --port 3148
```

`scripts/serve-isolated.mjs` accepts only a loopback PostgreSQL URL with the disposable name `initiative_access` or `compass_e2e_<name>` and no connection-query overrides. It fixes the HTTP bind address to 127.0.0.1, uses development DB mode and a fresh test-only authentication secret, strips inherited deployment/migration flags, and never runs migration/seed commands. It requires an unoccupied unprivileged port, a production BUILD_ID and 512 MiB free disk space. Existing application authentication behavior is unchanged.

The foreground supervisor retains stdout/stderr under ignored `outputs/initiative-access/server/startup-*.log` and records PID, checkout/build identity, readiness, termination and exit code in `state.json`. Wait for its `READY` message and an HTTP 200 from `/api/planning`; leave that terminal/session running during desktop checks. Ctrl+C stops its own child. After a code change, stop this test server, run the required checks/build, and relaunch; do not build over a running validation process. Do not reuse an arbitrary listener solely because its port responds. Match its PID/build receipt and synthetic fixture IDs from the HTTP response and browser.

If Windows rejects a compound shell command before creating a process, there is no app startup output. Inspect the effective session approval/reviewer settings rather than attributing a generic policy rejection to Auto-review. In the 2026-12-15 incident, the recorded settings were `danger-full-access`, `approval_policy=never`, reviewer `user`; the Windows opaque-command URL/start classifier explains the rejected compound launch. The supervised command passed the same execution boundary without changing rules or permissions. Distinct startup failure: C: had zero free bytes. Only regenerable cache from this checkout was cleaned; cache held by an older running dev preview requires stopping that preview with owner approval first. Preserve user artifacts, database files and backups. Disk space was subsequently freed externally; the supervised server then started successfully, with no old preview stopped. Three launcher boundary tests cover unsafe DB targets, privileged and occupied ports.

## Isolated database and desktop tests

The Playwright suite permits Development mode only and refuses fixture writes unless DIRECT_URL points to an isolated loopback database (localhost or 127.0.0.1). Never point it at active Development, Preview or Production. Replay committed migrations in a disposable local PostgreSQL-compatible instance, seed foundation/NICE, and use process-scoped DATABASE_URL/DIRECT_URL, DATABASE_ENVIRONMENT=development, RUN_DATABASE_TESTS=true, and loopback BETTER_AUTH_URL. Use a dedicated test auth secret. No employee data or active-account credentials are required.

Build first, then run npm run test:e2e -- --project=desktop. Only the Desktop Chrome project exists. Supported widths begin at 1280 px; no mobile projects/screenshots. Six access-enforcement tests remain deliberately skipped during the standing owner-requested authentication suspension; deterministic guard/password tests still run.

Focused stabilization acceptance: tests/stabilization.spec.ts, team-lead-title.spec.ts, capability-revision.spec.ts, improvement-connections.spec.ts, navigation.spec.ts, planning.spec.ts, capacity.spec.ts, finance.spec.ts, methods.spec.ts, reports-exchange.spec.ts and renewals.spec.ts. Verify all 14 destinations, active navigation, keyboard paths, zero page overflow, retired route/API 404s, canonical Not Assessed states, save/reload/retry, duplicate position titles, vacancy capacity, selected product alternatives, unique hours/costs and scenario/report reconciliation. Inspect desktop screenshots and print output.

## Known desktop failures

None outside the authentication-suspended skips (2026-12-06). The seven failures recorded earlier were resolved with the Roadmap integrity changes: budgets fixture plan label (the October fiscal year names the API plan for 2088 FY2089), connected-integrity upkeep hours (135 under the October fiscal year), improvement-connections (pre-plan one-time cost now lands in year 1), resource-scheduling and roadmap-preservation (the scenario's calculated schedule is shown on Roadmap again), maturity-projection (opens the scenario timeline) and workforce captured cycles (tolerates the repeated fallback snapshot name).

Tests use unique identities and remove only their own fixtures. Normal application initialization must create no synthetic assessments, observations, improvements or financial scenarios. Do not reintroduce retired seed/demo imports to make old tests pass.

## Migration, backup and relational integrity

Rehearse both fresh initialization and exact old-backup restoration followed by the guarded migration. Confirm preserved positions, teams, BAU, responsibility definitions, capability definitions/IDs and current configuration, with no active framework/person/source-model tables or old observations. Confirm a normal initialized database rejects an unapproved reset and stale operator plans fail atomically.

npm run test:restore is Development-only. It reads the source and restores an export into a strictly named temporary compass_restore schema, replays migrations, compares canonical business hashes and checks rollback/schema/duplicate/reference rejection. It drops only that temporary schema. Do not run it against Production. Full recovery backup validation is separate and includes login rows; relational app exchange deliberately excludes them.

The local PGlite/socket harness used for recorded rehearsal is an existing verification tool, not an application runtime dependency. It serializes extended protocol exchanges and shares a backend: temporary restoration restores search_path to public before disconnecting. Windows desktop runs need ordinary process permissions to stop their own server/browser processes. Prefer native PostgreSQL for provider-specific locking/concurrency checks; the emulator does not establish those guarantees.

Review staged filenames/diffs for credentials, private keys, real backup rows and environment files. Only .env.example may be committed. Preserve user workbooks, plan artifacts and ignored outputs. Record checks, timings, skipped/failed/unexecuted cases and next action in PROJECT_STATUS.
