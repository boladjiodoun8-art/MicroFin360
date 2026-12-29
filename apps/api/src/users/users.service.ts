import { ConflictException, Injectable, NotFoundException, BadRequestException } from '@nestjs/common';
import { UserRole } from '@prisma/client';
import * as bcrypt from 'bcryptjs';
import { PrismaService } from '../prisma/prisma.service';
import { CreateUserDto } from './dto/create-user.dto';
import { UpdateUserDto } from './dto/update-user.dto';

@Injectable()
export class UsersService {
  constructor(private readonly prisma: PrismaService) {}
  async create(tenantId: string, dto: CreateUserDto): Promise<any> {
    if (dto.role === UserRole.SUPER_ADMIN) throw new BadRequestException('Le rôle SUPER_ADMIN est réservé à l’administration de la plateforme');
    if (dto.branchId) {
      const branch = await this.prisma.branch.findFirst({ where: { id: dto.branchId, tenantId, isActive: true }, select: { id: true } });
      if (!branch) throw new BadRequestException('Agence invalide ou inactive pour cette institution');
    }
    const email = dto.email.trim().toLowerCase();
    const exists = await this.prisma.user.findUnique({ where: { email }, select: { id: true } });
    if (exists) throw new ConflictException('Cette adresse e-mail est déjà utilisée');
    const passwordHash = await bcrypt.hash(dto.password, 12);
    const user = await this.prisma.user.create({
      data: { tenantId, branchId: dto.branchId || null, email, passwordHash, firstName: dto.firstName.trim(), lastName: dto.lastName.trim(), role: dto.role, status: 'ACTIVE' },
      select: { id: true, tenantId: true, branchId: true, email: true, firstName: true, lastName: true, role: true, status: true, createdAt: true },
    });
    return user;
  }
  async list(tenantId: string): Promise<any> {
    return this.prisma.user.findMany({
      where: { tenantId },
      select: { id: true, branchId: true, email: true, firstName: true, lastName: true, role: true, status: true, lastLoginAt: true, createdAt: true, branch: { select: { id: true, code: true, name: true } } },
      orderBy: [{ lastName: 'asc' }, { firstName: 'asc' }],
    });
  }
  async getOne(tenantId: string, id: string): Promise<any> {
    const user = await this.prisma.user.findFirst({
      where: { id, tenantId },
      select: { id: true, branchId: true, email: true, firstName: true, lastName: true, role: true, status: true, lastLoginAt: true, createdAt: true, branch: { select: { id: true, code: true, name: true } } },
    });
    if (!user) throw new NotFoundException('Utilisateur introuvable');
    return user;
  }
  async update(tenantId: string, actorId: string, id: string, dto: UpdateUserDto): Promise<any> {
    const target = await this.prisma.user.findFirst({ where: { id, tenantId } });
    if (!target) throw new NotFoundException('Utilisateur introuvable');
    if (id === actorId && dto.status === 'DISABLED') throw new BadRequestException('Vous ne pouvez pas désactiver votre propre compte');
    if (dto.role === UserRole.SUPER_ADMIN) throw new BadRequestException('Le rôle SUPER_ADMIN est réservé à l’administration de la plateforme');
    if (dto.branchId) {
      const branch = await this.prisma.branch.findFirst({ where: { id: dto.branchId, tenantId, isActive: true }, select: { id: true } });
      if (!branch) throw new BadRequestException('Agence invalide ou inactive pour cette institution');
    }
    if (target.role === UserRole.ADMIN && dto.status === 'DISABLED') {
      const activeAdmins = await this.prisma.user.count({ where: { tenantId, role: UserRole.ADMIN, status: 'ACTIVE' } });
      if (activeAdmins <= 1) throw new BadRequestException('Impossible de désactiver le dernier administrateur actif');
    }
    return this.prisma.user.update({
      where: { id },
      data: { ...(dto.role !== undefined ? { role: dto.role } : {}), ...(dto.status !== undefined ? { status: dto.status } : {}), ...(dto.branchId !== undefined ? { branchId: dto.branchId } : {}) },
      select: { id: true, tenantId: true, branchId: true, email: true, firstName: true, lastName: true, role: true, status: true, createdAt: true },
    });
  }
}
