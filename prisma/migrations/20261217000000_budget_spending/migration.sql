-- Additive: Annual Budget spending and fund moves. Existing budget tables and rows are unchanged.
CREATE TABLE "AnnualBudgetSpend" (
    "id" TEXT NOT NULL,
    "planId" TEXT NOT NULL,
    "worksheet" TEXT NOT NULL,
    "lineId" TEXT,
    "spentOn" DATE NOT NULL,
    "description" TEXT NOT NULL,
    "vendor" TEXT NOT NULL DEFAULT '',
    "reference" TEXT NOT NULL DEFAULT '',
    "amount" DECIMAL(18,2) NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'Spent',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "AnnualBudgetSpend_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "AnnualBudgetSpend_amount_check" CHECK ("amount" > 0),
    CONSTRAINT "AnnualBudgetSpend_status_check" CHECK ("status" IN ('Spent', 'Committed'))
);
CREATE TABLE "AnnualBudgetTransfer" (
    "id" TEXT NOT NULL,
    "planId" TEXT NOT NULL,
    "fromWorksheet" TEXT NOT NULL,
    "toWorksheet" TEXT NOT NULL,
    "amount" DECIMAL(18,2) NOT NULL,
    "movedOn" DATE NOT NULL,
    "reason" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "AnnualBudgetTransfer_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "AnnualBudgetTransfer_amount_check" CHECK ("amount" > 0),
    CONSTRAINT "AnnualBudgetTransfer_distinct_check" CHECK ("fromWorksheet" <> "toWorksheet")
);
CREATE INDEX "AnnualBudgetSpend_planId_idx" ON "AnnualBudgetSpend"("planId");
CREATE INDEX "AnnualBudgetSpend_lineId_idx" ON "AnnualBudgetSpend"("lineId");
CREATE INDEX "AnnualBudgetTransfer_planId_idx" ON "AnnualBudgetTransfer"("planId");
ALTER TABLE "AnnualBudgetSpend" ADD CONSTRAINT "AnnualBudgetSpend_planId_fkey" FOREIGN KEY ("planId") REFERENCES "AnnualBudgetPlan"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "AnnualBudgetSpend" ADD CONSTRAINT "AnnualBudgetSpend_lineId_fkey" FOREIGN KEY ("lineId") REFERENCES "AnnualBudgetLine"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "AnnualBudgetTransfer" ADD CONSTRAINT "AnnualBudgetTransfer_planId_fkey" FOREIGN KEY ("planId") REFERENCES "AnnualBudgetPlan"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
