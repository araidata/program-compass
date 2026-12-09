ALTER TABLE "InitiativeTeamEffort"
  ADD COLUMN "recurringHoursPerMonth" DECIMAL(12,2),
  ADD COLUMN "contributionRole" TEXT,
  ADD COLUMN "supportOrder" INTEGER,
  ADD CONSTRAINT "InitiativeTeamEffort_contribution_role_check" CHECK ("contributionRole" IS NULL OR "contributionRole" IN ('Responsible','Supporting')),
  ADD CONSTRAINT "InitiativeTeamEffort_support_order_check" CHECK ("supportOrder" IS NULL OR "supportOrder" >= 0);
ALTER TABLE "BusinessObjective"
  ADD COLUMN "responsibleTeamId" TEXT,
  ADD COLUMN "completionStatement" TEXT NOT NULL DEFAULT '',
  ADD CONSTRAINT "BusinessObjective_responsibleTeamId_fkey" FOREIGN KEY ("responsibleTeamId") REFERENCES "OrganizationalFunction"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
