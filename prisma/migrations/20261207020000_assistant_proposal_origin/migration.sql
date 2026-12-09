-- AlterTable
ALTER TABLE "AssistantProposal" ADD COLUMN     "originRunId" TEXT;

-- AlterTable
ALTER TABLE "AssistantReceipt" ADD COLUMN     "model" TEXT,
ADD COLUMN     "originRunId" TEXT;

-- AddForeignKey
ALTER TABLE "AssistantProposal" ADD CONSTRAINT "AssistantProposal_originRunId_fkey" FOREIGN KEY ("originRunId") REFERENCES "AssistantRun"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AssistantReceipt" ADD CONSTRAINT "AssistantReceipt_originRunId_fkey" FOREIGN KEY ("originRunId") REFERENCES "AssistantRun"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

