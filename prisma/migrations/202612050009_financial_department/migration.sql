-- Single financial owner configured separately from operational teams. No team/pillar/position is removed or reparented.
ALTER TABLE "ApplicationSettings" ADD COLUMN "financialDepartment" JSONB NOT NULL DEFAULT '{"id":"it-security","name":"IT Security"}';
ALTER TABLE "AnnualBudgetLine" ADD COLUMN "financialDepartmentId" TEXT NOT NULL DEFAULT 'it-security';
ALTER TABLE "RenewalCycle" ADD COLUMN "financialDepartmentId" TEXT NOT NULL DEFAULT 'it-security';
-- departmentId remains its original restricted team FK. Freeze evidence of the classification without altering amounts, revisions, releases or captures.
INSERT INTO "ChangeEvent" (id,action,"entityType","entityId",details)
SELECT 'financial-department:budget:' || id, 'financial.department.initialized', 'annualBudgetLine', id,
jsonb_build_object('financialDepartmentId','it-security','legacyOperatingTeamId',"departmentId",'basis','Single financial department; original operating-team reference retained') FROM "AnnualBudgetLine"
UNION ALL
SELECT 'financial-department:renewal:' || id, 'financial.department.initialized', 'renewalCycle', id,
jsonb_build_object('financialDepartmentId','it-security','legacyOperatingTeamId',"departmentId",'basis','Single financial department; original operating-team reference retained') FROM "RenewalCycle";
