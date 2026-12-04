BEGIN;
-- The original model defaulted local entries to the reference catalogue too.
-- Restore any nonstandard local display codes that were temporarily namespaced
-- by the preceding collision-safe code move. Their IDs and observations persist.
UPDATE "Capability" SET code=substring(code FROM length('legacy-30:')+1)
WHERE catalogue='reference-baseline-1' AND code LIKE 'legacy-30:%'
AND code <> 'legacy-30:RR.01';
COMMIT;
