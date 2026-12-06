-- Preserve legacy uplift values and all historical JSON without converting them.
ALTER TABLE "Initiative" ADD COLUMN "expectedMaturity" INTEGER,
ADD COLUMN "maturityRationale" TEXT NOT NULL DEFAULT '';
ALTER TABLE "Initiative" ADD CONSTRAINT "Initiative_expectedMaturity_check"
CHECK ("expectedMaturity" IS NULL OR "expectedMaturity" BETWEEN 1 AND 6);
CREATE TABLE "_MaturityPrerequisites" (
  "A" TEXT NOT NULL,
  "B" TEXT NOT NULL,
  CONSTRAINT "_MaturityPrerequisites_AB_pkey" PRIMARY KEY ("A", "B"),
  CONSTRAINT "_MaturityPrerequisites_A_fkey" FOREIGN KEY ("A") REFERENCES "Initiative"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "_MaturityPrerequisites_B_fkey" FOREIGN KEY ("B") REFERENCES "Initiative"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "MaturityPrerequisites_no_self" CHECK ("A" <> "B")
);
CREATE INDEX "_MaturityPrerequisites_B_index" ON "_MaturityPrerequisites"("B");
