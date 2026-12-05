# Shared development conventions

Codex and Claude follow this file. Read only this file and [docs/CONTINUATION.md](docs/CONTINUATION.md) at startup. Then inspect the affected code, its callers and tests with targeted searches. Do not inventory the repository or read history for routine work.

Program Compass supports strategic outcomes, capability maturity, deficiencies, improvements, position capacity, staffing, budgets and Roadmap decisions. Name the objective and planning decision for a new feature. OneTrust owns GRC; framework/compliance management, employee planning, duplicate source planning and obsolete assessment compatibility are retired. Preserve native infrastructure and login accounts. Authentication enforcement remains suspended until Aaron explicitly restores it.

Use npm and the committed lockfile. Reuse existing components and calculations; choose the smallest complete change. Avoid unrelated refactors, duplicate implementations, unnecessary abstractions and dependencies. Preserve existing edits, workbooks and user artifacts. Batch independent reads/checks; do not reread unchanged files or repeatedly run passing checks.

Consult details only when relevant:

- Scope: [PROJECT_SCOPE](docs/PROJECT_SCOPE.md); behavior: [FUNCTIONAL_REQUIREMENTS](docs/FUNCTIONAL_REQUIREMENTS.md).
- Technical decisions, source map, shared calculations and persistence: [ARCHITECTURE](docs/ARCHITECTURE.md).
- UI changes: [DESIGN_SYSTEM](docs/DESIGN_SYSTEM.md). Desktop only, widths 1280 px and above; preserve keyboard access, WCAG AA contrast, labelled controls and readable tables. No mobile projects or screenshots.
- Test setup: [TESTING](docs/TESTING.md). Use targeted tests during development; broader regression for shared schema, calculations, navigation or application changes. Before delivery run credential-free npm run verify (lint, typecheck, format, schema validation, units, build). Verify affected desktop routes and all navigation after shared UI changes. Investigate individual failures before rerunning the suite.
- Destructive operations: [RESET_REVIEW](docs/RESET_REVIEW.md). Never rewrite applied migrations. Reset requires the reviewed operation, verified backup, exact target and owner confirmation. Never write fixtures to active Development/Production; use an isolated local database. Preserve audit history, captures, user data, financial Decimal rounding and unique resource counting. Never deploy unverified changes.

Keep CONTINUATION as the single concise current handoff: completed work, affected files/architecture, remaining work, issues and verification. Add concise substantive delivery receipts to PROJECT_STATUS; consult it only for relevant evidence. Record significant decisions in DECISION_LOG and technical changes in ARCHITECTURE, without duplicating their detail. Historical documentation stays preserved and outside startup context; old release/slice gates are not current instructions.

Ignore generated outputs, backups, logs and copied workspaces during routine analysis. Retain relevant source, migrations and tests. Review staged changes for secrets and unrelated edits; never commit environment files except .env.example. Distinguish local verification from live deployment in delivery reports.
