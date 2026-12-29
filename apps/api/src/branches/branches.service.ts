import { ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { CreateBranchDto } from './dto/create-branch.dto';
import { UpdateBranchDto } from './dto/update-branch.dto';

@Injectable()
export class BranchesService {
  constructor(private readonly prisma: PrismaService) {}

  async create(tenantId: string, dto: CreateBranchDto): Promise<any> {
    const code = dto.code.trim().toUpperCase();
    const exists = await this.prisma.branch.findFirst({ where: { tenantId, code }, select: { id: true } });
    if (exists) throw new ConflictException('Ce code agence existe déjà dans votre institution');
    return this.prisma.branch.create({
      data: { tenantId, code, name: dto.name.trim(), address: dto.address?.trim() || null },
    });
  }

  async list(tenantId: string, includeInactive = false, allowedBranchIds?: string[]): Promise<any> {
    return this.prisma.branch.findMany({
      where: {
        tenantId,
        ...(includeInactive ? {} : { isActive: true }),
        ...(allowedBranchIds ? { id: { in: allowedBranchIds } } : {}),
      },
      orderBy: { name: 'asc' },
      include: {
        _count: { select: { users: true, staffAssignments: true, clients: true, credits: true } },
      },
    });
  }

  async getOne(tenantId: string, id: string, allowedBranchIds?: string[]): Promise<any> {
    const branch = await this.prisma.branch.findFirst({
      where: { id, tenantId, ...(allowedBranchIds ? { AND: [{ id: { in: allowedBranchIds } }] } : {}) },
      include: {
        _count: { select: { users: true, staffAssignments: true, clients: true, credits: true } },
      },
    });
    if (!branch) throw new NotFoundException('Agence introuvable ou accès non autorisé');
    return branch;
  }

  async update(tenantId: string, id: string, dto: UpdateBranchDto): Promise<any> {
    return this.prisma.$transaction(async (tx) => {
      const branch = await tx.branch.findFirst({ where: { id, tenantId }, select: { id: true } });
      if (!branch) throw new NotFoundException('Agence introuvable');

      if (dto.isActive === false) {
        const [legacyAssignedUsers, activeAssignments] = await Promise.all([
          tx.user.count({ where: { tenantId, branchId: id, status: 'ACTIVE' } }),
          tx.userBranchAssignment.count({ where: { tenantId, branchId: id, user: { status: 'ACTIVE' } } }),
        ]);
        if (legacyAssignedUsers > 0 || activeAssignments > 0) {
          throw new ConflictException('Réaffectez ou désactivez les collaborateurs actifs de cette agence avant sa désactivation');
        }
      }

      return tx.branch.update({
        where: { id },
        data: {
          ...(dto.name !== undefined ? { name: dto.name.trim() } : {}),
          ...(dto.address !== undefined ? { address: dto.address.trim() || null } : {}),
          ...(dto.isActive !== undefined ? { isActive: dto.isActive } : {}),
        },
        include: {
          _count: { select: { users: true, staffAssignments: true, clients: true, credits: true } },
        },
      });
    });
  }
}