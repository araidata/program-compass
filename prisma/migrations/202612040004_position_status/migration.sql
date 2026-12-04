-- Position Status replaces Position State and the incumbent link (2026-12-04).
-- Program Compass tracks positions, not employees. Every existing value is kept:
-- the old state moves to "legacyState" and the incumbent id to "legacyPersonId".
CREATE TYPE "PositionStatus" AS ENUM ('filled', 'vacant', 'approved_future', 'proposed', 'conditional', 'eliminated');

ALTER TABLE "Position"
  ADD COLUMN "status" "PositionStatus" NOT NULL DEFAULT 'proposed',
  ADD COLUMN "statusReview" TEXT,
  ADD COLUMN "effectiveDate" DATE,
  ADD COLUMN "anticipatedFillDate" DATE,
  ADD COLUMN "triggerCondition" TEXT;

-- Retain the incumbent reference as history only; it no longer links to Person.
ALTER TABLE "Position" DROP CONSTRAINT "Position_incumbent_check";
ALTER TABLE "Position" DROP CONSTRAINT "Position_personId_fkey";
DROP INDEX "Position_personId_idx";
ALTER TABLE "Position" RENAME COLUMN "personId" TO "legacyPersonId";
ALTER TABLE "Position" RENAME COLUMN "state" TO "legacyState";
ALTER TABLE "Position" ALTER COLUMN "legacyState" DROP NOT NULL;
ALTER TABLE "Position" ALTER COLUMN "legacyState" DROP DEFAULT;

-- Unambiguous mappings.
UPDATE "Position" SET "status" = 'filled'
  WHERE "legacyState" = 'authorized' AND "legacyPersonId" IS NOT NULL;
UPDATE "Position" SET "status" = 'proposed' WHERE "legacyState" = 'proposed';
UPDATE "Position" SET "status" = 'conditional' WHERE "legacyState" = 'conditional';
UPDATE "Position" SET "status" = 'eliminated' WHERE "legacyState" = 'retired';

-- Ambiguous: authorized with no incumbent recorded and a future start year.
UPDATE "Position" SET
  "status" = 'approved_future',
  "effectiveDate" = make_date("startYear", 1, 1),
  "statusReview" = 'Migrated from Authorized with no incumbent and a future start year. Confirm it is approved for the future and check the effective date.'
  WHERE "legacyState" = 'authorized' AND "legacyPersonId" IS NULL
    AND "startYear" > EXTRACT(YEAR FROM CURRENT_DATE);

-- Ambiguous: authorized with no incumbent recorded. Vacant is provisional so the
-- position adds no resource capacity until a planner confirms it is filled.
UPDATE "Position" SET
  "status" = 'vacant',
  "statusReview" = 'Migrated from Authorized with no incumbent recorded. Occupancy could not be determined; confirm Filled or Vacant.'
  WHERE "legacyState" = 'authorized' AND "legacyPersonId" IS NULL
    AND "status" <> 'approved_future';

-- Ambiguous: reconstructed baseline roles were never verified as filled or vacant.
UPDATE "Position" SET
  "status" = 'vacant',
  "statusReview" = 'Migrated from Reconstructed. Authorization and occupancy were never verified; confirm Filled, Vacant or another status.'
  WHERE "legacyState" = 'reconstructed';

-- Conditional roles recorded their trigger inside the justification text.
UPDATE "Position" SET "triggerCondition" =
  regexp_replace(substring("justification" FROM 'Trigger: ([^\n]+)'), '\.$', '')
  WHERE "status" = 'conditional' AND "triggerCondition" IS NULL
    AND "justification" ~ 'Trigger: ';

CREATE INDEX "Position_status_idx" ON "Position"("status");
