BEGIN;
-- Append the approved scale without modifying any historical method record.
INSERT INTO "PlanningMethodVersion" (id,values,basis,"effectiveDate",provisional,"createdAt")
SELECT 'strategic-maturity-2', jsonb_set(values,'{levels}','[
 {"level":0,"name":"Nonexistent","definition":"The capability has not been established or implemented."},
 {"level":1,"name":"Initial","definition":"The capability is informal, reactive, and dependent on individual effort. Outcomes are unpredictable."},
 {"level":2,"name":"Developing","definition":"The capability is established but lacks consistent processes, execution, or effectiveness."},
 {"level":3,"name":"Defined","definition":"The capability is formally established, standardized, repeatable, and supported by defined responsibilities and procedures."},
 {"level":4,"name":"Managed","definition":"The capability is actively monitored, measured, and validated against defined performance and effectiveness objectives."},
 {"level":5,"name":"Optimized","definition":"The capability is proactively improved, adapted to changing risks, and optimized for effectiveness, efficiency, and sustainability."}
]'::jsonb), basis || ' Owner-approved capability maturity scale, 2026-12-03. Other planning assumptions retained.', DATE '2026-12-03',provisional,CURRENT_TIMESTAMP
FROM "PlanningMethodVersion" ORDER BY "createdAt" DESC,id DESC LIMIT 1
ON CONFLICT (id) DO NOTHING;
ALTER TABLE "Capability" ALTER COLUMN "scaleVersion" SET DEFAULT 'strategic-maturity-2';
ALTER TABLE "Capability" ADD CONSTRAINT "capability_components_array" CHECK (jsonb_typeof(components)='array');
COMMIT;
