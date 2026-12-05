# Deployment and operator setup

## Existing infrastructure

Preserve the private GitHub repository araidata/program-compass and Vercel project program-compass (prj_iPiolnA0tpGsLKIswoR4sqCKuz10), under araidatas-projects. Main is Production; native Git integration supplies previews. Node 24, npm ci and npm run build remain the build contract. The stable site is https://program-compass.vercel.app.

Production uses Neon program-compass-db (icy-glade-34064187). Development/Preview use the separate nonproduction Neon resource (sweet-grass-59000904). Do not recreate resources or point fixtures at either active environment. The checkout's ignored .vercel/project.json contains its native link.

Verify the linked project before operator actions. Vercel env run may use a local .env.local in preference to a requested remote environment: withhold it temporarily and restore it unchanged when verifying Production. Secret values may not be retrievable; use the verified in-memory pooled connection for a read-only backup when appropriate. Do not export unrelated Production secrets to disk to obtain one connection.

## Configuration and preparation

DATABASE_URL is the application connection; DIRECT_URL is the migration/operator connection. DATABASE_ENVIRONMENT explicitly identifies development, preview or production. Authentication keeps its existing BETTER_AUTH_SECRET and exact trusted BETTER_AUTH_URL. Never commit environment values or expose secrets through NEXT_PUBLIC variables. Production operator seed/migration commands additionally require the existing ALLOW_PRODUCTION_MIGRATION acknowledgement.

Local/CI builds generate Prisma and compile without a database. Hosted Preview/Production preparation runs reviewed migrations, seedFoundation and the pinned NICE workforce reference. It no longer imports Acme, a source staffing model or demo assessments. Seeds preserve edits and do not create organizational planning transactions.

The guarded strategic-stabilization migration cannot reset an initialized active database through ordinary hosted preparation. Complete the reviewed operator procedure in RESET_REVIEW first. A truly uninitialized schema may replay migrations and seed a blank foundation. Never rewrite applied migration files or use db push/reset against an active database.

## Controlled release

Verify the local application, migration, restoration and desktop behavior first. Follow the requested Development-then-Production sequence and owner confirmation boundary in RESET_REVIEW. Production schema retirement must be coordinated with the matching verified application: the old deployment still references retired tables. Retain recoverable backups and matching old source; code rollback alone does not restore the old schema.

A branch/commit is not a deployment. Inspect native deployment status and perform fresh read-only desktop acceptance before reporting a release. Do not leave synthetic production fixtures. PROJECT_STATUS records actual publication and outstanding work.

## Access infrastructure

Authentication, role and mutation Origin enforcement remain suspended under the explicit standing owner instruction. Account/session/password/role implementation and login identities remain intact. Initial admin provisioning and restoration of access gates are operational tasks, not permission to restore enforcement during this cleanup. Do not change provider protections or infrastructure as part of stabilization.

Historical release logs and superseded Acme/demo build procedures are under history/pre-stabilization-20261204. They do not authorize recreating retired data or a new active release.
