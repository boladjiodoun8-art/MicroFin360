ALTER TABLE "Credit" ADD COLUMN "assignedAgentId" UUID;
CREATE INDEX "Credit_tenantId_assignedAgentId_status_idx" ON "Credit"("tenantId", "assignedAgentId", "status");
ALTER TABLE "Credit"
ADD CONSTRAINT "Credit_tenantId_assignedAgentId_fkey"
FOREIGN KEY ("tenantId", "assignedAgentId")
REFERENCES "User"("tenantId", "id")
ON DELETE RESTRICT ON UPDATE CASCADE;
