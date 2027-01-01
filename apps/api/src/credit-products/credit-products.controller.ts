import { Body, Controller, Get, Param, Patch, Post, Query, UseGuards } from '@nestjs/common';
import { AuthenticatedUser } from '../auth/auth.types';
import { CurrentUser } from '../auth/current-user.decorator';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { Roles } from '../auth/roles.decorator';
import { RolesGuard } from '../auth/roles.guard';
import { CreateCreditProductDto } from './dto/create-credit-product.dto';
import { UpdateCreditProductDto } from './dto/update-credit-product.dto';
import { CreditProductsService } from './credit-products.service';

@Controller('credit-products')
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles('ADMIN', 'DIRECTOR')
export class CreditProductsController {
  constructor(private readonly products: CreditProductsService) {}
  @Post() create(@CurrentUser() user: AuthenticatedUser, @Body() dto: CreateCreditProductDto): Promise<any> {
    return this.products.create(user.tenantId, dto);
  }
  @Get() list(@CurrentUser() user: AuthenticatedUser, @Query('includeInactive') includeInactive?: string): Promise<any> {
    return this.products.list(user.tenantId, includeInactive === 'true');
  }
  @Get(':id') getOne(@CurrentUser() user: AuthenticatedUser, @Param('id') id: string): Promise<any> {
    return this.products.getOne(user.tenantId, id);
  }
  @Patch(':id') update(@CurrentUser() user: AuthenticatedUser, @Param('id') id: string, @Body() dto: UpdateCreditProductDto): Promise<any> {
    return this.products.update(user.tenantId, id, dto);
  }
}
