-- An expense may use an Improvement estimate as its cost authority independently of its supporting links.
ALTER TABLE "AnnualBudgetLine" ADD COLUMN "initiativeId" TEXT;
ALTER TABLE "AnnualBudgetLine" ADD CONSTRAINT "AnnualBudgetLine_initiativeId_fkey" FOREIGN KEY ("initiativeId") REFERENCES "Initiative"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
