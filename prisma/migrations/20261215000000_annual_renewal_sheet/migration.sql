-- Additive: annual progress flags and alert acknowledgements. Existing columns,
-- including retired contract-term fields, are retained unchanged.
ALTER TABLE "RenewalCycle"
  ADD COLUMN "quoteRequested" BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN "quoteReceived" BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN "reviewFinalized" BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN "reqRequested" BOOLEAN NOT NULL DEFAULT false;

-- Carry existing progress statuses into the flags they already imply.
UPDATE "RenewalCycle" SET
  "quoteRequested" = "renewalStatus" IN ('QUOTE_REQUESTED','QUOTE_RECEIVED','NEGOTIATING','BUDGET_CONFIRMED','PURCHASE_REQUEST_SUBMITTED','APPROVED','ORDERED','RENEWED','COMPLETE'),
  "quoteReceived" = "renewalStatus" IN ('QUOTE_RECEIVED','NEGOTIATING','BUDGET_CONFIRMED','PURCHASE_REQUEST_SUBMITTED','APPROVED','ORDERED','RENEWED','COMPLETE'),
  "reviewFinalized" = "renewalStatus" IN ('BUDGET_CONFIRMED','PURCHASE_REQUEST_SUBMITTED','APPROVED','ORDERED','RENEWED','COMPLETE'),
  "reqRequested" = "renewalStatus" IN ('PURCHASE_REQUEST_SUBMITTED','APPROVED','ORDERED','RENEWED','COMPLETE');

CREATE TABLE "RenewalAlertAck" (
  "id" TEXT NOT NULL,
  "cycleId" TEXT NOT NULL,
  "milestone" INTEGER NOT NULL,
  "action" TEXT NOT NULL,
  "until" DATE,
  "actorId" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "RenewalAlertAck_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "RenewalAlertAck_milestone_check" CHECK ("milestone" BETWEEN 0 AND 3),
  CONSTRAINT "RenewalAlertAck_action_check" CHECK ("action" IN ('dismissed','snoozed'))
);
CREATE UNIQUE INDEX "RenewalAlertAck_cycleId_milestone_key" ON "RenewalAlertAck"("cycleId", "milestone");
ALTER TABLE "RenewalAlertAck" ADD CONSTRAINT "RenewalAlertAck_cycleId_fkey" FOREIGN KEY ("cycleId") REFERENCES "RenewalCycle"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "RenewalAlertAck" ADD CONSTRAINT "RenewalAlertAck_actorId_fkey" FOREIGN KEY ("actorId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
