# Development instructions

Read docs/ARCHITECTURE.md and the current docs/PROJECT_STATUS.md before development. Scope, behavior and technical decisions have separate authorities: docs/PROJECT_SCOPE.md, docs/FUNCTIONAL_REQUIREMENTS.md and docs/ARCHITECTURE.md. Read the relevant authority when changing it; use docs/CONTINUATION.md for an interrupted task.

The 2026-12-04 owner correction retires framework/compliance management, employee-based planning, duplicate source planning and obsolete assessment compatibility. Program Compass supports capability maturity, deficiencies, improvements, position capacity, staffing, budgets and roadmap decisions. OneTrust owns GRC. Name the strategic objective and planning decision for a new feature; do not expand scope or recreate retired functionality. Preserve native infrastructure and login accounts. Authentication enforcement remains suspended until explicitly restored by Aaron.

For a routine change, investigate affected modules and their callers/tests. Do not repeat a full-repository review, read archived handoffs or introduce abstractions/duplicate implementations without a concrete need. Historical release/slice gates are not current instructions.

Use npm and the committed lockfile. Preserve existing work and user artifacts. Run targeted tests during routine development and broader validation for shared/application-wide changes. Before delivery run npm run verify: credential-free lint, typecheck, format:check, db:validate, units and build. Verify affected desktop routes and all navigation after shared UI changes. Never run fixture writes against active Development or Production; use the isolated local database in docs/TESTING.md.

Desktop only, widths 1280 px and above. No mobile development, projects or screenshots. Preserve keyboard access, WCAG AA contrast, labelled controls, readable tables and the established design.

Update PROJECT_STATUS after substantive work with completed/partial work, files, checks, issues, decisions, configuration and next task. Record significant decisions in DECISION_LOG and architecture changes in ARCHITECTURE. Keep reports concise; distinguish local verification from live deployment.

Do not rewrite applied migrations. Destructive reset requires the reviewed operation, verified backup, exact target and owner confirmation in docs/RESET_REVIEW.md. Do not automatically reset or deploy unverified code. Review staged changes for secrets; never commit environment files except .env.example. Ignore generated outputs, backups, logs and copied workspaces during routine analysis, while retaining relevant source, migrations and tests.
