-- Teams (organizational functions), role BAU load and team-level initiative effort.
ALTER TABLE "OrganizationalFunction"
  ADD COLUMN "description" TEXT NOT NULL DEFAULT '',
  ADD COLUMN "leadPersonId" TEXT,
  ADD COLUMN "active" BOOLEAN NOT NULL DEFAULT true;
ALTER TABLE "OrganizationalFunction" ADD CONSTRAINT "OrganizationalFunction_leadPersonId_fkey"
  FOREIGN KEY ("leadPersonId") REFERENCES "Person"("id") ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE "Position"
  ADD COLUMN "teamId" TEXT,
  ADD COLUMN "productiveHours" DECIMAL(8,2);
ALTER TABLE "Position" ADD CONSTRAINT "Position_teamId_fkey"
  FOREIGN KEY ("teamId") REFERENCES "OrganizationalFunction"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "Position" ADD CONSTRAINT "Position_productive_hours"
  CHECK ("productiveHours" IS NULL OR ("productiveHours" > 0 AND "productiveHours" <= 8784));
CREATE INDEX "Position_teamId_idx" ON "Position"("teamId");

CREATE TABLE "BauWork" (
  "id" TEXT NOT NULL,
  "positionId" TEXT NOT NULL,
  "title" TEXT NOT NULL,
  "hoursPerYear" DECIMAL(10,2) NOT NULL,
  "notes" TEXT NOT NULL DEFAULT '',
  "active" BOOLEAN NOT NULL DEFAULT true,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "BauWork_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "BauWork_hours" CHECK ("hoursPerYear" > 0 AND "hoursPerYear" <= 8784)
);
CREATE INDEX "BauWork_positionId_idx" ON "BauWork"("positionId");
ALTER TABLE "BauWork" ADD CONSTRAINT "BauWork_positionId_fkey"
  FOREIGN KEY ("positionId") REFERENCES "Position"("id") ON DELETE CASCADE ON UPDATE CASCADE;

CREATE TABLE "InitiativeTeamEffort" (
  "initiativeId" TEXT NOT NULL,
  "teamId" TEXT NOT NULL,
  "hours" DECIMAL(12,2) NOT NULL,
  "startDate" DATE,
  "endDate" DATE,
  "notes" TEXT NOT NULL DEFAULT '',
  CONSTRAINT "InitiativeTeamEffort_pkey" PRIMARY KEY ("initiativeId","teamId"),
  CONSTRAINT "InitiativeTeamEffort_hours" CHECK ("hours" > 0),
  CONSTRAINT "InitiativeTeamEffort_dates" CHECK ("startDate" IS NULL OR "endDate" IS NULL OR "endDate" >= "startDate")
);
CREATE INDEX "InitiativeTeamEffort_teamId_idx" ON "InitiativeTeamEffort"("teamId");
ALTER TABLE "InitiativeTeamEffort" ADD CONSTRAINT "InitiativeTeamEffort_initiativeId_fkey"
  FOREIGN KEY ("initiativeId") REFERENCES "Initiative"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "InitiativeTeamEffort" ADD CONSTRAINT "InitiativeTeamEffort_teamId_fkey"
  FOREIGN KEY ("teamId") REFERENCES "OrganizationalFunction"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
