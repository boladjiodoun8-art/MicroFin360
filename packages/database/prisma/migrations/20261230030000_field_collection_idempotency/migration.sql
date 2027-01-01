ALTER TABLE "FieldCollection" ADD COLUMN "idempotencyKey" UUID;
UPDATE "FieldCollection" SET "idempotencyKey" = gen_random_uuid() WHERE "idempotencyKey" IS NULL;
ALTER TABLE "FieldCollection" ALTER COLUMN "idempotencyKey" SET NOT NULL;
CREATE UNIQUE INDEX "FieldCollection_tenantId_idempotencyKey_key" ON "FieldCollection"("tenantId", "idempotencyKey");
