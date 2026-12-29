import { Module } from '@nestjs/common';
import { RolesGuard } from '../auth/roles.guard';
import { CreditProductsController } from './credit-products.controller';
import { CreditProductsService } from './credit-products.service';

@Module({ controllers: [CreditProductsController], providers: [CreditProductsService, RolesGuard] })
export class CreditProductsModule {}
