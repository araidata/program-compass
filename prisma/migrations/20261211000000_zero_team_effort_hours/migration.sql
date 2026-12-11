-- A team can stay on an initiative (as lead, or for monthly hours) with no
-- implementation hours. Only relaxes the rule; no data changes.
ALTER TABLE "InitiativeTeamEffort" DROP CONSTRAINT "InitiativeTeamEffort_hours";
ALTER TABLE "InitiativeTeamEffort" ADD CONSTRAINT "InitiativeTeamEffort_hours" CHECK ("hours" >= 0);
