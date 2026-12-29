import { ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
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
    const clientNumber = `CL-${randomUUID().replace(/-/g, '').slice(0, 10).toUpperCase()}`;
    const client = await this.prisma.client.create({
      data: { tenantId: user.tenantId, branchId, clientNumber, firstName: input.firstName.trim(),
        lastName: input.lastName.trim(), phone: input.phone?.trim(), email: input.email?.trim().toLowerCase(),
        address: input.address?.trim(), occupation: input.occupation?.trim() },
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
    const where = { tenantId: user.tenantId, ...branchScope, status: { not: 'ARCHIVED' as const }, ...(term ? {
      OR: [{ firstName: { contains: term, mode: 'insensitive' as const } },
        { lastName: { contains: term, mode: 'insensitive' as const } },
        { phone: { contains: term } }, { clientNumber: { contains: term, mode: 'insensitive' as const } }],
    } : {}) };
    const [items, total] = await this.prisma.$transaction([
      this.prisma.client.findMany({ where, orderBy: { createdAt: 'desc' }, skip: (safePage - 1) * safeLimit, take: safeLimit }),
      this.prisma.client.count({ where }),
    ]);
    return { success: true, data: items, meta: { page: safePage, limit: safeLimit, total, pages: Math.ceil(total / safeLimit) } };
  }

  async getOne(user: AuthenticatedUser, id: string): Promise<any> {
    const manager = this.isTenantManager(user);
    const allowed = this.assignedBranchIds(user);
    if (!manager && !allowed.length) throw new NotFoundException('Client introuvable.');
    const branchScope = manager ? {} : { branchId: { in: allowed } };
    const client = await this.prisma.client.findFirst({
      where: { id, tenantId: user.tenantId, ...branchScope, status: { not: 'ARCHIVED' } },
      include: { branch: true },
    });
    if (!client) throw new NotFoundException('Client introuvable.');
    return { success: true, data: client };
  }
}
