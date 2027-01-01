import { BadRequestException, ConflictException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { Prisma } from '@microfin360/database';
import { randomUUID } from 'crypto';
import { PrismaService } from '../prisma/prisma.service';
import { AuthenticatedUser } from '../auth/auth.types';

const MANAGERS = ['ADMIN', 'DIRECTOR', 'BRANCH_MANAGER'];
const decimal = (v: string | number) => new Prisma.Decimal(v);

@Injectable()
export class FieldWorkService {
  constructor(private readonly prisma: PrismaService) {}
  private branchIds(user: AuthenticatedUser): string[] {
    return [...new Set([...(user.branchIds ?? []), ...(user.branchId ? [user.branchId] : [])])];
  }
  private canAccessBranch(user: AuthenticatedUser, branchId: string): boolean {
    return ['ADMIN', 'DIRECTOR'].includes(user.role) || this.branchIds(user).includes(branchId);
  }

  async today(user: AuthenticatedUser): Promise<any> {
    const now = new Date();
    const start = new Date(now); start.setHours(0, 0, 0, 0);
    const end = new Date(start); end.setDate(end.getDate() + 1);
    const where: any = { tenantId: user.tenantId, collectedAt: { gte: start, lt: end } };
    if (user.role === 'CREDIT_AGENT') where.agentId = user.sub;
    else if (!['ADMIN', 'DIRECTOR'].includes(user.role)) where.branchId = { in: this.branchIds(user) };
    const [collections, pendingRemittances, visits] = await Promise.all([
      this.prisma.fieldCollection.findMany({ where, include: { credit: { include: { client: true } }, agent: { select: { id: true, firstName: true, lastName: true } }, branch: true, corrections: { include: { correctedBy: { select: { firstName: true, lastName: true } } }, orderBy: { createdAt: 'desc' } } }, orderBy: { collectedAt: 'desc' } }),
      this.prisma.fieldRemittance.findMany({ where: { tenantId: user.tenantId, status: { in: ['SUBMITTED', 'DISPUTED'] }, ...(user.role === 'CREDIT_AGENT' ? { agentId: user.sub } : (!['ADMIN', 'DIRECTOR'].includes(user.role) ? { branchId: { in: this.branchIds(user) } } : {}) ) }, include: { agent: { select: { firstName: true, lastName: true } }, branch: true, collections: { include: { credit: { include: { client: true } }, corrections: { include: { correctedBy: { select: { firstName: true, lastName: true } } }, orderBy: { createdAt: 'desc' } } } } }, orderBy: { submittedAt: 'desc' } }),
      user.role === 'CASHIER' ? Promise.resolve([]) : this.prisma.installment.findMany({ where: { tenantId: user.tenantId, status: { in: ['PENDING', 'PARTIALLY_PAID', 'OVERDUE'] }, dueDate: { lte: end }, credit: { is: { tenantId: user.tenantId, status: { in: ['DISBURSED', 'ACTIVE', 'OVERDUE'] }, ...(user.role === 'CREDIT_AGENT' ? { assignedAgentId: user.sub } : (!['ADMIN', 'DIRECTOR'].includes(user.role) ? { branchId: { in: this.branchIds(user) } } : {})) } } }, include: { credit: { include: { client: true, branch: true } } }, orderBy: { dueDate: 'asc' }, take: 100 }),
    ]);
    const total = collections.reduce((sum, item) => sum.plus(item.amount), new Prisma.Decimal(0));
    return { success: true, data: { collections, pendingRemittances, visits, totalCollected: total.toString(), collectionCount: collections.length } };
  }

  async collect(user: AuthenticatedUser, dto: { creditId: string; amount: string; idempotencyKey: string }): Promise<any> {
    if (!['CREDIT_AGENT', 'BRANCH_MANAGER', 'ADMIN', 'DIRECTOR'].includes(user.role)) throw new ForbiddenException('Votre rôle ne permet pas d’enregistrer une collecte terrain.');
    const amount = decimal(dto.amount);
    if (!dto.idempotencyKey) throw new BadRequestException('Clé de sécurité de l’opération manquante.');
    const previousOperation = await this.prisma.fieldCollection.findFirst({ where: { tenantId: user.tenantId, idempotencyKey: dto.idempotencyKey }, include: { credit: { include: { client: true } }, branch: true } });
    if (previousOperation) {
      if (previousOperation.agentId !== user.sub || previousOperation.creditId !== dto.creditId || !previousOperation.amount.equals(amount)) throw new ConflictException('Cette clé d’opération est déjà utilisée pour une autre collecte.');
      return { success: true, data: previousOperation, duplicate: true };
    }
    if (amount.lessThanOrEqualTo(0)) throw new BadRequestException('Le montant doit être supérieur à zéro.');
    try {
      const result = await this.prisma.$transaction(async tx => {
        const credit = await tx.credit.findFirst({ where: { id: dto.creditId, tenantId: user.tenantId, status: { in: ['DISBURSED', 'ACTIVE', 'OVERDUE'] } }, include: { client: true } });
        if (!credit || !credit.branchId) throw new NotFoundException('Crédit actif rattaché à une agence introuvable.');
        if (!this.canAccessBranch(user, credit.branchId)) throw new ForbiddenException('Ce crédit ne relève pas de votre agence.');
        if (user.role === 'CREDIT_AGENT' && credit.assignedAgentId !== user.sub) throw new ForbiddenException('Ce dossier ne vous a pas été affecté.');
        const pending = await tx.fieldCollection.aggregate({ where: { tenantId: user.tenantId, creditId: credit.id, status: 'COLLECTED' }, _sum: { amount: true } });
        const available = credit.outstandingBalance.minus(pending._sum.amount ?? 0);
        if (available.lessThan(amount)) throw new ConflictException('Le montant dépasse le solde disponible après prise en compte des collectes terrain déjà enregistrées.');
        const id = randomUUID();
        const receiptNumber = `COL-${new Date().toISOString().slice(0,10).replace(/-/g,'')}-${id.slice(0,8).toUpperCase()}`;
        const collection = await tx.fieldCollection.create({ data: { id, tenantId: user.tenantId, branchId: credit.branchId, agentId: user.sub, creditId: credit.id, amount, receiptNumber, idempotencyKey: dto.idempotencyKey }, include: { credit: { include: { client: true } }, branch: true } });
        await tx.auditLog.create({ data: { tenantId: user.tenantId, userId: user.sub, action: 'CREATE', entityType: 'FieldCollection', entityId: collection.id, metadata: { amount: amount.toString(), creditId: credit.id, receiptNumber } } });
        await tx.eventOutbox.create({ data: { tenantId: user.tenantId, eventType: 'field.collection.recorded', aggregateId: collection.id, payload: { collectionId: collection.id, creditId: credit.id, branchId: credit.branchId, amount: amount.toString() } } });
        return collection;
      }, { isolationLevel: 'Serializable' } as any);
      return { success: true, data: result };
    } catch (error: any) {
      if (error?.code === 'P2002') {
        const duplicate = await this.prisma.fieldCollection.findFirst({ where: { tenantId: user.tenantId, idempotencyKey: dto.idempotencyKey }, include: { credit: { include: { client: true } }, branch: true } });
        if (duplicate && duplicate.agentId === user.sub && duplicate.creditId === dto.creditId && duplicate.amount.equals(amount)) return { success: true, data: duplicate, duplicate: true };
        throw new ConflictException('Cette clé d’opération a déjà été utilisée. Vérifiez l’historique avant de réessayer.');
      }
      if (error?.code === 'P2034') throw new ConflictException('Une autre opération a modifié ce crédit. Actualisez puis réessayez.');
      throw error;
    }
  }

  async submitRemittance(user: AuthenticatedUser, branchId: string): Promise<any> {
    if (!['CREDIT_AGENT', 'BRANCH_MANAGER'].includes(user.role)) throw new ForbiddenException('Seuls les agents et responsables d’agence peuvent soumettre une remise terrain.');
    if (!this.canAccessBranch(user, branchId)) throw new ForbiddenException('Cette agence ne vous est pas affectée.');
    const result = await this.prisma.$transaction(async tx => {
      const previous = await tx.fieldRemittance.findFirst({ where: { tenantId: user.tenantId, branchId, agentId: user.sub, status: { in: ['SUBMITTED', 'DISPUTED'] } } });
      if (previous) throw new ConflictException('Une remise précédente doit être traitée avant d’en créer une nouvelle.');
      const collections = await tx.fieldCollection.findMany({ where: { tenantId: user.tenantId, branchId, agentId: user.sub, status: 'COLLECTED', remittanceId: null }, orderBy: { collectedAt: 'asc' } });
      if (!collections.length) throw new ConflictException('Aucune collecte non remise à déposer.');
      const total = collections.reduce((sum, item) => sum.plus(item.amount), new Prisma.Decimal(0));
      const remittance = await tx.fieldRemittance.create({ data: { tenantId: user.tenantId, branchId, agentId: user.sub, expectedAmount: total } });
      await tx.fieldCollection.updateMany({ where: { tenantId: user.tenantId, id: { in: collections.map(c => c.id) }, remittanceId: null }, data: { remittanceId: remittance.id } });
      await tx.auditLog.create({ data: { tenantId: user.tenantId, userId: user.sub, action: 'CREATE', entityType: 'FieldRemittance', entityId: remittance.id, metadata: { branchId, expectedAmount: total.toString(), collectionCount: collections.length } } });
      await tx.eventOutbox.create({ data: { tenantId: user.tenantId, eventType: 'field.remittance.submitted', aggregateId: remittance.id, payload: { remittanceId: remittance.id, branchId, expectedAmount: total.toString(), collectionCount: collections.length } } });
      return remittance;
    }, { isolationLevel: 'Serializable' } as any);
    return { success: true, data: result };
  }

  async correctCollection(user: AuthenticatedUser, id: string, amountValue: string, reasonValue: string): Promise<any> {
    if (!['ADMIN', 'DIRECTOR', 'BRANCH_MANAGER'].includes(user.role)) throw new ForbiddenException('Seul un responsable autorisé peut corriger une collecte.');
    const amount = decimal(amountValue);
    const reason = (reasonValue || '').trim();
    if (amount.lessThanOrEqualTo(0)) throw new BadRequestException('Le montant corrigé doit être supérieur à zéro.');
    if (reason.length < 8 || reason.length > 500) throw new BadRequestException('Le motif doit contenir entre 8 et 500 caractères.');
    const result = await this.prisma.$transaction(async tx => {
      const collection = await tx.fieldCollection.findFirst({ where: { id, tenantId: user.tenantId }, include: { remittance: true } });
      if (!collection) throw new NotFoundException('Reçu de collecte introuvable.');
      if (!this.canAccessBranch(user, collection.branchId)) throw new ForbiddenException('Cette collecte ne relève pas de votre agence.');
      if (collection.status !== 'COLLECTED' || collection.remittance?.status === 'ACCEPTED' || collection.remittance?.status === 'SUBMITTED') throw new ConflictException('Une collecte remise ou en cours de vérification ne peut pas être corrigée.');
      const previous = collection.amount;
      if (previous.equals(amount)) throw new BadRequestException('Le nouveau montant est identique au montant initial.');
      await tx.fieldCollectionCorrection.create({ data: { tenantId: user.tenantId, collectionId: collection.id, correctedById: user.sub, previousAmount: previous, correctedAmount: amount, reason } });
      await tx.fieldCollection.update({ where: { id: collection.id }, data: { amount } });
      if (collection.remittanceId) {
        const sums = await tx.fieldCollection.aggregate({ where: { tenantId: user.tenantId, remittanceId: collection.remittanceId }, _sum: { amount: true } });
        await tx.fieldRemittance.update({ where: { id: collection.remittanceId }, data: { expectedAmount: sums._sum.amount ?? amount, receivedAmount: null, difference: null, status: 'SUBMITTED', cashierId: null, receivedAt: null } });
      }
      await tx.auditLog.create({ data: { tenantId: user.tenantId, userId: user.sub, action: 'UPDATE', entityType: 'FieldCollection', entityId: collection.id, metadata: { previousAmount: previous.toString(), correctedAmount: amount.toString(), reason, remittanceId: collection.remittanceId } } });
      await tx.eventOutbox.create({ data: { tenantId: user.tenantId, eventType: 'field.collection.corrected', aggregateId: collection.id, payload: { collectionId: collection.id, previousAmount: previous.toString(), correctedAmount: amount.toString(), reason } } });
      return { id: collection.id, receiptNumber: collection.receiptNumber, previousAmount: previous.toString(), correctedAmount: amount.toString(), reason };
    }, { isolationLevel: 'Serializable' } as any);
    return { success: true, data: result };
  }

  async receiveRemittance(user: AuthenticatedUser, id: string, receivedValue: string): Promise<any> {
    if (!['CASHIER', 'ADMIN', 'DIRECTOR'].includes(user.role)) throw new ForbiddenException('Votre rôle ne permet pas de réceptionner une remise.');
    const received = decimal(receivedValue);
    if (received.lessThan(0)) throw new BadRequestException('Le montant reçu ne peut pas être négatif.');
    const current = await this.prisma.fieldRemittance.findFirst({
      where: { id, tenantId: user.tenantId },
      include: { collections: { include: { credit: true } } },
    });
    if (!current) throw new NotFoundException('Bordereau de remise introuvable.');
    if (!this.canAccessBranch(user, current.branchId)) throw new ForbiddenException('Cette remise ne relève pas de votre agence.');
    if (current.status !== 'SUBMITTED') {
      if (['ACCEPTED', 'DISPUTED'].includes(current.status) && current.cashierId === user.sub && current.receivedAmount?.equals(received)) {
        return { success: true, data: { remittance: current, postedPayments: current.status === 'ACCEPTED' ? current.collections.length : 0 }, duplicate: true };
      }
      throw new ConflictException('Cette remise a déjà été traitée ou modifiée. Actualisez son statut avant toute nouvelle action.');
    }
    try {
      const result = await this.prisma.$transaction(async tx => {
        const remittance = await tx.fieldRemittance.findFirst({ where: { id, tenantId: user.tenantId }, include: { collections: { include: { credit: true } } } });
        if (!remittance) throw new NotFoundException('Bordereau de remise introuvable.');
        if (!this.canAccessBranch(user, remittance.branchId)) throw new ForbiddenException('Cette remise ne relève pas de votre agence.');
        if (remittance.status !== 'SUBMITTED') {
          if (['ACCEPTED', 'DISPUTED'].includes(remittance.status) && remittance.cashierId === user.sub && remittance.receivedAmount?.equals(received)) {
            return { remittance, postedPayments: remittance.status === 'ACCEPTED' ? remittance.collections.length : 0, duplicate: true };
          }
          throw new ConflictException('Cette remise vient d’être traitée ou modifiée. Actualisez son statut avant toute nouvelle action.');
        }
        const session = await tx.cashSession.findFirst({ where: { tenantId: user.tenantId, branchId: remittance.branchId, cashierId: user.sub, status: 'OPEN' } });
        if (!session) throw new ConflictException('Ouvrez d’abord votre caisse dans cette agence pour réceptionner les espèces.');
        const difference = received.minus(remittance.expectedAmount);
        if (!difference.isZero()) {
          const updated = await tx.fieldRemittance.update({ where: { id: remittance.id }, data: { cashierId: user.sub, receivedAmount: received, difference, status: 'DISPUTED', receivedAt: new Date() } });
          await tx.auditLog.create({ data: { tenantId: user.tenantId, userId: user.sub, action: 'UPDATE', entityType: 'FieldRemittance', entityId: remittance.id, metadata: { expected: remittance.expectedAmount.toString(), received: received.toString(), difference: difference.toString(), status: 'DISPUTED' } } });
          await tx.eventOutbox.create({ data: { tenantId: user.tenantId, eventType: 'field.remittance.disputed', aggregateId: remittance.id, payload: { remittanceId: remittance.id, expected: remittance.expectedAmount.toString(), received: received.toString(), difference: difference.toString() } } });
          return { remittance: updated, postedPayments: 0 };
        }
        for (const collection of remittance.collections) {
          const credit = await tx.credit.findFirst({ where: { id: collection.creditId, tenantId: user.tenantId, status: { in: ['DISBURSED', 'ACTIVE', 'OVERDUE'] } } });
          if (!credit || credit.outstandingBalance.lessThan(collection.amount)) throw new ConflictException(`Le crédit lié au reçu ${collection.receiptNumber} a changé. La remise ne peut pas être validée.`);
          const sums = await tx.paymentAllocation.aggregate({ where: { tenantId: user.tenantId, payment: { creditId: credit.id, status: 'CONFIRMED' } }, _sum: { feesAmount: true, interestAmount: true, principalAmount: true } });
          let remaining = collection.amount;
          const zero = new Prisma.Decimal(0);
          const feeRemaining = Prisma.Decimal.max(zero, credit.feesAmount.minus(sums._sum.feesAmount ?? zero));
          const interestRemaining = Prisma.Decimal.max(zero, credit.interestAmount.minus(sums._sum.interestAmount ?? zero));
          const principalRemaining = Prisma.Decimal.max(zero, credit.principalAmount.minus(sums._sum.principalAmount ?? zero));
          const fee = Prisma.Decimal.min(remaining, feeRemaining); remaining = remaining.minus(fee);
          const interest = Prisma.Decimal.min(remaining, interestRemaining); remaining = remaining.minus(interest);
          if (remaining.greaterThan(principalRemaining)) throw new ConflictException('La ventilation financière du crédit nécessite une vérification avant validation.');
          const payment = await tx.payment.create({ data: { tenantId: user.tenantId, creditId: credit.id, amount: collection.amount, method: 'CASH', status: 'CONFIRMED', idempotencyKey: `field-collection:${collection.id}`, reference: collection.receiptNumber, cashSessionId: session.id } });
          await tx.paymentAllocation.create({ data: { tenantId: user.tenantId, paymentId: payment.id, feesAmount: fee, interestAmount: interest, principalAmount: remaining } });
          const balance = credit.outstandingBalance.minus(collection.amount);
          await tx.credit.update({ where: { id: credit.id }, data: { outstandingBalance: balance, ...(balance.isZero() ? { status: 'COMPLETED' } : {}) } });
          await tx.cashMovement.create({ data: { tenantId: user.tenantId, cashSessionId: session.id, direction: 'INFLOW', category: 'CREDIT_REPAYMENT', amount: collection.amount, description: `Remise terrain reçue · ${collection.receiptNumber}`, reference: collection.receiptNumber, relatedEntityId: payment.id, createdById: user.sub } });
          await tx.fieldCollection.update({ where: { id: collection.id }, data: { status: 'REMITTED' } });
          await tx.auditLog.create({ data: { tenantId: user.tenantId, userId: user.sub, action: 'PAYMENT', entityType: 'FieldCollection', entityId: collection.id, metadata: { paymentId: payment.id, amount: collection.amount.toString(), remittanceId: remittance.id, cashierId: user.sub } } });
        }
        const updated = await tx.fieldRemittance.update({ where: { id: remittance.id }, data: { cashierId: user.sub, receivedAmount: received, difference: new Prisma.Decimal(0), status: 'ACCEPTED', receivedAt: new Date() } });
        await tx.auditLog.create({ data: { tenantId: user.tenantId, userId: user.sub, action: 'UPDATE', entityType: 'FieldRemittance', entityId: remittance.id, metadata: { expected: remittance.expectedAmount.toString(), received: received.toString(), difference: '0', status: 'ACCEPTED', collectionCount: remittance.collections.length } } });
        await tx.eventOutbox.create({ data: { tenantId: user.tenantId, eventType: 'field.remittance.accepted', aggregateId: remittance.id, payload: { remittanceId: remittance.id, amount: received.toString(), collectionCount: remittance.collections.length } } });
        return { remittance: updated, postedPayments: remittance.collections.length };
      }, { isolationLevel: 'Serializable' } as any);
      return { success: true, data: result, ...('duplicate' in result && result.duplicate ? { duplicate: true } : {}) };
    } catch (error: any) {
      if (error?.code === 'P2034') {
        const duplicate = await this.prisma.fieldRemittance.findFirst({
          where: { id, tenantId: user.tenantId },
          include: { collections: true },
        });
        if (duplicate && ['ACCEPTED', 'DISPUTED'].includes(duplicate.status) && duplicate.cashierId === user.sub && duplicate.receivedAmount?.equals(received)) {
          return { success: true, data: { remittance: duplicate, postedPayments: duplicate.status === 'ACCEPTED' ? duplicate.collections.length : 0 }, duplicate: true };
        }
        throw new ConflictException('Opération simultanée détectée. Actualisez puis vérifiez le statut de la remise avant de réessayer.');
      }
      throw error;
    }
  }
}
