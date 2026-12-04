-- Improvement planning redesign (additive; existing values preserved).
ALTER TABLE "Capability"
  ADD COLUMN "targetState" TEXT,
  ADD COLUMN "targetPeriod" TEXT;

ALTER TABLE "PlanningIssue" ADD COLUMN "risk" TEXT NOT NULL DEFAULT 'Not Assessed';

ALTER TABLE "Initiative"
  ADD COLUMN "teamId" TEXT,
  ADD COLUMN "targetPeriod" TEXT,
  ADD COLUMN "recurringHoursPerMonth" DECIMAL(10,2);
ALTER TABLE "Initiative" ALTER COLUMN "status" SET DEFAULT 'proposed';
ALTER TABLE "Initiative" ADD CONSTRAINT "Initiative_teamId_fkey"
  FOREIGN KEY ("teamId") REFERENCES "OrganizationalFunction"("id") ON DELETE SET NULL ON UPDATE CASCADE;
CREATE INDEX "Initiative_teamId_idx" ON "Initiative"("teamId");

ALTER TABLE "InitiativeCapability" ADD COLUMN "requiredForTarget" BOOLEAN NOT NULL DEFAULT true;

ALTER TABLE "Technology"
  ADD COLUMN "productOptions" JSONB NOT NULL DEFAULT '[]',
  ADD COLUMN "selectedOption" TEXT;

-- Role-level labor: one team may contribute several roles to an improvement.
ALTER TABLE "InitiativeTeamEffort" ADD COLUMN "role" TEXT NOT NULL DEFAULT '';
ALTER TABLE "InitiativeTeamEffort" DROP CONSTRAINT "InitiativeTeamEffort_pkey";
ALTER TABLE "InitiativeTeamEffort" ADD CONSTRAINT "InitiativeTeamEffort_pkey" PRIMARY KEY ("initiativeId", "teamId", "role");

-- "On hold" becomes "Blocked" in the six-status improvement lifecycle.
UPDATE "Initiative" SET "status" = 'blocked' WHERE "status" = 'on-hold';

-- An improvement estimated by exactly one team takes that team as responsible team.
UPDATE "Initiative" i SET "teamId" = e."teamId"
FROM (
  SELECT "initiativeId", min("teamId") AS "teamId"
  FROM "InitiativeTeamEffort" GROUP BY "initiativeId" HAVING count(*) = 1
) e
WHERE e."initiativeId" = i."id" AND i."teamId" IS NULL;
