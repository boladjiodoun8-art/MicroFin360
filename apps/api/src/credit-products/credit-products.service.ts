import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { CreateCreditProductDto } from './dto/create-credit-product.dto';
import { UpdateCreditProductDto } from './dto/update-credit-product.dto';

@Injectable()
export class CreditProductsService {
  constructor(private readonly prisma: PrismaService) {}

  private validateRange(minAmount: number, maxAmount: number, durationMin: number, durationMax: number): void {
    if (minAmount > maxAmount) throw new BadRequestException('Le montant minimum ne peut pas dépasser le montant maximum.');
    if (durationMin > durationMax) throw new BadRequestException('La durée minimale ne peut pas dépasser la durée maximale.');
  }

  async create(tenantId: string, dto: CreateCreditProductDto): Promise<any> {
    this.validateRange(dto.minAmount, dto.maxAmount, dto.durationMin, dto.durationMax);
    const code = dto.code.trim().toUpperCase();
    try {
      return await this.prisma.creditProduct.create({
        data: { tenantId, code, name: dto.name.trim(), description: dto.description?.trim() || null,
          minAmount: dto.minAmount, maxAmount: dto.maxAmount, annualRate: dto.annualRate,
          durationMin: dto.durationMin, durationMax: dto.durationMax,
          installmentUnit: dto.installmentUnit, calculationMethod: dto.calculationMethod },
      });
    } catch (error) {
      if ((error as { code?: string })?.code === 'P2002') throw new ConflictException('Ce code produit existe déjà dans votre institution.');
      throw error;
    }
  }

  async list(tenantId: string, includeInactive = false): Promise<any> {
    const data = await this.prisma.creditProduct.findMany({
      where: { tenantId, ...(includeInactive ? {} : { isActive: true }) },
      orderBy: { name: 'asc' },
      include: { _count: { select: { credits: true } } },
    });
    return { success: true, data };
  }

  async getOne(tenantId: string, id: string): Promise<any> {
    const product = await this.prisma.creditProduct.findFirst({
      where: { id, tenantId },
      include: { _count: { select: { credits: true } } },
    });
    if (!product) throw new NotFoundException('Produit de crédit introuvable.');
    return { success: true, data: product };
  }

  async update(tenantId: string, id: string, dto: UpdateCreditProductDto): Promise<any> {
    const current = await this.prisma.creditProduct.findFirst({ where: { id, tenantId } });
    if (!current) throw new NotFoundException('Produit de crédit introuvable.');
    const minAmount = dto.minAmount ?? Number(current.minAmount);
    const maxAmount = dto.maxAmount ?? Number(current.maxAmount);
    const durationMin = dto.durationMin ?? current.durationMin;
    const durationMax = dto.durationMax ?? current.durationMax;
    this.validateRange(minAmount, maxAmount, durationMin, durationMax);
    if (dto.isActive === false) {
      const used = await this.prisma.credit.count({ where: { tenantId, creditProductId: id, status: { in: ['DRAFT', 'REQUESTED', 'UNDER_ANALYSIS', 'APPROVED', 'DISBURSED', 'ACTIVE', 'OVERDUE'] } } });
      if (used > 0) throw new ConflictException('Ce produit est utilisé par des dossiers de crédit en cours. Terminez ou clôturez ces dossiers avant de le désactiver.');
    }
    const data = await this.prisma.creditProduct.update({
      where: { id },
      data: { ...(dto.name !== undefined ? { name: dto.name.trim() } : {}),
        ...(dto.description !== undefined ? { description: dto.description.trim() || null } : {}),
        ...(dto.minAmount !== undefined ? { minAmount: dto.minAmount } : {}),
        ...(dto.maxAmount !== undefined ? { maxAmount: dto.maxAmount } : {}),
        ...(dto.annualRate !== undefined ? { annualRate: dto.annualRate } : {}),
        ...(dto.durationMin !== undefined ? { durationMin: dto.durationMin } : {}),
        ...(dto.durationMax !== undefined ? { durationMax: dto.durationMax } : {}),
        ...(dto.installmentUnit !== undefined ? { installmentUnit: dto.installmentUnit } : {}),
        ...(dto.calculationMethod !== undefined ? { calculationMethod: dto.calculationMethod } : {}),
        ...(dto.isActive !== undefined ? { isActive: dto.isActive } : {}) },
    });
    return { success: true, data };
  }
}
