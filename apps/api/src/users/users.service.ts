import { ConflictException, Injectable, NotFoundException, BadRequestException } from '@nestjs/common';
import * as bcrypt from 'bcryptjs';
import { createHash, randomBytes } from 'crypto';
import { PrismaService } from '../prisma/prisma.service';
import { CreateUserDto } from './dto/create-user.dto';
import { UpdateUserDto } from './dto/update-user.dto';

@Injectable()
export class UsersService {
  constructor(private readonly prisma: PrismaService) {}

  private async validateBranches(tenantId: string, branchIds: string[]): Promise<void> {
    const ids = [...new Set(branchIds)];
    if (ids.length !== branchIds.length) throw new BadRequestException('Une agence ne peut être affectée deux fois');
    if (!ids.length) return;
    const count = await this.prisma.branch.count({ where: { tenantId, id: { in: ids }, isActive: true } });
    if (count !== ids.length) throw new BadRequestException('Une ou plusieurs agences sont invalides, inactives ou n’appartiennent pas à votre institution');
  }

  async create(tenantId: string, actorId: string, dto: CreateUserDto): Promise<any> {
    if (dto.role === 'SUPER_ADMIN') throw new BadRequestException('Le rôle SUPER_ADMIN est réservé à l’administration de la plateforme');
    const branchIds = [...new Set([...(dto.branchIds ?? []), ...(dto.branchId ? [dto.branchId] : [])])];
    await this.validateBranches(tenantId, branchIds);
    const primaryBranchId = dto.branchId ?? branchIds[0] ?? null;
    const email = dto.email.trim().toLowerCase();
    const exists = await this.prisma.user.findUnique({ where: { email }, select: { id: true } });
    if (exists) throw new ConflictException('Cette adresse e-mail est déjà utilisée');

    const token = randomBytes(32).toString('base64url');
    const tokenHash = createHash('sha256').update(token).digest('hex');
    const expiresAt = new Date(Date.now() + 48 * 60 * 60 * 1000);
    const passwordHash = await bcrypt.hash(randomBytes(48).toString('hex'), 12);

    const user = await this.prisma.$transaction(async (tx) => {
      const created = await tx.user.create({
        data: { tenantId, branchId: primaryBranchId, email, passwordHash,
          firstName: dto.firstName.trim(), lastName: dto.lastName.trim(),
          role: dto.role as any, status: 'INVITED' },
        select: { id: true, tenantId: true, branchId: true, email: true, firstName: true,
          lastName: true, role: true, status: true, createdAt: true },
      });
      if (branchIds.length) await tx.userBranchAssignment.createMany({
        data: branchIds.map((branchId) => ({ tenantId, userId: created.id, branchId, isPrimary: branchId === primaryBranchId })),
      });
      await tx.userInvitation.create({
        data: { tenantId, userId: created.id, tokenHash, expiresAt },
      });
      await tx.auditLog.create({
        data: { tenantId, userId: actorId, action: 'CREATE', entityType: 'USER',
          entityId: created.id, metadata: { role: created.role, branchIds, status: 'INVITED' } },
      });
      return tx.user.findUnique({
        where: { id: created.id },
        select: { id: true, tenantId: true, branchId: true, email: true, firstName: true,
          lastName: true, role: true, status: true, createdAt: true,
          branchAssignments: { select: { isPrimary: true, branch: { select: { id: true, code: true, name: true } } } } },
      });
    });
    return { ...user, invitationPath: `/activation?token=${token}`, invitationExpiresAt: expiresAt };
  }

  async list(tenantId: string): Promise<any> {
    return this.prisma.user.findMany({
      where: { tenantId },
      select: { id: true, branchId: true, email: true, firstName: true, lastName: true, role: true, status: true, lastLoginAt: true, createdAt: true,
        branch: { select: { id: true, code: true, name: true } },
        branchAssignments: { select: { isPrimary: true, branch: { select: { id: true, code: true, name: true } } } } },
      orderBy: [{ lastName: 'asc' }, { firstName: 'asc' }],
    });
  }

  async getOne(tenantId: string, id: string): Promise<any> {
    const user = await this.prisma.user.findFirst({
      where: { id, tenantId },
      select: { id: true, branchId: true, email: true, firstName: true, lastName: true, role: true, status: true, lastLoginAt: true, createdAt: true,
        branch: { select: { id: true, code: true, name: true } },
        branchAssignments: { select: { isPrimary: true, branch: { select: { id: true, code: true, name: true } } } } },
    });
    if (!user) throw new NotFoundException('Utilisateur introuvable');
    return user;
  }

  async update(tenantId: string, actorId: string, id: string, dto: UpdateUserDto): Promise<any> {
    const target = await this.prisma.user.findFirst({ where: { id, tenantId } });
    if (!target) throw new NotFoundException('Utilisateur introuvable');
    if (id === actorId && dto.status === 'DISABLED') throw new BadRequestException('Vous ne pouvez pas désactiver votre propre compte');
    if (id === actorId && dto.role !== undefined && dto.role !== target.role) throw new BadRequestException('Vous ne pouvez pas modifier votre propre rôle');
    if (dto.role === 'SUPER_ADMIN') throw new BadRequestException('Le rôle SUPER_ADMIN est réservé à l’administration de la plateforme');
    if (target.role === 'ADMIN' && (dto.status === 'DISABLED' || (dto.role !== undefined && dto.role !== 'ADMIN')) && target.status === 'ACTIVE') {
      const activeAdmins = await this.prisma.user.count({ where: { tenantId, role: 'ADMIN', status: 'ACTIVE' } });
      if (activeAdmins <= 1) throw new BadRequestException('Impossible de désactiver le dernier administrateur actif');
    }

    const branchIds = dto.branchIds !== undefined
      ? [...new Set(dto.branchIds)]
      : dto.branchId !== undefined
        ? (dto.branchId ? [dto.branchId] : [])
        : null;
    if (branchIds !== null) await this.validateBranches(tenantId, branchIds);
    const primaryBranchId = branchIds === null ? undefined : (dto.branchId && branchIds.includes(dto.branchId) ? dto.branchId : branchIds[0] ?? null);

    return this.prisma.$transaction(async (tx) => {
      await tx.user.update({
        where: { id },
        data: {
          ...(dto.role !== undefined ? { role: dto.role as any } : {}),
          ...(dto.status !== undefined ? { status: dto.status as any } : {}),
          ...(primaryBranchId !== undefined ? { branchId: primaryBranchId } : {}),
        },
      });
      if (branchIds !== null) {
        await tx.userBranchAssignment.deleteMany({ where: { tenantId, userId: id } });
        if (branchIds.length) await tx.userBranchAssignment.createMany({
          data: branchIds.map((branchId) => ({ tenantId, userId: id, branchId, isPrimary: branchId === primaryBranchId })),
        });
      }
      await tx.auditLog.create({ data: { tenantId, userId: actorId, action: 'UPDATE', entityType: 'USER', entityId: id, metadata: { previousRole: target.role, newRole: dto.role ?? target.role, previousStatus: target.status, newStatus: dto.status ?? target.status, ...(branchIds !== null ? { branchIds } : {}) } } });
      return tx.user.findFirst({
        where: { id, tenantId },
        select: { id: true, tenantId: true, branchId: true, email: true, firstName: true, lastName: true, role: true, status: true, createdAt: true,
          branchAssignments: { select: { isPrimary: true, branch: { select: { id: true, code: true, name: true } } } } },
      });
    });
  }
}
