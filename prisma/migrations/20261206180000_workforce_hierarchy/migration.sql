-- AlterTable
ALTER TABLE "Pillar" ADD COLUMN     "departmentId" TEXT,
ADD COLUMN     "leadPositionId" TEXT;

-- AlterTable
ALTER TABLE "Position" ADD COLUMN     "departmentId" TEXT;

-- CreateTable
CREATE TABLE "WorkforceDepartment" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "description" TEXT NOT NULL DEFAULT '',
    "leadPositionId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "WorkforceDepartment_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "WorkforceDepartment_name_key" ON "WorkforceDepartment"("name");

-- CreateIndex
CREATE INDEX "WorkforceDepartment_leadPositionId_idx" ON "WorkforceDepartment"("leadPositionId");

-- CreateIndex
CREATE INDEX "Position_departmentId_idx" ON "Position"("departmentId");

-- AddForeignKey
ALTER TABLE "WorkforceDepartment" ADD CONSTRAINT "WorkforceDepartment_leadPositionId_fkey" FOREIGN KEY ("leadPositionId") REFERENCES "Position"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Pillar" ADD CONSTRAINT "Pillar_departmentId_fkey" FOREIGN KEY ("departmentId") REFERENCES "WorkforceDepartment"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Pillar" ADD CONSTRAINT "Pillar_leadPositionId_fkey" FOREIGN KEY ("leadPositionId") REFERENCES "Position"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Position" ADD CONSTRAINT "Position_departmentId_fkey" FOREIGN KEY ("departmentId") REFERENCES "WorkforceDepartment"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- Owner-requested initial department. No leadership position or reporting line is guessed.
INSERT INTO "WorkforceDepartment" ("id", "name", "description", "createdAt", "updatedAt")
VALUES ('information-technology', 'Information Technology', '', TIMESTAMP '2026-12-06 00:00:00', TIMESTAMP '2026-12-06 00:00:00');
UPDATE "Pillar" SET "departmentId" = 'information-technology';
-- A department position cannot simultaneously sit in a pillar or team.
ALTER TABLE "Position" ADD CONSTRAINT "Position_direct_department_check"
CHECK ("departmentId" IS NULL OR ("pillarId" IS NULL AND "teamId" IS NULL));
