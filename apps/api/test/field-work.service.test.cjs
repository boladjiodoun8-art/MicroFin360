const test = require('node:test');
const assert = require('node:assert/strict');
const { ForbiddenException, BadRequestException, ConflictException } = require('@nestjs/common');
const { Prisma } = require('@microfin360/database');
const { FieldWorkService } = require('../dist/field-work/field-work.service');

const agent = { sub: 'agent-1', tenantId: 'tenant-1', role: 'CREDIT_AGENT', branchId: 'branch-1', branchIds: ['branch-1'] };
const decimal = value => new Prisma.Decimal(value);

test('refuse une collecte depuis un rôle non autorisé avant tout accès aux données', async () => {
  let queried = false;
  const service = new FieldWorkService({ fieldCollection: { findFirst: async () => { queried = true; } } });
  await assert.rejects(() => service.collect({ ...agent, role: 'CASHIER' }, {
    creditId: 'credit-1', amount: '100', idempotencyKey: '00000000-0000-4000-8000-000000000001',
  }), ForbiddenException);
  assert.equal(queried, false);
});

test('refuse un montant nul', async () => {
  const service = new FieldWorkService({ fieldCollection: { findFirst: async () => null } });
  await assert.rejects(() => service.collect(agent, {
    creditId: 'credit-1', amount: '0', idempotencyKey: '00000000-0000-4000-8000-000000000002',
  }), BadRequestException);
});

test('retourne la collecte existante pour une répétition idempotente identique', async () => {
  const previous = { id: 'collection-1', agentId: agent.sub, creditId: 'credit-1', amount: decimal('2500'), receiptNumber: 'COL-TEST' };
  const service = new FieldWorkService({ fieldCollection: { findFirst: async () => previous } });
  const result = await service.collect(agent, {
    creditId: 'credit-1', amount: '2500', idempotencyKey: '00000000-0000-4000-8000-000000000003',
  });
  assert.equal(result.duplicate, true);
  assert.equal(result.data.id, previous.id);
});

test('bloque la réutilisation d’une clé pour une autre collecte', async () => {
  const previous = { id: 'collection-1', agentId: 'another-agent', creditId: 'credit-1', amount: decimal('2500') };
  const service = new FieldWorkService({ fieldCollection: { findFirst: async () => previous } });
  await assert.rejects(() => service.collect(agent, {
    creditId: 'credit-1', amount: '2500', idempotencyKey: '00000000-0000-4000-8000-000000000004',
  }), ConflictException);
});

test('une remise avec écart est mise en litige sans comptabiliser de remboursement', async () => {
  const expected = decimal('5000');
  const current = {
    id: 'remittance-1', tenantId: 'tenant-1', branchId: 'branch-1', agentId: 'agent-1',
    expectedAmount: expected, status: 'SUBMITTED', cashierId: null, receivedAmount: null,
    collections: [{ id: 'collection-1', creditId: 'credit-1', amount: decimal('5000'), receiptNumber: 'COL-1' }],
  };
  let paymentWrites = 0;
  let persistedStatus = null;
  const tx = {
    fieldRemittance: {
      findFirst: async () => current,
      update: async ({ data }) => { persistedStatus = data.status; return { ...current, ...data }; },
    },
    cashSession: { findFirst: async () => ({ id: 'cash-1' }) },
    auditLog: { create: async () => ({}) },
    eventOutbox: { create: async () => ({}) },
    payment: { create: async () => { paymentWrites++; } },
  };
  const prisma = {
    fieldRemittance: { findFirst: async () => current },
    $transaction: async callback => callback(tx),
  };
  const service = new FieldWorkService(prisma);
  const cashier = { ...agent, sub: 'cashier-1', role: 'CASHIER' };
  const result = await service.receiveRemittance(cashier, 'remittance-1', '4800');
  assert.equal(result.data.remittance.status, 'DISPUTED');
  assert.equal(result.data.postedPayments, 0);
  assert.equal(persistedStatus, 'DISPUTED');
  assert.equal(paymentWrites, 0);
});

test('une remise hors du périmètre de l’agence est refusée avant transaction', async () => {
  let transactionStarted = false;
  const current = {
    id: 'remittance-2', tenantId: 'tenant-1', branchId: 'branch-other',
    expectedAmount: decimal('1000'), status: 'SUBMITTED', collections: [],
  };
  const service = new FieldWorkService({
    fieldRemittance: { findFirst: async () => current },
    $transaction: async () => { transactionStarted = true; },
  });
  const cashier = { ...agent, sub: 'cashier-1', role: 'CASHIER' };
  await assert.rejects(() => service.receiveRemittance(cashier, 'remittance-2', '1000'), ForbiddenException);
  assert.equal(transactionStarted, false);
});
