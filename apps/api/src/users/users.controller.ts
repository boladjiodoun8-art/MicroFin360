import { Body, Controller, Get, Param, Patch, Post, UseGuards } from '@nestjs/common';
import { AuthenticatedUser } from '../auth/auth.types';
import { CurrentUser } from '../auth/current-user.decorator';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { Roles } from '../auth/roles.decorator';
import { RolesGuard } from '../auth/roles.guard';
import { CreateUserDto } from './dto/create-user.dto';
import { UpdateUserDto } from './dto/update-user.dto';
import { UsersService } from './users.service';

@Controller('users')
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles('ADMIN')
export class UsersController {
  constructor(private readonly users: UsersService) {}
  @Post() create(@CurrentUser() user: AuthenticatedUser, @Body() dto: CreateUserDto): Promise<any> {
    return this.users.create(user.tenantId, user.sub, dto);
  }
  @Get() list(@CurrentUser() user: AuthenticatedUser): Promise<any> {
    return this.users.list(user.tenantId);
  }
  @Get(':id') getOne(@CurrentUser() user: AuthenticatedUser, @Param('id') id: string): Promise<any> {
    return this.users.getOne(user.tenantId, id);
  }
  @Patch(':id') update(@CurrentUser() user: AuthenticatedUser, @Param('id') id: string, @Body() dto: UpdateUserDto): Promise<any> {
    return this.users.update(user.tenantId, user.sub, id, dto);
  }
}
