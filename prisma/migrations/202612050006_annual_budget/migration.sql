-- CreateTable
CREATE TABLE "AnnualBudgetPlan" (
    "id" TEXT NOT NULL,
    "label" TEXT NOT NULL,
    "periodStart" DATE NOT NULL,
    "periodEnd" DATE NOT NULL,
    "currency" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'Draft',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "AnnualBudgetPlan_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "AnnualBudgetAccount" (
    "id" TEXT NOT NULL,
    "code" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "worksheet" TEXT NOT NULL,
    "active" BOOLEAN NOT NULL DEFAULT true,
    "sortOrder" INTEGER NOT NULL,

    CONSTRAINT "AnnualBudgetAccount_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "AnnualBudgetLine" (
    "id" TEXT NOT NULL,
    "planId" TEXT NOT NULL,
    "accountId" TEXT NOT NULL,
    "accountOverrideId" TEXT,
    "expenditureId" TEXT NOT NULL,
    "component" TEXT NOT NULL,
    "worksheet" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "description" TEXT NOT NULL DEFAULT '',
    "vendor" TEXT NOT NULL DEFAULT '',
    "departmentId" TEXT,
    "technologyId" TEXT,
    "obligationId" TEXT,
    "requested" DECIMAL(18,2),
    "approved" DECIMAL(18,2),
    "revisedApproved" DECIMAL(18,2),
    "recurrence" TEXT NOT NULL DEFAULT 'One-Time',
    "details" JSONB NOT NULL,
    "attribution" JSONB NOT NULL,
    "justification" TEXT NOT NULL DEFAULT '',
    "risk" TEXT NOT NULL DEFAULT '',
    "notes" TEXT NOT NULL DEFAULT '',
    "sortOrder" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "AnnualBudgetLine_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "AnnualBudgetRelease" (
    "id" TEXT NOT NULL,
    "planId" TEXT NOT NULL,
    "status" TEXT NOT NULL,
    "payload" JSONB NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "AnnualBudgetRelease_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "_AnnualBudgetLineToInitiative" (
    "A" TEXT NOT NULL,
    "B" TEXT NOT NULL,

    CONSTRAINT "_AnnualBudgetLineToInitiative_AB_pkey" PRIMARY KEY ("A","B")
);

-- CreateIndex
CREATE UNIQUE INDEX "AnnualBudgetPlan_label_key" ON "AnnualBudgetPlan"("label");

-- CreateIndex
CREATE UNIQUE INDEX "AnnualBudgetPlan_periodStart_key" ON "AnnualBudgetPlan"("periodStart");

-- CreateIndex
CREATE UNIQUE INDEX "AnnualBudgetAccount_code_key" ON "AnnualBudgetAccount"("code");

-- CreateIndex
CREATE UNIQUE INDEX "AnnualBudgetLine_planId_expenditureId_component_key" ON "AnnualBudgetLine"("planId", "expenditureId", "component");

-- CreateIndex
CREATE INDEX "_AnnualBudgetLineToInitiative_B_index" ON "_AnnualBudgetLineToInitiative"("B");

-- AddForeignKey
ALTER TABLE "AnnualBudgetLine" ADD CONSTRAINT "AnnualBudgetLine_planId_fkey" FOREIGN KEY ("planId") REFERENCES "AnnualBudgetPlan"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AnnualBudgetLine" ADD CONSTRAINT "AnnualBudgetLine_accountId_fkey" FOREIGN KEY ("accountId") REFERENCES "AnnualBudgetAccount"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AnnualBudgetLine" ADD CONSTRAINT "AnnualBudgetLine_accountOverrideId_fkey" FOREIGN KEY ("accountOverrideId") REFERENCES "AnnualBudgetAccount"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AnnualBudgetLine" ADD CONSTRAINT "AnnualBudgetLine_departmentId_fkey" FOREIGN KEY ("departmentId") REFERENCES "OrganizationalFunction"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AnnualBudgetLine" ADD CONSTRAINT "AnnualBudgetLine_technologyId_fkey" FOREIGN KEY ("technologyId") REFERENCES "Technology"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AnnualBudgetLine" ADD CONSTRAINT "AnnualBudgetLine_obligationId_fkey" FOREIGN KEY ("obligationId") REFERENCES "RenewalObligation"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AnnualBudgetRelease" ADD CONSTRAINT "AnnualBudgetRelease_planId_fkey" FOREIGN KEY ("planId") REFERENCES "AnnualBudgetPlan"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "_AnnualBudgetLineToInitiative" ADD CONSTRAINT "_AnnualBudgetLineToInitiative_A_fkey" FOREIGN KEY ("A") REFERENCES "AnnualBudgetLine"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "_AnnualBudgetLineToInitiative" ADD CONSTRAINT "_AnnualBudgetLineToInitiative_B_fkey" FOREIGN KEY ("B") REFERENCES "Initiative"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- Organization template classifications from the pinned implemented Budget interface. No business rows are imported.
INSERT INTO "AnnualBudgetAccount" ("id", "code", "name", "worksheet", "sortOrder") VALUES
('budget-62093','62093','Computer Hardware','Hardware',35),
('budget-62050','62050','Conference Registration / Staff Development','Conferences',10),
('budget-62026','62026','Business Travel','Travel',20),
('budget-62081','62081','Organizational Dues','Organizational Dues',30),
('budget-62094','62094','Software / Software as a Service','Software and SaaS',40),
('budget-62460','62460','Training Fees','Training',50),
('budget-62225','62225','Professional Services','Professional Services',60),
('budget-63256','63256','Maintenance Contracts','Software and SaaS',70);
ALTER TABLE "AnnualBudgetPlan" ADD CONSTRAINT "AnnualBudgetPlan_period_check" CHECK ("periodEnd" >= "periodStart");
ALTER TABLE "AnnualBudgetLine" ADD CONSTRAINT "AnnualBudgetLine_amounts_check" CHECK (("requested" IS NULL OR "requested" >= 0) AND ("approved" IS NULL OR "approved" >= 0) AND ("revisedApproved" IS NULL OR "revisedApproved" >= 0));
