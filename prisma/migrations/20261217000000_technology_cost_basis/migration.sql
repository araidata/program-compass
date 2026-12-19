-- Additive: existing technology costs are treated as estimates until someone marks them actual.
ALTER TABLE "Technology" ADD COLUMN "costBasis" TEXT NOT NULL DEFAULT 'estimate';
ALTER TABLE "Technology" ADD CONSTRAINT "Technology_costBasis_check" CHECK ("costBasis" IN ('estimate', 'actual'));
