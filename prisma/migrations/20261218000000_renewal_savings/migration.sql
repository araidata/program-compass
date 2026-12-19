-- Additive: a budgeted amount per annual renewal, and renewal savings assigned to an
-- Annual Budget spending category with the renewals they came from. Existing rows unchanged.
ALTER TABLE "RenewalCycle" ADD COLUMN "budgetedCost" DECIMAL(16,2);
ALTER TABLE "RenewalCycle" ADD CONSTRAINT "RenewalCycle_budgetedCost_check" CHECK ("budgetedCost" IS NULL OR "budgetedCost" >= 0);

CREATE TABLE "RenewalSavingsAllocation" (
    "id" TEXT NOT NULL,
    "planId" TEXT NOT NULL,
    "toWorksheet" TEXT NOT NULL,
    "amount" DECIMAL(18,2) NOT NULL,
    "movedOn" DATE NOT NULL,
    "reason" TEXT NOT NULL,
    "sources" JSONB NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "RenewalSavingsAllocation_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "RenewalSavingsAllocation_amount_check" CHECK ("amount" > 0)
);
CREATE INDEX "RenewalSavingsAllocation_planId_idx" ON "RenewalSavingsAllocation"("planId");
ALTER TABLE "RenewalSavingsAllocation" ADD CONSTRAINT "RenewalSavingsAllocation_planId_fkey" FOREIGN KEY ("planId") REFERENCES "AnnualBudgetPlan"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
