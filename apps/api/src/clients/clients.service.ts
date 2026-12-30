import { BadRequestException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { randomUUID } from 'crypto';
import { PrismaService } from '../prisma/prisma.service';
import { CreateClientDto } from './dto/create-client.dto';
import { AuthenticatedUser } from '../auth/auth.types';

@Injectable()
export class ClientsService {
  constructor(private readonly prisma: PrismaService) {}

  private isTenantManager(user: AuthenticatedUser): boolean {
    return user.role === 'ADMIN' || user.role === 'DIRECTOR';
  }

  private assignedBranchIds(user: AuthenticatedUser): string[] {
    return [...new Set([...(user.branchIds ?? []), ...(user.branchId ? [user.branchId] : [])])];
  }

  async create(user: AuthenticatedUser, input: CreateClientDto): Promise<any> {
    const manager = this.isTenantManager(user);
    const allowed = this.assignedBranchIds(user);
    const branchId = manager ? (input.branchId ?? null) : (input.branchId ?? user.branchId ?? allowed[0] ?? null);
    if (!manager && (!branchId || !allowed.includes(branchId))) {
      throw new ForbiddenException('Vous ne pouvez créer un client que dans une agence qui vous est affectée.');
    }
    if (branchId) {
      const branch = await this.prisma.branch.findFirst({ where: { id: branchId, tenantId: user.tenantId, isActive: true }, select: { id: true } });
      if (!branch) throw new NotFoundException('Agence introuvable dans cette institution.');
    }
    let assignedAgentId: string | null = user.role === 'CREDIT_AGENT' ? user.sub : (input.assignedAgentId ?? null);
    if (input.assignedAgentId && user.role === 'CREDIT_AGENT' && input.assignedAgentId !== user.sub) throw new ForbiddenException('Un chargé de crédit ne peut affecter un client qu’à son propre portefeuille.');
    if (assignedAgentId) {
      if (!branchId) throw new BadRequestException('Le client doit être rattaché à une agence avant son affectation.');
      const agent = await this.prisma.user.findFirst({ where: { id: assignedAgentId, tenantId: user.tenantId, role: 'CREDIT_AGENT', status: 'ACTIVE', OR: [{ branchId }, { branchAssignments: { some: { branchId } } }] }, select: { id: true } });
      if (!agent) throw new BadRequestException('Le chargé de crédit doit être actif et affecté à cette agence.');
      assignedAgentId = agent.id;
    }
    const clientNumber = 'CL-' + randomUUID().replace(/-/g, '').slice(0, 10).toUpperCase();
    const client = await this.prisma.$transaction(async tx => {
      const created = await tx.client.create({
        data: { tenantId: user.tenantId, branchId, createdById: user.sub, assignedAgentId, clientNumber, firstName: input.firstName.trim(),
          lastName: input.lastName.trim(), phone: input.phone?.trim(), email: input.email?.trim().toLowerCase(),
          address: input.address?.trim(), occupation: input.occupation?.trim() },
        include: { branch: true, assignedAgent: { select: { id: true, firstName: true, lastName: true } } },
      });
      await tx.auditLog.create({ data: { tenantId: user.tenantId, userId: user.sub, action: 'CREATE', entityType: 'Client', entityId: created.id,
        metadata: { clientNumber, branchId, assignedAgentId } } });
      return created;
    });
    return { success: true, data: client };
  }

  async list(user: AuthenticatedUser, page: number, limit: number, search?: string): Promise<any> {
    const manager = this.isTenantManager(user);
    const allowed = this.assignedBranchIds(user);
    if (!manager && !allowed.length) return { success: true, data: [], meta: { page: Math.max(1, page), limit: Math.min(100, Math.max(1, limit)), total: 0, pages: 0 } };
    const branchScope = manager ? {} : { branchId: { in: allowed } };
    const safePage = Math.max(1, page);
    const safeLimit = Math.min(100, Math.max(1, limit));
    const term = search?.trim();
    const where = { tenantId: user.tenantId, ...branchScope, status: { not: 'ARCHIVED' as const },
      AND: [
        ...(user.role === 'CREDIT_AGENT' ? [{ OR: [{ assignedAgentId: user.sub }, { credits: { some: { assignedAgentId: user.sub } } }] }] : []),
        ...(term ? [{ OR: [{ firstName: { contains: term, mode: 'insensitive' as const } },
          { lastName: { contains: term, mode: 'insensitive' as const } },
          { phone: { contains: term } }, { clientNumber: { contains: term, mode: 'insensitive' as const } }] }] : []),
      ] };
    const [items, total] = await this.prisma.$transaction([
      this.prisma.client.findMany({ where, include: { branch: true, assignedAgent: { select: { id: true, firstName: true, lastName: true } } }, orderBy: { createdAt: 'desc' }, skip: (safePage - 1) * safeLimit, take: safeLimit }),
      this.prisma.client.count({ where }),
    ]);
    return { success: true, data: items, meta: { page: safePage, limit: safeLimit, total, pages: Math.ceil(total / safeLimit) } };
  }

  async assignAgent(user: AuthenticatedUser, id: string, assignedAgentId: string | null): Promise<any> {
    if (!['ADMIN', 'DIRECTOR', 'BRANCH_MANAGER'].includes(user.role)) throw new ForbiddenException('Seul un responsable peut affecter un client à un chargé de crédit.');
    const allowed = this.assignedBranchIds(user);
    const manager = this.isTenantManager(user);
    const client = await this.prisma.client.findFirst({ where: { id, tenantId: user.tenantId, ...(manager ? {} : { branchId: { in: allowed } }) }, select: { id: true, branchId: true, assignedAgentId: true } });
    if (!client) throw new NotFoundException('Client introuvable dans votre périmètre.');
    if (assignedAgentId) {
      if (!client.branchId) throw new BadRequestException('Le client doit être rattaché à une agence avant son affectation.');
      const agent = await this.prisma.user.findFirst({ where: { id: assignedAgentId, tenantId: user.tenantId, role: 'CREDIT_AGENT', status: 'ACTIVE', OR: [{ branchId: client.branchId }, { branchAssignments: { some: { branchId: client.branchId } } }] }, select: { id: true } });
      if (!agent) throw new BadRequestException('Le chargé de crédit doit être actif et affecté à cette agence.');
    }
    return this.prisma.$transaction(async tx => {
      const updated = await tx.client.update({ where: { id: client.id }, data: { assignedAgentId }, include: { branch: true, assignedAgent: { select: { id: true, firstName: true, lastName: true } } } });
      await tx.auditLog.create({ data: { tenantId: user.tenantId, userId: user.sub, action: 'UPDATE', entityType: 'Client', entityId: id, metadata: { assignmentChanged: true, previousAssignedAgentId: client.assignedAgentId, assignedAgentId } } });
      return { success: true, data: updated };
    });
  }
  async getOne(user: AuthenticatedUser, id: string): Promise<any> {
    const manager = this.isTenantManager(user);
    const allowed = this.assignedBranchIds(user);
    if (!manager && !allowed.length) throw new NotFoundException('Client introuvable.');
    const branchScope = manager ? {} : { branchId: { in: allowed } };
    const client = await this.prisma.client.findFirst({
      where: { id, tenantId: user.tenantId, ...branchScope, status: { not: 'ARCHIVED' },
        ...(user.role === 'CREDIT_AGENT' ? { AND: [{ OR: [{ assignedAgentId: user.sub }, { credits: { some: { assignedAgentId: user.sub } } }] }] } : {}) },
      include: { branch: true, assignedAgent: { select: { id: true, firstName: true, lastName: true } } },
    });
    if (!client) throw new NotFoundException('Client introuvable.');
    return { success: true, data: client };
  }
}
