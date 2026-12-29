import { ConflictException, Injectable, UnauthorizedException } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import * as bcrypt from 'bcryptjs';
import { randomUUID } from 'crypto';
import { PrismaService } from '../prisma/prisma.service';
import { LoginDto } from './dto/login.dto';
import { RegisterDto } from './dto/register.dto';

@Injectable()
export class AuthService {
  constructor(private readonly prisma: PrismaService, private readonly jwt: JwtService) {}

  async register(input: RegisterDto) {
    const email = input.email.trim().toLowerCase();
    const existing = await this.prisma.user.findUnique({ where: { email }, select: { id: true } });
    if (existing) throw new ConflictException('Cette adresse e-mail est déjà utilisée.');
    const passwordHash = await bcrypt.hash(input.password, 12);
    const slugBase = input.institutionName.normalize('NFKD').replace(/[\u0300-\u036f]/g, '')
      .toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 45) || 'institution';
    const tenant = await this.prisma.$transaction(async (tx) => {
      const createdTenant = await tx.tenant.create({
        data: { name: input.institutionName.trim(), slug: `${slugBase}-${randomUUID().slice(0, 8)}`,
          countryCode: input.countryCode, currency: input.currency },
      });
      const user = await tx.user.create({
        data: { tenantId: createdTenant.id, email, passwordHash, firstName: input.firstName.trim(),
          lastName: input.lastName.trim(), role: 'ADMIN', status: 'ACTIVE' },
        select: { id: true, email: true, firstName: true, lastName: true, role: true, tenantId: true },
      });
      return { tenant: createdTenant, user };
    });
    return this.issueToken(tenant.user);
  }

  async login(input: LoginDto) {
    const user = await this.prisma.user.findUnique({ where: { email: input.email.trim().toLowerCase() } });
    if (!user || user.status !== 'ACTIVE' || !user.tenantId ||
      !(await bcrypt.compare(input.password, user.passwordHash))) {
      throw new UnauthorizedException('Identifiants incorrects ou compte désactivé.');
    }
    await this.prisma.user.update({ where: { id: user.id }, data: { lastLoginAt: new Date() } });
    return this.issueToken({ id: user.id, email: user.email, firstName: user.firstName,
      lastName: user.lastName, role: user.role, tenantId: user.tenantId });
  }

  private async issueToken(user: { id: string; email: string; firstName: string; lastName: string; role: string; tenantId: string | null }) {
    if (!user.tenantId) throw new UnauthorizedException('Utilisateur sans institution associée.');
    const payload = { sub: user.id, tenantId: user.tenantId, role: user.role, email: user.email, branchId: null };
    const accessToken = await this.jwt.signAsync(payload);
    return { success: true, data: { accessToken, tokenType: 'Bearer', expiresIn: '15m',
      user: { id: user.id, email: user.email, firstName: user.firstName, lastName: user.lastName, role: user.role, tenantId: user.tenantId } } };
  }
}