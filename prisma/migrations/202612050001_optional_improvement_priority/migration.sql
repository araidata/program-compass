-- Improvement priority becomes optional: NULL means not set. Existing values are
-- preserved; clearing untouched defaults is a separate reviewed data step.
ALTER TABLE "Initiative" ALTER COLUMN "priority" DROP DEFAULT;
ALTER TABLE "Initiative" ALTER COLUMN "priority" DROP NOT NULL;
