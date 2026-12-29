import { CanActivate, ExecutionContext, Injectable, UnauthorizedException } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { PrismaService } from '../prisma/prisma.service';
import { AuthenticatedUser } from './auth.types';

@Injectable()
export class JwtAuthGuard implements CanActivate {
  constructor(private readonly jwt: JwtService, private readonly prisma: PrismaService) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest<{ headers: { authorization?: string }; user?: AuthenticatedUser }>();
    const header = request.headers.authorization;
    if (!header?.startsWith('Bearer ')) throw new UnauthorizedException('Authentification requise');
    try {
      const claims = await this.jwt.verifyAsync<AuthenticatedUser>(header.slice(7));
      if (!claims.sub) throw new Error('Invalid token claims');
      const user = await this.prisma.user.findUnique({
        where: { id: claims.sub },
        select: {
          id: true, tenantId: true, role: true, branchId: true, email: true, status: true,
          tenant: { select: { isActive: true } },
          branchAssignments: { where: { branch: { isActive: true } }, select: { branchId: true } },
        },
      });
      if (!user || user.status !== 'ACTIVE' || user.role !== claims.role) throw new Error('Inactive user');
      if (user.role === 'SUPER_ADMIN') {
        if (user.tenantId !== null || claims.tenantId !== '') throw new Error('Invalid platform owner scope');
      } else {
        if (!user.tenantId || user.tenantId !== claims.tenantId || !user.tenant?.isActive) {
          throw new Error('Inactive user or tenant');
        }
      }
      const branchIds = [...new Set([
        ...user.branchAssignments.map((assignment) => assignment.branchId),
        ...(user.branchId ? [user.branchId] : []),
      ])];
      request.user = {
        sub: user.id, tenantId: user.tenantId ?? '', role: user.role,
        branchId: user.branchId, branchIds, email: user.email,
      };
      return true;
    } catch {
      throw new UnauthorizedException('Session invalide, expirée ou compte désactivé');
    }
  }
}