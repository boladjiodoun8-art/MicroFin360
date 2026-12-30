import { Body, Controller, Get, Param, Patch, Post, Query, UseGuards } from '@nestjs/common';
import { AuthenticatedUser } from '../auth/auth.types';
import { CurrentUser } from '../auth/current-user.decorator';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { Roles } from '../auth/roles.decorator';
import { RolesGuard } from '../auth/roles.guard';
import { BranchesService } from './branches.service';
import { CreateBranchDto } from './dto/create-branch.dto';
import { UpdateBranchDto } from './dto/update-branch.dto';

@Controller('branches')
@UseGuards(JwtAuthGuard, RolesGuard)
export class BranchesController {
  constructor(private readonly branches: BranchesService) {}

  @Post()
  @Roles('ADMIN', 'DIRECTOR')
  create(@CurrentUser() user: AuthenticatedUser, @Body() dto: CreateBranchDto): Promise<any> {
    return this.branches.create(user.tenantId, dto);
  }

  @Get()
  @Roles('ADMIN', 'DIRECTOR', 'BRANCH_MANAGER', 'CASHIER', 'CREDIT_AGENT')
  list(@CurrentUser() user: AuthenticatedUser, @Query('includeInactive') includeInactive?: string): Promise<any> {
    const scoped = ['BRANCH_MANAGER', 'CASHIER', 'CREDIT_AGENT'].includes(user.role);
    const allowed = scoped ? [...new Set([...(user.branchIds ?? []), ...(user.branchId ? [user.branchId] : [])])] : undefined;
    return this.branches.list(user.tenantId, ['ADMIN', 'DIRECTOR'].includes(user.role) && includeInactive === 'true', allowed);
  }

  @Get(':id')
  @Roles('ADMIN', 'DIRECTOR', 'BRANCH_MANAGER', 'CASHIER', 'CREDIT_AGENT')
  getOne(@CurrentUser() user: AuthenticatedUser, @Param('id') id: string): Promise<any> {
    const allowed = ['BRANCH_MANAGER', 'CASHIER', 'CREDIT_AGENT'].includes(user.role) ? [...new Set([...(user.branchIds ?? []), ...(user.branchId ? [user.branchId] : [])])] : undefined;
    return this.branches.getOne(user.tenantId, id, allowed);
  }

  @Patch(':id')
  @Roles('ADMIN', 'DIRECTOR')
  update(@CurrentUser() user: AuthenticatedUser, @Param('id') id: string, @Body() dto: UpdateBranchDto): Promise<any> {
    return this.branches.update(user.tenantId, id, dto);
  }
}