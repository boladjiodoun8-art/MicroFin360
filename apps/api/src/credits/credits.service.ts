import { BadRequestException, ConflictException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { randomUUID } from 'crypto';
import { PrismaService } from '../prisma/prisma.service';
import { AuthenticatedUser } from '../auth/auth.types';
import { CreateCreditDto } from './dto/create-credit.dto';

const MANAGERS = ['ADMIN', 'DIRECTOR'];

@Injectable()
export class CreditsService {
  constructor(private readonly prisma: PrismaService) {}

  private branchScope(user: AuthenticatedUser): Record<string, unknown> {
    if (MANAGERS.includes(user.role)) return {};
    const allowed = [...new Set([...(user.branchIds ?? []), ...(user.branchId ? [user.branchId] : [])])];
    return { branchId: { in: allowed.length ? allowed : ['__NO_BRANCH__'] } };
  }

  private creditScope(user: AuthenticatedUser): Record<string, unknown> {
    const branch = this.branchScope(user);
    return user.role === 'CREDIT_AGENT'
      ? { ...branch, OR: [{ assignedAgentId: user.sub }, { createdById: user.sub }] }
      : branch;
  }

  async create(user: AuthenticatedUser, dto: CreateCreditDto): Promise<any> {
    const tenantId = user.tenantId;
    const allowedBranchIds = [...new Set([...(user.branchIds ?? []), ...(user.branchId ? [user.branchId] : [])])];
    const requestedBranchId = dto.branchId ?? null;
    if (!MANAGERS.includes(user.role) && requestedBranchId && !allowedBranchIds.includes(requestedBranchId)) {
      throw new ForbiddenException('Vous ne pouvez pas créer un crédit dans une agence qui ne vous est pas affectée.');
    }
    if (!MANAGERS.includes(user.role) && !allowedBranchIds.length) {
      throw new ForbiddenException('Aucune agence n’est associée à votre compte.');
    }
    const branchId = MANAGERS.includes(user.role) ? requestedBranchId : (requestedBranchId ?? user.branchId ?? allowedBranchIds[0]);
    let assignedAgentId: string | null = user.role === 'CREDIT_AGENT' ? user.sub : null;
    if (dto.assignedAgentId) {
      if (!branchId) throw new BadRequestException('Le dossier doit être rattaché à une agence avant affectation.');
      if (!MANAGERS.includes(user.role)) throw new ForbiddenException('Seul un responsable institutionnel peut affecter un crédit à un autre chargé de crédit.');
      const agent = await this.prisma.user.findFirst({
        where: { id: dto.assignedAgentId, tenantId, role: 'CREDIT_AGENT', status: 'ACTIVE',
          OR: [{ branchId: branchId ?? undefined }, { branchAssignments: { some: { branchId: branchId ?? undefined } } }] },
        select: { id: true },
      });
      if (!agent || !branchId) throw new BadRequestException('Le chargé de crédit doit être actif et affecté à la même agence que le dossier.');
      assignedAgentId = agent.id;
    }
    const [client, product, branch] = await Promise.all([
      this.prisma.client.findFirst({ where: { id: dto.clientId, tenantId, status: 'ACTIVE', ...this.branchScope(user), ...(user.role === 'CREDIT_AGENT' ? { OR: [{ assignedAgentId: user.sub }, { createdById: user.sub }] } : {}) }, select: { id: true, branchId: true } }),
      this.prisma.creditProduct.findFirst({ where: { id: dto.creditProductId, tenantId, isActive: true } }),
      branchId ? this.prisma.branch.findFirst({ where: { id: branchId, tenantId, isActive: true }, select: { id: true } }) : Promise.resolve(null),
    ]);
    if (!client) throw new NotFoundException('Client actif introuvable dans votre périmètre.');
    if (!product) throw new NotFoundException('Produit de crédit actif introuvable.');
    if (branchId && !branch) throw new NotFoundException('Agence introuvable dans cette institution.');
    if (!MANAGERS.includes(user.role) && client.branchId && client.branchId !== branchId) {
      throw new ForbiddenException('Le crédit doit être rattaché à la même agence que le client.');
    }
    if (dto.principalAmount < Number(product.minAmount) || dto.principalAmount > Number(product.maxAmount)) {
      throw new BadRequestException('Le montant demandé ne respecte pas les limites du produit de crédit.');
    }
    const creditNumber = `CR-${randomUUID().replace(/-/g, '').slice(0, 12).toUpperCase()}`;
    const credit = await this.prisma.$transaction(async tx => {
      const created = await tx.credit.create({ data: {
        tenantId, branchId: branchId ?? client.branchId, clientId: client.id, creditProductId: product.id, createdById: user.sub, assignedAgentId,
        creditNumber, principalAmount: dto.principalAmount, interestAmount: 0, feesAmount: 0,
        totalDue: dto.principalAmount, outstandingBalance: dto.principalAmount,
      }, include: { client: true, creditProduct: true, branch: true, assignedAgent: { select: { id: true, firstName: true, lastName: true } } } });
      await tx.auditLog.create({ data: {
        tenantId, userId: user.sub, action: 'CREATE', entityType: 'Credit', entityId: created.id,
        metadata: { creditNumber, branchId: created.branchId, principalAmount: String(created.principalAmount), status: created.status },
      } });
      return created;
    });
    return { success: true, data: credit };
  }

  async list(user: AuthenticatedUser, page = 1, limit = 20, status?: string): Promise<any> {
    if (!MANAGERS.includes(user.role) && !(user.branchIds?.length || user.branchId)) return { success: true, data: [], meta: { page: Math.max(1, page), limit: Math.min(100, Math.max(1, limit)), total: 0, pages: 0 } };
    const safePage = Math.max(1, page);
    const safeLimit = Math.min(100, Math.max(1, limit));
    const where = { tenantId: user.tenantId, ...this.creditScope(user), ...(status ? { status: status as any } : {}) };
    const [data, total] = await this.prisma.$transaction([
      this.prisma.credit.findMany({ where, include: { client: true, creditProduct: true, branch: true, assignedAgent: { select: { id: true, firstName: true, lastName: true } } }, orderBy: { createdAt: 'desc' }, skip: (safePage - 1) * safeLimit, take: safeLimit }),
      this.prisma.credit.count({ where }),
    ]);
    return { success: true, data, meta: { page: safePage, limit: safeLimit, total, pages: Math.ceil(total / safeLimit) } };
  }

  async getOne(user: AuthenticatedUser, id: string): Promise<any> {
    if (!MANAGERS.includes(user.role) && !(user.branchIds?.length || user.branchId)) throw new NotFoundException('Dossier de crédit introuvable.');
    const credit = await this.prisma.credit.findFirst({ where: { id, tenantId: user.tenantId, ...this.creditScope(user) },
      include: { client: true, creditProduct: true, branch: true, assignedAgent: { select: { id: true, firstName: true, lastName: true } }, installments: { orderBy: { sequence: 'asc' } }, payments: { orderBy: { receivedAt: 'desc' } } } });
    if (!credit) throw new NotFoundException('Dossier de crédit introuvable.');
    return { success: true, data: credit };
  }

  async assignAgent(user: AuthenticatedUser, id: string, assignedAgentId: string | null): Promise<any> {
    if (!['ADMIN', 'DIRECTOR', 'BRANCH_MANAGER'].includes(user.role)) {
      throw new ForbiddenException('Seul un responsable peut affecter un dossier à un chargé de crédit.');
    }
    const credit = await this.prisma.credit.findFirst({
      where: { id, tenantId: user.tenantId, ...this.branchScope(user) },
      select: { id: true, branchId: true, assignedAgentId: true },
    });
    if (!credit) throw new NotFoundException('Dossier de crédit introuvable dans votre périmètre.');
    if (!credit.branchId) throw new BadRequestException('Le dossier doit être rattaché à une agence avant affectation.');
    if (assignedAgentId) {
      const agent = await this.prisma.user.findFirst({
        where: { id: assignedAgentId, tenantId: user.tenantId, role: 'CREDIT_AGENT', status: 'ACTIVE',
          OR: [{ branchId: credit.branchId }, { branchAssignments: { some: { branchId: credit.branchId } } }] },
        select: { id: true },
      });
      if (!agent) throw new BadRequestException('Le chargé de crédit doit être actif et affecté à cette agence.');
    }
    return this.prisma.$transaction(async tx => {
      const updated = await tx.credit.update({ where: { id: credit.id }, data: { assignedAgentId }, include: { client: true, creditProduct: true, branch: true } });
      await tx.auditLog.create({ data: { tenantId: user.tenantId, userId: user.sub, action: 'UPDATE', entityType: 'Credit', entityId: id,
        metadata: { assignmentChanged: true, previousAssignedAgentId: credit.assignedAgentId, assignedAgentId } } });
      return { success: true, data: updated };
    });
  }

  async transition(user: AuthenticatedUser, id: string, action: 'submit' | 'analyze' | 'approve' | 'refuse' | 'cancel', reason?: string): Promise<any> {
    const current = await this.prisma.credit.findFirst({ where: { id, tenantId: user.tenantId, ...this.creditScope(user) } });
    if (!current) throw new NotFoundException('Dossier de crédit introuvable.');
    let next: any;
    let auditAction: any = 'UPDATE';
    if (action === 'submit') {
      if (current.status !== 'DRAFT') throw new ConflictException('Seul un dossier brouillon peut être soumis.');
      next = { status: 'REQUESTED', requestedAt: new Date() };
    } else if (action === 'analyze') {
      if (!['REQUESTED', 'UNDER_ANALYSIS'].includes(current.status)) throw new ConflictException('Ce dossier ne peut pas être mis en analyse.');
      if (user.role !== 'CREDIT_AGENT' && !MANAGERS.includes(user.role)) throw new ForbiddenException('Droit de mise en analyse insuffisant.');
      next = { status: 'UNDER_ANALYSIS' };
    } else if (action === 'approve' || action === 'refuse') {
      if (current.status !== 'UNDER_ANALYSIS') throw new ConflictException('Le dossier doit être en analyse avant décision.');
      if (action === 'refuse' && !reason?.trim()) throw new BadRequestException('Un motif est obligatoire pour refuser un dossier.');
      if (!MANAGERS.includes(user.role)) throw new ForbiddenException('Seul un responsable autorisé peut décider sur ce dossier.');
      if (current.createdById && current.createdById === user.sub) throw new ForbiddenException('Séparation des tâches : le créateur ne peut pas approuver son propre dossier.');
      next = action === 'approve' ? { status: 'APPROVED', approvedAt: new Date() } : { status: 'REFUSED' };
      auditAction = action === 'approve' ? 'APPROVE' : 'REFUSE';
    } else {
      if (!['DRAFT', 'REQUESTED', 'UNDER_ANALYSIS', 'APPROVED'].includes(current.status)) throw new ConflictException('Ce dossier ne peut plus être annulé.');
      if (!MANAGERS.includes(user.role)) throw new ForbiddenException('Seul un responsable peut annuler ce dossier.');
      if (!reason?.trim()) throw new BadRequestException('Un motif est obligatoire pour annuler un dossier.');
      next = { status: 'CANCELLED' };
      auditAction = 'CANCEL';
    }
    const updated = await this.prisma.$transaction(async tx => {
      // Compare-and-set : une seule transition peut quitter le statut lu ci-dessus.
      const claimed = await tx.credit.updateMany({
        where: { id, tenantId: user.tenantId, status: current.status },
        data: next,
      });
      if (claimed.count !== 1) {
        throw new ConflictException('Ce dossier vient d’être modifié. Actualisez-le avant de réessayer.');
      }
      const result = await tx.credit.findFirstOrThrow({ where: { id, tenantId: user.tenantId } });
      await tx.auditLog.create({ data: { tenantId: user.tenantId, userId: user.sub, action: auditAction, entityType: 'Credit', entityId: id, metadata: { from: current.status, to: next.status, reason: reason?.trim() ?? null } } });
      return result;
    });
    return { success: true, data: updated };
  }
}
