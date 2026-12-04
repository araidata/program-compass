-- Capability deficiencies replace optional component assessments in the UI.
-- A deficiency is a PlanningIssue linked to its capability; objectives and
-- initiatives record which deficiencies they address.
CREATE TABLE "_BusinessObjectiveToPlanningIssue" (
    "A" TEXT NOT NULL,
    "B" TEXT NOT NULL,
    CONSTRAINT "_BusinessObjectiveToPlanningIssue_AB_pkey" PRIMARY KEY ("A","B")
);
CREATE INDEX "_BusinessObjectiveToPlanningIssue_B_index" ON "_BusinessObjectiveToPlanningIssue"("B");
ALTER TABLE "_BusinessObjectiveToPlanningIssue" ADD CONSTRAINT "_BusinessObjectiveToPlanningIssue_A_fkey" FOREIGN KEY ("A") REFERENCES "BusinessObjective"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "_BusinessObjectiveToPlanningIssue" ADD CONSTRAINT "_BusinessObjectiveToPlanningIssue_B_fkey" FOREIGN KEY ("B") REFERENCES "PlanningIssue"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- Carry any component already rated as deficient into a deficiency record.
-- Component JSON stays in place unchanged; unrated components are not copied.
WITH deficient AS (
  SELECT c."id" AS capability_id,
         e->>'name' AS name,
         NULLIF(concat_ws(E'\n\n', NULLIF(e->>'description', ''), NULLIF(e->>'notes', '')), '') AS detail,
         (substr(md5(c."id" || ':' || (e->>'id')), 1, 8) || '-' ||
          substr(md5(c."id" || ':' || (e->>'id')), 9, 4) || '-' ||
          substr(md5(c."id" || ':' || (e->>'id')), 13, 4) || '-' ||
          substr(md5(c."id" || ':' || (e->>'id')), 17, 4) || '-' ||
          substr(md5(c."id" || ':' || (e->>'id')), 21, 12)) AS issue_id
  FROM "Capability" c, jsonb_array_elements(c."components") e
  WHERE NOT c."archived"
    AND e->>'status' IN ('Needs Improvement', 'Not Established')
), inserted AS (
  INSERT INTO "PlanningIssue" ("id", "title", "description", "source", "consequence", "openedDate", "status", "updatedAt")
  SELECT issue_id, left(name, 150), coalesce(detail, ''), 'Converted from component assessment', '', CURRENT_DATE, 'open', CURRENT_TIMESTAMP
  FROM deficient
  ON CONFLICT ("id") DO NOTHING
  RETURNING "id"
)
INSERT INTO "_CapabilityToPlanningIssue" ("A", "B")
SELECT d.capability_id, d.issue_id FROM deficient d JOIN inserted i ON i."id" = d.issue_id
ON CONFLICT DO NOTHING;
