-- Annual Budget position and reclass requests. Planning lists only: no link to Workforce.
CREATE TABLE "AnnualBudgetPosition" (
    "id" TEXT NOT NULL,
    "planId" TEXT NOT NULL,
    "sortOrder" INTEGER NOT NULL DEFAULT 0,
    "department" TEXT NOT NULL DEFAULT '',
    "name" TEXT NOT NULL DEFAULT '',
    "description" TEXT NOT NULL DEFAULT '',
    "jobCode" TEXT NOT NULL DEFAULT '',
    "grade" TEXT NOT NULL DEFAULT '',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "AnnualBudgetPosition_pkey" PRIMARY KEY ("id")
);
CREATE TABLE "AnnualBudgetReclass" (
    "id" TEXT NOT NULL,
    "planId" TEXT NOT NULL,
    "sortOrder" INTEGER NOT NULL DEFAULT 0,
    "currentTitle" TEXT NOT NULL DEFAULT '',
    "currentGrade" TEXT NOT NULL DEFAULT '',
    "requestedTitle" TEXT NOT NULL DEFAULT '',
    "requestedGrade" TEXT NOT NULL DEFAULT '',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "AnnualBudgetReclass_pkey" PRIMARY KEY ("id")
);
CREATE INDEX "AnnualBudgetPosition_planId_idx" ON "AnnualBudgetPosition"("planId");
CREATE INDEX "AnnualBudgetReclass_planId_idx" ON "AnnualBudgetReclass"("planId");
ALTER TABLE "AnnualBudgetPosition" ADD CONSTRAINT "AnnualBudgetPosition_planId_fkey" FOREIGN KEY ("planId") REFERENCES "AnnualBudgetPlan"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "AnnualBudgetReclass" ADD CONSTRAINT "AnnualBudgetReclass_planId_fkey" FOREIGN KEY ("planId") REFERENCES "AnnualBudgetPlan"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
