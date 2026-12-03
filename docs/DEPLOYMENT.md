# Deployment and operator setup

## Acme assessment release — authorized 2026-12-03

The owner requested publication to main under the name Acme. Native Vercel preparation applies the additive workforce-assessment migration and runs the reviewed `seed-workforce.mts --name=Acme --rename-legacy-title` after catalogue seeding. The two supplied `plan/Program_Compass_Workforce_*` files are release inputs and must be committed unchanged. Repeated builds preserve assessment edits and custom titles, resolve source identity from the original import event, and rename only the exact obsolete default title. No duplicate source assessment is created. Local/CI builds still need no database and never import; no environment changes. Validate Production read-only at `/workforce?view=assessment` after READY: Acme must exist once, with baseline/immediate/preferred/conditional separation intact. Do not run production synthetic mutation fixtures.

Application `eb54cc2` deployed through native Git as READY `dpl_Dag3GHcmikD8rg6jeHMe1i9YoWFt`; logs confirm the new migration/import and preserved configuration. Live Acme ID is `8af0094f-ee5f-4d78-bf55-b80d56501763`. All 14 desktop routes and Acme/source/financial/report checks passed without API writes. PROJECT_STATUS records exact source preservation, concurrent capability-edit reconciliation and known runtime warning limits. Subsequent documentation-only release evidence does not change application behavior or source inputs.

Existing private GitHub repository: https://github.com/araidata/program-compass. Vercel project: https://vercel.com/araidatas-projects/program-compass (prj_iPiolnA0tpGsLKIswoR4sqCKuz10). Native Git integration uses main for production and branch previews. Node 24.x, npm ci, npm run build. Local and CI builds never access the database. Under the owner-approved C-06/C-07 exception, Vercel Preview and Production builds apply committed migrations and idempotent seeds before compiling.

## Configured Neon resources

- Production: program-compass-db, icy-glade-34064187, store_w8fl7pQma4iXITE0.
- Preview and Development: program-compass-nonproduction-db, sweet-grass-59000904, store_mm7QjAOeohmYqx2r. Shared synthetic-only nonproduction data; production has a different endpoint/project.
- Native installation icfg_FF0QvneJ3xoXzt7QYyXtWSvU, Free plan, iad1. Neon managed Auth and Realtime disabled. Do not recreate these resources.

Use the authenticated Vercel CLI if the connector incorrectly returns no projects. Run npx vercel project inspect program-compass --scope araidatas-projects before mutations. The checkout is linked in ignored .vercel/project.json.

## Environment

DATABASE_URL is the pooled Neon URL; DATABASE_URL_UNPOOLED is the integration’s direct URL. DIRECT_URL is explicitly mapped from that direct URL in each environment (Production/Preview are Secrets). DATABASE_ENVIRONMENT is production, preview, or development. BETTER_AUTH_SECRET is a distinct random secret in each environment. BETTER_AUTH_URL is an exact trusted origin. No NEXT_PUBLIC database/auth secrets.

Production origin is https://program-compass.vercel.app. Preview origin is the stable delivery branch alias https://program-compass-git-codex-foundation-60b971-araidatas-projects.vercel.app. Other preview branches must set their own branch-scoped BETTER_AUTH_URL; when authentication is restored, arbitrary preview hosts are not trusted automatically. Development origin is http://localhost:3000; browser tests explicitly use http://127.0.0.1:3100.

Pull Development variables with npx vercel env pull .env.local --environment development --scope araidatas-projects. Prisma and scripts load .env.local then .env without overwriting process environment. Keep these files ignored. After changing a Neon resource/credentials, refresh DIRECT_URL and local variables. Never copy production credentials into Preview/Development.

## Controlled migrations

1. Review schema and generated SQL. Create migrations with npm run db:migrate:dev only on an isolated Development database; never accept a reset of a shared database.
2. Apply committed additive migrations using npm run db:migrate:deploy; inspect npm run db:status.
3. Run npm run db:seed. It seeds the three pillars, separate Architecture/Engineering functions and singleton configuration; reruns preserve configured values.
4. For production, securely supply the Production DIRECT_URL, set DATABASE_ENVIRONMENT=production and ALLOW_PRODUCTION_MIGRATION=true in the operator process. Apply the same reviewed migration and seed after nonproduction validation. Unset the acknowledgement afterward. Never run reset or db push against production.

## First administrator

With the chosen environment configured and migrations/seed applied, run npm run db:admin in a terminal. Enter the name, email and 15–128-character password; the password prompt is hidden. It refuses when users already exist and has no HTTP equivalent/default credentials. Production additionally needs the acknowledgement above. Automation may supply INITIAL_ADMIN_NAME, INITIAL_ADMIN_EMAIL and INITIAL_ADMIN_PASSWORD securely through process environment, never command-line arguments, committed files or logs. When authentication is restored, sign in at /login and use Settings to create other accounts. While the owner-requested suspension remains active, /login redirects to Overview; do not treat this provisioning procedure as an instruction to restore access gates. Transfer initial passwords securely outside the application.

Password self-change is supported by authenticated POST /api/auth/change-password (currentPassword, newPassword, revokeOtherSessions=true); no email-based reset delivery is configured. Public registration and other unneeded auth endpoints return 404.

## Release

Push the delivery branch, review its PR, inspect the native Vercel preview and merge through the existing workflow. Environment changes apply on the next deployment. Production application rollout remains tied to merging main; do not promote unreviewed previews. Run the checks in TESTING.md before delivery.

## Current authentication and demo lifecycle

Authentication remains disabled by explicit owner instruction. `/login` redirects to the overview; all pages and APIs allow anonymous administrative access. Account/session infrastructure remains intact for restoration using `src/lib/auth-mode.ts`. JSON/content-type and strict field validation remain active; mutation Origin restrictions are suspended with authentication. Restore login only at the owner's request.

`scripts/build.mts` invokes installed tools through Node on Windows and Linux. On Vercel it runs migrate deploy, the catalogue seed and synthetic seed with `--if-empty` (production also passes `--allow-production`). A failed preparation/build leaves the previous application deployment serving, although database changes already applied persist. Only additive migrations belong in this sequence.

Automatic demo loading skips databases with recorded assessments, targets, KPI values, user change history or demo lifecycle events. Seeding is transactional and serialized with demo cleanup. To remove demo values, run `npm run db:demo:clear` with the selected database's operator environment; production requires `DATABASE_ENVIRONMENT=production ALLOW_PRODUCTION_MIGRATION=true`. Cleanup preserves edited topics and unmarked records, records `demo.cleared` so deployments do not repopulate the demo, and only deletes unused functions whose IDs were recorded as demo-created. Older demos lack those function IDs: their functions are retained. Never run the cleanup against a database selected only by a copied connection string or reset the database. Existing demo data is preserved by this release.

## Owner-requested unrestricted access - 2026-11-24

Application authentication, role checks and mutation Origin restrictions are disabled until the owner explicitly requests restoration. Vercel project `ssoProtection` is null, and password protection/trusted-IP restrictions are absent. This opens deployment URLs as well as the stable production site. Input validation, JSON requirements and transaction integrity remain; existing accounts are preserved. Changing `src/lib/auth-mode.ts` back to false restores the application login/role/canonical-Origin guards; re-enable Vercel project SSO protection separately only when requested.

Share https://program-compass.vercel.app for normal use. Deployment-specific addresses are pinned to immutable builds: an old deployment retains its old code even when main is updated. The reported all-fields-revert bug was a 403 from the old canonical-only Origin check when editing through a deployment-specific address. Updated builds skip this access restriction while open access is requested.

## Historical partial continuation release — 2026-11-24 (superseded)

Owner requested push to main. Application commit `c9ee854` deployed through native Git integration; production deployment `dpl_HGyNE6idwadxo3oNWa4HjsgkX1Vz` reached READY. Build logs confirmed migrations `202611240002_people_cycles` and `202611240003_business_context`, preserved existing seed/configuration values and skipped synthetic writes. The stable production URL resolved to that partial release at the time; later complete/guidance/sidebar releases superseded it. Public desktop route/API/editor/validation smoke checks passed without creating test records; authentication remains suspended. Required local checks passed without credentials. This paragraph preserves the partial R1/R2 checkpoint only. Its unfinished-module state is superseded by the complete release below; current outstanding operational work is in PROJECT_STATUS.

## Complete planning release — 2026-11-24

Application80fbcb7 deployed via native Git integration to READY production dpl_2ruTBgzfRbcxooUfrFSKYaG6MCik. Build applied additive migrations004–011 and idempotent method/reference/catalogue/derived-summary seeds; existing organization/account/assessment data preserved. No new environment values/resources/dependencies are required. Relational uploads use256KiB chunks and streaming exports, with declared128MiB file limit; request handlers allow300seconds for transactional preview/apply. Pinned reference JSON is traced into the data-exchange functions. No authentication/protection restoration. Exact live read-only and runtime evidence is in PROJECT_STATUS and CONTINUATION; use the stable alias for the latest commit.

## Earlier application release — sidebar correction (superseded)

Reconciled 2026-12-02; release observations are from 2026-11-24. Guidance commit `675398c` reached READY as `dpl_76VDwqsFHF9F4Zkx6EbaSvKmRtF8`. The subsequent sidebar correction `9522167cbddbfbdbc3f847cadf78af4dcc889232` reached READY as `dpl_GembkGWVfHNQbjXsMYeSKFV22qLh`; no pending migrations or new configuration/dependencies were recorded. The stable site served the assessment-first guide and all 14 sidebar destinations. These releases supersede the partial continuation and complete-release application addresses above; immutable deployment addresses keep their own code.

No application rollout is pending from those milestones. This documentation reconciliation changes no deployment, environment or infrastructure. For any future release, independently inspect current remote/provider state; PROJECT_STATUS separates recorded production observations from newly run checks. Restricted runtime credentials, external audit retention and sensitive-data hosting/handling approval remain outstanding operational work.

## Premium experience release — 2026-12-02

Aaron requested push to main after local acceptance. Application `4b62834ff2f3d2a27ddbeb0a0b178fc191f7236f` deployed through native Git integration as `dpl_3pvqksZQcN7Nub5pwmCB5zmPSrNe` (READY), owning [the stable site](https://program-compass.vercel.app). Build logs report no pending migrations and preserved existing configuration. No new dependencies, environment settings, auth changes or infrastructure. Read-only live verification passed all 14 desktop routes, exact active states and 1280 px containment, executive six-section composition and guided-plan entry. Overview at 1440 px was visually inspected; zero browser page errors and zero API writes. Production mutation/restore fixtures were not run. Release-evidence documentation is a subsequent code-equivalent commit.
