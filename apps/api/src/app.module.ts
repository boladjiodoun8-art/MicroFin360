import { Controller, Get, Module, ServiceUnavailableException } from '@nestjs/common';
import { PrismaModule } from './prisma/prisma.module';
import { AuthModule } from './auth/auth.module';
import { ClientsModule } from './clients/clients.module';
import { BranchesModule } from './branches/branches.module';
import { UsersModule } from './users/users.module';
import { CreditProductsModule } from './credit-products/credit-products.module';
import { CreditsModule } from './credits/credits.module';
import { DashboardModule } from './dashboard/dashboard.module';
import { PlatformModule } from './platform/platform.module';
import { PaymentsModule } from './payments/payments.module';
import { FieldWorkModule } from './field-work/field-work.module';
import { PrismaService } from './prisma/prisma.service';

@Controller('health')
class HealthController {
  constructor(private readonly prisma: PrismaService) {}

  @Get()
  getHealth(): { success: true; data: { service: string; status: string } } {
    return {
      success: true,
      data: { service: 'microfin360-api', status: 'ok' },
    };
  }

  @Get('ready')
  async getReadiness(): Promise<{
    success: boolean;
    data?: { database: string };
    error?: { code: string; message: string };
  }> {
    try {
      await this.prisma.$queryRaw`SELECT 1`;
      return { success: true, data: { database: 'connected' } };
    } catch {
      throw new ServiceUnavailableException({
        success: false,
        error: { code: 'DATABASE_UNAVAILABLE', message: 'Database is not reachable' },
      });
    }
  }
}

@Module({
  imports: [PrismaModule, AuthModule, ClientsModule, BranchesModule, UsersModule, CreditProductsModule, CreditsModule, DashboardModule, PlatformModule, PaymentsModule, FieldWorkModule],
  controllers: [HealthController],
})
export class AppModule {}
