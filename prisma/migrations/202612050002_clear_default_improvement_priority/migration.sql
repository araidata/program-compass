-- Clear the old default priority (3) to "not set", but only where nobody has
-- ever prioritized: if any improvement holds a value other than 3, nothing
-- changes. Records the cleared count in the audit log.
WITH cleared AS (
  UPDATE "Initiative" SET "priority" = NULL
  WHERE "priority" = 3
    AND NOT EXISTS (
      SELECT 1 FROM "Initiative" WHERE "priority" IS NOT NULL AND "priority" <> 3
    )
  RETURNING 1
)
INSERT INTO "ChangeEvent" ("id", "entityType", "entityId", "action", "details", "createdAt")
SELECT gen_random_uuid()::text, 'Database', 'Initiative', 'initiative.priority_cleared',
       jsonb_build_object('cleared', count(*), 'reason', 'Unset default priority 3 cleared to not set; owner direction 2026-12-05'),
       now()
FROM cleared
HAVING count(*) > 0;
