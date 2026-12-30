import { Body, Controller, Get, Param, Patch, Post, Query, UseGuards } from '@nestjs/common';
import { AuthenticatedUser } from '../auth/auth.types';
import { CurrentUser } from '../auth/current-user.decorator';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { Roles } from '../auth/roles.decorator';
import { RolesGuard } from '../auth/roles.guard';
import { CreateClientDto } from './dto/create-client.dto';
import { AssignClientAgentDto } from './dto/assign-client-agent.dto';
import { ClientsService } from './clients.service';

@Controller('clients')
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles('ADMIN', 'DIRECTOR', 'BRANCH_MANAGER', 'CREDIT_AGENT')
export class ClientsController {
  constructor(private readonly clients: ClientsService) {}

  @Post()
  create(@CurrentUser() user: AuthenticatedUser, @Body() body: CreateClientDto): Promise<any> {
    return this.clients.create(user, body);
  }

  @Get()
  list(@CurrentUser() user: AuthenticatedUser, @Query('page') page = '1', @Query('limit') limit = '20', @Query('search') search?: string): Promise<any> {
    return this.clients.list(user, Number(page) || 1, Number(limit) || 20, search);
  }

  @Patch(':id/assignment')
  @Roles('ADMIN', 'DIRECTOR', 'BRANCH_MANAGER')
  assignAgent(@CurrentUser() user: AuthenticatedUser, @Param('id') id: string, @Body() body: AssignClientAgentDto): Promise<any> {
    return this.clients.assignAgent(user, id, body.assignedAgentId ?? null);
  }

  @Get(':id')
  getOne(@CurrentUser() user: AuthenticatedUser, @Param('id') id: string): Promise<any> {
    return this.clients.getOne(user, id);
  }
}