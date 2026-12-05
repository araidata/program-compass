-- Controlled strategic reset, owner review required. Never applied by a normal build.
BEGIN;
DO $$ BEGIN
  IF current_setting('compass.allow_clean_reset', true) IS DISTINCT FROM '2026-12-04'
    AND current_schema() !~ '^compass_(restore|test)_[a-f0-9]{32}$'
    AND (EXISTS(SELECT 1 FROM "Organization")
      OR EXISTS(SELECT 1 FROM "OrganizationProfile")
      OR EXISTS(SELECT 1 FROM "ApplicationSettings")
      OR EXISTS(SELECT 1 FROM "Pillar")
      OR EXISTS(SELECT 1 FROM "OrganizationalFunction")
      OR EXISTS(SELECT 1 FROM "User")
      OR EXISTS(SELECT 1 FROM "Position")
      OR EXISTS(SELECT 1 FROM "Capability")
      OR EXISTS(SELECT 1 FROM "Framework")
      OR EXISTS(SELECT 1 FROM "WorkforceAssessment")
      OR EXISTS(SELECT 1 FROM "BusinessObjective")
      OR EXISTS(SELECT 1 FROM "BusinessThreat")
      OR EXISTS(SELECT 1 FROM "Technology")
      OR EXISTS(SELECT 1 FROM "Responsibility")
      OR EXISTS(SELECT 1 FROM "PlanningCycle")
      OR EXISTS(SELECT 1 FROM "WorkActivity")
      OR EXISTS(SELECT 1 FROM "PlanningIssue")
      OR EXISTS(SELECT 1 FROM "Initiative")
      OR EXISTS(SELECT 1 FROM "PlanningScenario")
      OR EXISTS(SELECT 1 FROM "BauWork")
      OR EXISTS(SELECT 1 FROM "ChangeEvent")) THEN
    RAISE EXCEPTION 'Clean reset requires a verified backup, reviewed inventory and explicit operator approval';
  END IF;
  IF EXISTS(SELECT 1 FROM "Person") THEN
    RAISE EXCEPTION 'Person planning records exist; review and map them to positions before reset';
  END IF;
END $$;

-- Preserve foundational assumptions before retiring the duplicate planning model.
ALTER TABLE "ApplicationSettings" ADD COLUMN "workforceConfiguration" JSONB;
UPDATE "ApplicationSettings" SET "workforceConfiguration" = (
 SELECT jsonb_build_object(
   'capacity', ("values"->'capacity') - 'productive_hours' - 'status',
   'budget', "values"->'budget',
   'context', jsonb_build_object('organization',"values"->'organization','planning_policy',"values"->'planning_policy','governance',"values"->'governance','technology_context',"values"->'technology_context')
 ) FROM "WorkforceAssessment" ORDER BY active DESC, "updatedAt" DESC, id LIMIT 1
) WHERE id='application';

-- Assessments, historical captures, deficiencies and transactional plans start empty.
DELETE FROM "ImportPreview";
DELETE FROM "DataUpload";
DELETE FROM "FinancialCost";
DELETE FROM "ScenarioItem";
DELETE FROM "ScenarioBudget";
DELETE FROM "AnnualCapabilityTarget";
DELETE FROM "PlanningScenario";
DELETE FROM "Initiative";
DELETE FROM "PlanningIssue";
DELETE FROM "CapacityAssignment";
DELETE FROM "SkillObservation";
DELETE FROM "WorkforceConstraint";
DELETE FROM "WorkActivity";
DELETE FROM "PlanningCycle";
-- Imported planning content is explicitly included in the reviewed reset inventory.
DELETE FROM "Technology" WHERE id LIKE 'acme-%' OR id LIKE 'demo-%';
DELETE FROM "BusinessThreat" WHERE id LIKE 'acme-%' OR id LIKE 'demo-%';
DELETE FROM "BusinessObjective" WHERE id LIKE 'acme-%' OR id LIKE 'demo-%';
-- Ongoing responsibility and BAU definitions are resource configuration and survive.
UPDATE "Capability" SET "currentLevel"=NULL, "targetLevel"=NULL,
 coverage=NULL, "riskExposure"='Not Assessed', "planningPriority"='Not Assigned',
 "planningDecision"='Not Determined', confidence=NULL, rationale=NULL,
 "planningAction"=NULL, "targetState"=NULL,
 "targetPeriod"=NULL, "lastReviewed"=NULL, "targetDate"=NULL,
 "assessedAt"=NULL, "assessedById"=NULL, "assessorLabel"=NULL, "reviewState"='draft';
UPDATE "CapabilityIndicator" SET value=NULL,"measuredAt"=NULL,"updatedById"=NULL;
DELETE FROM "Capability" WHERE code='PR.11' AND name='Physical & Environmental Security';
UPDATE "Capability" SET code='DE.06',"groupCode"='DE',archived=false
 WHERE name='Security Operations Center (SOC)';
UPDATE "Capability" SET catalogue='strategic-2026-12-04';
-- Keep administrative/security/configuration history. Remove retired assessment history.
DELETE FROM "ChangeEvent" WHERE "entityType" IN ('Capability','CapabilityIndicator','Framework','RequirementAssessment','PlanningCycle','WorkforceAssessment','initiative','planningIssue','workActivity','capacityAssignment','skillObservation','workforceConstraint','planningScenario','scenarioItem','annualCapabilityTarget','scenarioBudget','financialCost','Technology','technology','BusinessObjective','BusinessThreat')
 OR action LIKE 'acme.%' OR action LIKE 'synthetic.%' OR action LIKE 'demo.%';
-- Preserve retired ownership wording as configuration history, without inferring positions.
INSERT INTO "ChangeEvent" (id,"entityType","entityId",action,details,"createdAt")
 SELECT 'ownership-retired:'||id,'CapabilityOwnership',id,'capability.ownershipSimplified',
 jsonb_build_object('functionalOwner',"functionalOwner",'primaryFunction',"primaryFunction",'supportingFunctions',"supportingFunctions",'operationalOwner',"operationalOwner"),now()
 FROM "Capability";
-- Append the current method contract, preserving configured calculation assumptions.
CREATE TEMP TABLE compass_preserved_method ON COMMIT DROP AS
 SELECT * FROM "PlanningMethodVersion" ORDER BY "createdAt" DESC,id DESC LIMIT 1;
DELETE FROM "PlanningMethodVersion";
INSERT INTO "PlanningMethodVersion" (id,"values",basis,"effectiveDate",provisional,"createdAt")
 SELECT 'strategic-planning-2026-12-04', jsonb_set("values" - 'coverageThreshold','{projectionStatuses}', COALESCE((SELECT jsonb_agg(CASE WHEN status='on-hold' THEN 'blocked' ELSE status END) FROM jsonb_array_elements_text("values"->'projectionStatuses') status), '["planned","in-progress"]'::jsonb)),basis,"effectiveDate",provisional,now()
 FROM compass_preserved_method;

-- DropForeignKey
ALTER TABLE "OrganizationalFunction" DROP CONSTRAINT "OrganizationalFunction_leadPersonId_fkey";

-- DropForeignKey
ALTER TABLE "Capability" DROP CONSTRAINT "Capability_ownerPersonId_fkey";

-- DropForeignKey
ALTER TABLE "FrameworkRequirement" DROP CONSTRAINT "FrameworkRequirement_frameworkId_fkey";

-- DropForeignKey
ALTER TABLE "FrameworkRequirement" DROP CONSTRAINT "FrameworkRequirement_parentId_fkey";

-- DropForeignKey
ALTER TABLE "CapabilityRequirementMapping" DROP CONSTRAINT "CapabilityRequirementMapping_capabilityId_fkey";

-- DropForeignKey
ALTER TABLE "CapabilityRequirementMapping" DROP CONSTRAINT "CapabilityRequirementMapping_requirementId_fkey";

-- DropForeignKey
ALTER TABLE "Person" DROP CONSTRAINT "Person_managerId_fkey";

-- DropForeignKey
ALTER TABLE "BusinessObjective" DROP CONSTRAINT "BusinessObjective_ownerId_fkey";

-- DropForeignKey
ALTER TABLE "Responsibility" DROP CONSTRAINT "Responsibility_ownerId_fkey";

-- DropForeignKey
ALTER TABLE "PlanningIssue" DROP CONSTRAINT "PlanningIssue_ownerId_fkey";

-- DropForeignKey
ALTER TABLE "Initiative" DROP CONSTRAINT "Initiative_ownerId_fkey";

-- DropForeignKey
ALTER TABLE "Technology" DROP CONSTRAINT "Technology_ownerId_fkey";

-- DropForeignKey
ALTER TABLE "RequirementAssessment" DROP CONSTRAINT "RequirementAssessment_requirementId_fkey";

-- DropForeignKey
ALTER TABLE "RequirementAssessment" DROP CONSTRAINT "RequirementAssessment_ownerId_fkey";

-- DropForeignKey
ALTER TABLE "CapacityAssignment" DROP CONSTRAINT "CapacityAssignment_personId_fkey";

-- DropForeignKey
ALTER TABLE "SkillObservation" DROP CONSTRAINT "SkillObservation_personId_fkey";

-- DropForeignKey
ALTER TABLE "_FrameworkRequirementToWorkActivity" DROP CONSTRAINT "_FrameworkRequirementToWorkActivity_A_fkey";

-- DropForeignKey
ALTER TABLE "_FrameworkRequirementToWorkActivity" DROP CONSTRAINT "_FrameworkRequirementToWorkActivity_B_fkey";

-- DropForeignKey
ALTER TABLE "_FrameworkRequirementToResponsibility" DROP CONSTRAINT "_FrameworkRequirementToResponsibility_A_fkey";

-- DropForeignKey
ALTER TABLE "_FrameworkRequirementToResponsibility" DROP CONSTRAINT "_FrameworkRequirementToResponsibility_B_fkey";

-- DropForeignKey
ALTER TABLE "_FrameworkRequirementToPlanningIssue" DROP CONSTRAINT "_FrameworkRequirementToPlanningIssue_A_fkey";

-- DropForeignKey
ALTER TABLE "_FrameworkRequirementToPlanningIssue" DROP CONSTRAINT "_FrameworkRequirementToPlanningIssue_B_fkey";

-- DropForeignKey
ALTER TABLE "_FrameworkRequirementToInitiative" DROP CONSTRAINT "_FrameworkRequirementToInitiative_A_fkey";

-- DropForeignKey
ALTER TABLE "_FrameworkRequirementToInitiative" DROP CONSTRAINT "_FrameworkRequirementToInitiative_B_fkey";

-- DropForeignKey
ALTER TABLE "_FrameworkRequirementToTechnology" DROP CONSTRAINT "_FrameworkRequirementToTechnology_A_fkey";

-- DropForeignKey
ALTER TABLE "_FrameworkRequirementToTechnology" DROP CONSTRAINT "_FrameworkRequirementToTechnology_B_fkey";

-- DropIndex
DROP INDEX "SkillObservation_personId_niceElementId_key";

-- AlterTable
ALTER TABLE "OrganizationalFunction" DROP COLUMN "leadPersonId";

-- AlterTable
ALTER TABLE "Capability" DROP COLUMN "archived",
DROP COLUMN "components",
DROP COLUMN "functionalOwner",
DROP COLUMN "operationalOwner",
DROP COLUMN "ownerPersonId",
DROP COLUMN "primaryFunction",
DROP COLUMN "reassessmentRequired",
DROP COLUMN "scaleVersion",
DROP COLUMN "supportingFunctions",
ADD COLUMN     "ownerPositionId" TEXT,
ALTER COLUMN "catalogue" SET DEFAULT 'strategic-2026-12-04';

-- AlterTable
ALTER TABLE "Position" DROP COLUMN "legacyPersonId",
DROP COLUMN "legacyState";

-- AlterTable
ALTER TABLE "InitiativeTeamEffort" DROP CONSTRAINT "InitiativeTeamEffort_pkey",
ADD COLUMN     "id" TEXT NOT NULL,
ADD COLUMN     "positionId" TEXT,
ADD CONSTRAINT "InitiativeTeamEffort_pkey" PRIMARY KEY ("id");

-- AlterTable
ALTER TABLE "Initiative" DROP COLUMN "accountableTitle";

-- AlterTable
ALTER TABLE "CapacityAssignment" DROP COLUMN "personId";

-- AlterTable
ALTER TABLE "SkillObservation" DROP COLUMN "personId",
ADD COLUMN     "positionId" TEXT NOT NULL;

-- DropTable
DROP TABLE "Framework";

-- DropTable
DROP TABLE "FrameworkRequirement";

-- DropTable
DROP TABLE "CapabilityRequirementMapping";

-- DropTable
DROP TABLE "Person";

-- DropTable
DROP TABLE "WorkforceAssessment";

-- DropTable
DROP TABLE "RequirementAssessment";

-- DropTable
DROP TABLE "_FrameworkRequirementToWorkActivity";

-- DropTable
DROP TABLE "_FrameworkRequirementToResponsibility";

-- DropTable
DROP TABLE "_FrameworkRequirementToPlanningIssue";

-- DropTable
DROP TABLE "_FrameworkRequirementToInitiative";

-- DropTable
DROP TABLE "_FrameworkRequirementToTechnology";

-- DropEnum
DROP TYPE "PositionState";

-- CreateIndex
CREATE UNIQUE INDEX "InitiativeTeamEffort_initiativeId_positionId_key" ON "InitiativeTeamEffort"("initiativeId", "positionId");

-- CreateIndex
CREATE UNIQUE INDEX "SkillObservation_positionId_niceElementId_key" ON "SkillObservation"("positionId", "niceElementId");

-- AddForeignKey
ALTER TABLE "Capability" ADD CONSTRAINT "Capability_ownerPositionId_fkey" FOREIGN KEY ("ownerPositionId") REFERENCES "Position"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "InitiativeTeamEffort" ADD CONSTRAINT "InitiativeTeamEffort_positionId_fkey" FOREIGN KEY ("positionId") REFERENCES "Position"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "BusinessObjective" ADD CONSTRAINT "BusinessObjective_ownerId_fkey" FOREIGN KEY ("ownerId") REFERENCES "Position"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Responsibility" ADD CONSTRAINT "Responsibility_ownerId_fkey" FOREIGN KEY ("ownerId") REFERENCES "Position"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PlanningIssue" ADD CONSTRAINT "PlanningIssue_ownerId_fkey" FOREIGN KEY ("ownerId") REFERENCES "Position"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Initiative" ADD CONSTRAINT "Initiative_ownerId_fkey" FOREIGN KEY ("ownerId") REFERENCES "Position"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Technology" ADD CONSTRAINT "Technology_ownerId_fkey" FOREIGN KEY ("ownerId") REFERENCES "Position"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SkillObservation" ADD CONSTRAINT "SkillObservation_positionId_fkey" FOREIGN KEY ("positionId") REFERENCES "Position"("id") ON DELETE RESTRICT ON UPDATE CASCADE;


COMMIT;
