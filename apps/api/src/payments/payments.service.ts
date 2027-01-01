import { BadRequestException, ConflictException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { Prisma } from '@microfin360/database';
import { PrismaService } from '../prisma/prisma.service';
import { AuthenticatedUser } from '../auth/auth.types';
import { RecordPaymentDto } from './dto/record-payment.dto';
import { OpenCashSessionDto } from './dto/open-cash-session.dto';
import { CloseCashSessionDto } from './dto/close-cash-session.dto';
import { CashMovementDto } from './dto/cash-movement.dto';

const MANAGERS = ['ADMIN', 'DIRECTOR'];
const CASH_ROLES = ['ADMIN', 'DIRECTOR', 'CASHIER'];
const decimal = (value: string | number) => new Prisma.Decimal(value);

@Injectable()
export class PaymentsService {
  constructor(private readonly prisma: PrismaService) {}
  private branches(user: AuthenticatedUser): string[] {
    return [...new Set([...(user.branchIds ?? []), ...(user.branchId ? [user.branchId] : [])])];
  }
  private async balance(tx: any, sessionId: string, tenantId: string): Promise<Prisma.Decimal> {
    const session = await tx.cashSession.findFirst({ where: { id: sessionId, tenantId }, select: { openingBalance: true } });
    if (!session) throw new NotFoundException('Session de caisse introuvable.');
    const [inflows, outflows] = await Promise.all([
      tx.cashMovement.aggregate({ where: { tenantId, cashSessionId: sessionId, direction: 'INFLOW' }, _sum: { amount: true } }),
      tx.cashMovement.aggregate({ where: { tenantId, cashSessionId: sessionId, direction: 'OUTFLOW' }, _sum: { amount: true } }),
    ]);
    return session.openingBalance.plus(inflows._sum.amount ?? 0).minus(outflows._sum.amount ?? 0);
  }
  async openSession(user: AuthenticatedUser, dto: OpenCashSessionDto): Promise<any> {
    if (!CASH_ROLES.includes(user.role)) throw new ForbiddenException('Vous n’êtes pas autorisé à ouvrir une caisse.');
    if (!MANAGERS.includes(user.role) && !this.branches(user).includes(dto.branchId)) throw new ForbiddenException('Cette agence ne vous est pas affectée.');
    const branch = await this.prisma.branch.findFirst({ where: { id: dto.branchId, tenantId: user.tenantId, isActive: true } });
    if (!branch) throw new NotFoundException('Agence active introuvable.');
    try {
      const session = await this.prisma.$transaction(async tx => {
        const created = await tx.cashSession.create({ data: { tenantId: user.tenantId, branchId: branch.id, cashierId: user.sub, openingBalance: dto.openingBalance }, include: { branch: true } });
        await tx.auditLog.create({ data: { tenantId: user.tenantId, userId: user.sub, action: 'CREATE', entityType: 'CashSession', entityId: created.id, metadata: { branchId: branch.id, openingBalance: dto.openingBalance } } });
        return created;
      });
      return { success: true, data: { ...session, currentBalance: session.openingBalance } };
    } catch (error: any) {
      if (error?.code === 'P2002') throw new ConflictException('Une session de caisse est déjà ouverte pour cette agence et ce caissier.');
      throw error;
    }
  }
  async currentSession(user: AuthenticatedUser): Promise<any> {
    const session = await this.prisma.cashSession.findFirst({ where: { tenantId: user.tenantId, cashierId: user.sub, status: 'OPEN' }, include: { branch: true, movements: { orderBy: { createdAt: 'desc' }, take: 50 } } });
    if (!session) return { success: true, data: null };
    return { success: true, data: { ...session, currentBalance: await this.balance(this.prisma, session.id, user.tenantId) } };
  }
  async addMovement(user: AuthenticatedUser, dto: CashMovementDto): Promise<any> {
    if (!CASH_ROLES.includes(user.role)) throw new ForbiddenException('Vous n’êtes pas autorisé à effectuer un mouvement de caisse.');
    if (decimal(dto.amount).lessThanOrEqualTo(0)) throw new BadRequestException('Le montant doit être supérieur à zéro.');
    if ((dto.direction === 'INFLOW' && dto.category !== 'DEPOSIT') || (dto.direction === 'OUTFLOW' && dto.category !== 'WITHDRAWAL')) throw new BadRequestException('La catégorie doit correspondre au sens du mouvement.');
    const session = await this.prisma.cashSession.findFirst({ where: { tenantId: user.tenantId, cashierId: user.sub, status: 'OPEN' } });
    if (!session) throw new ConflictException('Ouvrez une session de caisse avant d’enregistrer un mouvement.');
    const movement = await this.prisma.$transaction(async tx => {
      const current = await this.balance(tx, session.id, user.tenantId);
      if (dto.direction === 'OUTFLOW' && current.lessThan(dto.amount)) throw new ConflictException('Solde de caisse insuffisant pour ce décaissement.');
      const created = await tx.cashMovement.create({ data: { tenantId: user.tenantId, cashSessionId: session.id, direction: dto.direction as any, category: dto.category as any, amount: dto.amount, description: dto.description.trim(), reference: dto.reference?.trim() || null, createdById: user.sub } });
      await tx.auditLog.create({ data: { tenantId: user.tenantId, userId: user.sub, action: 'UPDATE', entityType: 'CashMovement', entityId: created.id, metadata: { direction: dto.direction, category: dto.category, amount: dto.amount, cashSessionId: session.id } } });
      return created;
    }, { isolationLevel: 'Serializable' } as any);
    return { success: true, data: { ...movement, currentBalance: await this.balance(this.prisma, session.id, user.tenantId) } };
  }
  async closeSession(user: AuthenticatedUser, id: string, dto: CloseCashSessionDto): Promise<any> {
    const session = await this.prisma.cashSession.findFirst({ where: { id, tenantId: user.tenantId, cashierId: user.sub, status: 'OPEN' } });
    if (!session) throw new NotFoundException('Session ouverte introuvable pour votre compte.');
    const closed = await this.prisma.$transaction(async tx => {
      const expected = await this.balance(tx, id, user.tenantId);
      const counted = decimal(dto.countedBalance);
      const result = await tx.cashSession.updateMany({ where: { id, tenantId: user.tenantId, cashierId: user.sub, status: 'OPEN' }, data: { status: 'CLOSED', closedAt: new Date(), closingExpected: expected, closingCounted: counted, closingDifference: expected.minus(counted) } });
      if (result.count !== 1) throw new ConflictException('Cette session a déjà été clôturée.');
      const data = await tx.cashSession.findFirstOrThrow({ where: { id, tenantId: user.tenantId }, include: { branch: true } });
      await tx.auditLog.create({ data: { tenantId: user.tenantId, userId: user.sub, action: 'UPDATE', entityType: 'CashSession', entityId: id, metadata: { expected: expected.toString(), counted: counted.toString(), difference: expected.minus(counted).toString() } } });
      return data;
    }, { isolationLevel: 'Serializable' } as any);
    return { success: true, data: closed };
  }
  async disburse(user: AuthenticatedUser, creditId: string): Promise<any> {
    if (!MANAGERS.includes(user.role)) throw new ForbiddenException('Seul un responsable autorisé peut effectuer un décaissement.');
    try {
      const result = await this.prisma.$transaction(async tx => {
        const credit = await tx.credit.findFirst({ where: { id: creditId, tenantId: user.tenantId, status: 'APPROVED' } });
        if (!credit) throw new NotFoundException('Crédit approuvé introuvable ou déjà décaissé.');
        if (!credit.branchId) throw new ConflictException('Le crédit doit être rattaché à une agence avant son décaissement.');
        const session = await tx.cashSession.findFirst({ where: { tenantId: user.tenantId, branchId: credit.branchId, cashierId: user.sub, status: 'OPEN' } });
        if (!session) throw new ConflictException('Ouvrez une caisse dans l’agence du crédit avant le décaissement.');
        const amount = credit.principalAmount;
        const current = await this.balance(tx, session.id, user.tenantId);
        if (current.lessThan(amount)) throw new ConflictException('Solde de caisse insuffisant pour décaisser ce crédit.');
        const changed = await tx.credit.updateMany({
          where: { id: credit.id, tenantId: user.tenantId, status: 'APPROVED', disbursedAt: null },
          data: { status: 'DISBURSED', disbursedAt: new Date(), outstandingBalance: credit.totalDue },
        });
        if (changed.count !== 1) throw new ConflictException('Ce crédit vient d’être modifié. Actualisez le dossier.');
        const movement = await tx.cashMovement.create({ data: {
          tenantId: user.tenantId, cashSessionId: session.id, direction: 'OUTFLOW',
          category: 'CREDIT_DISBURSEMENT', amount,
          description: `Décaissement du crédit ${credit.creditNumber}`,
          reference: credit.creditNumber, relatedEntityId: credit.id, createdById: user.sub,
        } });
        await tx.auditLog.create({ data: {
          tenantId: user.tenantId, userId: user.sub, action: 'DISBURSE',
          entityType: 'Credit', entityId: credit.id,
          metadata: { creditNumber: credit.creditNumber, amount: amount.toString(), cashSessionId: session.id },
        } });
        const updated = await tx.credit.findFirstOrThrow({ where: { id: credit.id, tenantId: user.tenantId } });
        return { credit: updated, movement };
      }, { isolationLevel: 'Serializable' } as any);
      return { success: true, data: result };
    } catch (error: any) {
      if (error?.code === 'P2034') throw new ConflictException('Opération concurrente détectée. Réessayez.');
      throw error;
    }
  }

  async recordPayment(user: AuthenticatedUser, creditId: string, dto: RecordPaymentDto, idempotencyKey: string): Promise<any> {
    if (!CASH_ROLES.includes(user.role)) throw new ForbiddenException('Vous n’êtes pas autorisé à enregistrer un remboursement.');
    if (!idempotencyKey || idempotencyKey.length < 16 || idempotencyKey.length > 120) throw new BadRequestException('Une clé d’idempotence valide est obligatoire.');
    const amount = decimal(dto.amount);
    if (amount.lessThanOrEqualTo(0)) throw new BadRequestException('Le montant doit être supérieur à zéro.');
    try {
      const result = await this.prisma.$transaction(async tx => {
        const previous = await tx.payment.findFirst({ where: { tenantId: user.tenantId, idempotencyKey }, include: { allocation: true } });
        if (previous) {
          if (previous.creditId !== creditId || !previous.amount.equals(amount) || previous.method !== dto.method || (previous.reference ?? null) !== (dto.reference?.trim() || null)) throw new ConflictException('Cette clé d’idempotence a déjà été utilisée pour une opération différente.');
          return previous;
        }
        const credit = await tx.credit.findFirst({ where: { id: creditId, tenantId: user.tenantId, status: { in: ['DISBURSED', 'ACTIVE', 'OVERDUE'] }, ...(MANAGERS.includes(user.role) ? {} : { branchId: { in: this.branches(user) } }) } });
        if (!credit) throw new NotFoundException('Crédit décaissé introuvable dans votre périmètre.');
        let session: any = null;
        if (dto.method === 'CASH') {
          if (!credit.branchId) throw new ConflictException('Ce crédit n’est rattaché à aucune agence : le remboursement en espèces est bloqué.');
          session = await tx.cashSession.findFirst({ where: { tenantId: user.tenantId, cashierId: user.sub, branchId: credit.branchId, status: 'OPEN' } });
          if (!session) throw new ConflictException('Un remboursement en espèces exige une caisse ouverte dans l’agence du crédit.');
        }
        const sums = await tx.paymentAllocation.aggregate({ where: { tenantId: user.tenantId, payment: { creditId, status: 'CONFIRMED' } }, _sum: { feesAmount: true, interestAmount: true, principalAmount: true } });
        const zero = new Prisma.Decimal(0);
        const positive = (value: Prisma.Decimal) => value.greaterThan(zero) ? value : zero;
        const feesRemaining = positive(credit.feesAmount.minus(sums._sum.feesAmount ?? zero));
        const interestRemaining = positive(credit.interestAmount.minus(sums._sum.interestAmount ?? zero));
        const principalRemaining = positive(credit.principalAmount.minus(sums._sum.principalAmount ?? zero));
        if (credit.outstandingBalance.lessThan(amount) || credit.outstandingBalance.lessThanOrEqualTo(zero)) throw new BadRequestException('Le remboursement dépasse le solde restant dû.');
        let remaining = amount;
        const feesAllocation = remaining.lessThan(feesRemaining) ? remaining : feesRemaining;
        remaining = remaining.minus(feesAllocation);
        const interestAllocation = remaining.lessThan(interestRemaining) ? remaining : interestRemaining;
        remaining = remaining.minus(interestAllocation);
        if (remaining.greaterThan(principalRemaining)) throw new ConflictException('Les composantes financières du crédit ne correspondent pas au solde restant. Vérification nécessaire avant encaissement.');
        const principalAllocation = remaining;
        const payment = await tx.payment.create({ data: { tenantId: user.tenantId, creditId, amount, method: dto.method as any, reference: dto.reference?.trim() || null, idempotencyKey, cashSessionId: session?.id ?? null } });
        const allocation = await tx.paymentAllocation.create({ data: { tenantId: user.tenantId, paymentId: payment.id, feesAmount: feesAllocation, interestAmount: interestAllocation, principalAmount: principalAllocation } });
        const nextBalance = credit.outstandingBalance.minus(amount);
        const updated = await tx.credit.updateMany({ where: { id: credit.id, tenantId: user.tenantId, outstandingBalance: credit.outstandingBalance, status: credit.status }, data: { outstandingBalance: nextBalance, ...(nextBalance.isZero() ? { status: 'COMPLETED' } : {}) } });
        if (updated.count !== 1) throw new ConflictException('Le crédit a été modifié simultanément. Réessayez.');
        if (session) await tx.cashMovement.create({ data: { tenantId: user.tenantId, cashSessionId: session.id, direction: 'INFLOW', category: 'CREDIT_REPAYMENT', amount, description: `Remboursement du crédit ${credit.creditNumber}`, reference: dto.reference?.trim() || payment.id, relatedEntityId: payment.id, createdById: user.sub } });
        await tx.auditLog.create({ data: { tenantId: user.tenantId, userId: user.sub, action: 'PAYMENT', entityType: 'Credit', entityId: credit.id, metadata: { paymentId: payment.id, amount: amount.toString(), method: dto.method, allocation: { fees: feesAllocation.toString(), interest: interestAllocation.toString(), principal: principalAllocation.toString() }, balanceAfter: nextBalance.toString(), cashSessionId: session?.id ?? null } } });
        return { ...payment, allocation, creditBalanceAfter: nextBalance };
      }, { isolationLevel: 'Serializable' } as any);
      return { success: true, data: result };
    } catch (error: any) {
      if (error?.code === 'P2002') {
        const prior = await this.prisma.payment.findFirst({ where: { tenantId: user.tenantId, idempotencyKey }, include: { allocation: true } });
        if (prior && prior.creditId === creditId && prior.amount.equals(amount) && prior.method === dto.method && (prior.reference ?? null) === (dto.reference?.trim() || null)) return { success: true, data: prior };
        throw new ConflictException('Une opération utilise déjà cette clé d’idempotence.');
      }
      if (error?.code === 'P2034') throw new ConflictException('Opération concurrente détectée. Réessayez.');
      throw error;
    }
  }
}
