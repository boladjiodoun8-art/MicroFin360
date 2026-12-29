CREATE TYPE "FieldRemittanceStatus" AS ENUM ('SUBMITTED', 'ACCEPTED', 'DISPUTED');
CREATE TYPE "FieldCollectionStatus" AS ENUM ('COLLECTED', 'REMITTED');

CREATE TABLE "FieldRemittance" (
  "id" UUID NOT NULL,
  "tenantId" UUID NOT NULL,
  "branchId" UUID NOT NULL,
  "agentId" UUID NOT NULL,
  "cashierId" UUID,
  "expectedAmount" DECIMAL(18,2) NOT NULL,
  "receivedAmount" DECIMAL(18,2),
  "difference" DECIMAL(18,2),
  "status" "FieldRemittanceStatus" NOT NULL DEFAULT 'SUBMITTED',
  "submittedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "receivedAt" TIMESTAMP(3),
  CONSTRAINT "FieldRemittance_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "FieldCollection" (
  "id" UUID NOT NULL,
  "tenantId" UUID NOT NULL,
  "branchId" UUID NOT NULL,
  "agentId" UUID NOT NULL,
  "creditId" UUID NOT NULL,
  "amount" DECIMAL(18,2) NOT NULL,
  "receiptNumber" TEXT NOT NULL,
  "status" "FieldCollectionStatus" NOT NULL DEFAULT 'COLLECTED',
  "collectedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "remittanceId" UUID,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "FieldCollection_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "FieldCollectionCorrection" (
  "id" UUID NOT NULL,
  "tenantId" UUID NOT NULL,
  "collectionId" UUID NOT NULL,
  "correctedById" UUID NOT NULL,
  "previousAmount" DECIMAL(18,2) NOT NULL,
  "correctedAmount" DECIMAL(18,2) NOT NULL,
  "reason" TEXT NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "FieldCollectionCorrection_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "FieldCollectionCorrection_tenantId_id_key" ON "FieldCollectionCorrection"("tenantId", "id");
CREATE INDEX "FieldCollectionCorrection_tenantId_collectionId_createdAt_idx" ON "FieldCollectionCorrection"("tenantId", "collectionId", "createdAt");

CREATE UNIQUE INDEX "FieldCollection_receiptNumber_key" ON "FieldCollection"("receiptNumber");
CREATE UNIQUE INDEX "FieldRemittance_tenantId_id_key" ON "FieldRemittance"("tenantId", "id");
CREATE UNIQUE INDEX "FieldCollection_tenantId_id_key" ON "FieldCollection"("tenantId", "id");
CREATE INDEX "FieldRemittance_tenantId_branchId_status_submittedAt_idx" ON "FieldRemittance"("tenantId", "branchId", "status", "submittedAt");
CREATE INDEX "FieldRemittance_tenantId_agentId_submittedAt_idx" ON "FieldRemittance"("tenantId", "agentId", "submittedAt");
CREATE INDEX "FieldCollection_tenantId_agentId_collectedAt_idx" ON "FieldCollection"("tenantId", "agentId", "collectedAt");
CREATE INDEX "FieldCollection_tenantId_branchId_status_idx" ON "FieldCollection"("tenantId", "branchId", "status");
CREATE INDEX "FieldCollection_tenantId_creditId_status_idx" ON "FieldCollection"("tenantId", "creditId", "status");

ALTER TABLE "FieldRemittance" ADD CONSTRAINT "FieldRemittance_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "Tenant"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "FieldRemittance" ADD CONSTRAINT "FieldRemittance_tenantId_branchId_fkey" FOREIGN KEY ("tenantId", "branchId") REFERENCES "Branch"("tenantId", "id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "FieldRemittance" ADD CONSTRAINT "FieldRemittance_tenantId_agentId_fkey" FOREIGN KEY ("tenantId", "agentId") REFERENCES "User"("tenantId", "id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "FieldRemittance" ADD CONSTRAINT "FieldRemittance_tenantId_cashierId_fkey" FOREIGN KEY ("tenantId", "cashierId") REFERENCES "User"("tenantId", "id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "FieldCollection" ADD CONSTRAINT "FieldCollection_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "Tenant"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "FieldCollection" ADD CONSTRAINT "FieldCollection_tenantId_branchId_fkey" FOREIGN KEY ("tenantId", "branchId") REFERENCES "Branch"("tenantId", "id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "FieldCollection" ADD CONSTRAINT "FieldCollection_tenantId_agentId_fkey" FOREIGN KEY ("tenantId", "agentId") REFERENCES "User"("tenantId", "id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "FieldCollection" ADD CONSTRAINT "FieldCollection_tenantId_creditId_fkey" FOREIGN KEY ("tenantId", "creditId") REFERENCES "Credit"("tenantId", "id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "FieldCollection" ADD CONSTRAINT "FieldCollection_tenantId_remittanceId_fkey" FOREIGN KEY ("tenantId", "remittanceId") REFERENCES "FieldRemittance"("tenantId", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "FieldCollectionCorrection" ADD CONSTRAINT "FieldCollectionCorrection_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "Tenant"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "FieldCollectionCorrection" ADD CONSTRAINT "FieldCollectionCorrection_tenantId_collectionId_fkey" FOREIGN KEY ("tenantId", "collectionId") REFERENCES "FieldCollection"("tenantId", "id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "FieldCollectionCorrection" ADD CONSTRAINT "FieldCollectionCorrection_tenantId_correctedById_fkey" FOREIGN KEY ("tenantId", "correctedById") REFERENCES "User"("tenantId", "id") ON DELETE RESTRICT ON UPDATE CASCADE;
