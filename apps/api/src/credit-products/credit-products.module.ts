import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module';
import { RolesGuard } from '../auth/roles.guard';
import { CreditProductsController } from './credit-products.controller';
import { CreditProductsService } from './credit-products.service';

@Module({ imports: [AuthModule], controllers: [CreditProductsController], providers: [CreditProductsService, RolesGuard] })
export class CreditProductsModule {}