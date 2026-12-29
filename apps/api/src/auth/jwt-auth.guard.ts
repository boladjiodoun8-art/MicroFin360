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
      if (!claims.sub || !claims.tenantId) throw new Error('Invalid token claims');
      const user = await this.prisma.user.findFirst({
        where: { id: claims.sub, tenantId: claims.tenantId, status: 'ACTIVE', tenant: { isActive: true } },
        select: {
          id: true, tenantId: true, role: true, branchId: true, email: true,
          branchAssignments: { where: { branch: { isActive: true } }, select: { branchId: true } },
        },
      });
      if (!user?.tenantId) throw new Error('Inactive user or tenant');
      const branchIds = [...new Set([
        ...user.branchAssignments.map((assignment) => assignment.branchId),
        ...(user.branchId ? [user.branchId] : []),
      ])];
      request.user = {
        sub: user.id, tenantId: user.tenantId, role: user.role,
        branchId: user.branchId, branchIds, email: user.email,
      };
      return true;
    } catch {
      throw new UnauthorizedException('Session invalide, expirée ou compte désactivé');
    }
  }
}