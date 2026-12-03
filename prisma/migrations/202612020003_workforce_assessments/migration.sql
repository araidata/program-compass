-- Additive planning assessments; no roster, scenario or historical records are updated.
CREATE TABLE "WorkforceAssessment" (
  "id" TEXT NOT NULL,
  "title" TEXT NOT NULL,
  "active" BOOLEAN NOT NULL DEFAULT true,
  "values" JSONB NOT NULL,
  "sourceSpec" TEXT NOT NULL,
  "sourceHash" TEXT NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "WorkforceAssessment_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "WorkforceAssessment_object" CHECK (jsonb_typeof("values") = 'object')
);
