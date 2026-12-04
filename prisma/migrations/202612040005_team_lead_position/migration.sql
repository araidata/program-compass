-- Preserve legacy person assignments; never infer a position from a job title.
ALTER TABLE "OrganizationalFunction" ADD COLUMN "leadPositionId" TEXT;
ALTER TABLE "OrganizationalFunction" ADD CONSTRAINT "OrganizationalFunction_leadPositionId_fkey"
  FOREIGN KEY ("leadPositionId") REFERENCES "Position"("id") ON DELETE SET NULL ON UPDATE CASCADE;
CREATE INDEX "OrganizationalFunction_leadPositionId_idx" ON "OrganizationalFunction"("leadPositionId");
