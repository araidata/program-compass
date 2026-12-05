# Controlled reset review and recovery

## Execution boundary

The owner selected Development, then Production. No active reset is authorized merely by that choice. The attached request explicitly says to pause before destructive database operations. PROJECT_STATUS records actual execution; isolated rehearsals are not active resets.

The reviewed operation is prisma/migrations/202612040007_strategic_stabilization/migration.sql. Earlier applied migration files remain unchanged. The migration refuses initialized application databases unless the operator supplies the reviewed reset authorization. Empty, uninitialized schemas and strictly named isolated restore schemas can replay migrations without destroying organizational data.

## What the operation does

| Clear or retire                                                                                                                           | Preserve                                                                                                                                                  |
| ----------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Current maturity/coverage observations, targets, review dates, assessment notes and KPI measurements                                      | Capability definitions, IDs, business rationale, pillar and team relationships; KPI definitions except those belonging to the removed physical capability |
| Historical captures, deficiencies, improvements and their labor/dependency/resource links                                                 | All position records/statuses, reporting, FTE, cost and productive-hour settings; all teams and ongoing responsibility/BAU definitions                    |
| Work activities, dated allocations, skill observations, constraints, scenarios, scenario items/targets/budgets and financial transactions | Current capacity, budget and organizational configuration carried from the duplicate source model into Settings                                           |
| Reviewed Acme/demo technology, objective and threat records, including edits to those records                                             | Other technology/objective/threat records and OrganizationProfile configuration                                                                           |
| Frameworks, requirements, mappings, requirement assessments and related joins                                                             | NICE work/skills reference data                                                                                                                           |
| Person planning records, obsolete components/scale/classification fields and the duplicate source planning model                          | Login User, Account, Session and security/configuration history                                                                                           |

Physical & Environmental Security is removed. Email Security is added. The original SOC becomes a normal DE.06 capability without a duplicate or ID change. Other capability names/definitions stay intact. Old ownership wording is retained in configuration change history; no guessed position mapping is created. If Person rows exist, the operation stops for an explicit position-mapping review.

This clears genuine planning work as well as imported records. The private generated review lists exact counts and initiative/product/objective/threat identities. Do not classify every Acme record as disposable: positions, ongoing responsibilities, BAU and foundational configuration survive.

## Backup and review

1. Verify the configured environment and exact database host/project. Keep connection credentials in the operator process or ignored local configuration.
2. Run npm run db:backup -- --expected-host=VERIFIED_HOST. The read-only repeatable-read backup includes all public application and login rows, preserving raw JSON number strings. --pooled explicitly selects DATABASE_URL when the direct credential is unavailable. It prints only identity, counts, path and checksum.
3. Verify the backup checksum/read-back and rehearse restoration using exactly its applied migration versions. Revalidate foreign keys and preserved values before the intended reset. Backups contain sensitive login/business data; keep them under ignored outputs/backups and never commit them.
4. Run npm run db:reset:plan -- --backup=BACKUP_PATH. It verifies backup and applied migration checksums and writes the private outputs/stabilization/reset-review-ENVIRONMENT.json. Review its target, deletion inventory, preservation rules, pending migration checksums and reviewHash with the owner.
5. Obtain owner confirmation of that exact operation. Any changed backup, migration or live data requires an updated review.

## Apply only after confirmation

Run npm run db:reset:apply -- --plan=REVIEW_PATH --approve=REVIEW_HASH, optionally --pooled for the explicitly selected pooled connection. DATABASE_ENVIRONMENT and the URL must match the reviewed identity. This is never invoked by build or seed.

The operator checks the backup and live table fingerprints, locks the exact application tables, applies pending migrations and their ledger entries in one serializable transaction, validates preservation and records the reset receipt. A failure or stale fingerprint rolls everything back. It does not seed synthetic data or deploy the application. Apply only this reviewed operation to this application's verified database.

Afterward run the foundational seed and verify catalogue uniqueness, Not Assessed/empty states, preserved configuration and account counts using the matching source. Capture new read-only acceptance evidence. Test fixtures belong only in the isolated local database.

Production follows verified Development. Coordinate the schema transition with a verified matching application release: older deployments still query the retired tables and cannot serve against the new schema. Retain the original full backup and source revision throughout that operation. Do not treat a code-only rollback as a database recovery.

## Recovery

Use the full backup and its original applied migration ledger to reconstruct the old schema in an isolated target first. Replay only those exact committed migration versions, restore raw rows, defer/revalidate all foreign keys and verify exact business/login values. Preserve the migration ledger. Verify the matching old application before changing the intended service. Restoring or replacing an active database is itself destructive and requires a separately reviewed target and owner confirmation; never automatically drop public or restore into an unrelated database.

## Execution record — 2026-12-04 (Central)

The owner approved Development in chat. Review b00968bf910adaa4427d4b89eabe7587d365de000af5d62a1d5f4a17cc1d7c4c passed target, backup, migration and live-fingerprint checks and committed atomically. Foundational/NICE seed and native-database preservation/clean-state checks passed. All 13 desktop pages and eight current GET APIs passed with matching local code and no fixture writes. The original backup and approved review remain private recovery evidence.

At the Development handoff, Production was unchanged and its preflight matched review 83d7d72927a2c5640ffa18777aa86396700e9ef0ed523492915849f0df7ec99f. The owner subsequently approved that Production operation and matching release.

Production execution passed unchanged live fingerprints and committed review 83d7d72927a2c5640ffa18777aa86396700e9ef0ed523492915849f0df7ec99f atomically. Foundational/NICE seed passed. Exact preserved-value checks confirmed 26 positions, 13 teams, three BAU rows, two responsibilities, current configuration, login identities and NICE references. Forty-five capabilities are Not Assessed, the original SOC identity survives, retired structures and old transactions are absent, and the migration ledger has 28 receipts. The genuine vulnerability-management initiative and two labor lines were removed as reviewed and approved.

Matching native deployment 260c617 reached Ready, followed by verified corrective release f608c20. All 13 live desktop routes and eight GET APIs passed without fixture writes; preserved-value checks passed again afterward. The final table containment regression and two transitive security patches passed required checks, 88 units and 26 desktop cases (six intentional authentication skips), with zero npm audit findings. Both resets and the approved rollout are complete. Original backups, the approved reviews, execution receipts and a post-reset Production snapshot remain private under ignored outputs. PROJECT_STATUS names the evidence; do not apply either reset again.
