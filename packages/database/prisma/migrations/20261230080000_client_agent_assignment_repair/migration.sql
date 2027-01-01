-- Repair the client-agent assignment columns.
-- The earlier credit assignment migration was already recorded on some
-- environments before these Client additions were included in its SQL.
ALTER TABLE "Client" ADD COLUMN IF NOT EXISTS "createdById" UUID;
ALTER TABLE "Client" ADD COLUMN IF NOT EXISTS "assignedAgentId" UUID;

CREATE INDEX IF NOT EXISTS "Client_tenantId_assignedAgentId_status_idx"
  ON "Client"("tenantId", "assignedAgentId", "status");
CREATE INDEX IF NOT EXISTS "Client_tenantId_createdById_idx"
  ON "Client"("tenantId", "createdById");

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'Client_tenantId_createdById_fkey'
      AND conrelid = '"Client"'::regclass
  ) THEN
    ALTER TABLE "Client"
      ADD CONSTRAINT "Client_tenantId_createdById_fkey"
      FOREIGN KEY ("tenantId", "createdById")
      REFERENCES "User"("tenantId", "id")
      ON DELETE RESTRICT ON UPDATE CASCADE;
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'Client_tenantId_assignedAgentId_fkey'
      AND conrelid = '"Client"'::regclass
  ) THEN
    ALTER TABLE "Client"
      ADD CONSTRAINT "Client_tenantId_assignedAgentId_fkey"
      FOREIGN KEY ("tenantId", "assignedAgentId")
      REFERENCES "User"("tenantId", "id")
      ON DELETE RESTRICT ON UPDATE CASCADE;
  END IF;
END $$;
