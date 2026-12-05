-- Additive only: preserve existing objectives, links, threats and history.
ALTER TABLE "BusinessObjective"
  ALTER COLUMN "priority" DROP NOT NULL,
  ADD COLUMN "desiredOutcome" TEXT NOT NULL DEFAULT '',
  ADD COLUMN "targetPeriod" TEXT,
  ADD COLUMN "lifecycleStatus" TEXT NOT NULL DEFAULT 'not-started',
  ADD COLUMN "outcomeConfirmation" TEXT NOT NULL DEFAULT '';
ALTER TABLE "BusinessObjective" ADD CONSTRAINT "BusinessObjective_lifecycleStatus_check"
  CHECK ("lifecycleStatus" IN ('not-started', 'planning', 'in-progress', 'achieved', 'deferred'));
ALTER TABLE "BusinessObjective" ADD CONSTRAINT "BusinessObjective_outcomeConfirmation_check"
  CHECK ("lifecycleStatus" <> 'achieved' OR (length(trim("desiredOutcome")) > 0 AND length(trim("outcomeConfirmation")) > 0));
