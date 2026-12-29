import { CanActivate, ExecutionContext, Injectable, UnauthorizedException } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { AuthenticatedUser } from './auth.types';

@Injectable()
export class JwtAuthGuard implements CanActivate {
  constructor(private readonly jwt: JwtService) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest<{ headers: { authorization?: string }; user?: AuthenticatedUser }>();
    const header = request.headers.authorization;
    if (!header?.startsWith('Bearer ')) throw new UnauthorizedException('Authentification requise');
    try {
      request.user = await this.jwt.verifyAsync<AuthenticatedUser>(header.slice(7));
      if (!request.user.sub || !request.user.tenantId) throw new Error('Invalid token claims');
      return true;
    } catch {
      throw new UnauthorizedException('Session invalide ou expirée');
    }
  }
}