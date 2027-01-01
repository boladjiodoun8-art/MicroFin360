const test = require('node:test');
const assert = require('node:assert/strict');
const { ForbiddenException, BadRequestException, ConflictException, NotFoundException } = require('@nestjs/common');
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


test('une remise exacte comptabilise le remboursement une seule fois avec ventilation frais-intérêts-capital', async () => {
  const credit = {
    id: 'credit-1', tenantId: 'tenant-1', status: 'ACTIVE',
    outstandingBalance: decimal('100'), feesAmount: decimal('10'),
    interestAmount: decimal('20'), principalAmount: decimal('70'),
  };
  const remittance = {
    id: 'remittance-3', tenantId: 'tenant-1', branchId: 'branch-1',
    expectedAmount: decimal('50'), status: 'SUBMITTED',
    collections: [{ id: 'collection-3', creditId: 'credit-1', amount: decimal('50'), receiptNumber: 'COL-3' }],
  };
  const allocations = [];
  const payments = [];
  const creditUpdates = [];
  const remittanceUpdates = [];
  const tx = {
    fieldRemittance: {
      findFirst: async () => remittance,
      update: async ({ data }) => { remittanceUpdates.push(data); return { ...remittance, ...data }; },
    },
    cashSession: { findFirst: async () => ({ id: 'cash-3' }) },
    credit: {
      findFirst: async () => credit,
      update: async ({ data }) => { creditUpdates.push(data); return { ...credit, ...data }; },
    },
    paymentAllocation: {
      aggregate: async () => ({ _sum: { feesAmount: null, interestAmount: null, principalAmount: null } }),
      create: async ({ data }) => { allocations.push(data); return data; },
    },
    payment: { create: async ({ data }) => { const p = { id: 'payment-3', ...data }; payments.push(p); return p; } },
    cashMovement: { create: async () => ({}) },
    fieldCollection: { update: async () => ({}) },
    auditLog: { create: async () => ({}) },
    eventOutbox: { create: async () => ({}) },
  };
  const service = new FieldWorkService({
    fieldRemittance: { findFirst: async () => remittance },
    $transaction: async callback => callback(tx),
  });
  const cashier = { ...agent, sub: 'cashier-3', role: 'CASHIER' };
  const result = await service.receiveRemittance(cashier, 'remittance-3', '50');

  assert.equal(result.data.remittance.status, 'ACCEPTED');
  assert.equal(result.data.postedPayments, 1);
  assert.equal(payments.length, 1);
  assert.equal(allocations.length, 1);
  assert.equal(allocations[0].feesAmount.toString(), '10');
  assert.equal(allocations[0].interestAmount.toString(), '20');
  assert.equal(allocations[0].principalAmount.toString(), '20');
  assert.equal(creditUpdates[0].outstandingBalance.toString(), '50');
  assert.equal(remittanceUpdates[0].status, 'ACCEPTED');
});

test('refuse une correction sans motif avant toute écriture', async () => {
  let transactionStarted = false;
  const service = new FieldWorkService({
    $transaction: async () => { transactionStarted = true; },
  });
  const manager = { ...agent, sub: 'manager-1', role: 'BRANCH_MANAGER' };
  await assert.rejects(
    () => service.correctCollection(manager, 'collection-4', '900', '   '),
    BadRequestException,
  );
  assert.equal(transactionStarted, false);
});

test('conserve l’historique et le motif lors de la correction d’une collecte non remise', async () => {
  const original = {
    id: 'collection-5', tenantId: 'tenant-1', branchId: 'branch-1',
    status: 'COLLECTED', amount: decimal('1000'), receiptNumber: 'COL-5',
    remittanceId: null, remittance: null,
  };
  const corrections = [];
  const updates = [];
  const tx = {
    fieldCollection: {
      findFirst: async () => original,
      update: async ({ data }) => { updates.push(data); return { ...original, ...data }; },
    },
    fieldCollectionCorrection: {
      create: async ({ data }) => { corrections.push(data); return data; },
    },
    auditLog: { create: async () => ({}) },
    eventOutbox: { create: async () => ({}) },
  };
  const service = new FieldWorkService({
    $transaction: async callback => callback(tx),
  });
  const manager = { ...agent, sub: 'manager-1', role: 'BRANCH_MANAGER' };
  const result = await service.correctCollection(
    manager, 'collection-5', '1200', 'Erreur de saisie constatée',
  );

  assert.equal(result.data.previousAmount, '1000');
  assert.equal(result.data.correctedAmount, '1200');
  assert.equal(corrections.length, 1);
  assert.equal(corrections[0].previousAmount.toString(), '1000');
  assert.equal(corrections[0].correctedAmount.toString(), '1200');
  assert.equal(corrections[0].reason, 'Erreur de saisie constatée');
  assert.equal(corrections[0].correctedById, 'manager-1');
  assert.equal(updates[0].amount.toString(), '1200');
});



test('refuse une remise si un crédit lié n’est plus valide avant comptabilisation', async () => {
  const remittance = {
    id: 'remittance-stale', tenantId: 'tenant-1', branchId: 'branch-1',
    expectedAmount: decimal('80'), status: 'SUBMITTED',
    collections: [
      { id: 'collection-stale-1', creditId: 'credit-changed', amount: decimal('50'), receiptNumber: 'COL-CHANGED' },
      { id: 'collection-stale-2', creditId: 'credit-valid', amount: decimal('30'), receiptNumber: 'COL-VALID' },
    ],
  };
  let paymentWrites = 0;
  let remittanceAccepted = false;
  const tx = {
    fieldRemittance: {
      findFirst: async () => remittance,
      update: async ({ data }) => {
        if (data.status === 'ACCEPTED') remittanceAccepted = true;
        return { ...remittance, ...data };
      },
    },
    cashSession: { findFirst: async () => ({ id: 'cash-stale' }) },
    credit: { findFirst: async () => null },
    paymentAllocation: { aggregate: async () => ({ _sum: { feesAmount: null, interestAmount: null, principalAmount: null } }), create: async () => ({}) },
    payment: { create: async () => { paymentWrites++; return { id: 'payment-stale' }; } },
    cashMovement: { create: async () => ({}) },
    fieldCollection: { update: async () => ({}) },
    auditLog: { create: async () => ({}) },
    eventOutbox: { create: async () => ({}) },
  };
  const service = new FieldWorkService({
    fieldRemittance: { findFirst: async () => remittance },
    $transaction: async callback => callback(tx),
  });
  const cashier = { ...agent, sub: 'cashier-stale', role: 'CASHIER' };

  await assert.rejects(
    () => service.receiveRemittance(cashier, 'remittance-stale', '80'),
    ConflictException,
  );
  assert.equal(remittanceAccepted, false);
  assert.equal(paymentWrites, 0);
});

test('une remise déjà acceptée rejouée par le même caissier ne crée aucun doublon', async () => {
  const accepted = {
    id: 'remittance-replay', tenantId: 'tenant-1', branchId: 'branch-1',
    status: 'ACCEPTED', cashierId: 'cashier-replay',
    expectedAmount: decimal('75'), receivedAmount: decimal('75'),
    collections: [
      { id: 'collection-replay-1', amount: decimal('50') },
      { id: 'collection-replay-2', amount: decimal('25') },
    ],
  };
  let transactionStarted = false;
  let paymentWrites = 0;
  let cashMovementWrites = 0;
  const tx = {
    fieldRemittance: { findFirst: async () => accepted },
    cashSession: { findFirst: async () => { throw new Error('Une remise déjà acceptée ne doit pas rouvrir la caisse.'); } },
    payment: { create: async () => { paymentWrites++; } },
    cashMovement: { create: async () => { cashMovementWrites++; } },
  };
  const service = new FieldWorkService({
    fieldRemittance: { findFirst: async () => accepted },
    $transaction: async callback => { transactionStarted = true; return callback(tx); },
  });
  const cashier = { ...agent, sub: 'cashier-replay', role: 'CASHIER' };

  const result = await service.receiveRemittance(cashier, 'remittance-replay', '75');

  assert.equal(transactionStarted, false);
  assert.equal(result.duplicate, true);
  assert.equal(result.data.postedPayments, 2);
  assert.equal(paymentWrites, 0);
  assert.equal(cashMovementWrites, 0);
});


test('une collecte ne peut pas accéder à un crédit d’une autre institution', async () => {
  let creditQuery;
  const service = new FieldWorkService({
    fieldCollection: { findFirst: async () => null },
    $transaction: async callback => callback({
      credit: { findFirst: async ({ where }) => { creditQuery = where; return null; } },
    }),
  });

  await assert.rejects(() => service.collect(agent, {
    creditId: 'credit-foreign', amount: '100',
    idempotencyKey: '00000000-0000-4000-8000-000000000010',
  }), NotFoundException);

  assert.equal(creditQuery.tenantId, agent.tenantId);
  assert.equal(creditQuery.id, 'credit-foreign');
});

test('un chargé de crédit ne peut pas collecter sur le portefeuille d’un autre agent', async () => {
  let collectionWrites = 0;
  const service = new FieldWorkService({
    fieldCollection: { findFirst: async () => null },
    $transaction: async callback => callback({
      credit: {
        findFirst: async () => ({
          id: 'credit-other-agent', tenantId: agent.tenantId, branchId: 'branch-1',
          assignedAgentId: 'agent-2', outstandingBalance: decimal('500'),
          status: 'ACTIVE', client: {},
        }),
      },
      fieldCollection: {
        aggregate: async () => ({ _sum: { amount: null } }),
        create: async () => { collectionWrites++; },
      },
    }),
  });

  await assert.rejects(() => service.collect(agent, {
    creditId: 'credit-other-agent', amount: '100',
    idempotencyKey: '00000000-0000-4000-8000-000000000011',
  }), ForbiddenException);

  assert.equal(collectionWrites, 0);
});
