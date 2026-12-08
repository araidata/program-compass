ALTER TABLE "InitiativeCapability" ADD COLUMN "expectedMaturity" INTEGER;
ALTER TABLE "InitiativeCapability" ADD CONSTRAINT "InitiativeCapability_expectedMaturity_check"
  CHECK ("expectedMaturity" IS NULL OR "expectedMaturity" BETWEEN 1 AND 6);
