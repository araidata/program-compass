-- Additive operational applicability; existing annual BAU remains ongoing.
ALTER TABLE "BauWork" ADD COLUMN "startDate" DATE, ADD COLUMN "endDate" DATE;
ALTER TABLE "BauWork" ADD CONSTRAINT "BauWork_period_check"
CHECK ("startDate" IS NULL OR "endDate" IS NULL OR "endDate" >= "startDate");
