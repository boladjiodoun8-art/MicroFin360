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
ALTER TABLE "FieldCollectionCorrection" ADD CONSTRAINT "FieldCollectionCorrection_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "Tenant"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "FieldCollectionCorrection" ADD CONSTRAINT "FieldCollectionCorrection_tenantId_collectionId_fkey" FOREIGN KEY ("tenantId", "collectionId") REFERENCES "FieldCollection"("tenantId", "id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "FieldCollectionCorrection" ADD CONSTRAINT "FieldCollectionCorrection_tenantId_correctedById_fkey" FOREIGN KEY ("tenantId", "correctedById") REFERENCES "User"("tenantId", "id") ON DELETE RESTRICT ON UPDATE CASCADE;
