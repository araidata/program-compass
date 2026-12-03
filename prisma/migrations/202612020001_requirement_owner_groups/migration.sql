ALTER TABLE "RequirementAssessment" ADD COLUMN "ownerGroup" TEXT;

ALTER TABLE "RequirementAssessment" ADD CONSTRAINT "RequirementAssessment_ownerGroup_check"
CHECK ("ownerGroup" IS NULL OR "ownerGroup" IN (
  'IT Security', 'SAE', 'SecOps', 'GRC', 'Information Technology',
  'IT Operations', 'Applications', 'AI', 'Data'
));
