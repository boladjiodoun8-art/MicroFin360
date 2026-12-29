import { Controller, Get, UseGuards } from '@nestjs/common';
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
          _count: { select: { users: true } } },
      }),
    ]);
    return {
      success: true,
      data: {
        institutions, activeInstitutions, users,
        recentInstitutions: recentInstitutions.map((item) => ({
          id: item.id, name: item.name, countryCode: item.countryCode, currency: item.currency,
          isActive: item.isActive, createdAt: item.createdAt, userCount: item._count.users,
        })),
      },
    };
  }
}
