-- Widen capability maturity only. Existing assessments/targets are unchanged.
ALTER TABLE "Capability" DROP CONSTRAINT "Capability_currentLevel_range", DROP CONSTRAINT "Capability_targetLevel_range",
  ADD CONSTRAINT "Capability_currentLevel_range" CHECK ("currentLevel" BETWEEN 0 AND 6),
  ADD CONSTRAINT "Capability_targetLevel_range" CHECK ("targetLevel" BETWEEN 0 AND 6);
ALTER TABLE "AnnualCapabilityTarget" DROP CONSTRAINT "annual_target_level",
  ADD CONSTRAINT "annual_target_level" CHECK ("level" BETWEEN 0 AND 6);
-- Version current methods; never rewrite saved versions, captures or scenario references.
INSERT INTO "PlanningMethodVersion" (id,values,basis,"effectiveDate",provisional,"createdAt")
SELECT 'strategic-planning-2026-12-05-pioneering',
  jsonb_set(jsonb_set(values,'{levels}',(values->'levels') || '[{"level":6,"name":"Pioneering","definition":"The capability pioneers and validates innovative practices, demonstrates sustained leading outcomes, and shares proven advances beyond the organization."}]'::jsonb),
    '{projectionCap}',CASE WHEN COALESCE((values->>'projectionCap')::int,5)=5 THEN '6'::jsonb ELSE values->'projectionCap' END),
  basis || ' Current capability scale extended to Level 6 Pioneering; prior versions remain frozen.',
  DATE '2026-12-05',provisional,GREATEST("createdAt" + interval '1 millisecond',TIMESTAMP '2026-12-05 00:00:00')
FROM "PlanningMethodVersion" ORDER BY "createdAt" DESC,id DESC LIMIT 1
ON CONFLICT (id) DO NOTHING;
