import { Injectable } from '@nestjs/common';
import { AuthenticatedUser } from '../auth/auth.types';
import { PrismaService } from '../prisma/prisma.service';

@Injectable()
export class DashboardService {
  constructor(private readonly prisma: PrismaService) {}

  async summary(user: AuthenticatedUser) {
    const institutionWide = user.role === 'ADMIN' || user.role === 'DIRECTOR';
    const allowedBranchIds = [...new Set([...(user.branchIds ?? []), ...(user.branchId ? [user.branchId] : [])])];
    const branchFilter = institutionWide ? {} : { branchId: { in: allowedBranchIds } };
    // A credit agent must never receive branch-wide portfolio figures.
    const creditAgentFilter = user.role === 'CREDIT_AGENT' ? { assignedAgentId: user.sub } : {};
    const clientAgentFilter = user.role === 'CREDIT_AGENT'
      ? { OR: [{ assignedAgentId: user.sub }, { credits: { some: { assignedAgentId: user.sub } } }] }
      : {};
    const now = new Date();
    const startOfDay = new Date(now);
    startOfDay.setHours(0, 0, 0, 0);

    const [activeClients, activeCredits, overdueCredits, portfolio, repayments] = await Promise.all([
      this.prisma.client.count({
        where: { tenantId: user.tenantId, status: 'ACTIVE', ...branchFilter, ...clientAgentFilter },
      }),
      this.prisma.credit.count({
        where: { tenantId: user.tenantId, status: { in: ['DISBURSED', 'ACTIVE'] }, ...branchFilter, ...creditAgentFilter },
      }),
      this.prisma.credit.count({
        where: { tenantId: user.tenantId, status: 'OVERDUE', ...branchFilter, ...creditAgentFilter },
      }),
      this.prisma.credit.aggregate({
        where: { tenantId: user.tenantId, status: { in: ['DISBURSED', 'ACTIVE', 'OVERDUE'] }, ...branchFilter, ...creditAgentFilter },
        _sum: { outstandingBalance: true },
      }),
      this.prisma.payment.aggregate({
        where: {
          tenantId: user.tenantId,
          status: 'CONFIRMED',
          receivedAt: { gte: startOfDay, lte: now },
          ...(institutionWide ? {} : { credit: { branchId: { in: allowedBranchIds }, ...creditAgentFilter } }),
        },
        _sum: { amount: true },
        _count: { _all: true },
      }),
    ]);

    return {
      activeClients,
      activeCredits,
      overdueCredits,
      outstandingPortfolio: Number(portfolio._sum.outstandingBalance ?? 0),
      repaymentsToday: Number(repayments._sum.amount ?? 0),
      repaymentTransactionsToday: repayments._count._all,
      generatedAt: now.toISOString(),
    };
  }
}
