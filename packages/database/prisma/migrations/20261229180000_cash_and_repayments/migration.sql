CREATE TYPE "CashSessionStatus" AS ENUM ('OPEN', 'CLOSED');
CREATE TYPE "CashMovementDirection" AS ENUM ('INFLOW', 'OUTFLOW');
CREATE TYPE "CashMovementCategory" AS ENUM ('DEPOSIT', 'WITHDRAWAL', 'CREDIT_REPAYMENT', 'CREDIT_DISBURSEMENT');

ALTER TABLE "Payment" ADD COLUMN "cashSessionId" UUID;
CREATE UNIQUE INDEX "Payment_tenantId_id_key" ON "Payment"("tenantId", "id");
CREATE INDEX "Payment_tenantId_cashSessionId_idx" ON "Payment"("tenantId", "cashSessionId");

CREATE TABLE "PaymentAllocation" (
  "id" UUID NOT NULL,
  "tenantId" UUID NOT NULL,
  "paymentId" UUID NOT NULL,
  "feesAmount" DECIMAL(18,2) NOT NULL DEFAULT 0,
  "interestAmount" DECIMAL(18,2) NOT NULL DEFAULT 0,
  "principalAmount" DECIMAL(18,2) NOT NULL DEFAULT 0,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "PaymentAllocation_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "PaymentAllocation_tenantId_paymentId_key" ON "PaymentAllocation"("tenantId", "paymentId");
CREATE UNIQUE INDEX "PaymentAllocation_paymentId_key" ON "PaymentAllocation"("paymentId");
CREATE INDEX "PaymentAllocation_tenantId_createdAt_idx" ON "PaymentAllocation"("tenantId", "createdAt");
ALTER TABLE "PaymentAllocation" ADD CONSTRAINT "PaymentAllocation_tenantId_paymentId_fkey"
  FOREIGN KEY ("tenantId", "paymentId") REFERENCES "Payment"("tenantId", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

CREATE TABLE "CashSession" (
  "id" UUID NOT NULL,
  "tenantId" UUID NOT NULL,
  "branchId" UUID NOT NULL,
  "cashierId" UUID NOT NULL,
  "status" "CashSessionStatus" NOT NULL DEFAULT 'OPEN',
  "openingBalance" DECIMAL(18,2) NOT NULL,
  "closingExpected" DECIMAL(18,2),
  "closingCounted" DECIMAL(18,2),
  "closingDifference" DECIMAL(18,2),
  "openedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "closedAt" TIMESTAMP(3),
  CONSTRAINT "CashSession_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "CashSession_tenantId_id_key" ON "CashSession"("tenantId", "id");
CREATE INDEX "CashSession_tenantId_branchId_status_idx" ON "CashSession"("tenantId", "branchId", "status");
CREATE INDEX "CashSession_tenantId_cashierId_status_idx" ON "CashSession"("tenantId", "cashierId", "status");
CREATE UNIQUE INDEX "CashSession_one_open_per_cashier_branch" ON "CashSession"("tenantId", "branchId", "cashierId") WHERE "status" = 'OPEN';
ALTER TABLE "CashSession" ADD CONSTRAINT "CashSession_tenantId_fkey"
  FOREIGN KEY ("tenantId") REFERENCES "Tenant"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "CashSession" ADD CONSTRAINT "CashSession_tenantId_branchId_fkey"
  FOREIGN KEY ("tenantId", "branchId") REFERENCES "Branch"("tenantId", "id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "CashSession" ADD CONSTRAINT "CashSession_tenantId_cashierId_fkey"
  FOREIGN KEY ("tenantId", "cashierId") REFERENCES "User"("tenantId", "id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "Payment" ADD CONSTRAINT "Payment_tenantId_cashSessionId_fkey"
  FOREIGN KEY ("tenantId", "cashSessionId") REFERENCES "CashSession"("tenantId", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

CREATE TABLE "CashMovement" (
  "id" UUID NOT NULL,
  "tenantId" UUID NOT NULL,
  "cashSessionId" UUID NOT NULL,
  "direction" "CashMovementDirection" NOT NULL,
  "category" "CashMovementCategory" NOT NULL,
  "amount" DECIMAL(18,2) NOT NULL,
  "description" TEXT NOT NULL,
  "reference" TEXT,
  "relatedEntityId" TEXT,
  "createdById" UUID NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "CashMovement_pkey" PRIMARY KEY ("id")
);
CREATE INDEX "CashMovement_tenantId_cashSessionId_createdAt_idx" ON "CashMovement"("tenantId", "cashSessionId", "createdAt");
ALTER TABLE "CashMovement" ADD CONSTRAINT "CashMovement_tenantId_fkey"
  FOREIGN KEY ("tenantId") REFERENCES "Tenant"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "CashMovement" ADD CONSTRAINT "CashMovement_tenantId_cashSessionId_fkey"
  FOREIGN KEY ("tenantId", "cashSessionId") REFERENCES "CashSession"("tenantId", "id") ON DELETE RESTRICT ON UPDATE CASCADE;
