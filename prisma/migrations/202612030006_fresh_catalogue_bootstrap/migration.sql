BEGIN;
-- A schema-only migration replay must stay empty for exact relational restore.
-- Existing initialized workspaces are untouched. On a new, uninitialized schema,
-- remove only pristine deterministic placeholders created by migration 003;
-- seedFoundation supplies the revised catalogue after organization creation.
DELETE FROM "Capability" c
WHERE NOT EXISTS (SELECT 1 FROM "Organization")
AND c.catalogue='strategic-44-2026-12' AND c.id='strategic-44:'||c.code
AND c."currentLevel" IS NULL AND c."targetLevel" IS NULL
AND c.rationale IS NULL AND c."businessRationale" IS NULL AND c."planningAction" IS NULL
AND c."ownerPersonId" IS NULL AND c."accountableFunctionId" IS NULL
AND c."assessedAt" IS NULL AND c."lastReviewed" IS NULL
AND c."riskExposure"='Not Assessed' AND c."planningPriority"='Not Assigned'
AND c."planningDecision"='Not Determined' AND c."reviewState"='draft'
AND NOT EXISTS (SELECT 1 FROM "ChangeEvent" e WHERE e."entityType"='Capability' AND e."entityId"=c.id)
AND NOT EXISTS (SELECT 1 FROM jsonb_array_elements(c.components) component
                WHERE component->>'status'<>'Not Assessed' OR component->>'notes' IS NOT NULL);
COMMIT;
