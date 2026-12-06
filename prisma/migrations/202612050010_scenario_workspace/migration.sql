-- Additive scenario decisions. Existing selections, targets, captures and audit stay intact.
ALTER TABLE "PlanningScenario" ADD COLUMN "assumptions" TEXT NOT NULL DEFAULT '{}';
