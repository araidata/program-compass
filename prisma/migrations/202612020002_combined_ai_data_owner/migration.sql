ALTER TABLE "RequirementAssessment" DROP CONSTRAINT "RequirementAssessment_ownerGroup_check";

UPDATE "RequirementAssessment" SET "ownerGroup" = 'AI and Data'
WHERE "ownerGroup" IN ('AI', 'Data');

ALTER TABLE "RequirementAssessment" ADD CONSTRAINT "RequirementAssessment_ownerGroup_check"
CHECK ("ownerGroup" IS NULL OR "ownerGroup" IN (
  'IT Security', 'SAE', 'SecOps', 'GRC', 'Information Technology',
  'IT Operations', 'Applications', 'AI and Data'
));
