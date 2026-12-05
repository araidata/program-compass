-- CreateTable
CREATE TABLE "RenewalObligation" (
    "id" TEXT NOT NULL,
    "technologyId" TEXT,
    "coverage" TEXT NOT NULL,
    "currency" TEXT NOT NULL DEFAULT 'USD',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "RenewalObligation_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "RenewalCycle" (
    "id" TEXT NOT NULL,
    "obligationId" TEXT NOT NULL,
    "priorCycleId" TEXT,
    "vendor" TEXT NOT NULL,
    "productOrService" TEXT NOT NULL,
    "reseller" TEXT NOT NULL DEFAULT '',
    "ownerId" TEXT,
    "departmentId" TEXT,
    "periodStart" DATE NOT NULL,
    "periodEnd" DATE NOT NULL,
    "periodLabel" TEXT NOT NULL,
    "serviceStart" DATE NOT NULL,
    "serviceEnd" DATE NOT NULL,
    "renewalDate" DATE NOT NULL,
    "noticeDate" DATE,
    "currentAnnualCost" DECIMAL(16,2),
    "estimatedCost" DECIMAL(16,2),
    "quotedCost" DECIMAL(16,2),
    "confirmedCost" DECIMAL(16,2),
    "confirmedOn" DATE,
    "quoteReference" TEXT NOT NULL DEFAULT '',
    "quoteValidUntil" DATE,
    "renewalStatus" TEXT NOT NULL DEFAULT 'NOT_STARTED',
    "coOpAgreement" TEXT NOT NULL DEFAULT '',
    "coOpContractNumber" TEXT NOT NULL DEFAULT '',
    "coOpAgreementExpirationDate" DATE,
    "notes" TEXT NOT NULL DEFAULT '',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "RenewalCycle_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "RenewalComment" (
    "id" TEXT NOT NULL,
    "cycleId" TEXT NOT NULL,
    "body" TEXT NOT NULL,
    "actorId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "RenewalComment_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "RenewalProduct" (
    "id" TEXT NOT NULL,
    "cycleId" TEXT NOT NULL,
    "technologyId" TEXT,
    "description" TEXT NOT NULL,
    "currentQuantity" DECIMAL(16,4),
    "proposedQuantity" DECIMAL(16,4),
    "action" TEXT NOT NULL DEFAULT 'KEEP',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "RenewalProduct_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "RenewalCycle_priorCycleId_key" ON "RenewalCycle"("priorCycleId");

-- CreateIndex
CREATE INDEX "RenewalCycle_renewalDate_idx" ON "RenewalCycle"("renewalDate");

-- CreateIndex
CREATE UNIQUE INDEX "RenewalCycle_obligationId_periodStart_key" ON "RenewalCycle"("obligationId", "periodStart");

-- CreateIndex
CREATE INDEX "RenewalProduct_cycleId_idx" ON "RenewalProduct"("cycleId");

-- AddForeignKey
ALTER TABLE "RenewalObligation" ADD CONSTRAINT "RenewalObligation_technologyId_fkey" FOREIGN KEY ("technologyId") REFERENCES "Technology"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "RenewalCycle" ADD CONSTRAINT "RenewalCycle_obligationId_fkey" FOREIGN KEY ("obligationId") REFERENCES "RenewalObligation"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "RenewalCycle" ADD CONSTRAINT "RenewalCycle_priorCycleId_fkey" FOREIGN KEY ("priorCycleId") REFERENCES "RenewalCycle"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "RenewalCycle" ADD CONSTRAINT "RenewalCycle_ownerId_fkey" FOREIGN KEY ("ownerId") REFERENCES "Position"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "RenewalCycle" ADD CONSTRAINT "RenewalCycle_departmentId_fkey" FOREIGN KEY ("departmentId") REFERENCES "OrganizationalFunction"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "RenewalComment" ADD CONSTRAINT "RenewalComment_cycleId_fkey" FOREIGN KEY ("cycleId") REFERENCES "RenewalCycle"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "RenewalComment" ADD CONSTRAINT "RenewalComment_actorId_fkey" FOREIGN KEY ("actorId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "RenewalProduct" ADD CONSTRAINT "RenewalProduct_cycleId_fkey" FOREIGN KEY ("cycleId") REFERENCES "RenewalCycle"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "RenewalProduct" ADD CONSTRAINT "RenewalProduct_technologyId_fkey" FOREIGN KEY ("technologyId") REFERENCES "Technology"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
