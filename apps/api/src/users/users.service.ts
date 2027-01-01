import { BadRequestException, ConflictException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import * as bcrypt from 'bcryptjs';
import { createHash, randomBytes } from 'crypto';
import { AuthenticatedUser } from '../auth/auth.types';
import { PrismaService } from '../prisma/prisma.service';
import { CreateUserDto } from './dto/create-user.dto';
import { UpdateUserDto } from './dto/update-user.dto';

const BRANCH_TEAM_ROLES = ['CREDIT_AGENT', 'CASHIER', 'TONTINIER'];
@Injectable()
export class UsersService {
  constructor(private readonly prisma: PrismaService) {}
  private scope(user: AuthenticatedUser) { return [...new Set([...(user.branchIds ?? []), ...(user.branchId ? [user.branchId] : [])])]; }
  private isGlobal(user: AuthenticatedUser) { return ['ADMIN', 'DIRECTOR'].includes(user.role); }
  private assertBranchScope(user: AuthenticatedUser, ids: string[]) {
    if (user.role === 'BRANCH_MANAGER' && (!ids.length || ids.some(id => !this.scope(user).includes(id)))) {
      throw new ForbiddenException('Vous pouvez gérer uniquement le personnel de votre agence.');
    }
  }
  private async validateBranches(tenantId: string, branchIds: string[]): Promise<void> {
    const ids = [...new Set(branchIds)];
    if (ids.length !== branchIds.length) throw new BadRequestException('Une agence ne peut être affectée deux fois');
    if (!ids.length) return;
    const count = await this.prisma.branch.count({ where: { tenantId, id: { in: ids }, isActive: true } });
    if (count !== ids.length) throw new BadRequestException('Une ou plusieurs agences sont invalides, inactives ou n’appartiennent pas à votre institution');
  }
  async create(actor: AuthenticatedUser, dto: CreateUserDto): Promise<any> {
    if (!['ADMIN', 'DIRECTOR', 'BRANCH_MANAGER'].includes(actor.role)) throw new ForbiddenException('Droits insuffisants');
    if (dto.role === 'SUPER_ADMIN') throw new BadRequestException('Le rôle SUPER_ADMIN est réservé à l’administration de la plateforme');
    if (actor.role === 'BRANCH_MANAGER' && !BRANCH_TEAM_ROLES.includes(dto.role)) throw new ForbiddenException('Un Chef d’agence peut créer uniquement les comptes opérationnels de son agence.');
    const branchIds = [...new Set([...(dto.branchIds ?? []), ...(dto.branchId ? [dto.branchId] : [])])];
    if (['BRANCH_MANAGER', 'CREDIT_AGENT', 'CASHIER', 'TONTINIER'].includes(dto.role) && !branchIds.length) throw new BadRequestException('Affectez ce collaborateur à au moins une agence.');
    this.assertBranchScope(actor, branchIds);
    await this.validateBranches(actor.tenantId, branchIds);
    const primaryBranchId = dto.branchId ?? branchIds[0] ?? null;
    const email = dto.email.trim().toLowerCase();
    const exists = await this.prisma.user.findUnique({ where: { email }, select: { id: true } });
    if (exists) throw new ConflictException('Cette adresse e-mail est déjà utilisée');
    const token = randomBytes(32).toString('base64url');
    const tokenHash = createHash('sha256').update(token).digest('hex');
    const expiresAt = new Date(Date.now() + 48 * 60 * 60 * 1000);
    const passwordHash = await bcrypt.hash(randomBytes(48).toString('hex'), 12);
    const user = await this.prisma.$transaction(async tx => {
      const created = await tx.user.create({ data: { tenantId: actor.tenantId, branchId: primaryBranchId, email, passwordHash, firstName: dto.firstName.trim(), lastName: dto.lastName.trim(), role: dto.role as any, status: 'INVITED' }, select: { id: true, tenantId: true, branchId: true, email: true, firstName: true, lastName: true, role: true, status: true, createdAt: true } });
      if (branchIds.length) await tx.userBranchAssignment.createMany({ data: branchIds.map(branchId => ({ tenantId: actor.tenantId, userId: created.id, branchId, isPrimary: branchId === primaryBranchId })) });
      await tx.userInvitation.create({ data: { tenantId: actor.tenantId, userId: created.id, tokenHash, expiresAt } });
      await tx.auditLog.create({ data: { tenantId: actor.tenantId, userId: actor.sub, action: 'CREATE', entityType: 'USER', entityId: created.id, metadata: { role: created.role, branchIds, status: 'INVITED' } } });
      return tx.user.findUnique({ where: { id: created.id }, select: { id: true, tenantId: true, branchId: true, email: true, firstName: true, lastName: true, role: true, status: true, createdAt: true, branchAssignments: { select: { isPrimary: true, branch: { select: { id: true, code: true, name: true } } } } } });
    });
    return { ...user, invitationPath: `/activation?token=${token}`, invitationExpiresAt: expiresAt };
  }
  async list(actor: AuthenticatedUser): Promise<any> {
    const allowed = actor.role === 'BRANCH_MANAGER' ? this.scope(actor) : null;
    return this.prisma.user.findMany({ where: { tenantId: actor.tenantId, ...(allowed ? { OR: [{ branchId: { in: allowed } }, { branchAssignments: { some: { branchId: { in: allowed } } } }] } : {}) }, select: { id: true, branchId: true, email: true, firstName: true, lastName: true, role: true, status: true, lastLoginAt: true, createdAt: true, branch: { select: { id: true, code: true, name: true } }, branchAssignments: { select: { isPrimary: true, branch: { select: { id: true, code: true, name: true } } } } }, orderBy: [{ lastName: 'asc' }, { firstName: 'asc' }] });
  }
  async getOne(actor: AuthenticatedUser, id: string): Promise<any> {
    const allowed = actor.role === 'BRANCH_MANAGER' ? this.scope(actor) : null;
    const user = await this.prisma.user.findFirst({ where: { id, tenantId: actor.tenantId, ...(allowed ? { OR: [{ branchId: { in: allowed } }, { branchAssignments: { some: { branchId: { in: allowed } } } }] } : {}) }, select: { id: true, branchId: true, email: true, firstName: true, lastName: true, role: true, status: true, lastLoginAt: true, createdAt: true, branch: { select: { id: true, code: true, name: true } }, branchAssignments: { select: { isPrimary: true, branch: { select: { id: true, code: true, name: true } } } } } });
    if (!user) throw new NotFoundException('Utilisateur introuvable ou hors de votre périmètre');
    return user;
  }
  async update(actor: AuthenticatedUser, id: string, dto: UpdateUserDto): Promise<any> {
    if (!['ADMIN', 'DIRECTOR', 'BRANCH_MANAGER'].includes(actor.role)) throw new ForbiddenException('Droits insuffisants');
    const target = await this.prisma.user.findFirst({ where: { id, tenantId: actor.tenantId }, include: { branchAssignments: { select: { branchId: true } } } });
    if (!target) throw new NotFoundException('Utilisateur introuvable');
    if (actor.role === 'BRANCH_MANAGER') {
      if (!BRANCH_TEAM_ROLES.includes(target.role) || ![target.branchId, ...target.branchAssignments.map(x => x.branchId)].some(id => id && this.scope(actor).includes(id))) throw new ForbiddenException('Ce collaborateur ne relève pas de votre agence.');
      if (dto.role !== undefined && !BRANCH_TEAM_ROLES.includes(dto.role)) throw new ForbiddenException('Vous ne pouvez attribuer que les rôles opérationnels de votre agence.');
    }
    if (id === actor.sub && dto.status === 'DISABLED') throw new BadRequestException('Vous ne pouvez pas désactiver votre propre compte');
    if (id === actor.sub && dto.role !== undefined && dto.role !== target.role) throw new BadRequestException('Vous ne pouvez pas modifier votre propre rôle');
    if (dto.role === 'SUPER_ADMIN') throw new BadRequestException('Le rôle SUPER_ADMIN est réservé à l’administration de la plateforme');
    if (target.role === 'ADMIN' && (dto.status === 'DISABLED' || (dto.role !== undefined && dto.role !== 'ADMIN')) && target.status === 'ACTIVE') {
      const activeAdmins = await this.prisma.user.count({ where: { tenantId: actor.tenantId, role: 'ADMIN', status: 'ACTIVE' } });
      if (activeAdmins <= 1) throw new BadRequestException('Impossible de désactiver le dernier administrateur actif');
    }
    const branchIds = dto.branchIds !== undefined ? [...new Set(dto.branchIds)] : dto.branchId !== undefined ? (dto.branchId ? [dto.branchId] : []) : null;
    if (branchIds !== null) { this.assertBranchScope(actor, branchIds); await this.validateBranches(actor.tenantId, branchIds); }
    const primaryBranchId = branchIds === null ? undefined : (dto.branchId && branchIds.includes(dto.branchId) ? dto.branchId : branchIds[0] ?? null);
    return this.prisma.$transaction(async tx => {
      await tx.user.update({ where: { id }, data: { ...(dto.role !== undefined ? { role: dto.role as any } : {}), ...(dto.status !== undefined ? { status: dto.status as any } : {}), ...(primaryBranchId !== undefined ? { branchId: primaryBranchId } : {}) } });
      if (branchIds !== null) {
        await tx.userBranchAssignment.deleteMany({ where: { tenantId: actor.tenantId, userId: id } });
        if (branchIds.length) await tx.userBranchAssignment.createMany({ data: branchIds.map(branchId => ({ tenantId: actor.tenantId, userId: id, branchId, isPrimary: branchId === primaryBranchId })) });
      }
      await tx.auditLog.create({ data: { tenantId: actor.tenantId, userId: actor.sub, action: 'UPDATE', entityType: 'USER', entityId: id, metadata: { previousRole: target.role, newRole: dto.role ?? target.role, previousStatus: target.status, newStatus: dto.status ?? target.status, ...(branchIds !== null ? { branchIds } : {}) } } });
      return tx.user.findFirst({ where: { id, tenantId: actor.tenantId }, select: { id: true, tenantId: true, branchId: true, email: true, firstName: true, lastName: true, role: true, status: true, createdAt: true, branchAssignments: { select: { isPrimary: true, branch: { select: { id: true, code: true, name: true } } } } } });
    });
  }
}
