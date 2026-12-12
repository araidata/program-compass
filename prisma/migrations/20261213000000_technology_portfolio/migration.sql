-- AlterTable
ALTER TABLE "Technology" ADD COLUMN     "adoptionScope" TEXT NOT NULL DEFAULT '',
ADD COLUMN     "adoptionUpdatedAt" DATE,
ADD COLUMN     "lifecycle" TEXT NOT NULL DEFAULT 'cataloged';

-- CreateTable
CREATE TABLE "TechnologyFunction" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "TechnologyFunction_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "TechnologyFinding" (
    "id" TEXT NOT NULL,
    "category" TEXT NOT NULL,
    "query" TEXT NOT NULL DEFAULT '',
    "kind" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "vendor" TEXT NOT NULL DEFAULT '',
    "summary" TEXT NOT NULL,
    "fit" TEXT NOT NULL DEFAULT '',
    "sources" JSONB NOT NULL DEFAULT '[]',
    "technologyId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "TechnologyFinding_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "_TechnologyToTechnologyFunction" (
    "A" TEXT NOT NULL,
    "B" TEXT NOT NULL,

    CONSTRAINT "_TechnologyToTechnologyFunction_AB_pkey" PRIMARY KEY ("A","B")
);

-- CreateIndex
CREATE UNIQUE INDEX "TechnologyFunction_name_key" ON "TechnologyFunction"("name");

-- CreateIndex
CREATE INDEX "TechnologyFinding_category_idx" ON "TechnologyFinding"("category");

-- CreateIndex
CREATE INDEX "TechnologyFinding_technologyId_idx" ON "TechnologyFinding"("technologyId");

-- CreateIndex
CREATE INDEX "_TechnologyToTechnologyFunction_B_index" ON "_TechnologyToTechnologyFunction"("B");

-- AddForeignKey
ALTER TABLE "TechnologyFinding" ADD CONSTRAINT "TechnologyFinding_technologyId_fkey" FOREIGN KEY ("technologyId") REFERENCES "Technology"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "_TechnologyToTechnologyFunction" ADD CONSTRAINT "_TechnologyToTechnologyFunction_A_fkey" FOREIGN KEY ("A") REFERENCES "Technology"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "_TechnologyToTechnologyFunction" ADD CONSTRAINT "_TechnologyToTechnologyFunction_B_fkey" FOREIGN KEY ("B") REFERENCES "TechnologyFunction"("id") ON DELETE CASCADE ON UPDATE CASCADE;


-- Backfill: lifecycle from the retired state / deployment / decision fields.
UPDATE "Technology" SET "lifecycle" = CASE
  WHEN "state" = 'retired' THEN 'retired'
  WHEN "state" = 'existing' AND "decision" IN ('retirement', 'replacement') THEN 'retiring'
  WHEN "state" = 'existing' AND "deploymentState" IN ('planned', 'pilot') THEN 'implementing'
  WHEN "state" = 'existing' THEN 'operational'
  WHEN "procurementStatus" IN ('selected', 'purchased') THEN 'planned'
  WHEN "procurementStatus" = 'evaluating' OR "deploymentState" = 'pilot' THEN 'evaluating'
  ELSE 'candidate'
END;

-- Backfill: adoption measures already recorded count as measured when the record was last updated.
UPDATE "Technology" SET "adoptionUpdatedAt" = "updatedAt"::date
WHERE "coveragePercent" IS NOT NULL OR "utilizationPercent" IS NOT NULL;

-- Backfill: the standard function list, then free-text categories mapped onto it.
INSERT INTO "TechnologyFunction" ("id", "name")
SELECT gen_random_uuid()::text, n FROM unnest(ARRAY[
  'AI governance','AI usage & runtime security','Application security testing','Asset inventory',
  'Cloud security posture (CNAPP)','Data loss prevention','Data security posture','DDoS protection',
  'Disk encryption','Email security','Endpoint detection & response','Endpoint management','Firewall',
  'Firewall policy management','GRC & compliance','Identity & access management','Identity threat detection',
  'Incident response','Intrusion prevention','IoT & OT security','Log management',
  'Managed detection & response','Network access control','Network path analysis',
  'Privileged access management','Remote access','Security automation (SOAR)','Security awareness',
  'SIEM','Third-party risk management','Threat hunting','Threat modeling','Vulnerability management'
]) AS n
ON CONFLICT ("name") DO NOTHING;

CREATE TEMP TABLE "_category_function" ("category" TEXT, "function" TEXT);
INSERT INTO "_category_function" VALUES
  ('endpoint visibility','Endpoint management'),('endpoint visibility','Asset inventory'),
  ('endpoint management','Endpoint management'),('endpoint management','Asset inventory'),
  ('disk encryption','Disk encryption'),
  ('application security testing','Application security testing'),
  ('network access control','Network access control'),('remote access','Remote access'),
  ('cnapp','Cloud security posture (CNAPP)'),
  ('privileged access management','Privileged access management'),
  ('network security policy management','Firewall policy management'),
  ('firewall management','Firewall policy management'),
  ('incident response service','Incident response'),
  ('siem','SIEM'),('siem','Log management'),
  ('siem / managed soc','SIEM'),('siem / managed soc','Managed detection & response'),('siem / managed soc','Security automation (SOAR)'),
  ('vulnerability management','Vulnerability management'),('security awareness','Security awareness'),
  ('managed security service','Managed detection & response'),
  ('data security','Data loss prevention'),('email security','Email security'),
  ('email response automation','Email security'),('email response automation','Security automation (SOAR)'),
  ('firewall','Firewall'),('intrusion prevention','Intrusion prevention'),
  ('ai governance','AI governance'),('third-party risk management','Third-party risk management'),
  ('grc','GRC & compliance'),('edr','Endpoint detection & response'),
  ('identity threat detection','Identity threat detection'),('ddos protection','DDoS protection'),
  ('ai runtime security','AI usage & runtime security'),('ai security','AI usage & runtime security'),
  ('threat modeling','Threat modeling'),('iot security','IoT & OT security'),
  ('security architecture','Network path analysis');

-- Categories with no mapping become functions of the same name.
INSERT INTO "TechnologyFunction" ("id", "name")
SELECT gen_random_uuid()::text, MIN(trim(t."category"))
FROM "Technology" t
WHERE trim(t."category") <> ''
  AND NOT EXISTS (SELECT 1 FROM "_category_function" m WHERE m."category" = lower(trim(t."category")))
GROUP BY lower(trim(t."category"))
ON CONFLICT ("name") DO NOTHING;

INSERT INTO "_TechnologyToTechnologyFunction" ("A", "B")
SELECT DISTINCT t."id", f."id"
FROM "Technology" t
JOIN "TechnologyFunction" f ON f."name" IN (
  SELECT m."function" FROM "_category_function" m WHERE m."category" = lower(trim(t."category"))
  UNION SELECT trim(t."category")
)
ON CONFLICT DO NOTHING;

DROP TABLE "_category_function";
