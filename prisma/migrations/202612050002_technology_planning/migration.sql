ALTER TABLE "Technology"
  ADD COLUMN "recordType" TEXT NOT NULL DEFAULT 'unspecified',
  ADD COLUMN "procurementStatus" TEXT NOT NULL DEFAULT 'unknown',
  ADD COLUMN "maintenanceHoursPerMonth" DECIMAL(12,2),
  ADD COLUMN "owningDepartmentId" TEXT,
  ADD COLUMN "payingDepartmentId" TEXT;
ALTER TABLE "Technology" ADD CONSTRAINT "Technology_owningDepartmentId_fkey" FOREIGN KEY ("owningDepartmentId") REFERENCES "OrganizationalFunction"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "Technology" ADD CONSTRAINT "Technology_payingDepartmentId_fkey" FOREIGN KEY ("payingDepartmentId") REFERENCES "OrganizationalFunction"("id") ON DELETE SET NULL ON UPDATE CASCADE;
