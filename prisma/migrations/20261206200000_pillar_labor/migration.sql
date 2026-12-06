-- AlterTable
ALTER TABLE "InitiativeTeamEffort" ADD COLUMN     "pillarId" TEXT,
ALTER COLUMN "teamId" DROP NOT NULL;

-- CreateIndex
CREATE INDEX "InitiativeTeamEffort_pillarId_idx" ON "InitiativeTeamEffort"("pillarId");

-- AddForeignKey
ALTER TABLE "InitiativeTeamEffort" ADD CONSTRAINT "InitiativeTeamEffort_pillarId_fkey" FOREIGN KEY ("pillarId") REFERENCES "Pillar"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- Each labor line belongs to exactly one organizational resource pool.
ALTER TABLE "InitiativeTeamEffort" ADD CONSTRAINT "InitiativeTeamEffort_labor_scope_check"
CHECK (("teamId" IS NOT NULL)::int + ("pillarId" IS NOT NULL)::int = 1);
