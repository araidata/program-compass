-- Additive: existing agreement identities, cycle amounts and dates remain unchanged.
ALTER TABLE "RenewalObligation" ADD COLUMN "retiredOn" DATE;
ALTER TABLE "RenewalCycle"
  ADD COLUMN "completedOn" DATE,
  ADD COLUMN "contractTermYears" INTEGER NOT NULL DEFAULT 1,
  ADD COLUMN "contractRenewalDate" DATE;
ALTER TABLE "RenewalCycle" ADD CONSTRAINT "RenewalCycle_contractTermYears_check" CHECK ("contractTermYears" BETWEEN 1 AND 20);
-- confirmedOn is a payment confirmation, not proof of a completion date.
-- Existing completion dates remain unknown; no historical values are inferred.
