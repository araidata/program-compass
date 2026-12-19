-- Additive: comments can be corrected; the edit time is shown and each edit is audited in ChangeEvent.
ALTER TABLE "RenewalComment" ADD COLUMN "editedAt" TIMESTAMP(3);
