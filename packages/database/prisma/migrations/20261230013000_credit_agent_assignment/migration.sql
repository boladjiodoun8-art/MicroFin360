ALTER TABLE "Credit" ADD COLUMN "assignedAgentId" UUID;
UPDATE "Credit" AS credit
SET "assignedAgentId" = credit."createdById"
FROM "User" AS agent
WHERE agent."id" = credit."createdById"
  AND agent."tenantId" = credit."tenantId"
  AND agent."role" = 'CREDIT_AGENT'
  AND agent."status" = 'ACTIVE';

CREATE INDEX "Credit_tenantId_assignedAgentId_status_idx" ON "Credit"("tenantId", "assignedAgentId", "status");
ALTER TABLE "Credit"
ADD CONSTRAINT "Credit_tenantId_assignedAgentId_fkey"
FOREIGN KEY ("tenantId", "assignedAgentId")
REFERENCES "User"("tenantId", "id")
ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "Client" ADD COLUMN "createdById" UUID;
ALTER TABLE "Client" ADD COLUMN "assignedAgentId" UUID;
CREATE INDEX "Client_tenantId_assignedAgentId_status_idx" ON "Client"("tenantId", "assignedAgentId", "status");
CREATE INDEX "Client_tenantId_createdById_idx" ON "Client"("tenantId", "createdById");
ALTER TABLE "Client"
ADD CONSTRAINT "Client_tenantId_createdById_fkey"
FOREIGN KEY ("tenantId", "createdById")
REFERENCES "User"("tenantId", "id")
ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "Client"
ADD CONSTRAINT "Client_tenantId_assignedAgentId_fkey"
FOREIGN KEY ("tenantId", "assignedAgentId")
REFERENCES "User"("tenantId", "id")
ON DELETE RESTRICT ON UPDATE CASCADE;
