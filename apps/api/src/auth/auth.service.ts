import { ConflictException, Injectable, OnModuleInit, UnauthorizedException } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import * as bcrypt from 'bcryptjs';
import { randomUUID } from 'crypto';
import { PrismaService } from '../prisma/prisma.service';
import { LoginDto } from './dto/login.dto';
import { RegisterDto } from './dto/register.dto';

@Injectable()
export class AuthService implements OnModuleInit {
  constructor(private readonly prisma: PrismaService, private readonly jwt: JwtService) {}

  async onModuleInit(): Promise<void> {
    const email = process.env.PLATFORM_ADMIN_EMAIL?.trim().toLowerCase();
    const password = process.env.PLATFORM_ADMIN_INITIAL_PASSWORD;
    if (!email && !password) return;
    if (!email || !password || password.length < 12) {
      throw new Error('PLATFORM_ADMIN_EMAIL and a PLATFORM_ADMIN_INITIAL_PASSWORD of at least 12 characters are required together.');
    }

    const existing = await this.prisma.user.findUnique({ where: { email } });
    if (existing) {
      if (existing.role !== 'SUPER_ADMIN' || existing.tenantId !== null) {
        throw new Error('The configured platform owner email is already assigned to a tenant account. Resolve this identity conflict before startup.');
      }
      return;
    }

    const passwordHash = await bcrypt.hash(password, 12);
    await this.prisma.user.create({
      data: {
        email, passwordHash, firstName: 'Administrateur', lastName: 'MicroFin360',
        role: 'SUPER_ADMIN', status: 'ACTIVE', tenantId: null,
      },
    });
  }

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
    if (!user || user.status !== 'ACTIVE' ||
      (user.role !== 'SUPER_ADMIN' && !user.tenantId) ||
      (user.role === 'SUPER_ADMIN' && user.tenantId !== null) ||
      !(await bcrypt.compare(input.password, user.passwordHash))) {
      throw new UnauthorizedException('Identifiants incorrects ou compte désactivé.');
    }
    await this.prisma.user.update({ where: { id: user.id }, data: { lastLoginAt: new Date() } });
    return this.issueToken({ id: user.id, email: user.email, firstName: user.firstName,
      lastName: user.lastName, role: user.role, tenantId: user.tenantId });
  }

  private async issueToken(user: { id: string; email: string; firstName: string; lastName: string; role: string; tenantId: string | null }) {
    const payload = { sub: user.id, tenantId: user.tenantId ?? '', role: user.role, email: user.email, branchId: null };
    const accessToken = await this.jwt.signAsync(payload);
    return { success: true, data: { accessToken, tokenType: 'Bearer', expiresIn: '15m',
      user: { id: user.id, email: user.email, firstName: user.firstName, lastName: user.lastName,
        role: user.role, tenantId: user.tenantId } } };
  }
}