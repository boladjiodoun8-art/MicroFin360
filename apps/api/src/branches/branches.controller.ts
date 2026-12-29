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
@Roles('ADMIN', 'DIRECTOR')
export class BranchesController {
  constructor(private readonly branches: BranchesService) {}
  @Post() create(@CurrentUser() user: AuthenticatedUser, @Body() dto: CreateBranchDto): Promise<any> {
    return this.branches.create(user.tenantId, dto);
  }
  @Get() list(@CurrentUser() user: AuthenticatedUser, @Query('includeInactive') includeInactive?: string): Promise<any> {
    return this.branches.list(user.tenantId, includeInactive === 'true');
  }
  @Get(':id') getOne(@CurrentUser() user: AuthenticatedUser, @Param('id') id: string): Promise<any> {
    return this.branches.getOne(user.tenantId, id);
  }
  @Patch(':id') update(@CurrentUser() user: AuthenticatedUser, @Param('id') id: string, @Body() dto: UpdateBranchDto): Promise<any> {
    return this.branches.update(user.tenantId, id, dto);
  }
}
