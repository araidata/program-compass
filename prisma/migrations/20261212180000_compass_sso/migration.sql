ALTER TABLE "Session" ADD COLUMN "ssoSubject" TEXT,
  ADD COLUMN "ssoSid" TEXT, ADD COLUMN "ssoAccessToken" TEXT,
  ADD COLUMN "ssoIdToken" TEXT;
CREATE INDEX "Session_ssoSid_idx" ON "Session"("ssoSid");
CREATE TABLE "SsoLogoutReceipt" ("id" TEXT NOT NULL PRIMARY KEY, "expiresAt" TIMESTAMP(3) NOT NULL);
CREATE INDEX "SsoLogoutReceipt_expiresAt_idx" ON "SsoLogoutReceipt"("expiresAt");
