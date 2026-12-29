import { BadRequestException, Body, Controller, Get, NotFoundException, Param, Patch, Query, UseGuards } from '@nestjs/common';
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
  ) {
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
          const personnelById = new Map<string, any>();
          for (const branch of item.branches) {
            for (const assignment of branch.staffAssignments) personnelById.set(assignment.user.id, assignment.user);
            for (const person of branch.users) personnelById.set(person.id, person);
          }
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