const test = require('node:test');
const assert = require('node:assert/strict');
const { ForbiddenException, BadRequestException, ConflictException } = require('@nestjs/common');
const { Prisma } = require('@microfin360/database');
const { PaymentsService } = require('../dist/payments/payments.service');

const user = {
  sub: 'cashier-1',
  tenantId: 'tenant-1',
  role: 'CASHIER',
  branchId: 'branch-1',
  branchIds: ['branch-1'],
};
const decimal = value => new Prisma.Decimal(value);
const credit = () => ({
  id: 'credit-1',
  tenantId: 'tenant-1',
  branchId: 'branch-1',
  creditNumber: 'CR-001',
  status: 'ACTIVE',
  outstandingBalance: decimal('100'),
  feesAmount: decimal('10'),
  interestAmount: decimal('20'),
  principalAmount: decimal('70'),
});

function makePaymentPrisma(overrides = {}) {
  const writes = { payments: [], allocations: [], creditUpdates: [], cashMovements: [], audits: [] };
  const tx = {
    payment: {
      findFirst: async () => null,
      create: async ({ data }) => {
        const value = { id: 'payment-1', ...data };
        writes.payments.push(value);
        return value;
      },
    },
    credit: {
      findFirst: async () => credit(),
      updateMany: async ({ data }) => {
        writes.creditUpdates.push(data);
        return { count: 1 };
      },
    },
    paymentAllocation: {
      aggregate: async () => ({
        _sum: { feesAmount: null, interestAmount: null, principalAmount: null },
      }),
      create: async ({ data }) => {
        const value = { id: 'allocation-1', ...data };
        writes.allocations.push(value);
        return value;
      },
    },
    cashSession: { findFirst: async () => null },
    cashMovement: {
      create: async ({ data }) => {
        writes.cashMovements.push(data);
        return data;
      },
    },
    auditLog: {
      create: async ({ data }) => {
        writes.audits.push(data);
        return data;
      },
    },
  };
  Object.assign(tx, overrides.tx || {});
  const prisma = {
    $transaction: async callback => callback(tx),
    payment: { findFirst: async () => null },
  };
  Object.assign(prisma, overrides.prisma || {});
  return { prisma, writes };
}

test('refuse un remboursement depuis un rôle non autorisé avant toute transaction', async () => {
  let transactionStarted = false;
  const service = new PaymentsService({
    $transaction: async () => { transactionStarted = true; },
  });
  await assert.rejects(
    () => service.recordPayment({ ...user, role: 'CREDIT_AGENT' }, 'credit-1',
      { amount: '50', method: 'MOBILE_MONEY' }, 'payment-key-000001'),
    ForbiddenException,
  );
  assert.equal(transactionStarted, false);
});

test('répartit un remboursement partiel dans l’ordre frais, intérêts puis capital', async () => {
  const { prisma, writes } = makePaymentPrisma();
  const service = new PaymentsService(prisma);
  const result = await service.recordPayment(user, 'credit-1',
    { amount: '50', method: 'MOBILE_MONEY', reference: 'MM-001' },
    'payment-key-000002');

  assert.equal(result.success, true);
  assert.equal(writes.payments.length, 1);
  assert.equal(writes.allocations.length, 1);
  assert.equal(writes.allocations[0].feesAmount.toString(), '10');
  assert.equal(writes.allocations[0].interestAmount.toString(), '20');
  assert.equal(writes.allocations[0].principalAmount.toString(), '20');
  assert.equal(writes.creditUpdates[0].outstandingBalance.toString(), '50');
  assert.equal(result.data.creditBalanceAfter.toString(), '50');
  assert.equal(writes.audits.length, 1);
});

test('refuse un remboursement supérieur au solde sans créer de paiement', async () => {
  const { prisma, writes } = makePaymentPrisma();
  const service = new PaymentsService(prisma);
  await assert.rejects(
    () => service.recordPayment(user, 'credit-1',
      { amount: '100.01', method: 'MOBILE_MONEY' }, 'payment-key-000003'),
    BadRequestException,
  );
  assert.equal(writes.payments.length, 0);
  assert.equal(writes.allocations.length, 0);
  assert.equal(writes.creditUpdates.length, 0);
});

test('retourne le paiement existant lors d’une répétition idempotente identique', async () => {
  const previous = {
    id: 'payment-existing',
    creditId: 'credit-1',
    amount: decimal('25'),
    method: 'MOBILE_MONEY',
    reference: 'MM-REPLAY',
    allocation: { feesAmount: decimal('5'), interestAmount: decimal('10'), principalAmount: decimal('10') },
  };
  let creditRead = false;
  const service = new PaymentsService({
    $transaction: async callback => callback({
      payment: { findFirst: async () => previous },
      credit: { findFirst: async () => { creditRead = true; return credit(); } },
    }),
  });
  const result = await service.recordPayment(user, 'credit-1',
    { amount: '25', method: 'MOBILE_MONEY', reference: 'MM-REPLAY' },
    'payment-key-000004');

  assert.equal(result.success, true);
  assert.equal(result.data.id, previous.id);
  assert.equal(creditRead, false);
});


test('refuse une répétition concurrente dont la référence diffère malgré la même clé', async () => {
  const previous = {
    id: 'payment-existing',
    creditId: 'credit-1',
    amount: decimal('25'),
    method: 'MOBILE_MONEY',
    reference: 'MM-ORIGINAL',
    allocation: null,
  };
  const duplicateError = new Error('Unique constraint');
  duplicateError.code = 'P2002';
  const service = new PaymentsService({
    $transaction: async () => { throw duplicateError; },
    payment: { findFirst: async () => previous },
  });

  await assert.rejects(
    () => service.recordPayment(user, 'credit-1',
      { amount: '25', method: 'MOBILE_MONEY', reference: 'MM-DIFFERENT' },
      'payment-key-000005'),
    ConflictException,
  );
});
