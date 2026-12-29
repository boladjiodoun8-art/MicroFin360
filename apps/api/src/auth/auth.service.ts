import { BadRequestException, ConflictException, Injectable, OnModuleInit, UnauthorizedException } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import * as bcrypt from 'bcryptjs';
import { createHash, randomBytes, randomUUID, scrypt as scryptCallback, timingSafeEqual } from 'crypto';
import { PrismaService } from '../prisma/prisma.service';
import { LoginDto } from './dto/login.dto';
import { RegisterDto } from './dto/register.dto';

function deriveScrypt(password: string, salt: Buffer, keyLength: number, N: number, r: number, p: number): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    scryptCallback(password, salt, keyLength, { N, r, p, maxmem: 64 * 1024 * 1024 }, (error, key) => {
      if (error) reject(error); else resolve(key as Buffer);
    });
  });
}

@Injectable()
export class AuthService implements OnModuleInit {
  constructor(private readonly prisma: PrismaService, private readonly jwt: JwtService) {}

  async onModuleInit(): Promise<void> {
    const email = process.env.PLATFORM_ADMIN_EMAIL?.trim().toLowerCase();
    const passwordHash = process.env.PLATFORM_ADMIN_PASSWORD_HASH?.trim();
    if (!email && !passwordHash) return;
    if (!email || !passwordHash || !/^scrypt\$\d+\$\d+\$\d+\$[A-Za-z0-9_-]+\$[A-Za-z0-9_-]+$/.test(passwordHash)) {
      throw new Error('PLATFORM_ADMIN_EMAIL and a valid PLATFORM_ADMIN_PASSWORD_HASH are required together.');
    }

    const existing = await this.prisma.user.findUnique({ where: { email } });
    if (existing) {
      if (existing.role !== 'SUPER_ADMIN' || existing.tenantId !== null) {
        throw new Error('The configured platform owner email is already assigned to a tenant account. Resolve this identity conflict before startup.');
      }
      if (existing.passwordHash !== passwordHash) {
        await this.prisma.user.update({ where: { id: existing.id }, data: { passwordHash } });
      }
      return;
    }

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

  async acceptInvitation(input: { token: string; password: string }) {
    const tokenHash = createHash('sha256').update(input.token).digest('hex');
    const passwordHash = await bcrypt.hash(input.password, 12);
    const now = new Date();
    const activated = await this.prisma.$transaction(async (tx) => {
      const invitation = await tx.userInvitation.findUnique({
        where: { tokenHash },
        include: { user: true, tenant: { select: { isActive: true } } },
      });
      if (!invitation || invitation.usedAt || invitation.expiresAt <= now ||
          invitation.user.status !== 'INVITED' || !invitation.tenant.isActive) {
        throw new BadRequestException('Ce lien d’activation est invalide, expiré ou déjà utilisé.');
      }
      const claimed = await tx.userInvitation.updateMany({
        where: { id: invitation.id, usedAt: null, expiresAt: { gt: now } },
        data: { usedAt: now },
      });
      if (claimed.count !== 1) throw new BadRequestException('Ce lien d’activation est invalide, expiré ou déjà utilisé.');
      const updated = await tx.user.updateMany({
        where: { id: invitation.userId, tenantId: invitation.tenantId, status: 'INVITED' },
        data: { passwordHash, status: 'ACTIVE' },
      });
      if (updated.count !== 1) throw new BadRequestException('Ce compte ne peut plus être activé.');
      await tx.auditLog.create({
        data: { tenantId: invitation.tenantId, userId: invitation.userId, action: 'UPDATE',
          entityType: 'USER', entityId: invitation.userId, metadata: { activation: 'INVITATION_ACCEPTED' } },
      });
      return { id: invitation.user.id, email: invitation.user.email, firstName: invitation.user.firstName,
        lastName: invitation.user.lastName, role: invitation.user.role, tenantId: invitation.tenantId };
    });
    return this.issueToken(activated);
  }

  async login(input: LoginDto) {
    const user = await this.prisma.user.findUnique({ where: { email: input.email.trim().toLowerCase() } });
    if (!user || user.status !== 'ACTIVE' ||
      (user.role !== 'SUPER_ADMIN' && !user.tenantId) ||
      (user.role === 'SUPER_ADMIN' && user.tenantId !== null) ||
      !(await this.verifyPassword(input.password, user.passwordHash))) {
      throw new UnauthorizedException('Identifiants incorrects ou compte désactivé.');
    }
    const loggedInAt = new Date();
    await this.prisma.$transaction(async (tx) => {
      await tx.user.update({ where: { id: user.id }, data: { lastLoginAt: loggedInAt } });
      await tx.auditLog.create({
        data: {
          tenantId: user.tenantId,
          userId: user.id,
          action: 'LOGIN',
          entityType: 'USER',
          entityId: user.id,
          metadata: { role: user.role, authenticatedAt: loggedInAt.toISOString() },
        },
      });
    });
    return this.issueToken({ id: user.id, email: user.email, firstName: user.firstName,
      lastName: user.lastName, role: user.role, tenantId: user.tenantId });
  }

  private async verifyPassword(password: string, encoded: string): Promise<boolean> {
    if (encoded.startsWith('$2')) return bcrypt.compare(password, encoded);
    const parts = encoded.split('$');
    if (parts.length !== 6 || parts[0] !== 'scrypt') return false;
    try {
      const N = Number(parts[1]), r = Number(parts[2]), p = Number(parts[3]);
      const salt = Buffer.from(parts[4], 'base64url');
      const expected = Buffer.from(parts[5], 'base64url');
      if (!Number.isSafeInteger(N) || !Number.isSafeInteger(r) || !Number.isSafeInteger(p) ||
          N < 2 || r < 1 || p < 1 || expected.length < 32) return false;
      const actual = await deriveScrypt(password, salt, expected.length, N, r, p);
      return actual.length === expected.length && timingSafeEqual(actual, expected);
    } catch { return false; }
  }

  private async issueToken(user: { id: string; email: string; firstName: string; lastName: string; role: string; tenantId: string | null }) {
    const payload = { sub: user.id, tenantId: user.tenantId ?? '', role: user.role, email: user.email, branchId: null };
    const accessToken = await this.jwt.signAsync(payload);
    return { success: true, data: { accessToken, tokenType: 'Bearer', expiresIn: '15m',
      user: { id: user.id, email: user.email, firstName: user.firstName, lastName: user.lastName,
        role: user.role, tenantId: user.tenantId } } };
  }
}
