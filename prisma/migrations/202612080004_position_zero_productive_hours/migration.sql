-- Preserve all saved positions; zero explicitly means no delivery capacity.
ALTER TABLE "Position" DROP CONSTRAINT "Position_productive_hours";
ALTER TABLE "Position" ADD CONSTRAINT "Position_productive_hours"
  CHECK ("productiveHours" IS NULL OR ("productiveHours" >= 0 AND "productiveHours" <= 8784));
