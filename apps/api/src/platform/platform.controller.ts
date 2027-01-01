import { BadRequestException, Body, ConflictException, Controller, Get, NotFoundException, Param, Patch, Post, Query, UseGuards } from '@nestjs/common';
import { createHash, randomBytes } from 'crypto';
import * as bcrypt from 'bcryptjs';
import { AuthenticatedUser } from '../auth/auth.types';
import { CurrentUser } from '../auth/current-user.decorator';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { Roles } from '../auth/roles.decorator';
import { RolesGuard } from '../auth/roles.guard';
import { PrismaService } from '../prisma/prisma.service';

@Controller('platform')
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles('SUPER_ADMIN')
export class PlatformController {
  constructor(private readonly prisma: PrismaService) {}

  @Get('overview')
  async overview() {
    const [institutions, activeInstitutions, users, recentInstitutions] = await Promise.all([
      this.prisma.tenant.count(),
      this.prisma.tenant.count({ where: { isActive: true } }),
      this.prisma.user.count({ where: { tenantId: { not: null } } }),
      this.prisma.tenant.findMany({
        orderBy: { createdAt: 'desc' }, take: 8,
        select: { id: true, name: true, countryCode: true, currency: true, isActive: true, createdAt: true,
          _count: { select: { users: true, branches: true } } },
      }),
    ]);
    return {
      success: true,
      data: {
        institutions, activeInstitutions, users,
        recentInstitutions: recentInstitutions.map((item) => ({
          id: item.id, name: item.name, countryCode: item.countryCode, currency: item.currency,
          isActive: item.isActive, createdAt: item.createdAt, userCount: item._count.users,
          branchCount: item._count.branches,
        })),
      },
    };
  }

  @Get('institutions')
  async listInstitutions(
    @Query('search') search = '',
    @Query('page') pageValue = '1',
    @Query('limit') limitValue = '20',
  ): Promise<any> {
    const page = Math.max(1, Math.min(100000, Number.parseInt(pageValue, 10) || 1));
    const limit = Math.max(1, Math.min(100, Number.parseInt(limitValue, 10) || 20));
    const term = search.trim().slice(0, 100);
    const where = term ? {
      OR: [
        { name: { contains: term, mode: 'insensitive' as const } },
        { slug: { contains: term, mode: 'insensitive' as const } },
        { countryCode: { contains: term, mode: 'insensitive' as const } },
      ],
    } : {};

    const [total, rows] = await this.prisma.$transaction([
      this.prisma.tenant.count({ where }),
      this.prisma.tenant.findMany({
        where,
        orderBy: { name: 'asc' },
        skip: (page - 1) * limit,
        take: limit,
        select: {
          id: true, name: true, slug: true, countryCode: true, currency: true,
          isActive: true, createdAt: true,
          users: {
            where: { role: 'DIRECTOR', status: { not: 'DISABLED' } },
            orderBy: [{ lastName: 'asc' }, { firstName: 'asc' }],
            select: { id: true, firstName: true, lastName: true, email: true, role: true, status: true },
          },
          branches: {
            orderBy: { name: 'asc' },
            select: {
              id: true, code: true, name: true, address: true, isActive: true,
              staffAssignments: {
                where: { user: { status: { not: 'DISABLED' } } },
                orderBy: [{ user: { lastName: 'asc' } }, { user: { firstName: 'asc' } }],
                select: {
                  isPrimary: true,
                  user: { select: { id: true, firstName: true, lastName: true, email: true, role: true, status: true } },
                },
              },
              users: {
                where: { status: { not: 'DISABLED' } },
                select: { id: true, firstName: true, lastName: true, email: true, role: true, status: true },
              },
            },
          },
          _count: { select: { users: true, branches: true } },
        },
      }),
    ]);
    return {
      success: true,
      data: {
        items: rows.map((item) => {
                    return {
            id: item.id, name: item.name, slug: item.slug, countryCode: item.countryCode,
            currency: item.currency, isActive: item.isActive, createdAt: item.createdAt,
            userCount: item._count.users, branchCount: item._count.branches,
            directors: item.users, branches: item.branches.map((branch) => ({
              id: branch.id, code: branch.code, name: branch.name, address: branch.address, isActive: branch.isActive,
              personnel: [...new Map([
                ...branch.staffAssignments.map((assignment) => [assignment.user.id, assignment.user] as const),
                ...branch.users.map((person) => [person.id, person] as const),
              ]).values()],
            })),
          };
        }),
        pagination: { page, limit, total, pages: Math.ceil(total / limit) },
      },
    };
  }

  @Post('institutions/:id/invitations')
  async inviteInstitutionUser(
    @CurrentUser() actor: AuthenticatedUser,
    @Param('id') tenantId: string,
    @Body() body: { firstName?: string; lastName?: string; email?: string; role?: string; branchId?: string },
  ): Promise<any> {
    const firstName = body.firstName?.trim();
    const lastName = body.lastName?.trim();
    const email = body.email?.trim().toLowerCase();
    const role = body.role;
    if (!firstName || firstName.length < 2 || firstName.length > 80 || !lastName || lastName.length < 2 || lastName.length > 80) {
      throw new BadRequestException('Le prénom et le nom doivent contenir entre 2 et 80 caractères.');
    }
    if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 180) {
      throw new BadRequestException('Une adresse e-mail valide est obligatoire.');
    }
    if (!['ADMIN', 'DIRECTOR', 'BRANCH_MANAGER'].includes(role ?? '')) {
      throw new BadRequestException('Depuis la console centrale, seuls les comptes Administrateur, Directeur général et Chef d’agence peuvent être initialisés.');
    }
    const institution = await this.prisma.tenant.findUnique({ where: { id: tenantId }, select: { id: true, name: true, isActive: true } });
    if (!institution || !institution.isActive) throw new NotFoundException('Institution introuvable ou suspendue.');
    let branchId: string | null = null;
    if (role === 'BRANCH_MANAGER') {
      if (!body.branchId) throw new BadRequestException('Sélectionnez l’agence du Chef d’agence.');
      const branch = await this.prisma.branch.findFirst({ where: { id: body.branchId, tenantId, isActive: true }, select: { id: true } });
      if (!branch) throw new BadRequestException('Cette agence est invalide ou ne dépend pas de cette institution.');
      branchId = branch.id;
    } else if (body.branchId) {
      throw new BadRequestException('Les comptes institutionnels ne doivent pas être affectés à une agence unique.');
    }
    const existing = await this.prisma.user.findUnique({ where: { email }, select: { id: true } });
    if (existing) throw new ConflictException('Cette adresse e-mail est déjà utilisée sur GESTmFin360.');
    const token = randomBytes(32).toString('base64url');
    const tokenHash = createHash('sha256').update(token).digest('hex');
    const expiresAt = new Date(Date.now() + 48 * 60 * 60 * 1000);
    const passwordHash = await bcrypt.hash(randomBytes(48).toString('hex'), 12);
    const created = await this.prisma.$transaction(async (tx) => {
      const user = await tx.user.create({
        data: { tenantId, branchId, email, passwordHash, firstName, lastName, role: role as any, status: 'INVITED' },
        select: { id: true, email: true, firstName: true, lastName: true, role: true, status: true, branchId: true },
      });
      if (branchId) await tx.userBranchAssignment.create({ data: { tenantId, userId: user.id, branchId, isPrimary: true } });
      await tx.userInvitation.create({ data: { tenantId, userId: user.id, tokenHash, expiresAt } });
      await tx.auditLog.create({
        data: { tenantId: null, userId: actor.sub, action: 'CREATE', entityType: 'USER', entityId: user.id,
          metadata: { role, branchId, source: 'PLATFORM_ADMIN_INVITATION', institutionName: institution.name, status: 'INVITED' } },
      });
      return user;
    });
    return { success: true, data: { ...created, invitationPath: '/activation?token=' + token, invitationExpiresAt: expiresAt } };
  }

  @Patch('institutions/:id/status')
  async updateInstitutionStatus(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id') id: string,
    @Body() body: { isActive?: boolean; reason?: string },
  ) {
    if (typeof body?.isActive !== 'boolean') throw new BadRequestException('Le nouveau statut de l’institution est obligatoire.');
    const reason = body.reason?.trim();
    if (!reason || reason.length < 8) throw new BadRequestException('Un motif d’au moins 8 caractères est obligatoire.');

    return this.prisma.$transaction(async (tx) => {
      const institution = await tx.tenant.findUnique({ where: { id }, select: { id: true, name: true, isActive: true } });
      if (!institution) throw new NotFoundException('Institution introuvable.');
      if (institution.isActive === body.isActive) return { success: true, data: institution, message: 'Le statut de l’institution est déjà à jour.' };
      const updated = await tx.tenant.update({
        where: { id }, data: { isActive: body.isActive },
        select: { id: true, name: true, isActive: true, updatedAt: true },
      });
      await tx.auditLog.create({
        data: { tenantId: null, userId: user.sub, action: 'CONFIGURE', entityType: 'TENANT', entityId: id,
          metadata: { previousStatus: institution.isActive, newStatus: body.isActive, reason } },
      });
      return { success: true, data: updated };
    });
  }
}