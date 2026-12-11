-- Preserve all existing work; pooled demand does not require a fictional position.
ALTER TABLE "BauWork" ALTER COLUMN "positionId" DROP NOT NULL;
ALTER TABLE "BauWork" ADD COLUMN "teamId" TEXT;
ALTER TABLE "BauWork" ADD CONSTRAINT "BauWork_teamId_fkey" FOREIGN KEY ("teamId") REFERENCES "OrganizationalFunction"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
CREATE INDEX "BauWork_teamId_idx" ON "BauWork"("teamId");
ALTER TABLE "BauWork" ADD CONSTRAINT "BauWork_one_owner" CHECK (("positionId" IS NOT NULL)::int + ("teamId" IS NOT NULL)::int = 1);
ALTER TABLE "BauWork" DROP CONSTRAINT "BauWork_hours";
ALTER TABLE "BauWork" ADD CONSTRAINT "BauWork_hours" CHECK ("hoursPerYear" > 0 AND ("positionId" IS NULL OR "hoursPerYear" <= 8784));
